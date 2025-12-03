import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import methodOverride from 'method-override';
import { connectDB } from './db';
import { PostRepository } from './repositories/post.repository';
import { UserRepository } from './repositories/user.repository';
import { CategoryRepository } from './repositories/category.repository';
import { PublicUser } from './viewmodels/user.viewmodel';
// Chapter 10: Performance monitoring services
import IndexManager from './services/index-manager';
import QueryAnalyzer from './services/query-analyzer';
import { cache } from './services/cache';

const app = express();
const PORT = process.env.PORT || 3001;
const POSTS_PER_PAGE = 10;

// Extend Express Session to include custom session data
declare module 'express-session' {
  interface SessionData {
    user?: PublicUser;
    success?: string;
    error?: string;
  }
}

// View engine setup
app.set('view engine', 'ejs');
app.set('views', './views');

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static('public'));
app.use(methodOverride('_method'));

// Session middleware with DocumentDB store
app.use(session({
  secret: process.env.SESSION_SECRET || 'documentdb-demo-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false,  // Set to true in production with HTTPS
    maxAge: 14 * 24 * 60 * 60 * 1000  // 14 days
  },
  store: MongoStore.create({
    mongoUrl: process.env.DOCUMENTDB_URI,
    collectionName: 'sessions',
    ttl: 14 * 24 * 60 * 60,  // 14 days in seconds
    touchAfter: 24 * 3600    // Lazy session update (once per 24h)
  })
}));

// Make user available in all templates
app.use((req: Request, res: Response, next: NextFunction) => {
  res.locals.user = req.session.user || null;
  res.locals.success = req.session.success;
  res.locals.error = req.session.error;
  delete req.session.success;
  delete req.session.error;
  next();
});

let postModel: PostRepository;
let userModel: UserRepository;
// CategoryRepository is initialized but not used in routes - reserved for future category feature
// Demonstrates how to structure repositories even if not immediately implemented
let _categoryModel: CategoryRepository;
// Chapter 10: Performance monitoring services
let indexManager: IndexManager;
let queryAnalyzer: QueryAnalyzer;

// Initialize database and start server
// Best Practice: Wait for database connection before accepting HTTP requests
// This prevents errors if a request arrives before repositories/services are initialized
async function startServer(): Promise<void> {
  try {
    // Connect to DocumentDB
    const db = await connectDB();

    // Initialize repositories with database connection
    postModel = new PostRepository(db);
    userModel = new UserRepository(db);
    _categoryModel = new CategoryRepository(db);
    void _categoryModel; // Reserved for future category feature
    // Chapter 10: Initialize performance monitoring services
    indexManager = new IndexManager(db);
    queryAnalyzer = new QueryAnalyzer(db, postModel);
    console.log('Repositories and services initialized');

    // Start accepting HTTP requests only after database is ready
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  }
}

// Start the application
startServer();

// ============ MIDDLEWARE FOR AUTH ============

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.user) {
    req.session.error = 'Please login to continue';
    res.redirect('/auth/login');
    return;
  }
  next();
}

function requireAuthor(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.user) {
    req.session.error = 'Please login to continue';
    res.redirect('/auth/login');
    return;
  }
  if (req.session.user.role !== 'author') {
    req.session.error = 'Only authors can perform this action';
    res.redirect('/');
    return;
  }
  next();
}

// ============ HEALTH CHECK (FOR KUBERNETES) ============

// Health check endpoint for Kubernetes liveness and readiness probes
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// ============ HOME ROUTE ============

app.get('/', async (req: Request, res: Response) => {
  try {
    const tag = req.query.tag as string | undefined;
    const author = req.query.author as string | undefined;
    const page = parseInt(req.query.page as string) || 1;
    const limit = POSTS_PER_PAGE;

    let result;
    if (tag) {
      // Filter by tag with pagination
      result = await postModel.findByTag(tag, page, limit);
    } else if (author) {
      // Filter by author name
      const posts = await postModel.findByAuthorName(author);
      result = {
        posts,
        pagination: {
          page: 1,
          totalPages: 1,
          totalPosts: posts.length,
          hasNext: false,
          hasPrev: false
        }
      };
    } else {
      // Show all posts with pagination
      result = await postModel.findAll(page, limit);
    }

    app.render('index', {
      posts: result.posts,
      pagination: result.pagination,
      user: req.session.user,
      selectedTag: tag || null
    }, (err, html) => {
      if (err) {
        console.error('Error rendering index:', err);
        res.status(500).send('Failed to load posts');
        return;
      }
      const title = tag ? `Posts tagged with "${tag}"` : author ? `Posts by ${author}` : 'Home';
      res.render('layout', { body: html, title });
    });
  } catch (error) {
    console.error('Error loading posts:', error);
    res.status(500).send('Failed to load posts');
  }
});

// ============ AUTH ROUTES ============

app.get('/auth/login', (req: Request, res: Response) => {
  if (req.session.user) {
    res.redirect('/');
    return;
  }
  app.render('login', { user: req.session.user }, (err, html) => {
    if (err) {
      console.error('Error rendering login:', err);
      res.status(500).send('Error rendering page');
      return;
    }
    res.render('layout', { body: html, title: 'Login' });
  });
});

app.post('/auth/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      req.session.error = 'Email and password are required';
      res.redirect('/auth/login');
      return;
    }

    const user = await userModel.findByEmail(email);
    if (!user) {
      req.session.error = 'Invalid email or password';
      res.redirect('/auth/login');
      return;
    }

    const isValid = await userModel.validatePassword(user, password);
    if (!isValid) {
      req.session.error = 'Invalid email or password';
      res.redirect('/auth/login');
      return;
    }

    req.session.user = userModel.toPublicUser(user);
    req.session.success = `Welcome back, ${user.name}!`;
    res.redirect('/');
  } catch (error) {
    console.error('Login error:', error);
    req.session.error = 'Failed to login';
    res.redirect('/auth/login');
  }
});

app.get('/auth/register', (req: Request, res: Response) => {
  if (req.session.user) {
    res.redirect('/');
    return;
  }
  app.render('register', { user: req.session.user }, (err, html) => {
    if (err) {
      console.error('Error rendering register:', err);
      res.status(500).send('Error rendering page');
      return;
    }
    res.render('layout', { body: html, title: 'Register' });
  });
});

app.post('/auth/register', async (req: Request, res: Response) => {
  try {
    const { email, password, name, role } = req.body;

    if (!email || !password || !name || !role) {
      req.session.error = 'All fields are required';
      res.redirect('/auth/register');
      return;
    }

    if (role !== 'author' && role !== 'reader') {
      req.session.error = 'Invalid role selected';
      res.redirect('/auth/register');
      return;
    }

    const existingUser = await userModel.findByEmail(email);
    if (existingUser) {
      req.session.error = 'Email already registered';
      res.redirect('/auth/register');
      return;
    }

    const user = await userModel.create({ email, password, name, role });
    req.session.user = user;
    req.session.success = `Welcome to Openpage, ${name}!`;
    res.redirect('/');
  } catch (error) {
    console.error('Registration error:', error);
    req.session.error = 'Failed to register';
    res.redirect('/auth/register');
  }
});

app.post('/auth/logout', (req: Request, res: Response) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

// ============ POST ROUTES ============

app.get('/posts/new', requireAuthor, (req: Request, res: Response) => {
  app.render('post-form', { user: req.session.user }, (err, html) => {
    if (err) {
      console.error('Error rendering post-form:', err);
      res.status(500).send('Error rendering page');
      return;
    }
    res.render('layout', { body: html, title: 'Create New Post' });
  });
});

app.post('/posts', requireAuthor, async (req: Request, res: Response) => {
  try {
    const { title, content, tags } = req.body;

    if (!title || !content) {
      req.session.error = 'Title and content are required';
      res.redirect('/posts/new');
      return;
    }

    const tagsArray = tags ? tags.split(',').map((t: string) => t.trim()).filter((t: string) => t) : [];

    await postModel.create({
      title,
      content,
      author: req.session.user!.name,
      authorId: req.session.user!.id,
      tags: tagsArray
    });

    req.session.success = 'Post created successfully!';
    res.redirect('/');
  } catch (error) {
    console.error('Error creating post:', error);
    req.session.error = 'Failed to create post';
    res.redirect('/posts/new');
  }
});

app.get('/posts/:id', async (req: Request, res: Response) => {
  try {
    const post = await postModel.findById(req.params.id);
    if (!post) {
      req.session.error = 'Post not found';
      res.redirect('/');
      return;
    }

    // Increment view counter
    await postModel.incrementViews(req.params.id);
    post.views = (post.views || 0) + 1;

    app.render('post', { post, user: req.session.user }, (err, html) => {
      if (err) {
        console.error('Error rendering post:', err);
        req.session.error = 'Failed to load post';
        res.redirect('/');
        return;
      }
      res.render('layout', { body: html, title: post.title });
    });
  } catch (error) {
    console.error('Error loading post:', error);
    req.session.error = 'Failed to load post';
    res.redirect('/');
  }
});

app.get('/posts/:id/edit', requireAuthor, async (req: Request, res: Response) => {
  try {
    const post = await postModel.findById(req.params.id);
    if (!post) {
      req.session.error = 'Post not found';
      res.redirect('/');
      return;
    }

    if (post.authorId?.toString() !== req.session.user!.id) {
      req.session.error = 'You can only edit your own posts';
      res.redirect('/posts/' + req.params.id);
      return;
    }

    app.render('post-form', { post, user: req.session.user }, (err, html) => {
      if (err) {
        console.error('Error rendering post-form:', err);
        req.session.error = 'Failed to load post';
        res.redirect('/');
        return;
      }
      res.render('layout', { body: html, title: 'Edit Post' });
    });
  } catch (error) {
    console.error('Error loading post:', error);
    req.session.error = 'Failed to load post';
    res.redirect('/');
  }
});

app.post('/posts/:id/update', requireAuthor, async (req: Request, res: Response) => {
  try {
    const post = await postModel.findById(req.params.id);
    if (!post) {
      req.session.error = 'Post not found';
      res.redirect('/');
      return;
    }

    if (post.authorId?.toString() !== req.session.user!.id) {
      req.session.error = 'You can only edit your own posts';
      res.redirect('/posts/' + req.params.id);
      return;
    }

    const { title, content, tags } = req.body;

    if (!title || !content) {
      req.session.error = 'Title and content are required';
      res.redirect('/posts/' + req.params.id + '/edit');
      return;
    }

    const tagsArray = tags ? tags.split(',').map((t: string) => t.trim()).filter((t: string) => t) : [];

    await postModel.update(req.params.id, {
      title,
      content,
      author: req.session.user!.name,
      authorId: req.session.user!.id,
      tags: tagsArray
    });

    req.session.success = 'Post updated successfully!';
    res.redirect('/posts/' + req.params.id);
  } catch (error) {
    console.error('Error updating post:', error);
    req.session.error = 'Failed to update post';
    res.redirect('/posts/' + req.params.id + '/edit');
  }
});

app.post('/posts/:id/delete', requireAuthor, async (req: Request, res: Response) => {
  try {
    const post = await postModel.findById(req.params.id);
    if (!post) {
      req.session.error = 'Post not found';
      res.redirect('/');
      return;
    }

    if (post.authorId?.toString() !== req.session.user!.id) {
      req.session.error = 'You can only delete your own posts';
      res.redirect('/posts/' + req.params.id);
      return;
    }

    await postModel.delete(req.params.id);
    req.session.success = 'Post deleted successfully!';
    res.redirect('/');
  } catch (error) {
    console.error('Error deleting post:', error);
    req.session.error = 'Failed to delete post';
    res.redirect('/posts/' + req.params.id);
  }
});

// ============ COMMENT ROUTES ============

app.post('/posts/:id/comments', requireAuth, async (req: Request, res: Response) => {
  try {
    const { text } = req.body;

    if (!text) {
      req.session.error = 'Comment text is required';
      res.redirect('/posts/' + req.params.id);
      return;
    }

    await postModel.addComment(req.params.id, {
      text,
      author: req.session.user!.name,
      authorId: req.session.user!.id
    });

    req.session.success = 'Comment added successfully!';
    res.redirect('/posts/' + req.params.id);
  } catch (error) {
    console.error('Error adding comment:', error);
    req.session.error = 'Failed to add comment';
    res.redirect('/posts/' + req.params.id);
  }
});

app.post('/posts/:postId/comments/:commentId/delete', requireAuth, async (req: Request, res: Response) => {
  try {
    const post = await postModel.findById(req.params.postId);
    if (!post) {
      req.session.error = 'Post not found';
      res.redirect('/');
      return;
    }

    const comment = post.comments.find(c => c._id.toString() === req.params.commentId);
    if (!comment) {
      req.session.error = 'Comment not found';
      res.redirect('/posts/' + req.params.postId);
      return;
    }

    if (comment.authorId?.toString() !== req.session.user!.id) {
      req.session.error = 'You can only delete your own comments';
      res.redirect('/posts/' + req.params.postId);
      return;
    }

    await postModel.deleteComment(req.params.postId, req.params.commentId);
    req.session.success = 'Comment deleted successfully!';
    res.redirect('/posts/' + req.params.postId);
  } catch (error) {
    console.error('Error deleting comment:', error);
    req.session.error = 'Failed to delete comment';
    res.redirect('/posts/' + req.params.postId);
  }
});

app.post('/posts/:postId/comments/:commentId/replies', requireAuth, async (req: Request, res: Response) => {
  try {
    const { text } = req.body;

    if (!text) {
      req.session.error = 'Reply text is required';
      res.redirect('/posts/' + req.params.postId);
      return;
    }

    await postModel.addReply(req.params.postId, req.params.commentId, {
      text,
      author: req.session.user!.name,
      authorId: req.session.user!.id
    });

    req.session.success = 'Reply added successfully!';
    res.redirect('/posts/' + req.params.postId);
  } catch (error) {
    console.error('Error adding reply:', error);
    req.session.error = 'Failed to add reply';
    res.redirect('/posts/' + req.params.postId);
  }
});

// ============ API ROUTES ============

// Tag autocomplete API endpoint
app.get('/api/tags/suggest', async (req: Request, res: Response) => {
  try {
    const { q } = req.query;
    const suggestions = await postModel.getTagSuggestions(q as string || '', 10);
    res.json(suggestions);
  } catch (error) {
    console.error('Error getting tag suggestions:', error);
    res.status(500).json({ error: 'Failed to get tag suggestions' });
  }
});

// Search query autocomplete API endpoint
app.get('/api/search/suggest', async (req: Request, res: Response) => {
  try {
    const { q } = req.query;
    const query = (q as string || '').trim();

    if (!query) {
      res.json([]);
      return;
    }

    // Search for matching post titles
    const suggestions = await postModel.getSearchSuggestions(query, 10);
    res.json(suggestions);
  } catch (error) {
    console.error('Error getting search suggestions:', error);
    res.status(500).json({ error: 'Failed to get search suggestions' });
  }
});

// ============ ANALYTICS ROUTE ============

app.get('/analytics', async (req: Request, res: Response) => {
  try {
    // Get all analytics data
    const [overallStats, popularPosts, authorStats, recentActivity] = await Promise.all([
      postModel.getOverallStatistics(),
      postModel.getPopularPosts(10),
      postModel.getAuthorStatistics(),
      postModel.getPostsByTimePeriod(30)
    ]);

    app.render('analytics', {
      overallStats,
      popularPosts,
      authorStats,
      recentActivity,
      user: req.session.user
    }, (err, html) => {
      if (err) {
        console.error('Error rendering analytics:', err);
        res.status(500).send('Failed to load analytics');
        return;
      }
      res.render('layout', { body: html, title: 'Analytics Dashboard' });
    });
  } catch (error) {
    console.error('Error loading analytics:', error);
    res.status(500).send('Failed to load analytics');
  }
});

// ============ PERFORMANCE MONITORING ROUTES (CHAPTER 10) ============

// Performance dashboard (public access for viewing, auth required for modifications)
app.get('/performance', async (req: Request, res: Response) => {
  try {
    // Get performance metrics
    const [
      postIndexes,
      userIndexes,
      collectionStats,
      cacheStats,
      queryAnalysis
    ] = await Promise.all([
      indexManager.getIndexes('posts'),
      indexManager.getIndexes('users'),
      indexManager.getCollectionStats('posts'),
      Promise.resolve(cache.getStats()),
      queryAnalyzer.analyzeCommonQueries()
    ]);

    app.render('performance', {
      postIndexes,
      userIndexes,
      collectionStats,
      cacheStats,
      queryAnalysis,
      user: req.session.user || null
    }, (err, html) => {
      if (err) {
        console.error('Error rendering performance dashboard:', err);
        res.status(500).send('Failed to load performance dashboard');
        return;
      }
      res.render('layout', {
        body: html,
        title: 'Performance & Monitoring',
        user: req.session.user || null
      });
    });
  } catch (error) {
    console.error('Error loading performance data:', error);
    res.status(500).send('Failed to load performance data');
  }
});

// Preview indexes that will be created (public access for viewing)
// API endpoint to get query analysis data as JSON
app.get('/api/performance/query-analysis', async (req: Request, res: Response) => {
  try {
    const queryAnalysis = await queryAnalyzer.analyzeCommonQueries();
    res.json(queryAnalysis);
  } catch (error: any) {
    console.error('Error analyzing queries:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/performance/indexes/preview', async (req: Request, res: Response) => {
  try {
    // Define all recommended indexes
    const recommendedIndexes = [
      { collection: 'posts', name: 'authorId_1', key: { authorId: 1 }, type: 'standard' },
      { collection: 'posts', name: 'authorId_1_createdAt_-1', key: { authorId: 1, createdAt: -1 }, type: 'compound' },
      { collection: 'posts', name: 'tags_1', key: { tags: 1 }, type: 'multikey' },
      { collection: 'posts', name: 'createdAt_-1', key: { createdAt: -1 }, type: 'standard' },
      { collection: 'posts', name: 'views_-1', key: { views: -1 }, type: 'standard' },
      { collection: 'posts', name: 'views_-1_createdAt_-1', key: { views: -1, createdAt: -1 }, type: 'compound' },
      { collection: 'posts', name: 'text_search', key: { title: 'text', content: 'text' }, type: 'text' },
      { collection: 'users', name: 'email_unique', key: { email: 1 }, type: 'unique' }
    ];

    // Get existing indexes to filter out ones that already exist
    const [postIndexes, userIndexes] = await Promise.all([
      indexManager.getIndexes('posts'),
      indexManager.getIndexes('users')
    ]);

    const existingIndexNames = new Set([
      ...postIndexes.map(idx => `posts.${idx.name}`),
      ...userIndexes.map(idx => `users.${idx.name}`)
    ]);

    // Filter to only indexes that don't exist yet
    const indexesToCreate = recommendedIndexes.filter(idx =>
      !existingIndexNames.has(`${idx.collection}.${idx.name}`)
    );

    res.json({ success: true, indexes: indexesToCreate });
  } catch (error) {
    console.error('Error previewing indexes:', error);
    res.status(500).json({ error: 'Failed to preview indexes' });
  }
});

// Preview indexes that will be dropped (public access for viewing)
app.get('/performance/indexes/preview-drop', async (req: Request, res: Response) => {
  try {

    const toDropList: string[] = [];
    const toKeepList: string[] = [];

    // Check posts collection indexes
    const postsIndexes = await indexManager.getIndexes('posts');
    for (const index of postsIndexes) {
      if (index.name !== '_id_') {
        toDropList.push(`posts.${index.name}`);
      } else {
        toKeepList.push(`posts.${index.name}`);
      }
    }

    // Check users collection indexes
    const usersIndexes = await indexManager.getIndexes('users');
    for (const index of usersIndexes) {
      if (index.name !== '_id_' && index.name !== 'email_unique') {
        toDropList.push(`users.${index.name}`);
      } else {
        toKeepList.push(`users.${index.name}`);
      }
    }

    res.json({
      success: true,
      toDrop: toDropList,
      toKeep: toKeepList
    });
  } catch (error) {
    console.error('Error previewing drop indexes:', error);
    res.status(500).json({ error: 'Failed to preview indexes' });
  }
});

// Create indexes (public access for educational/demo purposes)
app.post('/performance/indexes/create', async (req: Request, res: Response) => {
  try {
    await indexManager.createBlogIndexes();

    // Get the newly created indexes to show in modal
    const [postIndexes, userIndexes] = await Promise.all([
      indexManager.getIndexes('posts'),
      indexManager.getIndexes('users')
    ]);

    const createdIndexes = [
      ...postIndexes
        .filter(idx => idx.name !== '_id_')
        .map(idx => ({
          collection: 'posts',
          name: idx.name,
          key: idx.key,
          type: idx.unique ? 'unique' : idx.key._fts ? 'text' : 'standard'
        })),
      ...userIndexes
        .filter(idx => idx.name !== '_id_')
        .map(idx => ({
          collection: 'users',
          name: idx.name,
          key: idx.key,
          type: idx.unique ? 'unique' : 'standard'
        }))
    ];

    res.json({
      success: true,
      message: 'Indexes created successfully',
      indexes: createdIndexes
    });
  } catch (error) {
    console.error('Error creating indexes:', error);
    res.status(500).json({ error: 'Failed to create indexes' });
  }
});

// Drop all user-created indexes (public access for educational/demo purposes)
app.post('/performance/indexes/drop-all', async (req: Request, res: Response) => {
  try {
    const result = await indexManager.dropAllUserIndexes();
    res.json({
      success: true,
      message: `Dropped ${result.dropped.length} indexes. Kept ${result.kept.length} system indexes.`,
      dropped: result.dropped,
      kept: result.kept
    });
  } catch (error) {
    console.error('Error dropping indexes:', error);
    res.status(500).json({ error: 'Failed to drop indexes' });
  }
});

// Analyze specific query
app.post('/performance/analyze', requireAuth, async (req: Request, res: Response) => {
  try {
    if (req.session.user?.role !== 'author') {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const { collection, filter, sort, limit } = req.body;
    const result = await queryAnalyzer.analyzeQuery(
      collection,
      filter,
      { sort, limit }
    );

    res.json(result);
  } catch (error) {
    console.error('Error analyzing query:', error);
    res.status(500).json({ error: 'Failed to analyze query' });
  }
});

// Clear cache (public access for educational/demo purposes)
app.post('/performance/cache/clear', async (req: Request, res: Response) => {
  try {
    const { collection } = req.body;

    if (collection) {
      cache.clearCollection(collection);
      res.json({ success: true, message: `Cache cleared for ${collection}` });
    } else {
      cache.clear();
      res.json({ success: true, message: 'All cache cleared' });
    }
  } catch (error) {
    console.error('Error clearing cache:', error);
    res.status(500).json({ error: 'Failed to clear cache' });
  }
});

// ============ SEARCH ROUTE ============

app.get('/search', async (req: Request, res: Response) => {
  try {
    const { q, author, tag, startDate, endDate, sortBy, sortOrder, page } = req.query;

    let results = null;
    if (q || author || tag || startDate || endDate) {
      results = await postModel.search({
        query: q as string || '',
        author: author as string || '',
        tag: tag as string || '',
        startDate: startDate as string || null,
        endDate: endDate as string || null,
        sortBy: sortBy as string || 'createdAt',
        sortOrder: sortOrder as string || 'desc',
        page: parseInt(page as string) || 1,
        limit: POSTS_PER_PAGE
      });
    }

    app.render('search', {
      query: q || '',
      filters: { author, tag, startDate, endDate, sortBy: sortBy || 'createdAt', sortOrder: sortOrder || 'desc' },
      results,
      user: req.session.user
    }, (err, html) => {
      if (err) {
        console.error('Error rendering search:', err);
        req.session.error = 'Failed to search posts';
        res.redirect('/');
        return;
      }
      res.render('layout', { body: html, title: 'Search Posts' });
    });
  } catch (error) {
    console.error('Error searching posts:', error);
    req.session.error = 'Failed to search posts';
    res.redirect('/');
  }
});
