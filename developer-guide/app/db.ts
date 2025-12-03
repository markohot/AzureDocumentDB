import 'dotenv/config';
import { MongoClient, Db } from 'mongodb';

const DOCUMENTDB_URI = process.env.DOCUMENTDB_URI;

if (!DOCUMENTDB_URI) {
  console.error('❌ Error: DOCUMENTDB_URI is not defined in environment variables');
  console.error('Please create a .env file based on .env.example');
  process.exit(1);
}

let client: MongoClient | null = null;
let db: Db | null = null;

export async function connectDB(): Promise<Db> {
  if (db) {
    return db;
  }

  try {
    client = new MongoClient(DOCUMENTDB_URI!);
    await client.connect();
    console.log('Connected to DocumentDB');

    db = client.db();
    return db;
  } catch (error) {
    console.error('Failed to connect to DocumentDB:', error);
    throw error;
  }
}

// Graceful shutdown
process.on('SIGINT', async () => {
  if (client) {
    await client.close();
    console.log('DocumentDB connection closed');
    process.exit(0);
  }
});
