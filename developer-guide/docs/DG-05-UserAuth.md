# Chapter 5: User Authentication & Role-Based Access

## Introduction

In Chapter 4, we built a web application where anyone can view posts through a browser interface. Now we'll add user authentication and role-based access control, transforming our blog into a multi-user platform where different users have different capabilities.

This chapter introduces two key DocumentDB concepts:

- **Document references** - Linking posts to users via `authorId`
- **Session storage** - Using DocumentDB to persist user sessions across server restarts

We'll implement **role-based access control (RBAC)** with two user types:

- **Authors** - Can create, edit, and delete their own posts
- **Readers** - Can view posts and add comments

**DocumentDB Features:** User documents with password hashing, Document references (authorId), Session storage with TTL indexes

## User Document Schema

**File:** `developer-guide/app/models/user.model.ts`

```typescript
export interface User {
  _id: ObjectId;
  email: string;
  password_hash: string;    // NEVER store plaintext passwords
  name: string;
  role: 'author' | 'reader';
  createdAt: Date;
}
```

## UserRepository - DocumentDB Operations

**File:** `developer-guide/app/repositories/user.repository.ts`

### Create User - insertOne()

DocumentDB stores user documents with hashed passwords (using bcrypt for security):

```typescript
async create(userData: UserCreateData): Promise<PublicUser> {
  const password_hash = await bcrypt.hash(userData.password, 10);

  const user = {
    email: userData.email,
    password_hash,                  // Never store plaintext passwords
    name: userData.name,
    role: userData.role || 'reader',  // Default role
    createdAt: new Date()
  };

  const result = await this.collection.insertOne(user);  // DocumentDB operation
  return this.toPublicUser({ ...user, _id: result.insertedId });
}
```

**DocumentDB Operation**: `insertOne()` creates a new user document. Password validation uses bcrypt.compare against the stored `password_hash` field.

### Find User by Email - findOne()

Authentication requires looking up users by email:

```typescript
async findByEmail(email: string): Promise<User | null> {
  return this.collection.findOne({ email });  // Returns null if no match
}
```

**DocumentDB Operation**: `findOne({ email })` queries the users collection by email field.

## Storing Sessions in DocumentDB

Instead of storing sessions in memory (lost on restart), we store them in DocumentDB. This enables session persistence across server restarts and horizontal scaling (multiple app instances share session data).

**File:** `developer-guide/app/server.ts`

```typescript
import session from 'express-session';
import MongoStore from 'connect-mongo';

app.use(session({
  secret: process.env.SESSION_SECRET,
  store: MongoStore.create({
    mongoUrl: process.env.DOCUMENTDB_URI,  // DocumentDB connection
    collectionName: 'sessions',            // Collection name
    ttl: 14 * 24 * 60 * 60                 // 14 days expiration
  })
}));
```

**Session Document in DocumentDB:**

```javascript
{
  "_id": "fJq3ZxY7...",                    // Session ID (from cookie)
  "expires": ISODate("2025-11-23T..."),    // Expiration timestamp
  "session": {                             // Embedded document
    "user": { "id": "...", "email": "author@test.com", "role": "author" }
  }
}
```

**DocumentDB Features:**

- **TTL Index** - Automatically deletes expired sessions when `expires` timestamp passes
- **Embedded Documents** - Session data stored as nested object
- **Horizontal Scaling** - Multiple servers share the same session collection

**Query Sessions:**

```javascript
db.sessions.find().pretty()                                        // View all sessions
db.sessions.find({ "session.user.email": "author@test.com" })     // Find by email
```

## Role-Based Access Control

Middleware functions check user roles from the DocumentDB-backed session:

**File:** `developer-guide/app/server.ts`

```typescript
function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.user) {
    req.session.error = "Please log in to continue";
    res.redirect("/auth/login");
    return;
  }
  next();
}

function requireAuthor(req: Request, res: Response, next: NextFunction) {
  if (!req.session.user) {
    req.session.error = "Please log in to continue";
    res.redirect("/auth/login");
    return;
  }
  if (req.session.user.role !== "author") {
    req.session.error = "Only authors can access this page";
    res.redirect("/");
    return;
  }
  next();
}

// ...

// Protect routes by role
app.get("/posts/new", requireAuthor, (req, res) => { /* ... */ });
```

The middleware reads `req.session.user` (loaded from DocumentDB session collection) to enforce access control.

## Authentication Routes - DocumentDB Queries

**File:** `developer-guide/app/server.ts`

### User Registration

```typescript
app.post("/auth/register", async (req, res) => {
  try {
    const { email, password, name, role } = req.body;

    // ...validation

    // Check if email already exists
    const existingUser = await userModel.findByEmail(email);  // findOne({ email })
    if (existingUser) {
      req.session.error = "Email already registered";
      return res.redirect("/auth/register");
    }

    // Insert new user document
    const newUser = await userModel.create({ email, password, name, role });  // insertOne()

    req.session.user = newUser;
    res.redirect("/");
  } catch (error) {
    // ...
  }
});
```

**DocumentDB Operations:** `findByEmail()` uses `findOne({ email })` to check for duplicates, `create()` uses `insertOne()` to insert the user document.

### User Login

```typescript
app.post("/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find user by email
    const user = await userModel.findByEmail(email);  // findOne({ email })
    if (!user) {
      req.session.error = "Invalid credentials";
      return res.redirect("/auth/login");
    }

    // Validate password against stored hash
    const isValid = await userModel.validatePassword(user, password);
    if (!isValid) {
      // ...
    }

    req.session.user = userModel.toPublicUser(user);
    res.redirect("/");
  } catch (error) {
    // ...
  }
});
```

**DocumentDB Operation:** `findByEmail()` queries with `findOne({ email })` to fetch the user document. The system uses generic error messages to prevent user enumeration.

### Logout

```typescript
app.post("/auth/logout", (req, res) => {
  req.session.destroy((err) => {
    // ...
  });
  res.redirect("/");
});
```

Destroying the session triggers deletion of the session document from DocumentDB.

## Document References - Linking Posts to Users

**File:** `developer-guide/app/repositories/post.repository.ts`

### Updated Post Schema

```typescript
export interface Post {
  _id: ObjectId;
  title: string;
  author: string;           // Display name (denormalized)
  authorId?: ObjectId;      // Reference to User._id
  content: string;
  tags: string[];
  views: number;
  createdAt: Date;
}
```

### Create Post with Author Reference

```typescript
async create(postData: PostCreateData): Promise<Post> {
  const post = {
    ...postData,
    authorId: postData.authorId ? new ObjectId(postData.authorId) : undefined,
    tags: postData.tags || [],
    views: 0,
    comments: [],
    createdAt: new Date()
  };

  const result = await this.collection.insertOne(post);
  return { ...post, _id: result.insertedId };
}
```

**DocumentDB Pattern**: Store ObjectId reference to user while denormalizing display name for performance.

### Query Posts by Author

```typescript
async findByAuthorName(authorName: string): Promise<Post[]> {
  return this.collection
    .find({ author: authorName })
    .sort({ createdAt: -1 })
    .toArray();
}
```

**DocumentDB Operation**: `find({ author })` filters posts by author name without needing joins.

### Home Route with Author Filtering

Home route conditionally queries by author:

```typescript
app.get("/", async (req, res) => {
  const author = req.query.author as string | undefined;

  // Conditional DocumentDB query
  const posts = author
    ? await postModel.findByAuthorName(author)
    : await postModel.findAll();

  const title = author ? `Posts by ${author}` : "Home";

  app.render("index", { posts, title, user: req.session.user }, (err, html) => {
    res.render("layout", { body: html, title });
  });
});
```

---

## What We Learned

You have now:

- **Implemented user authentication** - Created User documents with bcrypt password hashing for secure credential storage
- **Built role-based access control** - Implemented author and reader roles with middleware protection
- **Used DocumentDB for session storage** - Persisted user sessions in DocumentDB with TTL indexes for automatic cleanup
- **Created document references** - Linked posts to users via `authorId` field using ObjectId references
- **Implemented conditional queries** - Built author filtering using DocumentDB's `find({ author })` without joins
- **Secured password handling** - Stored password hashes (never plaintext) and validated credentials safely
