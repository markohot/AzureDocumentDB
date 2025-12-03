/**
 * Performance Testing Data Seed Script
 *
 * Generates a large dataset to demonstrate the impact of indexing
 * Run with: npm run seed:performance
 *
 * This script creates:
 * - 1000 posts with realistic content
 * - 10 authors with different posting patterns
 * - 25 different tags (2-5 tags per post)
 * - Comments and replies (0-8 comments per post, 0-3 replies per comment)
 * - Random view counts (0-5000 views)
 * - Posts distributed over the last 365 days
 *
 * Purpose:
 * With only 10-20 posts, query performance is instant regardless of indexing.
 * With 1000+ posts, you'll see dramatic differences:
 * - Unindexed queries: 500ms - 2 seconds (COLLECTION SCAN)
 * - Indexed queries: 5-20ms (INDEX SCAN)
 * - 50-100x performance improvement!
 *
 * Usage:
 * 1. Ensure DocumentDB is running: docker-compose up
 * 2. Run: npm run seed:performance
 * 3. Visit /performance to analyze query performance
 * 4. Click "Create Recommended Indexes" and compare results
 */

import { connectDB } from './db';
import { ObjectId } from 'mongodb';

// Sample data for generating realistic posts
const sampleTitles = [
  'Getting Started with DocumentDB',
  'Understanding NoSQL Databases',
  'MongoDB vs DocumentDB: A Comparison',
  'Building Scalable Applications',
  'Database Performance Optimization',
  'Introduction to Aggregation Pipelines',
  'Working with Embedded Documents',
  'Array Operations in DocumentDB',
  'Text Search Implementation Guide',
  'Indexing Strategies for Production',
  'Deploying DocumentDB on Kubernetes',
  'Azure DocumentDB Migration Guide',
  'Real-time Analytics with DocumentDB',
  'Building a Blog Platform',
  'E-commerce with Document Databases',
  'User Authentication Best Practices',
  'RESTful API Design Patterns',
  'GraphQL with DocumentDB',
  'Microservices Architecture',
  'Cloud-Native Development',
  'DevOps and CI/CD Pipelines',
  'Testing Strategies for APIs',
  'Security Best Practices',
  'Monitoring and Observability',
  'Performance Tuning Tips'
];

const sampleTags = [
  'documentdb',
  'mongodb',
  'nosql',
  'database',
  'javascript',
  'typescript',
  'nodejs',
  'express',
  'api',
  'tutorial',
  'performance',
  'optimization',
  'indexing',
  'aggregation',
  'search',
  'kubernetes',
  'docker',
  'azure',
  'cloud',
  'microservices',
  'devops',
  'testing',
  'security',
  'authentication',
  'best-practices'
];

const sampleAuthors = [
  { name: 'Alice Johnson', email: 'alice@example.com' },
  { name: 'Bob Smith', email: 'bob@example.com' },
  { name: 'Carol Williams', email: 'carol@example.com' },
  { name: 'David Brown', email: 'david@example.com' },
  { name: 'Eve Davis', email: 'eve@example.com' },
  { name: 'Frank Miller', email: 'frank@example.com' },
  { name: 'Grace Wilson', email: 'grace@example.com' },
  { name: 'Henry Moore', email: 'henry@example.com' },
  { name: 'Iris Taylor', email: 'iris@example.com' },
  { name: 'Jack Anderson', email: 'jack@example.com' }
];

const sampleCommentTexts = [
  'Great article! Very informative.',
  'Thanks for sharing this.',
  'This helped me solve my problem.',
  'Could you elaborate on this point?',
  'Excellent explanation!',
  'I have a question about this approach.',
  'This is exactly what I was looking for.',
  'Very well written.',
  'Interesting perspective.',
  'Thanks for the detailed guide.'
];

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomElement<T>(array: T[]): T {
  return array[randomInt(0, array.length - 1)];
}

function randomElements<T>(array: T[], count: number): T[] {
  const shuffled = [...array].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, Math.min(count, array.length));
}

function generateContent(title: string): string {
  // Simplified for faster generation - just 2 paragraphs
  return `In this article, we'll explore ${title.toLowerCase()}. This is an important topic that many developers encounter when building modern applications.\n\nUnderstanding the fundamentals is crucial for success. Let's break down the key concepts and see how they apply in real-world scenarios.`;
}

function generateComments(authorIds: ObjectId[]): any[] {
  // Reduce comment density for 100K posts - average 2 comments per post
  const commentCount = randomInt(0, 4);
  const comments = [];

  for (let i = 0; i < commentCount; i++) {
    const author = randomElement(sampleAuthors);
    const authorId = randomElement(authorIds);

    // Reduce reply density - 0-1 replies per comment
    const replyCount = randomInt(0, 1);
    const replies = [];

    for (let j = 0; j < replyCount; j++) {
      const replyAuthor = randomElement(sampleAuthors);
      const replyAuthorId = randomElement(authorIds);
      replies.push({
        _id: new ObjectId(),
        author: replyAuthor.name,
        authorId: replyAuthorId,
        text: randomElement(sampleCommentTexts),
        createdAt: new Date(Date.now() - randomInt(0, 30) * 24 * 60 * 60 * 1000)
      });
    }

    comments.push({
      _id: new ObjectId(),
      author: author.name,
      authorId: authorId,
      text: randomElement(sampleCommentTexts),
      replies: replies,
      createdAt: new Date(Date.now() - randomInt(0, 60) * 24 * 60 * 60 * 1000)
    });
  }

  return comments;
}

async function seedData() {
  console.log('🌱 Starting performance data seed...\n');

  try {
    const db = await connectDB();

    // Clear existing data
    console.log('📦 Clearing existing data...');
    await db.collection('posts').deleteMany({});
    await db.collection('users').deleteMany({});
    console.log('✓ Existing data cleared\n');

    // Create users
    console.log('👥 Creating users...');
    const userIds: ObjectId[] = [];
    const usersToInsert = sampleAuthors.map(author => ({
      email: author.email,
      password_hash: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890', // Dummy hash
      name: author.name,
      role: 'author',
      createdAt: new Date(),
      _seeded: true // Marker for rollback
    }));

    const userResult = await db.collection('users').insertMany(usersToInsert);
    userIds.push(...Object.values(userResult.insertedIds));
    console.log(`✓ Created ${userIds.length} users\n`);

    // Generate posts
    console.log('📝 Generating posts...');
    const postsToInsert = [];
    const totalPosts = 100000;

    for (let i = 0; i < totalPosts; i++) {
      const title = randomElement(sampleTitles);
      const author = randomElement(sampleAuthors);
      const authorId = randomElement(userIds);
      const tagCount = randomInt(2, 5);
      const tags = randomElements(sampleTags, tagCount);
      const views = randomInt(0, 5000);
      const daysAgo = randomInt(0, 365);

      postsToInsert.push({
        title: `${title} (Part ${i + 1})`,
        content: generateContent(title),
        author: author.name,
        authorId: authorId,
        tags: tags,
        comments: generateComments(userIds),
        views: views,
        createdAt: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000),
        _seeded: true // Marker for rollback
      });

      // Show progress more frequently
      if ((i + 1) % 1000 === 0) {
        const percent = ((i + 1) / totalPosts * 100).toFixed(1);
        console.log(`  Progress: ${i + 1}/${totalPosts} posts generated (${percent}%)`);
      }
    }

    console.log('\n💾 Inserting posts into database...');

    // Insert in batches of 1000 to avoid memory issues
    const batchSize = 1000;
    let insertedCount = 0;

    for (let i = 0; i < postsToInsert.length; i += batchSize) {
      const batch = postsToInsert.slice(i, i + batchSize);
      await db.collection('posts').insertMany(batch);
      insertedCount += batch.length;

      if (insertedCount % 5000 === 0) {
        console.log(`  Inserted ${insertedCount}/${totalPosts} posts...`);
      }
    }

    console.log(`✓ Created ${totalPosts} posts\n`);

    // Show statistics
    console.log('📊 Database Statistics:');
    const postCount = await db.collection('posts').countDocuments();
    const userCount = await db.collection('users').countDocuments();
    const tagDistribution = await db.collection('posts').aggregate([
      { $unwind: '$tags' },
      { $group: { _id: '$tags', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 5 }
    ]).toArray();

    console.log(`  Total Posts: ${postCount}`);
    console.log(`  Total Users: ${userCount}`);
    console.log(`  Top 5 Tags:`);
    tagDistribution.forEach(tag => {
      console.log(`    - ${tag._id}: ${tag.count} posts`);
    });

    console.log('\n⚡ Performance Test Scenarios:');
    console.log('  1. Search by author (no index):');
    console.log('     > Visit /posts?author=Alice or filter in UI');
    console.log('  2. Search by tag (no index):');
    console.log('     > Click any tag in posts');
    console.log('  3. Sort by views (no index):');
    console.log('     > Visit /analytics to see popular posts');
    console.log('  4. After creating indexes:');
    console.log('     > Visit /performance and click "Create Recommended Indexes"');
    console.log('     > Repeat above queries and compare performance\n');

    console.log('✅ Seed complete! Ready for performance testing.\n');
    console.log('💡 Tip: Check the Performance dashboard at /performance');
    console.log('   to analyze query performance before and after indexing.\n');

    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding data:', error);
    process.exit(1);
  }
}

// Run the seed
seedData();