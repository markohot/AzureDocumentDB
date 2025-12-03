/**
 * Category DTOs - Data Transfer Objects for creating categories
 */

export interface CategoryCreateData {
  name: string;
  slug: string;
  description?: string;
}
