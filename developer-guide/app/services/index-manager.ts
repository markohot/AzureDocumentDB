/**
 * Index Manager for DocumentDB Performance Optimization
 *
 * This module demonstrates:
 * - Creating strategic indexes for common queries
 * - Analyzing index usage and performance
 * - Managing index lifecycle
 */

import { Db } from 'mongodb';

export interface IndexInfo {
  name: string;
  key: Record<string, number | string>;
  unique?: boolean;
  sparse?: boolean;
  background?: boolean;
}

export interface IndexStats {
  name: string;
  usageCount: number;
  size: number;
}

class IndexManager {
  private db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  /**
   * Create recommended indexes for the blog application
   * DocumentDB Operations: createIndex with various options
   */
  async createBlogIndexes(): Promise<void> {
    const postsCollection = this.db.collection('posts');

    console.log('Creating performance indexes...');

    // 1. Index for author queries (most common filter)
    await postsCollection.createIndex(
      { authorId: 1 },
      {
        name: 'authorId_1',
        background: true  // Don't block other operations
      }
    );
    console.log('✓ Created authorId index');

    // 2. Compound index for author + date sorting
    await postsCollection.createIndex(
      { authorId: 1, createdAt: -1 },
      {
        name: 'authorId_1_createdAt_-1',
        background: true
      }
    );
    console.log('✓ Created compound author-date index');

    // 3. Index for tag queries (multikey index)
    await postsCollection.createIndex(
      { tags: 1 },
      {
        name: 'tags_1',
        background: true
      }
    );
    console.log('✓ Created tags index');

    // 4. Index for date sorting (recent posts)
    await postsCollection.createIndex(
      { createdAt: -1 },
      {
        name: 'createdAt_-1',
        background: true
      }
    );
    console.log('✓ Created date sorting index');

    // 5. Index for view sorting (popular posts)
    await postsCollection.createIndex(
      { views: -1 },
      {
        name: 'views_-1',
        background: true
      }
    );
    console.log('✓ Created views sorting index');

    // 6. Text index for search (only one allowed per collection)
    try {
      await postsCollection.createIndex(
        { title: 'text', content: 'text' },
        {
          name: 'text_search',
          weights: {
            title: 10,  // Title matches are 10x more important
            content: 1
          },
          background: true
        }
      );
      console.log('✓ Created text search index');
    } catch (error: any) {
      if (error.code === 85) {
        console.log('✓ Text index already exists');
      } else {
        throw error;
      }
    }

    // 7. Index for the Users collection
    const usersCollection = this.db.collection('users');
    await usersCollection.createIndex(
      { email: 1 },
      {
        name: 'email_unique',
        unique: true,  // Ensure email uniqueness
        background: true
      }
    );
    console.log('✓ Created unique email index');
  }

  /**
   * Get all indexes for a collection
   */
  async getIndexes(collectionName: string): Promise<any[]> {
    const collection = this.db.collection(collectionName);
    return collection.indexes();
  }

  /**
   * Analyze index usage statistics
   * Uses $indexStats aggregation stage
   */
  async getIndexStats(collectionName: string): Promise<any[]> {
    const collection = this.db.collection(collectionName);

    try {
      const stats = await collection.aggregate([
        { $indexStats: {} }
      ]).toArray();

      return stats.map(stat => ({
        name: stat.name,
        operations: stat.accesses.ops,
        since: stat.accesses.since,
        host: stat.host
      }));
    } catch (error) {
      console.error('Index stats not available:', error);
      return [];
    }
  }

  /**
   * Drop an index by name
   */
  async dropIndex(collectionName: string, indexName: string): Promise<void> {
    const collection = this.db.collection(collectionName);
    await collection.dropIndex(indexName);
  }

  /**
   * Drop all user-created indexes (keeps only _id_ index)
   * Useful for performance testing - allows resetting to see the difference
   */
  async dropAllUserIndexes(): Promise<{ dropped: string[], kept: string[] }> {
    const dropped: string[] = [];
    const kept: string[] = [];

    // Drop indexes from posts collection
    const postsIndexes = await this.getIndexes('posts');
    for (const index of postsIndexes) {
      if (index.name !== '_id_') {
        try {
          await this.dropIndex('posts', index.name);
          dropped.push(`posts.${index.name}`);
          console.log(`✓ Dropped index: posts.${index.name}`);
        } catch (error) {
          console.error(`Failed to drop index: posts.${index.name}`, error);
        }
      } else {
        kept.push(`posts.${index.name}`);
      }
    }

    // Drop indexes from users collection (except _id_ and email_unique)
    const usersIndexes = await this.getIndexes('users');
    for (const index of usersIndexes) {
      // Keep _id_ and email unique index
      if (index.name !== '_id_' && index.name !== 'email_unique') {
        try {
          await this.dropIndex('users', index.name);
          dropped.push(`users.${index.name}`);
          console.log(`✓ Dropped index: users.${index.name}`);
        } catch (error) {
          console.error(`Failed to drop index: users.${index.name}`, error);
        }
      } else {
        kept.push(`users.${index.name}`);
      }
    }

    return { dropped, kept };
  }

  /**
   * Get collection statistics including index sizes
   */
  async getCollectionStats(collectionName: string): Promise<any> {
    const stats = await this.db.command({
      collStats: collectionName,
      indexDetails: true
    });

    return {
      collection: collectionName,
      documentCount: stats.count,
      avgDocSize: stats.avgObjSize,
      totalDataSize: stats.size,
      totalIndexSize: stats.totalIndexSize,
      indexSizes: stats.indexSizes
    };
  }

  /**
   * Validate indexes are being used efficiently
   * Returns unused indexes that could be dropped
   */
  async findUnusedIndexes(collectionName: string, days: number = 30): Promise<string[]> {
    const stats = await this.getIndexStats(collectionName);
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    return stats
      .filter(stat => {
        if (stat.name === '_id_') return false; // Never drop _id index
        const lastUsed = new Date(stat.since);
        return stat.operations === 0 || lastUsed < cutoffDate;
      })
      .map(stat => stat.name);
  }
}

export default IndexManager;