/**
 * User ViewModels - Presentation layer models for users
 */

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: 'author' | 'reader';
}
