import { ObjectId } from 'mongodb';

/**
 * User Entity - Represents a user document in DocumentDB
 */
export interface User {
  _id: ObjectId;
  email: string;
  password_hash: string;
  name: string;
  role: 'author' | 'reader';
  createdAt: Date;
}
