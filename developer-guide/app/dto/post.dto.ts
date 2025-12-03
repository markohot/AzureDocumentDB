/**
 * Post DTOs - Data Transfer Objects for creating and updating posts
 */

export interface PostCreateData {
  title: string;
  content: string;
  author: string;
  authorId?: string;
  tags?: string[];
}

export interface PostUpdateData {
  title: string;
  content: string;
  author: string;
  authorId?: string;
  tags?: string[];
}

export interface CommentData {
  author: string;
  authorId?: string;
  text: string;
}

export interface ReplyData {
  author: string;
  authorId?: string;
  text: string;
}
