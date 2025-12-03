/**
 * Query Analyzer for DocumentDB Performance
 *
 * Analyzes query performance using explain plans
 * and provides optimization recommendations
 */

import { Db } from 'mongodb';
import { PostRepository } from '../repositories/post.repository';

export interface ExplainResult {
  executionTimeMs: number;
  totalDocsExamined: number;
  totalDocsReturned: number;
  indexUsed: string | null;
  isCollectionScan: boolean;
  recommendation?: string;
  description?: string;
  operation?: string;
}

class QueryAnalyzer {
  private db: Db;
  private postRepository: PostRepository;

  constructor(db: Db, postRepository: PostRepository) {
    this.db = db;
    this.postRepository = postRepository;
  }

  /**
   * Analyze a query's performance using explain()
   * Runs the query multiple times and returns average execution time
   */
  async analyzeQuery(
    collectionName: string,
    filter: any,
    options?: {
      projection?: any;
      sort?: any;
      limit?: number;
      iterations?: number;
    }
  ): Promise<ExplainResult> {
    const collection = this.db.collection(collectionName);
    const iterations = options?.iterations || 10;

    let totalExecutionTime = 0;
    let lastExplainResult: any;

    // Run query multiple times to get average execution time
    for (let i = 0; i < iterations; i++) {
      // Build the query
      let query = collection.find(filter);
      if (options?.projection) query = query.project(options.projection);
      if (options?.sort) query = query.sort(options.sort);
      if (options?.limit) query = query.limit(options.limit);

      // Get explain plan
      const explainResult: any = await query.explain('executionStats');
      totalExecutionTime += explainResult.executionStats.executionTimeMillis;
      lastExplainResult = explainResult;
    }

    // Use the last explain result for analysis, but with averaged execution time
    const explainResult = lastExplainResult;
    const avgExecutionTime = totalExecutionTime / iterations;

    // Parse the explain result
    const stats = explainResult.executionStats;
    const winningPlan = explainResult.queryPlanner.winningPlan;

    // Determine if it's using an index
    let indexUsed = null;
    let isCollectionScan = false;

    // Helper function to recursively find index name in plan
    const findIndexName = (plan: any): string | null => {
      if (!plan) return null;
      if (plan.indexName) return plan.indexName;
      if (plan.inputStage) return findIndexName(plan.inputStage);
      if (plan.inputStages) {
        for (const stage of plan.inputStages) {
          const name = findIndexName(stage);
          if (name) return name;
        }
      }
      return null;
    };

    if (winningPlan.stage === 'COLLSCAN') {
      isCollectionScan = true;
    } else {
      indexUsed = findIndexName(winningPlan);
    }

    // Generate recommendations
    let recommendation;
    if (isCollectionScan && stats.totalDocsExamined > 100) {
      const filterFields = Object.keys(filter);
      const sortFields = options?.sort ? Object.keys(options.sort) : [];

      if (filterFields.length > 0) {
        recommendation = `Collection scan detected! Add an index on: ${filterFields.join(', ')}`;
      } else if (sortFields.length > 0) {
        recommendation = `Collection scan detected! Add an index on sort field(s): ${sortFields.join(', ')}`;
      } else {
        recommendation = 'Collection scan detected! This query scans all documents which is slow for large collections.';
      }
    } else if (stats.totalDocsExamined > stats.nReturned * 10 && !indexUsed) {
      recommendation = 'Query examined many more documents than returned. Consider a more selective index.';
    }
    // Don't recommend adding indexes if one is already being used

    return {
      executionTimeMs: avgExecutionTime,
      totalDocsExamined: stats.totalDocsExamined,
      totalDocsReturned: stats.nReturned,
      indexUsed,
      isCollectionScan,
      recommendation
    };
  }

  /**
   * Helper to parse and average explain results from repository method
   */
  private async analyzeRepositoryMethod(
    method: () => Promise<any>,
    iterations: number = 10
  ): Promise<ExplainResult> {
    let totalExecutionTime = 0;
    let lastExplainResult: any;

    // Run query multiple times to get average execution time
    for (let i = 0; i < iterations; i++) {
      const explainResult = await method();
      totalExecutionTime += explainResult.executionStats.executionTimeMillis;
      lastExplainResult = explainResult;
    }

    const avgExecutionTime = totalExecutionTime / iterations;
    return this.parseExplainResult(lastExplainResult, avgExecutionTime);
  }

  /**
   * Parse explain result into ExplainResult format
   */
  private parseExplainResult(explainResult: any, avgExecutionTime: number): ExplainResult {
    const stats = explainResult.executionStats;
    const winningPlan = explainResult.queryPlanner.winningPlan;

    // Determine if it's using an index
    let indexUsed = null;
    let isCollectionScan = false;

    // Helper function to recursively find index name in plan
    const findIndexName = (plan: any): string | null => {
      if (!plan) return null;
      if (plan.indexName) return plan.indexName;
      if (plan.inputStage) return findIndexName(plan.inputStage);
      if (plan.inputStages) {
        for (const stage of plan.inputStages) {
          const name = findIndexName(stage);
          if (name) return name;
        }
      }
      return null;
    };

    if (winningPlan.stage === 'COLLSCAN') {
      isCollectionScan = true;
    } else {
      indexUsed = findIndexName(winningPlan);
    }

    // Generate recommendations
    let recommendation;
    if (isCollectionScan && stats.totalDocsExamined > 100) {
      recommendation = 'Collection scan detected! Consider adding an appropriate index.';
    } else if (stats.totalDocsExamined > stats.nReturned * 10 && !indexUsed) {
      recommendation = 'Query examined many more documents than returned. Consider a more selective index.';
    }

    return {
      executionTimeMs: avgExecutionTime,
      totalDocsExamined: stats.totalDocsExamined,
      totalDocsReturned: stats.nReturned,
      indexUsed,
      isCollectionScan,
      recommendation
    };
  }

  /**
   * Analyze common queries in the blog application
   * Uses actual repository methods to ensure we're testing production code
   */
  async analyzeCommonQueries(): Promise<Record<string, ExplainResult>> {
    const results: Record<string, ExplainResult> = {};

    // Get a real author ID from the database to test with
    const postsCollection = this.db.collection('posts');
    const samplePost = await postsCollection.findOne({ authorId: { $exists: true, $ne: null } });
    const sampleAuthorId = samplePost?.authorId?.toString();

    // 1. Home page - Recent posts
    // Uses actual PostRepository.findAll() method
    const recentPostsResult = await this.analyzeRepositoryMethod(
      () => this.postRepository.findAll(1, 10, { explain: true })
    );
    recentPostsResult.description = 'Homepage displays the 10 most recent blog posts';
    recentPostsResult.operation = 'Home Page / Recent Posts';
    results['Home: Recent Posts'] = recentPostsResult;

    // 2. Author profile page - Posts by author
    if (sampleAuthorId) {
      const authorPostsResult = await this.analyzeRepositoryMethod(
        () => this.postRepository.findByAuthorId(sampleAuthorId, { limit: 10, explain: true })
      );
      authorPostsResult.description = 'Author profile shows all posts written by a specific author, sorted by date';
      authorPostsResult.operation = 'Author Profile Page';
      results['Author Profile'] = authorPostsResult;
    }

    // 3. Tag browsing - Posts by tag
    const tagBrowseResult = await this.analyzeRepositoryMethod(
      () => this.postRepository.findByTag('javascript', 1, 20, { explain: true })
    );
    tagBrowseResult.description = 'Tag page displays all posts tagged with a specific topic (e.g., "javascript")';
    tagBrowseResult.operation = 'Tag Browse Page';
    results['Tag Browse'] = tagBrowseResult;

    // 4. Popular/Trending section - Top viewed posts
    const trendingResult = await this.analyzeRepositoryMethod(
      () => this.postRepository.findTrending(10, { explain: true })
    );
    trendingResult.description = 'Sidebar shows the 10 most popular posts based on view count';
    trendingResult.operation = 'Trending Posts Widget';
    results['Trending Posts'] = trendingResult;

    // 5. Search functionality - Text search
    try {
      const searchResult = await this.analyzeRepositoryMethod(
        () => this.postRepository.textSearch('documentdb database', 20, { explain: true })
      );
      searchResult.description = 'Search bar allows users to find posts by keywords in title and content';
      searchResult.operation = 'Search Functionality';
      results['Search'] = searchResult;
    } catch (error) {
      console.log('Text search not available - index may not exist');
    }

    // 6. Author dashboard - Count total posts
    if (sampleAuthorId) {
      const authorStatsResult = await this.analyzeRepositoryMethod(
        () => this.postRepository.findByAuthorId(sampleAuthorId, { explain: true })
      );
      authorStatsResult.description = 'Author dashboard shows total number of posts and analytics';
      authorStatsResult.operation = 'Author Dashboard / Stats';
      results['Author Stats'] = authorStatsResult;
    }

    // 7. Analytics - All posts sorted by date (for reporting)
    const analyticsResult = await this.analyzeRepositoryMethod(
      () => this.postRepository.findAllForAnalytics({ explain: true })
    );
    analyticsResult.description = 'Analytics page processes all posts chronologically for reporting and graphs';
    analyticsResult.operation = 'Analytics Dashboard';
    results['Analytics Export'] = analyticsResult;

    // 8. Tag cloud - All posts by specific tag (for counting)
    const tagCloudResult = await this.analyzeRepositoryMethod(
      () => this.postRepository.findByTag('documentdb', 1, 1000000, { explain: true })
    );
    tagCloudResult.description = 'Tag cloud calculates post count for each tag to determine tag sizes';
    tagCloudResult.operation = 'Tag Cloud Generation';
    results['Tag Statistics'] = tagCloudResult;

    return results;
  }

  /**
   * Get slow queries from the database logs
   * (Requires proper logging configuration)
   */
  async getSlowQueries(thresholdMs: number = 100): Promise<any[]> {
    try {
      // This would typically query the system.profile collection
      // if profiling is enabled
      await this.db.command({
        profile: 1,
        slowms: thresholdMs
      });

      // Get slow queries from profile collection
      const profileCollection = this.db.collection('system.profile');
      return profileCollection
        .find({ millis: { $gt: thresholdMs } })
        .sort({ ts: -1 })
        .limit(10)
        .toArray();
    } catch (error) {
      console.log('Profiling not available or not enabled');
      return [];
    }
  }

  /**
   * Suggest index based on query pattern
   */
  suggestIndex(filter: any, sort?: any): string {
    const indexFields: Record<string, number> = {};

    // Add filter fields
    for (const field of Object.keys(filter)) {
      if (field !== '$text' && field !== '$or' && field !== '$and') {
        indexFields[field] = 1;
      }
    }

    // Add sort fields
    if (sort) {
      for (const [field, direction] of Object.entries(sort)) {
        indexFields[field] = direction as number;
      }
    }

    if (Object.keys(indexFields).length === 0) {
      return 'No index needed for this query';
    }

    const indexStr = Object.entries(indexFields)
      .map(([field, dir]) => `${field}: ${dir}`)
      .join(', ');

    return `{ ${indexStr} }`;
  }
}

export default QueryAnalyzer;
