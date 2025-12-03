# Chapter 6: Tags & Array Operations

## Introduction

In Chapter 5, we added user authentication with document references linking posts to authors. Now we'll add tags to posts using DocumentDB's array features, enabling content categorization and filtering without junction tables.

This chapter demonstrates DocumentDB array operations and aggregation pipelines:

- **Array fields** - Store multiple tags per post in a single document
- **Array queries** - `$in` and `$regex` operators for querying array elements
- **Aggregation pipelines** - `$unwind` and `$group` for tag statistics
- **Query logic** - `$all` vs `$in` for AND/OR filtering

**DocumentDB Features:** Array fields, Array queries, Aggregation pipelines, $unwind operator, $group operator

**Note:** From this chapter forward, code snippets focus on DocumentDB operations and key concepts. For complete implementations including validation, error handling, and UI code, refer to the sample application in the repository.

## Post Schema with Array Field

Posts store tags as an array field, eliminating the need for junction tables:

```typescript
// repositories/post.repository.ts
export interface Post {
  _id: ObjectId;
  title: string;
  tags: string[];        // Array field for tags
  // ... other fields
}
```

**DocumentDB Array Operations:**

- `$push` - Add element to array
- `$pull` - Remove element from array
- `$addToSet` - Add only if not already present
- `$in` - Match any element in array
- `$all` - Match all specified elements

## Creating Posts with Tags

**File:** `server.ts`

Normalize comma-separated tag input before storing in DocumentDB:

```typescript
app.post("/posts/create", requireAuthor, async (req: Request, res: Response) => {
  const { title, content, tags } = req.body;

  // Process comma-separated tags into array
  const tagArray = tags
    .split(",")
    .map((tag: string) => tag.trim())
    .filter((tag: string) => tag.length > 0)
    .filter((tag: string, index: number, self: string[]) =>
      self.indexOf(tag) === index  // Remove duplicates
    );

  // Insert post with tags array
  const post = await postModel.create({
    title,
    content,
    author: req.session.user!.name,
    authorId: req.session.user!.id,
    tags: tagArray  // Array field stored in DocumentDB
  });

  // ...
});
```

## Query Posts by Tag - $in Operator

**File:** `repositories/post.repository.ts`

The `$in` operator matches any element in an array field:

```typescript
async findByTag(tag: string): Promise<Post[]> {
  return this.collection
    .find({ tags: { $in: [tag] } })  // Match if tags array contains tag
    .sort({ createdAt: -1 })
    .toArray();
}
```

**File:** `server.ts`

```typescript
app.get("/", async (req: Request, res: Response) => {
  const tag = req.query.tag as string | undefined;

  const posts = tag
    ? await postModel.findByTag(tag)  // Filter by tag
    : await postModel.findAll();      // Show all posts

  // ... render view
});
```

**DocumentDB Operation**: `find({ tags: { $in: [tag] } })` queries the array field without needing a junction table.

## Partial Tag Matching - $regex Operator

**File:** `repositories/post.repository.ts`

While `$in` requires exact matches, `$regex` enables substring matching on array elements. Searching for "doc" matches posts tagged with "documentdb" or "docker", which powers autocomplete and flexible search where users don't need to know exact tag names. The aggregation pipeline combines multiple search criteria (title, content, tags) using `$or` and `$and` operators.

```typescript
async search(options: SearchOptions): Promise<Post[]> {
  const matchConditions: any[] = [];

  // Text search across title and content
  if (options.query) {
    matchConditions.push({
      $or: [
        { title: { $regex: options.query, $options: "i" } },
        { content: { $regex: options.query, $options: "i" } }
      ]
    });
  }

  // Partial tag matching on array field
  if (options.tag) {
    matchConditions.push({
      tags: { $regex: options.tag, $options: "i" }  // Matches substring in any tag
    });
  }

  const pipeline = [
    { $match: matchConditions.length > 0 ? { $and: matchConditions } : {} },
    { $sort: { createdAt: -1 } }
    // ...
  ];

  return this.collection.aggregate(pipeline).toArray();
}
```

**DocumentDB Operation**: `$regex` on array fields matches substrings within any array element, enabling autocomplete without knowing exact tag names.

## Tag Suggestions - $unwind and $group

**File:** `repositories/post.repository.ts`

To show tag popularity (e.g., "javascript (45 posts)"), count how many posts use each tag. The `$unwind` operator deconstructs the tags array, then `$group` aggregates by tag name:

```typescript
export interface TagSuggestion {
  tag: string;
  count: number;
}

async getTagSuggestions(prefix: string = "", limit: number = 10): Promise<TagSuggestion[]> {
  const pipeline = [
    { $unwind: "$tags" }  // Deconstruct tags array
  ];

  if (prefix && prefix.trim()) {
    pipeline.push({
      $match: { tags: { $regex: `^${prefix.trim()}`, $options: "i" } }
    });
  }

  pipeline.push(
    { $group: { _id: "$tags", count: { $sum: 1 } } },  // Count by tag
    { $sort: { count: -1, _id: 1 } },                  // Sort by popularity
    { $limit: limit },
    { $project: { _id: 0, tag: "$_id", count: 1 } }    // Reshape output
  );

  return this.collection.aggregate(pipeline).toArray();
}
```

**Pipeline stages:** `$unwind` → `$match` (optional) → `$group` → `$sort` → `$limit` → `$project`

**Example transformation:**

```javascript
// Input
{ tags: ['javascript', 'nodejs'] }, { tags: ['javascript', 'react'] }

// After $unwind
{ tags: 'javascript' }, { tags: 'nodejs' }, { tags: 'javascript' }, { tags: 'react' }

// After $group
{ _id: 'javascript', count: 2 }, { _id: 'nodejs', count: 1 }, { _id: 'react', count: 1 }

// After $project
{ tag: 'javascript', count: 2 }, { tag: 'nodejs', count: 1 }, { tag: 'react', count: 1 }
```

## Testing DocumentDB Array Operations

```javascript
// Insert test posts with tags
db.posts.insertMany([
  { title: "Post 1", tags: ["documentdb", "tutorial", "database"], createdAt: new Date() },
  { title: "Post 2", tags: ["documentdb", "data"], createdAt: new Date() },
  { title: "Post 3", tags: ["javascript", "nodejs"], createdAt: new Date() }
])

// Query with $in (exact match)
db.posts.find({ tags: { $in: ["documentdb"] } })
// Returns: Post 1, Post 2

// Query with $regex (partial match)
db.posts.find({ tags: { $regex: "doc", $options: "i" } })
// Returns: Post 1, Post 2 (matches "documentdb")

// Aggregation pipeline for tag suggestions
db.posts.aggregate([
  { $unwind: '$tags' },
  { $match: { tags: { $regex: '^doc', $options: 'i' } } },
  { $group: { _id: '$tags', count: { $sum: 1 } } },
  { $sort: { count: -1, _id: 1 } },
  { $project: { tag: '$_id', count: 1, _id: 0 } }
])
// Returns: [{ tag: "documentdb", count: 2 }, { tag: "database", count: 1 }]
```

## $all vs $in - AND vs OR Logic

**File:** `repositories/post.repository.ts`

The `$in` operator implements OR logic (match any), while `$all` implements AND logic (match all):

```typescript
async findByTags(tags: string[], matchAll: boolean = true): Promise<Post[]> {
  const filter = matchAll
    ? { tags: { $all: tags } }      // Must have ALL tags (AND)
    : { tags: { $in: tags } };      // Must have ANY tag (OR)

  return this.collection.find(filter).sort({ createdAt: -1 }).toArray();
}
```

**Use cases**: Use `$in` to find posts tagged with "javascript" OR "python" (broader results), and `$all` to find posts that must have both "javascript" AND "tutorial" (narrower results).

**Testing:**

```javascript
// Test data
{ tags: ["documentdb", "tutorial", "nodejs"] }
{ tags: ["documentdb", "data"] }

// $all - Both tags required (AND)
db.posts.find({ tags: { $all: ["documentdb", "tutorial"] } })
// Returns: First post only

// $in - Any tag matches (OR)
db.posts.find({ tags: { $in: ["documentdb", "tutorial"] } })
// Returns: Both posts
```

---

## What We Learned

You have now:

- **Stored arrays in documents** - Added tags as array fields, eliminating junction tables
- **Queried array fields** - Used `$in` operator to match any element in tags array
- **Performed substring matching** - Applied `$regex` to array fields for autocomplete functionality
- **Built aggregation pipelines** - Used `$unwind` to deconstruct arrays and `$group` to count tag occurrences
- **Implemented AND/OR logic** - Compared `$all` (must match all) vs `$in` (match any) for flexible filtering
- **Generated tag statistics** - Created tag suggestion feature with usage counts using multi-stage pipelines
