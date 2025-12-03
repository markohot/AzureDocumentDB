import { ObjectId } from 'mongodb';

/**
 * Category Entity - Represents a category document in DocumentDB
 */
export interface Category {
  _id: ObjectId;
  name: string;
  slug: string;
  description: string;
  createdAt: Date;
}
