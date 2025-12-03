---
sectiontitle: "Introducing the Open Source DocumentDB Project"
section: 03
outline:
  - Origins: the database engine behind vCore-based Azure Cosmos DB for MongoDB.
  - Project goals: open governance, freedom, portability, compatibility.
  - Open source as a foundation for trust, transparency, and innovation.
  - Include the high-level developer flow
  - deploy via clustering
  - Key Benefits for Developers
  - Walkthrough of these scenarios:
    - Postgres Developer, maybe I should use DocumentDB?
    - An actual walkthrough of pulling the DocumentDB from a JS application, and then the steps to deploy the project using containers?
    - Setting up a cluster and deploying that cluster to both Azure (and GCP)?
    - Do we do a Hybrid example here or do we move it down into #8
---


# 03. Introducing the Open-Source DocumentDB Project

DocumentDB is the open-source evolution of the database engine that has powered vCore-based Azure Cosmos DB for MongoDB for the past two years^[[2](#ref2)]^. It is implemented as three extensions^[[6](#ref6)]^ for the PostgreSQL engine that provide native BSON data types and operations, along with a public API surface compatible with MongoDB. The project emerged from the need for an open-source NoSQL database engine.

DocumentDB joined the Linux Foundation to drive developer engagement and innovation. Foundation stewardship ensures transparent governance^[[4](#ref4)]^ and a developer-first ethos, guided by three core pillars: freedom, portability, and compatibility.

**Freedom**: Use DocumentDB for personal projects, startups, or large enterprises without lock-in or restrictive license terms. It can be forked, modified, and run anywhere, empowering incremental adoption while maintaining control in the cloud, on premises, or both.

**Portability**: The engine's portability lets users take their workloads anywhere, from containers on development machines to Kubernetes clusters in multi-cloud and hybrid environments.

**Compatibility**: DocumentDB “meets developers where they are” with familiar document data models and wire-protocol compatibility for MongoDB-style workloads, so existing tools, drivers, and skills remain useful. Teams can focus on shipping features instead of learning yet another API.

As a Linux Foundation–hosted project, DocumentDB promotes transparency and open governance. The project's aim is to establish the DocumentDB API as the lingua franca for NoSQL document databases, replacing today's patchwork of interfaces with a single, familiar standard that enables consistent application development across database instances.
