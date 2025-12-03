# Openpage - EJS Multi-Page Application

A blogging platform built with Express.js, EJS templates, and DocumentDB. This app demonstrates server-side rendering with EJS and role-based access control.

## Features

- **Server-Side Rendering** with EJS templates
- **Multi-Page Application** (separate pages for login, search, posts)
- **Role-Based Access Control**:
  - **Authors**: Can create, edit, and delete posts
  - **Readers**: Can comment on posts and add replies
- **Full CRUD Operations** for posts
- **Comments & Nested Replies** using embedded documents
- **Tags** stored as array fields
- **Search & Filtering** with pagination
- **View Counter** (analytics)
- **Session Management** for authentication

## Project Structure

```
app/
├── server.ts              # Main Express server (TypeScript)
├── db.ts                  # DocumentDB connection
├── models/
│   ├── user.ts           # User model with roles (TypeScript)
│   ├── post.ts           # Post model with all features (TypeScript)
│   └── category.ts       # Category model (TypeScript)
├── views/
│   ├── layout.ejs        # Main layout with navbar
│   ├── index.ejs         # Home page (list of posts)
│   ├── login.ejs         # Login page
│   ├── register.ejs      # Registration page
│   ├── post.ejs          # Individual post view
│   ├── post-form.ejs     # Create/edit post form
│   └── search.ejs        # Search page with filters
└── package.json
```

## Installation

```bash
cd developer-guide/app
npm install
```

## Environment Setup

**IMPORTANT:** This application uses environment variables for sensitive configuration. Never hardcode credentials in your source code!

1. Copy the example environment file:
```bash
cp .env.example .env
```

2. Edit `.env` and update the values:
```bash
# Required: DocumentDB connection string
DOCUMENTDB_URI=mongodb://admin:password123@127.0.0.1:10260/openpage?directConnection=true&tls=true&tlsInsecure=true

# Required: Session secret (generate a strong random string for production)
# Generate using: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
SESSION_SECRET=your-super-secret-session-key-change-this-in-production

# Optional: Server port (defaults to 3001)
PORT=3001
```

3. **Security Best Practices:**
   - Never commit `.env` to version control (already in `.gitignore`)
   - Use strong, randomly generated secrets in production
   - Rotate secrets regularly
   - Use different credentials for development and production

## Performance Testing (Chapter 10)

To experience the real impact of database indexing and caching, you need a substantial dataset. We've provided a seed script that generates 1,000 posts.

### Generate Test Data

```bash
npm run seed:performance
```

This creates:
- 1,000 posts with realistic content
- 10 authors
- 25 different tags
- Comments and replies
- Random view counts (0-5,000)

### Why This Matters

With only 10-20 posts, queries execute instantly whether indexed or not. With 1,000+ posts:
- **Unindexed queries:** 500ms - 2 seconds (COLLECTION SCAN)
- **Indexed queries:** 5-20ms (INDEX SCAN)
- **50-100x performance improvement!**

### Test the Performance Impact

1. **Run the seed:** `npm run seed:performance`
2. **Visit `/performance`** (login as author required)
3. **Note the slow query times** (500ms+)
4. **Click "Create Recommended Indexes"**
5. **Refresh and compare** - queries now run in 10-20ms!

See [Chapter 10: Performance & Monitoring](../docs/DG-10-Performance-Monitoring.md) for detailed instructions.

## Running the App

### Local Development (Docker Compose)

Make sure DocumentDB is running on port 10260, then:

### Option 1: Standard Development (Manual Refresh)

```bash
npm run dev
```

- Server runs on http://localhost:3001
- Server auto-restarts when you change `.js` files
- Manually refresh browser to see changes

### Option 2: Watch Mode with Live Reload (Recommended)

```bash
npm run watch
```

- Express server runs on http://localhost:3001
- **Browser-sync runs on http://localhost:3002** (use this URL)
- Browser automatically refreshes when you change:
  - EJS templates (`.ejs` files)
  - CSS files
  - JavaScript files
  - Server files (triggers restart + refresh)
- No manual refresh needed!

**Tip:** Open http://localhost:3002 in your browser for the best development experience.

### Kubernetes Deployment (Chapter 11)

Deploy to a Kubernetes cluster (Minikube, EKS, AKS, GKE) using the **Microsoft DocumentDB Kubernetes Operator**:

```bash
# Start Minikube
minikube start --memory=4096 --cpus=2

# Build image in Minikube
eval $(minikube docker-env)
docker build -t openpage:latest .

# Deploy DocumentDB and application (automated script)
cd k8s
./deploy.sh  # Or follow manual steps in k8s/README.md

# Access the app
minikube service openpage -n openpage --url
```

**Features**:
- Microsoft DocumentDB operator (PostgreSQL-based with MongoDB API)
- High availability with 2+ app replicas
- Automatic health checks and restarts
- Horizontal pod autoscaling
- Port 10260 (DocumentDB) instead of 27017 (MongoDB)
- Same database engine across docker-compose → K8s → Azure
- Production-ready configuration

**Architecture**:
```
Application → MongoDB Wire Protocol (10260) → DocumentDB Gateway → PostgreSQL Storage
```

See [k8s/README.md](./k8s/README.md) and [Chapter 11: Kubernetes Deployment](../docs/DG-11-Kubernetes-Deployment.md) for complete instructions.

## Usage

### 1. Register an Account

- Go to http://localhost:3001/auth/register
- Choose account type:
  - **Author**: Can create posts
  - **Reader**: Can only comment

### 2. Create a Post (Authors only)

- Login as an author
- Click "Create Post" in navbar
- Fill in title, content, and tags
- Submit to create

### 3. Comment on Posts

- Login (any role)
- Open a post
- Add comments and replies

### 4. Search Posts

- Click "Search" in navbar
- Filter by keywords, author, date range
- Sort by date, views, or title

## DocumentDB Features Demonstrated

1. **insertOne** - Creating users and posts
2. **findOne** - User login, post retrieval
3. **find** with filters - Listing posts, tag filtering
4. **$set operator** - Updating posts
5. **$inc operator** - Incrementing view counter
6. **$push operator** - Adding comments
7. **$pull operator** - Removing comments
8. **Positional $ operator** - Adding replies to specific comments
9. **$regex operator** - Text search in titles and content
10. **Aggregation pipeline** - Complex search with filters
11. **Array fields** - Tags storage
12. **Embedded documents** - Comments and replies
13. **ObjectId references** - Linking posts to users
14. **Index management** - Creating and analyzing indexes (Chapter 10)
15. **Query optimization** - Using explain plans to identify bottlenecks (Chapter 10)
16. **Caching layer** - In-memory caching for performance (Chapter 10)
17. **Performance monitoring** - Dashboard for tracking query performance (Chapter 10)

## User Roles

### Author
- Create new posts
- Edit own posts
- Delete own posts
- Add comments and replies
- View all posts

### Reader
- View all posts
- Add comments
- Add replies
- Cannot create posts

## Session Management

The app uses `express-session` to maintain user state across requests. When you login, your user info is stored in the session and made available to all EJS templates via `res.locals.user`.

## Key Features

| Feature | Description |
|---------|---------------|------------|
| Rendering | Client-side | Server-side |
| Pages | Single page | Multiple pages |
| SEO | Poor | Good |
| Initial load | Slow (fetch data) | Fast (HTML ready) |
| Interactivity | High | Moderate |
| State management | LocalStorage | Sessions |
| API | JSON endpoints | Form submissions |
| Templates | HTML `<template>` | EJS files |

## Schema Migration & Backwards Compatibility

This app is designed to work with the **incremental guide** (Chapters 4-9), where schema features are added progressively:

| Chapter | Feature Added | Field(s) |
|---------|---------------|----------|
| 4 | Basic posts | `title`, `content`, `author`, `createdAt` |
| 5 | User authentication | `authorId` |
| 6 | Tags | `tags: []` |
| 7 | Comments & replies | `comments: []` |
| 8 | Analytics | `views: 0` |
| 9 | Search | (uses existing fields) |

### Handling Legacy Data

The app includes defensive coding to handle posts created before certain fields existed:

- **Views**: Already have `|| 0` fallbacks in templates
- **Tags**: Checks `post.tags && post.tags.length > 0` before iterating
- **Comments**: Checks `post.comments ? post.comments.length : 0`
- **AuthorId**: Checks `post.authorId` exists before calling `.toString()`

### Migration Script

If you have legacy posts from early chapters, run the migration script to add missing fields:

```bash
node migrate-legacy-posts.js
```

This will:
- Add `tags: []` to posts without tags
- Add `comments: []` to posts without comments
- Add `views: 0` to posts without view counter
- Add `authorId: null` to posts without author reference

**Note:** Posts with `authorId: null` won't be editable until you assign them to a user.

## Notes

- Port 3001 (default)
- Uses DocumentDB for data storage
- Flash messages for user feedback
- CSRF protection not implemented (for simplicity)
- Sessions stored in memory (use Redis in production)
- **Backwards compatible** with posts from any guide chapter
