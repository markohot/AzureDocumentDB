import { ObjectId, Collection, Db } from 'mongodb';
import { Category } from '../models/category.model';
import { CategoryCreateData } from '../dto/category.dto';

/**
 * Category Repository - Reserved for Future Use
 *
 * This repository demonstrates how to structure categories for organizing posts.
 * While not currently implemented in routes, it shows DocumentDB patterns for:
 * - Slug-based URLs for SEO
 * - Basic CRUD operations
 * - Sorting and querying
 *
 * To implement: Add category selection to post-form.ejs and filter routes
 */

export class CategoryRepository {
  private collection: Collection<Category>;

  constructor(db: Db) {
    this.collection = db.collection<Category>('categories');
  }

  /**
   * Create a new category
   * DocumentDB Operation: insertOne
   */
  async create(categoryData: CategoryCreateData): Promise<Category> {
    const category: Omit<Category, '_id'> = {
      name: categoryData.name,
      slug: categoryData.slug,
      description: categoryData.description || '',
      createdAt: new Date()
    };
    const result = await this.collection.insertOne(category as Category);
    return { ...category, _id: result.insertedId } as Category;
  }

  /**
   * Get all categories
   * DocumentDB Operation: find with sort
   */
  async findAll(): Promise<Category[]> {
    return this.collection
      .find({})
      .sort({ name: 1 })
      .toArray();
  }

  /**
   * Find category by slug
   * DocumentDB Operation: findOne by field
   */
  async findBySlug(slug: string): Promise<Category | null> {
    return this.collection.findOne({ slug });
  }

  /**
   * Find category by ID
   */
  async findById(id: string): Promise<Category | null> {
    if (!ObjectId.isValid(id)) {
      return null;
    }
    return this.collection.findOne({ _id: new ObjectId(id) });
  }

  /**
   * Delete a category
   */
  async delete(id: string): Promise<boolean> {
    if (!ObjectId.isValid(id)) {
      return false;
    }
    const result = await this.collection.deleteOne({ _id: new ObjectId(id) });
    return result.deletedCount === 1;
  }
}
