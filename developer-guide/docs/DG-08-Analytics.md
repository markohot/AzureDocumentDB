# Chapter 8: Analytics with Aggregation Pipelines

## Introduction

In Chapter 7, we added comments and replies using embedded documents and nested arrays. Now we'll analyze this data using DocumentDB's aggregation framework to compute statistics like total views, average engagement, and author rankings. All processed server-side instead of in application code.

Building on the aggregation pipeline concept from Chapter 6 (tag suggestions), this chapter uses more complex multi-stage pipelines to compute analytics across multiple documents. We demonstrate four aggregation patterns using view counts, comment counts, and time-based grouping.

**DocumentDB Features:** Aggregation pipelines, $group, $sum, $avg, $addFields, $sort, $limit, $dateToString, $cond, $ifNull

## Popular Posts - Multi-Stage Pipeline

**File:** `repositories/post.repository.ts`

Ranking posts requires sorting by views while computing comment counts (stored as array length, not a field). The aggregation pipeline adds computed fields, sorts by multiple criteria, limits results, and shapes output, all in one database roundtrip. Using `$cond` and `$isArray` ensures backwards compatibility with posts lacking the `comments` array.

```typescript
async getPopularPosts(limit: number = 10): Promise<any[]> {
  return this.collection.aggregate([
    {
      $addFields: {
        commentCount: {
          $cond: [
            { $isArray: "$comments" },    // Check if comments exist
            { $size: "$comments" },       // Count if array
            0                             // Default to 0
          ]
        }
      }
    },
    { $sort: { views: -1, createdAt: -1 } },  // Sort by views, then date
    { $limit: limit },
    {
      $project: {
        title: 1,
        author: 1,
        views: { $ifNull: ["$views", 0] },    // Default views to 0
        commentCount: 1,
        tags: 1,
        createdAt: 1
      }
    }
  ]).toArray();
}
```

**Pipeline stages:** `$addFields` (compute field) → `$sort` (order) → `$limit` (top N) → `$project` (shape output)

## Author Statistics with $group

**File:** `repositories/post.repository.ts`

Leaderboards require grouping posts by author and calculating aggregates: post count, total views, average views. Building on the `$group` operator from Chapter 6, we group posts by author (instead of tags), applying accumulator operators (`$sum`, `$avg`) to compute statistics. Using `$ifNull` handles posts missing the `views` field (treats as 0), and `$round` formats averages for display.

```typescript
async getAuthorStatistics(): Promise<any[]> {
  return this.collection.aggregate([
    {
      $group: {
        _id: '$author',                                    // Group by author
        authorId: { $first: '$authorId' },                // Take first authorId
        totalPosts: { $sum: 1 },                          // Count documents
        totalViews: { $sum: { $ifNull: ['$views', 0] } }, // Sum views
        avgViews: { $avg: { $ifNull: ['$views', 0] } },   // Average views
        totalComments: {
          $sum: {
            $cond: [
              { $isArray: '$comments' },
              { $size: '$comments' },
              0
            ]
          }
        }
      }
    },
    { $sort: { totalViews: -1 } },
    {
      $project: {
        _id: 0,
        author: '$_id',
        authorId: 1,
        totalPosts: 1,
        totalViews: 1,
        avgViews: { $round: ['$avgViews', 1] },  // Round to 1 decimal
        totalComments: 1
      }
    }
  ]).toArray();
}
```

## Overall Statistics with $group (_id: null)

**File:** `repositories/post.repository.ts`

Site-wide statistics are calculated by aggregating all documents into a single result. Setting `_id: null` in `$group` treats the entire collection as one group. This pattern calculates global totals and averages. We run multiple aggregations in parallel using `Promise.all()` to minimize latency since each pipeline is independent.

```typescript
async getOverallStatistics(): Promise<any> {
  const [totalPosts, viewsResult, commentsResult] = await Promise.all([
    this.collection.countDocuments(),

    this.collection.aggregate([
      {
        $group: {
          _id: null,                                    // Single group
          totalViews: { $sum: { $ifNull: ['$views', 0] } },
          avgViews: { $avg: { $ifNull: ['$views', 0] } }
        }
      }
    ]).toArray(),

    this.collection.aggregate([
      {
        $group: {
          _id: null,
          totalComments: {
            $sum: {
              $cond: [
                { $isArray: '$comments' },
                { $size: '$comments' },
                0
              ]
            }
          }
        }
      }
    ]).toArray()
  ]);

  return {
    totalPosts,
    totalViews: viewsResult[0]?.totalViews || 0,
    avgViews: Math.round((viewsResult[0]?.avgViews || 0) * 10) / 10,
    totalComments: commentsResult[0]?.totalComments || 0
  };
}
```

## Time-Based Analytics with $dateToString

**File:** `repositories/post.repository.ts`

Tracking daily posting activity requires grouping by date. The `$dateToString` operator formats dates to a common string pattern (YYYY-MM-DD), enabling grouping by day, month, or year. Combined with `$match` using `$gte` for date ranges, we can analyze trends over time windows.

```typescript
async getPostsByTimePeriod(days: number = 30): Promise<any[]> {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  return this.collection.aggregate([
    {
      $match: {
        createdAt: { $gte: startDate }    // Posts from last N days
      }
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',           // Format: 2024-01-15
            date: '$createdAt'
          }
        },
        count: { $sum: 1 },               // Posts per day
        totalViews: { $sum: { $ifNull: ['$views', 0] } }
      }
    },
    { $sort: { _id: 1 } },                // Sort by date ascending
    {
      $project: {
        _id: 0,
        date: '$_id',
        count: 1,
        totalViews: 1
      }
    }
  ]).toArray();
}
```

**Date grouping patterns:**

- `'%Y-%m-%d'` - Daily (2024-01-15)
- `'%Y-%m'` - Monthly (2024-01)
- `'%Y'` - Yearly (2024)

## Analytics Dashboard Route

**File:** `server.ts`

Run aggregations in parallel for fast page load:

```typescript
app.get("/analytics", requireAuth, async (req: Request, res: Response) => {
  const [popularPosts, authorStats, overallStats, timeStats] = await Promise.all([
    postModel.getPopularPosts(10),
    postModel.getAuthorStatistics(),
    postModel.getOverallStatistics(),
    postModel.getPostsByTimePeriod(30)
  ]);

  // ...render view
});
```

**DocumentDB Operation:** `Promise.all()` runs multiple aggregations concurrently, minimizing latency.

---

## What We Learned

You have now:

- **Built multi-stage pipelines** - Combined `$addFields`, `$sort`, `$limit`, and `$project` for complex transformations
- **Grouped documents** - Used `$group` with accumulator operators (`$sum`, `$avg`, `$first`) to calculate statistics
- **Handled missing fields** - Applied `$ifNull` and `$cond` for backwards compatibility with evolving schemas
- **Aggregated globally** - Set `_id: null` in `$group` to compute site-wide statistics
- **Grouped by time** - Used `$dateToString` to format dates for daily/monthly/yearly analysis
- **Optimized for performance** - Ran multiple independent aggregations in parallel with `Promise.all()`
- **Computed derived fields** - Used `$size` on arrays and conditional logic for dynamic calculations

**Next chapter:** We'll implement full-text search using `$regex` and aggregation pipelines to search across post titles, content, and tags.
