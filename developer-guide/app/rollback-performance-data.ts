/**
 * Performance Testing Data Rollback Script
 *
 * Removes ONLY data created by seed-performance-data.ts
 * Run with: npm run rollback:performance
 *
 * This script:
 * - Deletes only posts and users marked with _seeded: true
 * - Preserves any original data you had before seeding
 * - Shows statistics before and after rollback
 *
 * Safety:
 * - Only removes records created by the seed script
 * - Your manually created posts and users are safe
 *
 * Usage:
 * 1. Ensure DocumentDB is running: docker-compose up
 * 2. Run: npm run rollback:performance
 */

import { connectDB } from './db';

async function rollbackData() {
  console.log('🔄 Starting performance data rollback...\n');

  try {
    const db = await connectDB();

    // Show current statistics
    console.log('📊 Current Database Statistics:');
    const totalPostCount = await db.collection('posts').countDocuments();
    const totalUserCount = await db.collection('users').countDocuments();
    const seededPostCount = await db.collection('posts').countDocuments({ _seeded: true });
    const seededUserCount = await db.collection('users').countDocuments({ _seeded: true });

    console.log(`  Total Posts: ${totalPostCount} (${seededPostCount} seeded, ${totalPostCount - seededPostCount} original)`);
    console.log(`  Total Users: ${totalUserCount} (${seededUserCount} seeded, ${totalUserCount - seededUserCount} original)\n`);

    if (seededPostCount === 0 && seededUserCount === 0) {
      console.log('✓ No seeded data found. Nothing to rollback.\n');
      process.exit(0);
    }

    // Delete only seeded data
    console.log('🗑️  Deleting seeded posts and users...');

    const postsResult = await db.collection('posts').deleteMany({ _seeded: true });
    const usersResult = await db.collection('users').deleteMany({ _seeded: true });

    console.log(`✓ Deleted ${postsResult.deletedCount} seeded posts`);
    console.log(`✓ Deleted ${usersResult.deletedCount} seeded users\n`);

    // Show final statistics
    console.log('📊 Final Database Statistics:');
    const finalPostCount = await db.collection('posts').countDocuments();
    const finalUserCount = await db.collection('users').countDocuments();
    console.log(`  Total Posts: ${finalPostCount}`);
    console.log(`  Total Users: ${finalUserCount}\n`);

    console.log('✅ Rollback complete!\n');
    console.log('💡 Your original posts and users have been preserved.');
    console.log('   The database has been restored to its pre-seed state.\n');

    process.exit(0);
  } catch (error) {
    console.error('❌ Error during rollback:', error);
    process.exit(1);
  }
}

// Run the rollback
rollbackData();
