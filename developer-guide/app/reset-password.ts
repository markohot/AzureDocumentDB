import 'dotenv/config';
import { MongoClient } from 'mongodb';
import bcrypt from 'bcryptjs';

const DOCUMENTDB_URI = process.env.DOCUMENTDB_URI;

if (!DOCUMENTDB_URI) {
  console.error('❌ Error: DOCUMENTDB_URI is not defined in environment variables');
  console.error('Please create a .env file based on .env.example');
  process.exit(1);
}

async function resetPassword(): Promise<void> {
  const client = new MongoClient(DOCUMENTDB_URI!);

  try {
    await client.connect();
    console.log('Connected to DocumentDB');

    const db = client.db();
    const usersCollection = db.collection('users');

    // Hash the new password
    const newPassword = 'password';
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Update bob@example.com
    const bobResult = await usersCollection.updateOne(
      { email: 'bob@example.com' },
      { $set: { password_hash: hashedPassword } }
    );

    if (bobResult.matchedCount === 0) {
      console.log('❌ User not found: bob@example.com');
    } else {
      console.log('✅ Password reset successfully for bob@example.com');
      console.log('   New password: password');
    }

    // Update alice@example.com
    const aliceResult = await usersCollection.updateOne(
      { email: 'alice@example.com' },
      { $set: { password_hash: hashedPassword } }
    );

    if (aliceResult.matchedCount === 0) {
      console.log('❌ User not found: alice@example.com');
    } else {
      console.log('✅ Password reset successfully for alice@example.com');
      console.log('   New password: password');
    }

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await client.close();
  }
}

resetPassword();
