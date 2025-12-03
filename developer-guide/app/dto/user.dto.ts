/**
 * User DTOs - Data Transfer Objects for creating users
 */

export interface UserCreateData {
  email: string;
  password: string;
  name: string;
  role?: 'author' | 'reader';
}
