# Chapter 9: Search & Pagination

## Introduction

In Chapter 8, we built analytics using aggregation pipelines to compute statistics across posts. Now we'll implement full-text search, combining multiple filter criteria (text matching, author/tag filters, date ranges) with pagination for scalable results.

DocumentDB's `$and` and `$or` operators compose complex queries dynamically, while `$regex` enables case-insensitive partial matching. For production-scale search, text indexes provide fast lookups with relevance ranking. This chapter demonstrates building production-ready search with dynamic filter composition.

**DocumentDB Features:** `$regex` operator, `$and`/`$or` logical operators, `$gte`/`$lte` date comparisons, skip/limit pagination, Text indexes

## Multi-Criteria Search with $regex

**File:** `repositories/post.repository.ts`

Users search with incomplete information—partial author names, fuzzy keywords, tag prefixes. Using the `$regex` operator introduced in Chapter 6, we match substrings case-insensitively across multiple fields. We build an array of match conditions dynamically, then combine them with `$and`:

```typescript
export interface SearchOptions {
  query?: string;      // Text search
  author?: string;     // Author filter
  tag?: string;        // Tag filter
  startDate?: Date;    // Date range start
  endDate?: Date;      // Date range end
  sortBy?: string;     // Sort field
  sortOrder?: "asc" | "desc";
  page?: number;
  limit?: number;
}

async search(options: SearchOptions): Promise<PaginatedPosts> {
  const matchConditions: any[] = [];

  // Text search across title and content ($or)
  if (options.query) {
    matchConditions.push({
      $or: [
        { title: { $regex: options.query, $options: "i" } },
        { content: { $regex: options.query, $options: "i" } }
      ]
    });
  }

  // Author filter (partial match)
  if (options.author) {
    matchConditions.push({
      author: { $regex: options.author, $options: "i" }
    });
  }

  // Tag filter (partial match on array elements)
  if (options.tag) {
    matchConditions.push({
      tags: { $regex: options.tag, $options: "i" }
    });
  }

  // Date range filters
  if (options.startDate) {
    matchConditions.push({ createdAt: { $gte: options.startDate } });
  }

  if (options.endDate) {
    // ...
  }

  // Combine all conditions with $and
  const pipeline = [
    { $match: matchConditions.length > 0 ? { $and: matchConditions } : {} },
    { $sort: { [options.sortBy || "createdAt"]: options.sortOrder === "asc" ? 1 : -1 } },
    { $skip: ((options.page || 1) - 1) * (options.limit || 10) },
    { $limit: options.limit || 10 }
  ];

  const posts = await this.collection.aggregate(pipeline).toArray();
  const total = await this.collection.countDocuments(
    matchConditions.length > 0 ? { $and: matchConditions } : {}
  );

  return {
    posts,
    pagination: {
      page: options.page || 1,
      limit: options.limit || 10,
      total,
      totalPages: Math.ceil(total / (options.limit || 10)),
      // ...
    }
  };
}
```

**Why dynamic filter building?** Conditionally pushing to the `matchConditions` array avoids writing 2^5 = 32 query variations. Empty `matchConditions` returns all documents (no `$and` applied).

## Pagination with skip and limit

Loading all search results into memory wastes bandwidth and crashes browsers with large datasets. Building on `$limit` from Chapter 6, pagination combines it with `skip` to fetch result windows (e.g., posts 11-20 for page 2). The `skip` operator skips the first N documents, and `limit` caps results. We run `countDocuments()` separately to calculate total pages—aggregation pipelines don't return total count after `$skip` and `$limit`. Trade-off: `skip` is slow for deep pagination (skipping 10,000 documents), but acceptable for typical search.

**File:** `repositories/post.repository.ts`

```typescript
// Calculate pagination values
const page = options.page || 1;
const limit = options.limit || 10;
const skip = (page - 1) * limit;

// Fetch page of results
const pipeline = [
  { $match: query },
  { $sort: { createdAt: -1 } },
  { $skip: skip },
  { $limit: limit }
];

const posts = await collection.aggregate(pipeline).toArray();

// Get total count (separate query)
const total = await collection.countDocuments(query);

// Calculate pagination metadata
const pagination = {
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
  hasNext: page < Math.ceil(total / limit),
  hasPrev: page > 1
};
```

**Deep pagination alternative:** For skip > 1000, use range queries on indexed fields:

```typescript
// Instead of skip
{ $match: { createdAt: { $lt: lastSeenDate } } }
```

## Text Indexes for Production Search

`$regex` scans every document to check pattern matches (O(n) complexity). Text indexes solve this by pre-building a word-to-document lookup table. When you createIndex with type 'text', DocumentDB tokenizes all text into words, builds an inverted index mapping each word to documents containing it, and stores this structure. The `$text` operator queries this pre-built index (O(log n)) instead of scanning documents. For English text, it applies stemming (matching "running" with "run") and ignores common stop words. The `$meta: 'textScore'` ranks results by relevance.

```typescript
// Create text index (one-time setup)
await db.collection("posts").createIndex(
  { title: "text", content: "text" },
  {
    weights: { title: 10, content: 5 },  // Title matches ranked higher
    name: "post_text_index"
  }
);

// Search using text index
async searchWithTextIndex(query: string): Promise<Post[]> {
  return this.collection.aggregate([
    { $match: { $text: { $search: query } } },  // Uses index
    { $addFields: { score: { $meta: "textScore" } } },  // Relevance score
    { $sort: { score: -1 } },  // Sort by relevance
    { $limit: 20 }
  ]).toArray();
}
```

**Text search features:**

- **Stemming:** "running" matches "run", "runs"
- **Stop words:** Ignores "the", "a", "an"
- **Phrase search:** `$search: "\"exact phrase\""`
- **Negation:** `$search: "nodejs -python"` (exclude python)

**When to use text index vs $regex:**

- Text index: Large collections (>10,000 docs), multi-word queries, need relevance ranking
- $regex: Partial word matching ("doc" → "documentdb"), small collections, exact substring control

## Search Route with Query Parameters

**File:** `server.ts`

Express route extracts query parameters and calls the repository search method:

```typescript
app.get("/search", async (req: Request, res: Response) => {
  const searchOptions: SearchOptions = {
    query: req.query.q as string,
    author: req.query.author as string,
    tag: req.query.tag as string,
    startDate: req.query.startDate ? new Date(req.query.startDate as string) : undefined,
    endDate: req.query.endDate ? new Date(req.query.endDate as string) : undefined,
    sortBy: (req.query.sortBy as string) || "createdAt",
    sortOrder: (req.query.sortOrder as "asc" | "desc") || "desc",
    page: parseInt(req.query.page as string) || 1,
    limit: 10
  };

  // Only search if at least one filter provided
  const hasFilters = searchOptions.query || searchOptions.author || searchOptions.tag ||
                     searchOptions.startDate || searchOptions.endDate;

  const results = hasFilters ? await postModel.search(searchOptions) : null;

  // ...render view
});
```

**Note:** Regex meta-characters (`.`, `*`, `+`, `?`, `[`, `]`, `^`, `$`, `\`) in user input must be escaped to match literally in `$regex` queries.

---

## What We Learned

You have now:

- **Built dynamic search queries** - Composed `$and` and `$or` operators dynamically based on provided filters
- **Implemented text matching** - Used `$regex` for case-insensitive substring matching across multiple fields
- **Added pagination** - Combined `skip` and `limit` to fetch result windows efficiently
- **Filtered by date ranges** - Applied `$gte` and `$lte` operators for temporal queries
- **Queried arrays** - Used `$regex` on tag arrays for partial matching
- **Implemented text indexes** - Created text indexes for production-scale search with relevance ranking
- **Optimized search performance** - Understood trade-offs between `$regex` (flexibility) and text indexes (performance)

This completes the core blog application! You've learned DocumentDB's essential features: CRUD operations, embedded documents, arrays, atomic updates, aggregation pipelines, and search. All demonstrated through a practical multi-user blogging platform.
