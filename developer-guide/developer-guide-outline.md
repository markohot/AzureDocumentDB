### Chapter 1: DocumentDB Overview
**DocumentDB Concepts:** Architecture, Features, Use Cases
- What is DocumentDB and why use it
- MongoDB API compatibility explained
- DocumentDB vs MongoDB comparison
- Key features: BSON support, PostgreSQL foundation, portability
- Links to official documentation for deep dives
- When to use DocumentDB (use case scenarios)

### Chapter 2: DocumentDB API Quick Reference
**DocumentDB API:** Quick reference guide for documentdb_api functions
- Introduction to `documentdb_api` schema
- Document operations (CRUD): `insert_one()`, `insert()`, `find_cursor_first_page()`, `update()`, `delete()`
- Collection management: `create_collection()`, `drop_collection()`, `list_collections_cursor_first_page()`
- Database operations: `list_databases()`, `db_stats()`, `drop_database()`
- Index management: `create_indexes_background()`, `drop_indexes()`, `list_indexes_cursor_first_page()`
- Aggregation: `aggregate_cursor_first_page()`, `count_query()`, `distinct_query()`
- User management: `create_user()`, `update_user()`, `drop_user()`, `users_info()`

### Chapter 3: Basic CRUD with psql
**DocumentDB Features:** Direct SQL access, CRUD via psql, Aggregation, User management, Dual protocol access
**Note:** Hands-on tutorial using the documentdb_api functions from Chapter 2
- Connect to DocumentDB via psql using Docker exec
- Understand DocumentDB architecture (PostgreSQL + MongoDB layers)
- Create blog database and posts collection (foundation for Openpage)
- Perform CRUD operations: `insert_one()`, `find_cursor_first_page()`, `update()`, `delete()`
- Use DocumentDB operators (`$inc`, `$push`, `$set`) through SQL
- Execute aggregation pipelines and analytics queries
- Manage users with role-based permissions
- Visualize data in MongoDB Compass (dual-protocol access)
- Jupyter notebook with bash magic for interactive SQL experimentation

### Chapter 4: Project Setup & Basic UI
**DocumentDB Features:** Connection, Document schema, Basic UI components
- Initialize Next.js project with TypeScript
- Set up DocumentDB connection
- Create Post schema (title, content, author, createdAt)
- Build UI components for posts (create, view, edit, delete)
- Implement basic data flow between UI and DocumentDB

### Chapter 5: User Authentication
**DocumentDB Features:** Basic documents, Document references
- Create User schema (email, password_hash, name)
- Implement authentication (email/password)
- Add authorId reference to posts
- Associate posts with authors by ID
- Build basic author profile pages
- Query posts by authorId

### Chapter 6: Tags & Categories
**DocumentDB Features:** Array fields, Array queries
- Add tags array field to Post schema
- Build UI to add/edit tags on posts
- Create categories **collection**
- Implement tag-based filtering with `$in` operator
- Query posts by single or multiple tags

### Chapter 7: Rich Content & Comments
**DocumentDB Features:** Nested documents, Embedded arrays
- Add rich text editor for post content
- Implement comments system (nested document structure)
- Add reply functionality (embedded arrays within comments)
- Add timestamps to comments and replies
- Build comment UI with nested reply display

### Chapter 8: Analytics & Metrics
**DocumentDB Features:** Atomic updates, Aggregation
- Add view counter field to posts (track with `$inc` operator)
- Add reading time tracking
- Build analytics dashboard using aggregation pipelines
- Display popular posts (aggregation by views)
- Display author statistics (aggregation by author)

### Chapter 9: Search & Filtering
**DocumentDB Features:** Text search, Aggregation pipelines
- Implement full-text search for posts
- Add filtering by author and date range
- Implement pagination
- Build aggregation pipeline for search results
- Create search UI with filters

### Chapter 10: Performance & Monitoring
**DocumentDB Features:** Indexing, Query optimization
- Create indexes for common queries (tags, authorId, createdAt)
- Analyze query performance using explain plans
- Monitor index usage with MongoDB Compass
- Optimize existing aggregation pipelines
- Implement caching layer for frequent queries
- Apply query performance best practices

### Chapter 11: Kubernetes Deployment
**DocumentDB Features:** Replica sets, High availability
- Containerize the Next.js application
- Set up Minikube locally
- **Tool Showcase:** Deploy DocumentDB using documentdb-kubernetes-operator
- Configure replica sets
- Demonstrate portability (dev to production)

### Chapter 12: Azure DocumentDB Deployment
**DocumentDB Features:** Cloud migration, Managed DocumentDB service, Production scaling
- Create Azure DocumentDB instance
- Migrate data from local DocumentDB to Azure Cosmos DB
- Update Next.js connection strings for Azure
- Configure authentication and network security
- Set up automated backups and point-in-time restore
- Monitor performance with Azure Monitor
- Demonstrate vertical and horizontal scaling
- Compare open-source DocumentDB vs Azure DocumentDB
