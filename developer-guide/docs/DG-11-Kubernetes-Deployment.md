# Chapter 11: Kubernetes Deployment

## Introduction

In Chapter 10, we optimized query performance with indexes and monitoring. Now we'll deploy our blog application to production using Kubernetes. This chapter covers containerizing the Express.js app with Docker, setting up a local Kubernetes cluster with Minikube, deploying DocumentDB using the official Kubernetes operator, and managing configuration with Secrets and ConfigMaps.

This is a deployment-focused chapter demonstrating how to run the blog application and DocumentDB in a containerized, orchestrated environment.

## Prerequisites

Install required tools:

```bash
# Verify Docker Desktop
docker --version

# Install Minikube
# macOS
brew install minikube

# Windows (with Chocolatey)
choco install minikube

# Linux
curl -LO https://storage.googleapis.com/minikube/releases/latest/minikube-linux-amd64
sudo install minikube-linux-amd64 /usr/local/bin/minikube

# Install kubectl (usually comes with Minikube)
kubectl version --client

# Install helm
# macOS
brew install helm

# Windows (with Chocolatey)
choco install kubernetes-helm

# Linux
curl https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash

# Verify Helm
helm version
```

Start Minikube and install cert-manager:

```bash
# Start Minikube
minikube start

# Install cert-manager (required by DocumentDB operator)
helm repo add jetstack https://charts.jetstack.io
helm repo update
helm install cert-manager jetstack/cert-manager \
  --namespace cert-manager \
  --create-namespace \
  --set installCRDs=true

# Wait for cert-manager to be ready
kubectl wait --for=condition=ready pod \
  -l app.kubernetes.io/instance=cert-manager \
  -n cert-manager \
  --timeout=120s
```

## Step 1: Containerize the Application

Add health check endpoint to `server.ts`:

```typescript
// Health check endpoint for Kubernetes probes
app.get('/health', (req: Request, res: Response) => {
  res.status(200).json({ status: 'healthy', timestamp: new Date().toISOString() });
});
```

Build and test the Docker image:

```bash
cd developer-guide/app

# Build the Docker image
docker build -t openpage:latest .

# Test the image locally (requires DocumentDB running on host)
docker run -p 3001:3001 \
  -e DOCUMENTDB_URI=mongodb://<YOUR_USERNAME>:<YOUR_PASSWORD>@host.docker.internal:10260/openpage?directConnection=true&authMechanism=SCRAM-SHA-256&tls=true&tlsAllowInvalidCertificates=true \
  -e SESSION_SECRET=test-secret \
  openpage:latest

# Visit http://localhost:3001 to verify
```

**Note**: `host.docker.internal` allows Docker containers to access services on your host machine (port 10260 for DocumentDB).

## Step 2: Set Up Minikube

Start cluster and build image in Minikube's Docker daemon:

```bash
# Start Minikube with sufficient resources
minikube start --memory=4096 --cpus=2

# Use Minikube's Docker daemon
eval $(minikube docker-env)

# Build image in Minikube
cd developer-guide/app
docker build -t openpage:latest .
```

## Step 3: Deploy DocumentDB with Kubernetes Operator

Install the Microsoft DocumentDB operator to manage DocumentDB instances:

```bash
# Add DocumentDB Helm repository
helm repo add documentdb https://documentdb.github.io/documentdb-kubernetes-operator
helm repo update

# Install the operator (automatically installs CloudNativePG dependency in cnpg-system namespace)
helm install documentdb-operator documentdb/documentdb-operator \
  --namespace documentdb-operator \
  --create-namespace \
  --wait

# Verify operator deployment is ready
kubectl wait --for=condition=available deployment/documentdb-operator \
  -n documentdb-operator \
  --timeout=120s
```

### Verify Operator Installation

```bash
# Check operator pod is running
kubectl get pods -n documentdb-operator

# Should see something like:
# NAME                                   READY   STATUS    RESTARTS   AGE
# documentdb-operator-7d6f8b9c5d-xyz12   1/1     Running   0          60s

# Check CRDs are installed
kubectl get crd | grep documentdb

# Should see:
# documentdbs.db.microsoft.com
```

### Configuration Files

- **`k8s/documentdb-secrets.yaml`** - DocumentDB credentials (username/password)
- **`k8s/documentdb-cluster.yaml`** - DocumentDB custom resource defining nodeCount, storage (5Gi), and replica set configuration

Deploy DocumentDB cluster:

```bash
# Create namespace for DocumentDB
kubectl create namespace documentdb

# Create secrets first
kubectl apply -f k8s/documentdb-secrets.yaml

# Deploy DocumentDB cluster
kubectl apply -f k8s/documentdb-cluster.yaml

# Watch the deployment (takes 5-10 minutes for first deployment)
kubectl get documentdb -n documentdb --watch

# Check pods (you'll see combined DocumentDB + PostgreSQL pod)
kubectl get pods -n documentdb

# You should see a pod like:
# NAME                   READY   STATUS    RESTARTS   AGE
# documentdb-cluster-1   2/2     Running   0          5m
```

**Key Points:**

- Pod contains 2 containers: DocumentDB gateway (MongoDB API on port 10260) + PostgreSQL storage (port 5432)
- Service name pattern: `documentdb-service-{cluster-name}`
- Connection string uses port 10260 (not 27017), SCRAM-SHA-256 auth, TLS with replicaSet=rs0

## Step 4: Deploy the Application

### Configuration Files

- **`k8s/app-secrets.yaml`** - DocumentDB connection string (port 10260, SCRAM-SHA-256, replicaSet=rs0) and session secret
- **`k8s/app-deployment.yaml`** - Deployment with 2 replicas, health probes, and resource limits
- **`k8s/app-service.yaml`** - LoadBalancer service exposing port 80→3001

Deploy the application:

```bash
# Create namespace
kubectl create namespace openpage

# Apply all configurations
kubectl apply -f k8s/app-secrets.yaml
kubectl apply -f k8s/app-deployment.yaml
kubectl apply -f k8s/app-service.yaml

# Check deployment status
kubectl get deployments -n openpage
kubectl get pods -n openpage
kubectl get svc -n openpage

# Get the application URL
minikube service openpage -n openpage --url

# Or use port forwarding
kubectl port-forward -n openpage svc/openpage 3001:80

# Visit http://localhost:3001
```

## Step 5: Test Scaling and High Availability

Test pod auto-recovery and horizontal scaling:

```bash
# Delete pod to test auto-restart
kubectl delete pod -n openpage $(kubectl get pods -n openpage -o name | head -1)
kubectl get pods -n openpage --watch

# Scale application
kubectl scale deployment openpage --replicas=5 -n openpage
```

## Step 6: Access DocumentDB

Connect to DocumentDB from within the cluster:

```bash
# Launch mongosh client
kubectl run -it --rm mongo-client \
  --image=mongo:7 \
  --restart=Never \
  -n documentdb -- \
  mongosh "mongodb://<YOUR_USERNAME>:<YOUR_PASSWORD>@documentdb-service-documentdb-cluster.documentdb.svc.cluster.local:10260/openpage?directConnection=true&authMechanism=SCRAM-SHA-256&tls=true&tlsAllowInvalidCertificates=true&replicaSet=rs0"

# Query data
show dbs
use openpage
db.posts.find().limit(5)
```

## Step 7: Rolling Updates

Update application with zero downtime:

```bash
# Rebuild image with new tag
eval $(minikube docker-env)
cd developer-guide/app
docker build -t openpage:v2 .

# Update deployment
kubectl set image deployment/openpage openpage=openpage:v2 -n openpage

# Rollback if needed
kubectl rollout undo deployment/openpage -n openpage
```

## Cleanup

```bash
kubectl delete namespace openpage documentdb
minikube delete
```

---

## What We Learned

You have now:

- **Containerized the application** - Created a Docker image for the Express.js blog application
- **Set up Kubernetes locally** - Installed Minikube and kubectl for local cluster development
- **Deployed DocumentDB with operator** - Used the official Kubernetes operator to manage DocumentDB instances
- **Managed secrets securely** - Stored connection strings and credentials in Kubernetes Secrets
- **Configured health checks** - Added liveness and readiness probes for pod management
- **Scaled applications** - Horizontally scaled application pods with kubectl
- **Performed rolling updates** - Deployed new versions with zero downtime
- **Connected to DocumentDB** - Used mongosh client within the cluster to query data

This completes the DocumentDB Developer Guide! You've built a full-featured blogging platform demonstrating DocumentDB's core capabilities—from basic CRUD operations through advanced features like aggregation pipelines, search, performance optimization, and production deployment.
