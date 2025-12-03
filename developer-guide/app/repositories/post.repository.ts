import { ObjectId, Collection, Db } from 'mongodb';
import { cache } from '../services/cache';
import { Post, Comment, Reply } from '../models/post.model';
import { PostCreateData, PostUpdateData, CommentData, ReplyData } from '../dto/post.dto';
import { PaginatedPosts, SearchOptions, TagSuggestion } from '../viewmodels/post.viewmodel';

export class PostRepository {
  private collection: Collection<Post>;

  constructor(db: Db) {
    this.collection = db.collection<Post>('posts');
  }

  /**
   * Create a new post
   * DocumentDB Operation: insertOne with all fields
   * Chapter 10: Clear cache after creating new post
   */
  async create(postData: PostCreateData): Promise<Post> {
    const post: Omit<Post, '_id'> = {
      title: postData.title,
      content: postData.content,
      author: postData.author,
      authorId: postData.authorId ? new ObjectId(postData.authorId) : undefined,
      tags: postData.tags || [],
      comments: [],
      views: 0,
      createdAt: new Date()
    };
    const result = await this.collection.insertOne(post as Post);

    // Clear cache for posts collection since we have new data
    cache.clearCollection('posts');

    return { ...post, _id: result.insertedId } as Post;
  }

  /**
   * Get all posts with pagination
   * DocumentDB Operation: find with sort, skip, and limit
   * Chapter 10: Added caching for performance
   */
  async findAll(
    page: number = 1,
    limit: number = 10,
    options?: { explain?: boolean }
  ): Promise<PaginatedPosts | any> {
    const cacheKey = cache.generateKey('posts', 'findAll', { page, limit });

    // Skip cache when explaining
    if (!options?.explain) {
      const cached = cache.get<PaginatedPosts>(cacheKey);
      if (cached) {
        console.log('Cache hit: returning cached posts for page', page);
        return cached;
      }
    }

    // Cache miss, query database
    const skip = (page - 1) * limit;

    const query = this.collection
      .find({})
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    // Return explain result if requested
    if (options?.explain) {
      return query.explain('executionStats');
    }

    const posts = await query.toArray();

    const total = await this.collection.countDocuments({});

    const result = {
      posts,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1
      }
    };

    // Store in cache
    cache.set(cacheKey, result);

    return result;
  }

  /**
   * Get posts filtered by a single tag with pagination
   * DocumentDB Operation: find with array filter using $in operator
   */
  async findByTag(
    tag: string,
    page: number = 1,
    limit: number = 10,
    options?: { explain?: boolean }
  ): Promise<PaginatedPosts | any> {
    const skip = (page - 1) * limit;

    // $in operator: matches documents where the array field contains the specified value
    const filter = { tags: { $in: [tag] } };

    const query = this.collection
      .find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    // Return explain result if requested
    if (options?.explain) {
      return query.explain('executionStats');
    }

    const posts = await query.toArray();

    const total = await this.collection.countDocuments(filter);

    return {
      posts,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1
      }
    };
  }

  /**
   * Get a single post by ID
   * DocumentDB Operation: findOne with _id filter
   */
  async findById(id: string): Promise<Post | null> {
    if (!ObjectId.isValid(id)) {
      return null;
    }
    return this.collection.findOne({ _id: new ObjectId(id) });
  }

  /**
   * Get posts by author ID
   * DocumentDB Operation: Query by ObjectId reference field
   */
  async findByAuthorId(
    authorId: string,
    options?: { limit?: number; explain?: boolean }
  ): Promise<Post[] | any> {
    if (!ObjectId.isValid(authorId)) {
      return [];
    }

    const query = this.collection
      .find({ authorId: new ObjectId(authorId) })
      .sort({ createdAt: -1 });

    if (options?.limit) {
      query.limit(options.limit);
    }

    // Return explain result if requested
    if (options?.explain) {
      return query.explain('executionStats');
    }

    return query.toArray();
  }

  /**
   * Get posts by author name
   * DocumentDB Operation: Query by string field
   */
  async findByAuthorName(authorName: string): Promise<Post[]> {
    return this.collection
      .find({ author: authorName })
      .sort({ createdAt: -1 })
      .toArray();
  }

  /**
   * Get trending posts sorted by views
   * DocumentDB Operation: Sort by views field
   */
  async findTrending(
    limit: number = 10,
    options?: { explain?: boolean }
  ): Promise<Post[] | any> {
    const query = this.collection
      .find({})
      .sort({ views: -1 })
      .limit(limit);

    // Return explain result if requested
    if (options?.explain) {
      return query.explain('executionStats');
    }

    return query.toArray();
  }

  /**
   * Get all posts sorted by date (for analytics/export)
   * DocumentDB Operation: Sort all documents
   */
  async findAllForAnalytics(options?: { explain?: boolean }): Promise<Post[] | any> {
    const query = this.collection
      .find({})
      .sort({ createdAt: -1 });

    // Return explain result if requested
    if (options?.explain) {
      return query.explain('executionStats');
    }

    return query.toArray();
  }

  /**
   * Simple text search using $text operator
   * DocumentDB Operation: Text search with text index
   */
  async textSearch(
    searchText: string,
    limit: number = 20,
    options?: { explain?: boolean }
  ): Promise<Post[] | any> {
    const query = this.collection
      .find({ $text: { $search: searchText } })
      .limit(limit);

    // Return explain result if requested
    if (options?.explain) {
      return query.explain('executionStats');
    }

    return query.toArray();
  }

  /**
   * Update a post
   * DocumentDB Operation: findOneAndUpdate with $set operator
   * Chapter 10: Clear cache after updating post
   */
  async update(id: string, postData: PostUpdateData): Promise<Post | null> {
    if (!ObjectId.isValid(id)) {
      return null;
    }
    const result = await this.collection.findOneAndUpdate(
      { _id: new ObjectId(id) },
      {
        $set: {
          title: postData.title,
          content: postData.content,
          author: postData.author,
          authorId: postData.authorId ? new ObjectId(postData.authorId) : undefined,
          tags: postData.tags || [],
          updatedAt: new Date()
        }
      },
      { returnDocument: 'after' }
    );

    // Clear cache since post data has changed
    cache.clearCollection('posts');

    return result || null;
  }

  /**
   * Delete a post
   * DocumentDB Operation: deleteOne
   * Chapter 10: Clear cache after deleting post
   */
  async delete(id: string): Promise<boolean> {
    if (!ObjectId.isValid(id)) {
      return false;
    }
    const result = await this.collection.deleteOne({ _id: new ObjectId(id) });

    // Clear cache since a post has been removed
    if (result.deletedCount === 1) {
      cache.clearCollection('posts');
    }

    return result.deletedCount === 1;
  }

  /**
   * Increment view counter
   * DocumentDB Operation: $inc atomic update
   */
  async incrementViews(id: string): Promise<Post | null> {
    if (!ObjectId.isValid(id)) {
      return null;
    }
    const result = await this.collection.findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $inc: { views: 1 } },
      { returnDocument: 'after' }
    );
    return result || null;
  }

  /**
   * Add a comment to a post
   * DocumentDB Operation: $push to add to comments array
   */
  async addComment(postId: string, commentData: CommentData): Promise<Post | null> {
    if (!ObjectId.isValid(postId)) {
      return null;
    }

    const comment: Comment = {
      _id: new ObjectId(),
      author: commentData.author,
      authorId: commentData.authorId ? new ObjectId(commentData.authorId) : undefined,
      text: commentData.text,
      replies: [],
      createdAt: new Date()
    };

    const result = await this.collection.findOneAndUpdate(
      { _id: new ObjectId(postId) },
      { $push: { comments: comment } },
      { returnDocument: 'after' }
    );

    return result || null;
  }

  /**
   * Delete a comment from a post
   * DocumentDB Operation: $pull to remove from comments array
   */
  async deleteComment(postId: string, commentId: string): Promise<Post | null> {
    if (!ObjectId.isValid(postId) || !ObjectId.isValid(commentId)) {
      return null;
    }

    const result = await this.collection.findOneAndUpdate(
      { _id: new ObjectId(postId) },
      { $pull: { comments: { _id: new ObjectId(commentId) } as any } },
      { returnDocument: 'after' }
    );

    return result || null;
  }

  /**
   * Add a reply to a comment
   * DocumentDB Operation: Positional operator $ to update specific array element
   */
  async addReply(postId: string, commentId: string, replyData: ReplyData): Promise<Post | null> {
    if (!ObjectId.isValid(postId) || !ObjectId.isValid(commentId)) {
      return null;
    }

    const reply: Reply = {
      _id: new ObjectId(),
      author: replyData.author,
      authorId: replyData.authorId ? new ObjectId(replyData.authorId) : undefined,
      text: replyData.text,
      createdAt: new Date()
    };

    const result = await this.collection.findOneAndUpdate(
      { _id: new ObjectId(postId), 'comments._id': new ObjectId(commentId) },
      { $push: { 'comments.$.replies': reply } as any },
      { returnDocument: 'after' }
    );

    return result || null;
  }

  /**
   * Search posts with filters and pagination
   * DocumentDB Operation: Aggregation pipeline with $regex, $match, $sort
   */
  async search(options: SearchOptions = {}): Promise<PaginatedPosts> {
    const {
      query = '',
      author = '',
      tag = '',
      startDate = null,
      endDate = null,
      page = 1,
      limit = 10,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = options;

    const matchConditions: any[] = [];

    // Text search with $regex
    if (query && query.trim()) {
      matchConditions.push({
        $or: [
          { title: { $regex: query.trim(), $options: 'i' } },
          { content: { $regex: query.trim(), $options: 'i' } }
        ]
      });
    }

    // Author filter
    if (author && author.trim()) {
      matchConditions.push({
        author: { $regex: author.trim(), $options: 'i' }
      });
    }

    // Tag filter using $regex for partial matching
    // This allows searching for "doc" to match tags like "documentdb", "docker", etc.
    if (tag && tag.trim()) {
      matchConditions.push({
        tags: { $regex: tag.trim(), $options: 'i' }
      });
    }

    // Date range filter
    if (startDate || endDate) {
      const dateFilter: any = {};
      if (startDate) dateFilter.$gte = new Date(startDate);
      if (endDate) dateFilter.$lte = new Date(endDate);
      matchConditions.push({ createdAt: dateFilter });
    }

    // Build aggregation pipeline
    const pipeline: any[] = [];
    if (matchConditions.length > 0) {
      pipeline.push({
        $match: matchConditions.length === 1
          ? matchConditions[0]
          : { $and: matchConditions }
      });
    }

    // Add comment count field (with backwards compatibility for posts without comments array)
    pipeline.push({
      $addFields: {
        commentCount: {
          $cond: [
            { $isArray: '$comments' },
            { $size: '$comments' },
            0
          ]
        }
      }
    });

    // Count total before pagination
    const countPipeline = [...pipeline, { $count: 'total' }];
    const countResult = await this.collection.aggregate(countPipeline).toArray();
    const total = countResult.length > 0 ? (countResult[0] as any).total : 0;

    // Add sorting and pagination
    const sortField = sortBy === 'views' ? 'views' : sortBy === 'title' ? 'title' : 'createdAt';
    pipeline.push({ $sort: { [sortField]: sortOrder === 'asc' ? 1 : -1 } });
    pipeline.push({ $skip: (page - 1) * limit });
    pipeline.push({ $limit: limit });

    const results = await this.collection.aggregate(pipeline).toArray();

    return {
      posts: results as Post[],
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1
      }
    };
  }

  /**
   * Get popular posts by views
   * DocumentDB Operation: Aggregation with sort by views
   */
  async getPopular(limit: number = 5): Promise<Post[]> {
    return this.collection
      .find({})
      .sort({ views: -1 })
      .limit(limit)
      .toArray();
  }

  /**
   * Get tag suggestions for autocomplete
   * DocumentDB Operations:
   * - $unwind: Deconstructs the tags array into individual documents
   * - $match: Filters tags by prefix (if provided)
   * - $group: Groups by tag to get unique values and counts
   * - $addToSet: Ensures unique tag collection
   * - $sum: Counts occurrences of each tag
   * - $sort: Orders by popularity (count) and alphabetically
   * - $limit: Restricts number of suggestions
   */
  async getTagSuggestions(prefix: string = '', limit: number = 10): Promise<TagSuggestion[]> {
    const pipeline: any[] = [
      // Stage 0: Filter out posts without tags array (backwards compatibility)
      { $match: { tags: { $exists: true, $ne: [] } } },

      // Stage 1: Unwind the tags array
      // This creates a separate document for each tag in each post
      // Example: { tags: ['a', 'b'] } becomes two docs: { tags: 'a' }, { tags: 'b' }
      { $unwind: '$tags' }
    ];

    // Stage 2: Filter by prefix (optional)
    // Only include tags that start with the user's input
    if (prefix && prefix.trim()) {
      pipeline.push({
        $match: {
          tags: { $regex: `^${prefix.trim()}`, $options: 'i' }
        }
      });
    }

    // Stage 3: Group by tag to get unique values with counts
    // $sum: 1 increments count for each occurrence
    pipeline.push({
      $group: {
        _id: '$tags',
        count: { $sum: 1 }
      }
    });

    // Stage 4: Sort by count (most popular first), then alphabetically
    pipeline.push({ $sort: { count: -1, _id: 1 } });

    // Stage 5: Limit results
    pipeline.push({ $limit: limit });

    // Stage 6: Project to clean format
    pipeline.push({
      $project: {
        _id: 0,
        tag: '$_id',
        count: 1
      }
    });

    return this.collection.aggregate(pipeline).toArray() as Promise<TagSuggestion[]>;
  }

  /**
   * Get search query suggestions for autocomplete
   * DocumentDB Operation: Text search with $regex on title field
   */
  async getSearchSuggestions(query: string, limit: number = 10): Promise<{ title: string; _id: string }[]> {
    const results = await this.collection
      .find(
        { title: { $regex: query, $options: 'i' } },
        { projection: { title: 1, _id: 1 } }
      )
      .sort({ views: -1 })
      .limit(limit)
      .toArray();

    return results.map(post => ({
      title: post.title,
      _id: post._id.toString()
    }));
  }

  /**
   * Get popular posts by view count using aggregation
   * DocumentDB Operations: Aggregation pipeline with $addFields, $sort, $limit, $project
   *
   * This demonstrates:
   * - $addFields: Adding computed fields (comment count)
   * - $cond + $isArray + $size: Safe array size calculation
   * - $sort: Sorting by multiple fields
   * - $limit: Limiting results
   * - $project: Selecting and shaping output fields
   */
  async getPopularPosts(limit: number = 10): Promise<any[]> {
    const pipeline = [
      // Stage 1: Add computed field for comment count
      {
        $addFields: {
          commentCount: {
            $cond: [
              { $isArray: '$comments' },
              { $size: '$comments' },
              0
            ]
          }
        }
      },
      // Stage 2: Sort by views (descending), then by date
      {
        $sort: {
          views: -1,
          createdAt: -1
        }
      },
      // Stage 3: Limit results
      {
        $limit: limit
      },
      // Stage 4: Project only needed fields
      {
        $project: {
          _id: 1,
          title: 1,
          author: 1,
          authorId: 1,
          views: { $ifNull: ['$views', 0] },
          commentCount: 1,
          tags: 1,
          createdAt: 1
        }
      }
    ];

    return this.collection.aggregate(pipeline).toArray();
  }

  /**
   * Get author statistics using aggregation
   * DocumentDB Operations: $group, $sum, $avg, $sort
   */
  async getAuthorStatistics(): Promise<any[]> {
    const pipeline = [
      // Group by author
      {
        $group: {
          _id: '$author',
          authorId: { $first: '$authorId' },
          totalPosts: { $sum: 1 },
          totalViews: { $sum: { $ifNull: ['$views', 0] } },
          avgViews: { $avg: { $ifNull: ['$views', 0] } },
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
      // Sort by total views (most popular authors first)
      { $sort: { totalViews: -1 } },
      // Clean up the output
      {
        $project: {
          _id: 0,
          author: '$_id',
          authorId: 1,
          totalPosts: 1,
          totalViews: 1,
          avgViews: { $round: ['$avgViews', 1] },
          totalComments: 1
        }
      }
    ];

    return this.collection.aggregate(pipeline).toArray();
  }

  /**
   * Get overall statistics
   * DocumentDB Operations: count, $sum aggregation
   */
  async getOverallStatistics(): Promise<any> {
    const totalPosts = await this.collection.countDocuments();

    const viewsResult = await this.collection.aggregate([
      {
        $group: {
          _id: null,
          totalViews: { $sum: { $ifNull: ['$views', 0] } },
          avgViews: { $avg: { $ifNull: ['$views', 0] } }
        }
      }
    ]).toArray();

    const commentsResult = await this.collection.aggregate([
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
    ]).toArray();

    return {
      totalPosts,
      totalViews: viewsResult[0]?.totalViews || 0,
      avgViews: Math.round((viewsResult[0]?.avgViews || 0) * 10) / 10,
      totalComments: commentsResult[0]?.totalComments || 0
    };
  }

  /**
   * Get posts by time period
   * DocumentDB Operations: $match with date ranges, $group by date
   */
  async getPostsByTimePeriod(days: number = 30): Promise<any[]> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const pipeline = [
      // Filter posts from last N days
      {
        $match: {
          createdAt: { $gte: startDate }
        }
      },
      // Group by date (YYYY-MM-DD format)
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$createdAt'
            }
          },
          count: { $sum: 1 }
        }
      },
      // Sort by date
      { $sort: { _id: 1 } },
      // Clean up output
      {
        $project: {
          _id: 0,
          date: '$_id',
          count: 1
        }
      }
    ];

    return this.collection.aggregate(pipeline).toArray();
  }
}
