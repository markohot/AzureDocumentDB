# Chapter 7: Embedded Documents & Nested Arrays

## Introduction

In Chapter 6, we added tags using array fields to categorize posts. Now we'll use embedded documents to add comments and nested replies, demonstrating DocumentDB's ability to store hierarchical data structures within a single document.

Instead of creating separate `comments` and `replies` tables with foreign keys (SQL approach), we embed comments as an array within posts, and replies as nested arrays within comments. This enables atomic operations where adding a comment and updating the post happens in one database operation.

**DocumentDB Features:** Embedded documents, Nested arrays, $push operator, $pull operator, Positional operator ($)

## Document Structure with Nested Arrays

```javascript
{
  _id: ObjectId("..."),
  title: "Understanding DocumentDB",
  comments: [                        // Embedded array
    {
      _id: ObjectId("..."),          // Each comment has its own ID
      author: "Alice",
      authorId: ObjectId("..."),
      text: "Great explanation!",
      createdAt: ISODate("..."),
      replies: [                     // Nested array (2 levels deep)
        {
          _id: ObjectId("..."),
          author: "Bob",
          authorId: ObjectId("..."),
          text: "I agree!",
          createdAt: ISODate("...")
        }
      ]
    }
  ]
}
```

**Why embedded documents?** Reading a post with all comments requires one query instead of multiple JOINs. All comments are guaranteed consistent with no orphaned records if a post is deleted. Trade-off: post document grows with comments (monitor document size limits).

## Adding Comments - $push Operator

**File:** `repositories/post.repository.ts`

Using `$push`, we append comments to the array in a single atomic operation. Unlike SQL INSERT + UPDATE in separate transactions, this guarantees consistency:

```typescript
export interface Comment {
  _id: ObjectId;
  author: string;
  authorId?: ObjectId;
  text: string;
  replies: Reply[];
  createdAt: Date;
}

async addComment(postId: string, commentData: CommentData): Promise<Post | null> {
  const comment: Comment = {
    _id: new ObjectId(),              // Generate unique ID for deletion
    author: commentData.author,
    authorId: commentData.authorId ? new ObjectId(commentData.authorId) : undefined,
    text: commentData.text,
    replies: [],
    createdAt: new Date()
  };

  return this.collection.findOneAndUpdate(
    { _id: new ObjectId(postId) },
    { $push: { comments: comment } as any },  // Atomic append
    { returnDocument: "after" }
  );
}
```

**DocumentDB Operation:** The `$push` operation is atomic, preventing conflicts from concurrent comment additions. If the `comments` array doesn't exist, DocumentDB creates it automatically.

## Deleting Comments - $pull Operator

**File:** `repositories/post.repository.ts`

Using `$pull`, we remove array elements matching a condition. This is why we generated unique `_id` values for each comment:

```typescript
async deleteComment(postId: string, commentId: string): Promise<Post | null> {
  return this.collection.findOneAndUpdate(
    { _id: new ObjectId(postId) },
    { $pull: { comments: { _id: new ObjectId(commentId) } } as any },  // Atomic removal
    { returnDocument: "after" }
  );
}
```

**File:** `server.ts`

Authorization check before deletion:

```typescript
app.delete("/posts/:id/comments/:commentId", requireAuth, async (req, res) => {
  const post = await postModel.findById(req.params.id);
  const comment = post?.comments.find(c => c._id.toString() === req.params.commentId);

  // Verify ownership
  if (!comment || comment.authorId?.toString() !== req.session.user!.id) {
    // ...
  }

  await postModel.deleteComment(req.params.id, req.params.commentId);
  // ...
});
```

**DocumentDB Operation:** `$pull` is atomic—either the comment is deleted or the operation fails, preventing partial updates.

## Nested Arrays - Positional Operator ($)

**File:** `repositories/post.repository.ts`

To add a reply to a specific comment, use the positional operator `$` to reference the matched array element:

```typescript
async addReply(postId: string, commentId: string, replyData: ReplyData): Promise<Post | null> {
  const reply: Reply = {
    _id: new ObjectId(),
    author: replyData.author,
    authorId: replyData.authorId ? new ObjectId(replyData.authorId) : undefined,
    text: replyData.text,
    createdAt: new Date()
  };

  return this.collection.findOneAndUpdate(
    {
      _id: new ObjectId(postId),
      "comments._id": new ObjectId(commentId)  // Match specific comment
    },
    { $push: { "comments.$.replies": reply } as any },  // $ = matched comment
    { returnDocument: "after" }
  );
}
```

**How `$` works:** The query matches a comment by `_id`. The `$` in `comments.$.replies` refers to that matched element, ensuring we push the reply to the correct comment.

**Deleting nested elements:**

```typescript
async deleteReply(postId: string, commentId: string, replyId: string): Promise<Post | null> {
  return this.collection.findOneAndUpdate(
    {
      _id: new ObjectId(postId),
      "comments._id": new ObjectId(commentId)
    },
    { $pull: { "comments.$.replies": { _id: new ObjectId(replyId) } } as any },
    { returnDocument: "after" }
  );
}
```

**DocumentDB Operation:** Without `$`, we'd have to fetch the document, modify it in code, and save it back (risking race conditions).

## Querying Nested Data

DocumentDB supports dot notation for querying nested arrays without JOIN logic:

```javascript
// Count comments per post
db.posts.aggregate([
  { $project: { title: 1, commentCount: { $size: "$comments" } } }
])

// Find posts with more than 5 comments
db.posts.find({
  $expr: { $gt: [{ $size: "$comments" }, 5] }
})

// Find posts where a specific user commented
db.posts.find({
  "comments.authorId": ObjectId("user_id_here")
})

// Query nested replies (2 levels deep)
db.posts.find({
  "comments.replies.author": "Bob"
})
```

**DocumentDB Operation:** Dot notation queries nested structures directly—no foreign key lookups or subqueries needed.

## Advanced: Comment Voting - $inc with Positional $

**File:** `repositories/post.repository.ts`

Prevent duplicate votes while atomically incrementing counters by combining `$inc`, `$`, and `$push`:

```typescript
async voteComment(
  postId: string,
  commentId: string,
  userId: string,
  voteType: "up" | "down"
): Promise<Post | null> {
  const incrementField = voteType === "up" ? "comments.$.upvotes" : "comments.$.downvotes";

  return this.collection.findOneAndUpdate(
    {
      _id: new ObjectId(postId),
      "comments._id": new ObjectId(commentId),
      "comments.votedBy": { $ne: userId }  // Prevent duplicate votes
    },
    {
      $inc: { [incrementField]: 1 },         // Increment counter
      $push: { "comments.$.votedBy": userId } // Track voter
    },
    { returnDocument: "after" }
  );
}
```

**DocumentDB Operation:** The query condition `$ne: userId` ensures users can't vote twice—if they've already voted, the query matches nothing and the update fails. Complex multi-field updates with conditional logic, all atomic.

---

## What We Learned

You have now:

- **Stored hierarchical data** - Embedded comments as arrays within posts, eliminating separate tables
- **Used atomic array operations** - Applied `$push` to add comments and `$pull` to remove them atomically
- **Worked with nested arrays** - Stored replies as arrays within comments (2 levels deep)
- **Applied positional operator** - Used `$` to update specific array elements without fetching the entire document
- **Queried nested structures** - Used dot notation to query comments and replies without JOINs
- **Combined operators** - Mixed `$inc`, `$push`, and positional `$` for complex atomic updates
- **Prevented race conditions** - Leveraged atomic operations to avoid read-modify-write patterns
