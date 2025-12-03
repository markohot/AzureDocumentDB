import { ObjectId } from 'mongodb';

/**
 * Reply Entity - Represents a reply to a comment in DocumentDB
 */
export interface Reply {
  _id: ObjectId;
  author: string;
  authorId?: ObjectId;
  text: string;
  createdAt: Date;
}

/**
 * Comment Entity - Represents a comment on a post in DocumentDB
 */
export interface Comment {
  _id: ObjectId;
  author: string;
  authorId?: ObjectId;
  text: string;
  replies: Reply[];
  createdAt: Date;
}

/**
 * Post Entity - Represents a blog post document in DocumentDB
 */
export interface Post {
  _id: ObjectId;
  title: string;
  content: string;
  author: string;
  authorId?: ObjectId;
  tags: string[];
  comments: Comment[];
  views: number;
  createdAt: Date;
  updatedAt?: Date;
}
