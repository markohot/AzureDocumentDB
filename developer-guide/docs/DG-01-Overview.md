# Chapter 1: DocumentDB Overview

## What is DocumentDB?

**DocumentDB** is an open-source, MongoDB-compatible document-oriented database engine built on **PostgreSQL**. It currently powers Microsoft’s managed cloud service **Azure DocumentDB**, formerly known as vCore-based Azure Cosmos DB for MongoDB.

It extends PostgreSQL through a small set of extensions that add:

- **Native BSON (binary JSON)** types and operators
- **Support for the MongoDB wire protocol**, enabling applications that use MongoDB drivers
- **Advanced indexing and vector search** capabilities for AI and retrieval-augmented generation (RAG) workloads

DocumentDB can run locally (Docker, containers, Kubernetes), in self-managed environments, or as the fully managed **Azure DocumentDB** cloud service. It is governed under **The Linux Foundation** and released under the **MIT license**.

## Why Use DocumentDB?

### Unified development, deployment, and operational flexibility

DocumentDB provides the same engine across development and production environments. Teams can build locally and deploy consistently across Kubernetes, VMs, and multiple cloud providers—or choose the managed Azure DocumentDB service for simplicity and enterprise-grade uptime.

### Open source governance and portability

DocumentDB is fully open source and community-governed. Its MIT license enables unrestricted adoption, long-term stability, and freedom from proprietary constraints.

### PostgreSQL foundation with document-native capabilities

Because it builds on proven PostgreSQL architecture, DocumentDB inherits:

- ACID transactions
- Durable storage
- Mature tooling and operational reliability

At the same time, it offers a document model with native BSON support, making it ideal for semi-structured or rapidly evolving data.

### Built-in vector search for AI

DocumentDB includes **DiskANN-based vector indexing** for fast semantic search, hybrid search, and RAG scenarios—without requiring an additional search service.

### Managed service advantages on Azure

When used as Azure DocumentDB, developers gain:

- Linear, predictable pricing
- Elastic autoscaling
- Multi-region replication
- 99.995% availability SLA
- Integration with Microsoft Entra ID and Azure networking

## MongoDB API Compatibility

DocumentDB supports:

- MongoDB drivers (5.0+)
- The MongoDB query language
- BSON documents
- Aggregation pipeline support

This allows applications built on the MongoDB ecosystem to run with minimal friction, reducing migration overhead for teams evaluating DocumentDB for new deployments or modernization projects.

## Key Features

- **PostgreSQL Foundation** – leverages PostgreSQL’s proven durability, ACID transactions, and toolchain.
- **Native BSON Execution** – stores and queries hierarchical JSON-like data without translation layers.
- **MongoDB Compatibility** – reuse drivers, connectors, and frameworks instantly.
- **Elastic Autoscaling** – compute scales automatically to match workload demand.
- **Multi-Region Replication & 99.995% SLA** – global HA for mission-critical apps.
- **Enterprise Security** – Microsoft Entra ID integration, encryption at rest, private networking.
- **Vector and Hybrid Search** – DiskANN-based ANN search and Reciprocal Rank Fusion for AI and semantic applications.
- **Open Governance and Community** – collaborative development via GitHub and active Discord community.

## When to Use DocumentDB

Choose DocumentDB when you need:

- A document database with strong PostgreSQL reliability
- API compatibility with MongoDB
- Portable, cloud-agnostic deployment
- Integrated vector search for AI workloads
- Transparent, predictable pricing with an optional managed service

DocumentDB’s portable architecture delivers consistent performance from development to production. Teams can build locally with familiar tooling, run on Kubernetes across multi-cloud environments, and seamlessly scale to Azure DocumentDB’s managed service. This approach eliminates environment-specific configurations and reduces DevOps overhead while maintaining full MongoDB API compatibility.
