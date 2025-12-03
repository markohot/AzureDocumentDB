import { ObjectId, Collection, Db } from 'mongodb';
import bcrypt from 'bcryptjs';
import { User } from '../models/user.model';
import { UserCreateData } from '../dto/user.dto';
import { PublicUser } from '../viewmodels/user.viewmodel';

export class UserRepository {
  private collection: Collection<User>;

  constructor(db: Db) {
    this.collection = db.collection<User>('users');
  }

  /**
   * Create a new user
   * DocumentDB Operation: insertOne with hashed password and role
   * Roles: 'author' (can create posts) or 'reader' (can only comment)
   */
  async create(userData: UserCreateData): Promise<PublicUser> {
    // Hash password before storing
    const hashedPassword = await bcrypt.hash(userData.password, 10);

    const user: Omit<User, '_id'> = {
      email: userData.email,
      password_hash: hashedPassword,
      name: userData.name,
      role: userData.role || 'reader', // Default to 'reader'
      createdAt: new Date()
    };

    const result = await this.collection.insertOne(user as User);
    return {
      id: result.insertedId.toString(),
      email: user.email,
      name: user.name,
      role: user.role
    };
  }

  /**
   * Find user by email
   * DocumentDB Operation: findOne with field filter (not _id)
   */
  async findByEmail(email: string): Promise<User | null> {
    return this.collection.findOne({ email });
  }

  /**
   * Find user by ID
   * DocumentDB Operation: findOne with _id filter
   */
  async findById(id: string): Promise<User | null> {
    if (!ObjectId.isValid(id)) {
      return null;
    }
    return this.collection.findOne({ _id: new ObjectId(id) });
  }

  /**
   * Validate user password
   */
  async validatePassword(user: User, password: string): Promise<boolean> {
    return bcrypt.compare(password, user.password_hash);
  }

  /**
   * Convert user to public format (remove password_hash)
   */
  toPublicUser(user: User): PublicUser {
    return {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role
    };
  }

  /**
   * Check if user is an author
   */
  isAuthor(user: User | null): boolean {
    return user !== null && user.role === 'author';
  }

  /**
   * Check if user is a reader
   */
  isReader(user: User | null): boolean {
    return user !== null && user.role === 'reader';
  }
}
