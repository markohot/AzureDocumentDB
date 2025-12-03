import { Post } from '../models/post.model';

/**
 * Post ViewModels - Presentation layer models for posts
 */

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface PaginatedPosts {
  posts: Post[];
  pagination: Pagination;
}

export interface SearchOptions {
  query?: string;
  author?: string;
  tag?: string;
  startDate?: string | null;
  endDate?: string | null;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: string;
}

export interface TagSuggestion {
  tag: string;
  count: number;
}
