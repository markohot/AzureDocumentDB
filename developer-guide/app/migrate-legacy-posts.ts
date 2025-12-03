import 'dotenv/config';
import { MongoClient } from 'mongodb';

const DOCUMENTDB_URI = process.env.DOCUMENTDB_URI;

if (!DOCUMENTDB_URI) {
  console.error('❌ Error: DOCUMENTDB_URI is not defined in environment variables');
  console.error('Please create a .env file based on .env.example');
  process.exit(1);
}

/**
 * Migration script to add missing fields to legacy posts
 *
 * This script ensures backwards compatibility when following the incremental
 * guide from chapters 4-9. It adds default values for fields that were
 * introduced in later chapters:
 *
 * - Chapter 4: Basic posts (title, content, author, createdAt)
 * - Chapter 5: Added authorId reference → Set to null if missing
 * - Chapter 6: Added tags array → Set to [] if missing
 * - Chapter 7: Added comments array → Set to [] if missing
 * - Chapter 8: Added views counter → Set to 0 if missing
 */
async function migrateLegacyPosts(): Promise<void> {
  const client = new MongoClient(DOCUMENTDB_URI!);

  try {
    await client.connect();
    console.log('✅ Connected to DocumentDB');

    const db = client.db();
    const postsCollection = db.collection('posts');

    // Count total posts
    const totalPosts = await postsCollection.countDocuments({});
    console.log(`\n📊 Found ${totalPosts} total posts`);

    // Find posts missing each field
    const missingTags = await postsCollection.countDocuments({ tags: { $exists: false } });
    const missingComments = await postsCollection.countDocuments({ comments: { $exists: false } });
    const missingViews = await postsCollection.countDocuments({ views: { $exists: false } });
    const missingAuthorId = await postsCollection.countDocuments({ authorId: { $exists: false } });

    console.log('\n📋 Posts missing fields:');
    console.log(`   - tags: ${missingTags}`);
    console.log(`   - comments: ${missingComments}`);
    console.log(`   - views: ${missingViews}`);
    console.log(`   - authorId: ${missingAuthorId}`);

    if (missingTags === 0 && missingComments === 0 && missingViews === 0 && missingAuthorId === 0) {
      console.log('\n✅ All posts have required fields. No migration needed!');
      return;
    }

    console.log('\n🔄 Starting migration...\n');

    // Add missing tags array
    if (missingTags > 0) {
      const result = await postsCollection.updateMany(
        { tags: { $exists: false } },
        { $set: { tags: [] } }
      );
      console.log(`✅ Added tags: [] to ${result.modifiedCount} posts`);
    }

    // Add missing comments array
    if (missingComments > 0) {
      const result = await postsCollection.updateMany(
        { comments: { $exists: false } },
        { $set: { comments: [] } }
      );
      console.log(`✅ Added comments: [] to ${result.modifiedCount} posts`);
    }

    // Add missing views counter
    if (missingViews > 0) {
      const result = await postsCollection.updateMany(
        { views: { $exists: false } },
        { $set: { views: 0 } }
      );
      console.log(`✅ Added views: 0 to ${result.modifiedCount} posts`);
    }

    // Add missing authorId (set to null for legacy posts)
    if (missingAuthorId > 0) {
      const result = await postsCollection.updateMany(
        { authorId: { $exists: false } },
        { $set: { authorId: null } }
      );
      console.log(`✅ Added authorId: null to ${result.modifiedCount} posts`);
      console.log(`   ⚠️  Note: These posts won't be editable until authorId is set to a valid user ID`);
    }

    console.log('\n✅ Migration completed successfully!');

    // Show sample of migrated post
    const samplePost = await postsCollection.findOne({});
    if (samplePost) {
      console.log('\n📄 Sample post structure:');
      console.log(JSON.stringify({
        _id: samplePost._id,
        title: samplePost.title,
        author: samplePost.author,
        authorId: samplePost.authorId,
        tags: samplePost.tags,
        comments: `Array(${samplePost.comments?.length || 0})`,
        views: samplePost.views,
        createdAt: samplePost.createdAt
      }, null, 2));
    }

  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  } finally {
    await client.close();
    console.log('\n🔌 Disconnected from DocumentDB');
  }
}

// Run migration
migrateLegacyPosts();
