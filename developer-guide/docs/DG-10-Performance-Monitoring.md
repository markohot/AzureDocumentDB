# Chapter 10: Performance & Monitoring

## Introduction

In Chapter 9, we implemented search with `$regex` and text indexes for full-text queries. Now we'll optimize query performance through strategic indexing and monitoring. Without indexes, DocumentDB scans every document. This is acceptable for 100 documents but catastrophic for 100,000.

Indexes create O(log n) lookup structures that reduce query time from seconds to milliseconds. This chapter demonstrates index management, query analysis with `explain()`, and monitoring index usage through DocumentDB's `$indexStats` operator.

**DocumentDB Features:** Indexing strategies, Query optimization with explain(), $indexStats operator, Compound indexes, Background index creation

## Generate Test Data

Performance optimization requires substantial datasets to demonstrate impact. With 10-20 posts, all queries execute instantly. With 1,000+ posts, unindexed queries take 500ms-2s while indexed queries complete in 5-20ms (a 100x improvement).

```bash
npm run seed:performance
```

Creates 1,000 posts with 10 authors, 25 tags, random comments/replies, and view counts ranging 0-5,000.

## Index Types and Creation

**File:** `repositories/post.repository.ts`

DocumentDB supports multiple index types optimized for different query patterns. Single-field indexes accelerate equality and range queries. Compound indexes optimize queries filtering by multiple fields (order matters). Multikey indexes automatically handle array fields like tags:

```typescript
export class PostRepository {
  async createIndexes(): Promise<void> {
    // Single field index for author queries
    await this.collection.createIndex(
      { authorId: 1 },
      { background: true, name: "author_posts_idx" }
    );

    // Compound index for author + date sorting
    await this.collection.createIndex(
      { authorId: 1, createdAt: -1 },
      { background: true, name: "author_date_idx" }
    );

    // Multikey index for tag queries (automatically indexes array elements)
    await this.collection.createIndex(
      { tags: 1 },
      { background: true, name: "tags_idx" }
    );

    // Compound index for popular posts (views + date)
    await this.collection.createIndex(
      { views: -1, createdAt: -1 },
      { background: true, name: "popular_posts_idx" }
    );

    // Text search index (one per collection max)
    await this.collection.createIndex(
      { title: "text", content: "text" },
      {
        weights: { title: 10, content: 5 },
        background: true,
        name: "text_search_idx"
      }
    );
  }
}
```

**File:** `repositories/user.repository.ts`

```typescript
export class UserRepository {
  async createIndexes(): Promise<void> {
    // Unique index prevents duplicate emails
    await this.collection.createIndex(
      { email: 1 },
      { unique: true, background: true, name: "email_unique_idx" }
    );
  }
}
```

**Why background: true?** By default, index creation blocks reads/writes. Background indexing allows operations to continue during index build, critical for production databases.

**Compound index order:** Query `{ authorId: X, createdAt: -1 }` uses compound index. Query `{ createdAt: -1 }` doesn't because DocumentDB matches index prefixes left-to-right.

## Query Analysis with explain()

**File:** `repositories/post.repository.ts`

The `explain()` method reveals how DocumentDB executes queries: which indexes are used, how many documents are scanned, and execution time. COLLSCAN (collection scan) indicates missing indexes. IXSCAN (index scan) shows index usage:

```typescript
export interface QueryPerfAnalysis {
  executionTimeMs: number;
  totalDocsExamined: number;
  totalDocsReturned: number;
  indexUsed: string | null;
  isCollectionScan: boolean;
  efficiency: number;  // returned / examined ratio
}

async analyzeQuery(filter: any, options: any = {}): Promise<QueryPerfAnalysis> {
  const query = this.collection.find(filter);

  if (options.sort) query.sort(options.sort);
  if (options.limit) query.limit(options.limit);

  const explainResult = await query.explain('executionStats');
  const stats = explainResult.executionStats;
  const plan = explainResult.queryPlanner.winningPlan;

  return {
    executionTimeMs: stats.executionTimeMillis,
    totalDocsExamined: stats.totalDocsExamined,
    totalDocsReturned: stats.nReturned,
    indexUsed: plan.inputStage?.indexName || null,
    isCollectionScan: plan.stage === 'COLLSCAN',
    efficiency: stats.nReturned / Math.max(stats.totalDocsExamined, 1)
  };
}

async analyzeCommonQueries(): Promise<Record<string, QueryPerfAnalysis>> {
  const [byAuthor, byTag, popular, search] = await Promise.all([
    // Query 1: Posts by specific author
    this.analyzeQuery(
      { authorId: new ObjectId("507f1f77bcf86cd799439011") },
      { sort: { createdAt: -1 } }
    ),

    // Query 2: Posts by tag
    this.analyzeQuery(
      { tags: "documentdb" },
      { sort: { createdAt: -1 } }
    ),

    // Query 3: Popular posts
    this.analyzeQuery(
      {},
      { sort: { views: -1, createdAt: -1 }, limit: 10 }
    ),

    // Query 4: Text search
    this.analyzeQuery(
      { $text: { $search: "tutorial" } },
      { sort: { score: { $meta: "textScore" } }, limit: 20 }
    )
  ]);

  return {
    "Posts by Author": byAuthor,
    "Posts by Tag": byTag,
    "Popular Posts": popular,
    "Text Search": search
  };
}
```

**Interpreting results:**

- `executionTimeMs > 100`: Query needs optimization
- `isCollectionScan: true`: Missing index for query fields
- `efficiency < 0.1`: Query examines 10x more docs than returned (wrong index or needs compound index)

## Monitoring Index Usage with $indexStats

**File:** `repositories/post.repository.ts`

Creating unused indexes wastes disk space and slows writes—every insert/update must maintain all indexes. The `$indexStats` operator reveals which indexes are actually used in production:

```typescript
export interface IndexUsageStats {
  name: string;
  operations: number;
  since: Date;
}

async getIndexStats(): Promise<IndexUsageStats[]> {
  const stats = await this.collection.aggregate([
    { $indexStats: {} }
  ]).toArray();

  return stats.map(stat => ({
    name: stat.name,
    operations: stat.accesses.ops,
    since: stat.accesses.since
  }));
}

async findUnusedIndexes(daysThreshold: number = 30): Promise<string[]> {
  const stats = await this.getIndexStats();
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysThreshold);

  return stats
    .filter(stat => {
      if (stat.name === '_id_') return false;  // Never drop _id index
      return stat.operations === 0 || stat.since < cutoffDate;
    })
    .map(stat => stat.name);
}

async getCollectionStats() {
  const stats = await this.db.command({ collStats: 'posts' });

  return {
    documentCount: stats.count,
    avgDocSize: stats.avgObjSize,
    totalDataSize: stats.size,
    totalIndexSize: stats.totalIndexSize,
    indexSizes: stats.indexSizes  // Size per index
  };
}
```

**Why monitor index usage?** Each index adds write overhead. A collection with 10 indexes incurs 10x overhead on inserts compared to no indexes. Remove unused indexes to improve write performance.

## Performance Monitoring Route

**File:** `server.ts`

Expose index statistics and query analysis through a dashboard route for runtime monitoring:

```typescript
app.get("/performance", requireAuth, requireAuthor, async (req: Request, res: Response) => {
  try {
    const [indexes, indexStats, collectionStats, queryAnalysis] = await Promise.all([
      postRepository.collection.indexes(),
      postRepository.getIndexStats(),
      postRepository.getCollectionStats(),
      postRepository.analyzeCommonQueries()
    ]);

    // ...render view
  } catch (error) {
    // ...
  }
});

// Create indexes endpoint
app.post("/performance/indexes/create", requireAuth, requireAuthor, async (req, res) => {
  try {
    await Promise.all([
      postRepository.createIndexes(),
      userRepository.createIndexes()
    ]);

    req.session.success = "Indexes created successfully";
    res.redirect("/performance");
  } catch (error) {
    // ...
  }
});

// Analyze custom query endpoint
app.post("/performance/analyze", requireAuth, requireAuthor, async (req, res) => {
  try {
    const { filter, sort, limit } = req.body;
    const analysis = await postRepository.analyzeQuery(
      JSON.parse(filter),
      { sort: sort ? JSON.parse(sort) : undefined, limit: limit ? parseInt(limit) : undefined }
    );

    res.json(analysis);
  } catch (error) {
    // ...
  }
});
```

**DocumentDB Operation:** `Promise.all()` runs multiple aggregations concurrently for dashboard metrics.

## Testing Performance Impact

Demonstrate index impact by comparing query performance before and after index creation. The explain() output shows dramatic differences: COLLSCAN with 500ms execution time becomes IXSCAN with 5ms execution time.

```javascript
// DocumentDB shell testing

// Before indexing - Full collection scan
db.posts.find({ authorId: ObjectId("507f1f77bcf86cd799439011") })
  .sort({ createdAt: -1 })
  .explain('executionStats')

// Output:
// {
//   executionTimeMillis: 487,
//   totalDocsExamined: 1000,  // Scanned all documents
//   nReturned: 25,
//   stage: 'COLLSCAN'  // Collection scan
// }

// Create index
db.posts.createIndex({ authorId: 1, createdAt: -1 }, { background: true })

// After indexing - Index scan
db.posts.find({ authorId: ObjectId("507f1f77bcf86cd799439011") })
  .sort({ createdAt: -1 })
  .explain('executionStats')

// Output:
// {
//   executionTimeMillis: 8,  // 60x faster
//   totalDocsExamined: 25,   // Only examined matching docs
//   nReturned: 25,
//   stage: 'IXSCAN',
//   indexName: 'authorId_1_createdAt_-1'
// }

// Check index usage
db.posts.aggregate([{ $indexStats: {} }])

// Output shows operations count per index:
// [
//   { name: '_id_', accesses: { ops: 45, since: ISODate(...) } },
//   { name: 'authorId_1_createdAt_-1', accesses: { ops: 152, since: ISODate(...) } },
//   { name: 'tags_1', accesses: { ops: 0, since: ISODate(...) } }  // Unused!
// ]
```

**Performance comparison:**

| Query Type | No Index | With Index | Improvement |
|------------|----------|------------|-------------|
| Posts by author | 487ms (COLLSCAN) | 8ms (IXSCAN) | 60x faster |
| Posts by tag | 523ms (COLLSCAN) | 12ms (IXSCAN) | 43x faster |
| Popular posts | 891ms (COLLSCAN) | 15ms (IXSCAN) | 59x faster |
| Text search | N/A | 22ms (IXSCAN) | Enabled |

## Index Strategy Best Practices

**1. Compound Index Order (ESR Rule)**

- **E**quality filters first: `{ authorId: 1, ... }`
- **S**ort fields next: `{ ..., createdAt: -1, ... }`
- **R**ange filters last: `{ ..., views: -1 }`

```typescript
// Query: Find author's posts from last month, sorted by views
{ authorId: X, createdAt: { $gte: lastMonth } }
  .sort({ views: -1 })

// Optimal index: Equality → Sort → Range
{ authorId: 1, views: -1, createdAt: -1 }
```

**2. Covered Queries**
Indexes containing all queried fields eliminate document fetches. Query served entirely from index.

```typescript
// Query only indexed fields (no document fetch required)
db.posts.find(
  { authorId: ObjectId("...") },
  { _id: 1, authorId: 1, createdAt: 1 }  // Projection matches index fields
).sort({ createdAt: -1 })

// Index covers query: { authorId: 1, createdAt: -1 }
// executionTimeMs: 2ms (vs 8ms with document fetch)
```

**3. Index Selectivity**
Most selective field (fewest matches) should be first in compound indexes.

```typescript
// Bad: Low selectivity first
{ role: 1, email: 1 }  // role has 2 values (author/reader)

// Good: High selectivity first
{ email: 1, role: 1 }  // email is unique
```

**4. Avoid Over-Indexing**
Each index adds overhead to inserts, updates, and deletes. Monitor index usage and remove unused indexes.

```typescript
// Drop unused index (identified via $indexStats)
await collection.dropIndex("unused_index_name");
```

---

## What We Learned

You have now:

- **Created strategic indexes** - Built single-field, compound, multikey, and text indexes for different query patterns
- **Used background indexing** - Enabled non-blocking index creation with `background: true` for production databases
- **Analyzed query performance** - Used `explain()` to identify COLLSCAN vs IXSCAN and measure execution time
- **Monitored index usage** - Applied `$indexStats` operator to find unused indexes consuming disk space
- **Optimized compound indexes** - Applied ESR rule (Equality, Sort, Range) for optimal index field ordering
- **Measured collection statistics** - Tracked document count, data size, and index sizes per collection
- **Built performance dashboards** - Created UI for index management and query analysis
- **Understood index trade-offs** - Balanced read performance against write overhead from index maintenance
