---
sectiontitle: "Executive Summary"
section: 01
outline:
  - Brief introduction to the open source DocumentDB project
    - Lower TCO and developer-first under Linux Foundation stewardship and MIT license.
    - The renaming of vCore-based Azure Cosmos DB for MongoDB to Azure DocumentDB.
  - Why this matters for developers, enterprises, and the open-source community.
    - Capabilities and AI readiness
  - Summary of benefits of building and deploying apps on Azure DocumentDB.
    - Advantage of PostgreSQL with a familiar API surface instead of reinventing the wheel.
  - Enterprise ready capabilities of Azure DocumentDB
---

```{=openxml}
<w:p><w:r><w:br w:type="page"/></w:r></w:p>
```

# 01. Executive Summary

DocumentDB^[[1](#ref1)]^ is an open-source MongoDB-compatible portable document database platform with first-class document operations and flexible data modeling. Since November 2023^[[2](#ref2)]^, this engine has powered Azure's managed service—Azure DocumentDB (formerly the vCore-based Azure Cosmos DB for MongoDB)—bringing the familiar document database model to enterprise workloads.

In August 2025, DocumentDB joined The Linux Foundation with the permissive MIT license^[[3](#ref3)]^, reinforcing vendor-neutral governance^[[4](#ref4)]^ and a developer-first ethos. This creates a unique opportunity for organizations to consolidate their document database infrastructure around a single open-source platform that works consistently across environments.

DocumentDB's portable architecture delivers consistent performance from development to production. Teams can build locally with familiar tooling, run on Kubernetes across multi-cloud environments, and seamlessly scale to Azure DocumentDB's managed service. This approach eliminates environment-specific configurations and reduces DevOps overhead while maintaining full MongoDB API compatibility.

Deployed as Azure DocumentDB, the platform provides enterprise-grade reliability with:

- **99.995% availability SLA**^[[5](#ref5)]^ across compute, replication, networking, and storage
- **Multi-region replication** for global applications
- **Microsoft Entra ID integration** for centralized authentication
- **Customer-managed keys** via Azure Key Vault for data sovereignty
- **Elastic autoscaling** that reduces over-provisioning costs and operational overhead

Implemented as PostgreSQL extensions with native BSON and MongoDB API compatibility, DocumentDB delivers reliable performance at scale with:

- **Native BSON execution** with advanced indexing
- **Vector search capabilities** for AI workloads
- **Flexible document operations** supporting complex data structures 

These strengths enable modern applications that range from retrieval-augmented generation to autonomous agents requiring fast, context-aware data processing.

DocumentDB delivers open-source flexibility, while Azure DocumentDB adds enterprise reliability. Develop anywhere, deploy everywhere—from local Kubernetes to Azure's managed service with enterprise-grade uptime guarantees, comprehensive security, and seamless scaling for AI workloads.
