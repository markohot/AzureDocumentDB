# Kubernetes Deployment Files

This directory contains Kubernetes manifests for deploying the Openpage application and DocumentDB to a Kubernetes cluster using the **Microsoft DocumentDB Kubernetes Operator**.

## Files Overview

### DocumentDB (Database)
- `documentdb-secrets.yaml` - Credentials for DocumentDB (username/password)
- `documentdb-cluster.yaml` - DocumentDB cluster configuration (PostgreSQL-based with MongoDB API)

### Application
- `app-secrets.yaml` - Connection string (port 10260) and session secret
- `app-deployment.yaml` - Application deployment (2 replicas with health checks)
- `app-service.yaml` - LoadBalancer service for external access

## Architecture

DocumentDB uses a two-layer architecture:
```
Application → MongoDB Wire Protocol (10260) → DocumentDB Gateway → PostgreSQL Storage
```

This provides MongoDB API compatibility with PostgreSQL's ACID guarantees.

## Quick Start

### Prerequisites
1. Minikube or any Kubernetes cluster
2. kubectl configured
3. Helm 3.x (required for operator installation)
4. cert-manager (required by DocumentDB operator)

### Deploy Everything

```bash
# 1. Start Minikube
minikube start --memory=4096 --cpus=2

# 2. Install cert-manager using Helm (required)
helm repo add jetstack https://charts.jetstack.io
helm repo update
helm install cert-manager jetstack/cert-manager \
  --namespace cert-manager \
  --create-namespace \
  --set installCRDs=true
kubectl wait --for=condition=ready pod \
  -l app.kubernetes.io/instance=cert-manager \
  -n cert-manager \
  --timeout=120s

# 3. Build app image in Minikube
eval $(minikube docker-env)
docker build -t openpage:latest ..

# 4. Install Microsoft DocumentDB Operator
kubectl create namespace documentdb-operator
helm install documentdb-operator \
  oci://ghcr.io/microsoft/documentdb-operator \
  --namespace documentdb-operator \
  --create-namespace

# Wait for operator deployment to be ready
kubectl wait --for=condition=available deployment/documentdb-operator \
  -n documentdb-operator \
  --timeout=120s

# 5. Deploy DocumentDB
kubectl create namespace documentdb
kubectl apply -f documentdb-secrets.yaml
kubectl apply -f documentdb-cluster.yaml

# Wait for DocumentDB to be ready (5-10 minutes for first deployment)
kubectl get documentdb -n documentdb --watch

# 6. Deploy Application
kubectl create namespace openpage
kubectl apply -f app-secrets.yaml
kubectl apply -f app-deployment.yaml
kubectl apply -f app-service.yaml

# 7. Access the application
minikube service openpage -n openpage --url
# Or use port forwarding:
kubectl port-forward -n openpage svc/openpage 3001:80
```

## Deployment Details

### DocumentDB Configuration

**Deployment**: Single-node for Minikube (scale to multi-node in production)

**Services Created**:
- `documentdb-service-documentdb-cluster` (port 10260) - MongoDB API endpoint
- `documentdb-cluster-rw/ro/r` (port 5432) - PostgreSQL internal endpoints

**Resources**:
- Storage: 5Gi persistent volume per instance
- CPU/Memory: Managed automatically by operator

**Architecture**:
- API Version: `db.microsoft.com/preview` (operator in preview)
- Port: 10260 (DocumentDB MongoDB-compatible)
- Auth: SCRAM-SHA-256
- TLS: Required (self-signed cert OK for dev)
- Replica Set: rs0

**Connection String** (internal):
```
mongodb://admin:admin123!@documentdb-service-documentdb-cluster.documentdb.svc.cluster.local:10260/openpage?directConnection=true&authMechanism=SCRAM-SHA-256&tls=true&tlsAllowInvalidCertificates=true&replicaSet=rs0
```

**Key Differences from MongoDB**:
- Service name pattern: `documentdb-service-{cluster-name}`
- Port: 10260 (not 27017)
- Auth mechanism: SCRAM-SHA-256 required
- TLS: Always required
- Replica set parameter: `replicaSet=rs0` required

### Application Configuration

**Replicas**: 2 pods for load balancing

**Health Checks**:
- Liveness probe: `/health` endpoint
- Readiness probe: `/health` endpoint

**Resources per pod**:
- CPU: 250m request, 500m limit
- Memory: 256Mi request, 512Mi limit

## Common Operations

### View Logs
```bash
# Application logs
kubectl logs -n openpage -l app=openpage -f

# DocumentDB pod logs (both containers)
kubectl logs -n documentdb documentdb-cluster-1 --all-containers=true -f

# DocumentDB gateway logs only (MongoDB API layer)
kubectl logs -n documentdb documentdb-cluster-1 -c documentdb-gateway -f

# PostgreSQL storage logs only
kubectl logs -n documentdb documentdb-cluster-1 -c postgres -f
```

### Scale Application
```bash
# Scale up to 5 replicas
kubectl scale deployment openpage --replicas=5 -n openpage

# Scale down to 1
kubectl scale deployment openpage --replicas=1 -n openpage
```

### Update Application
```bash
# Rebuild image
eval $(minikube docker-env)
docker build -t openpage:v2 ..

# Update deployment
kubectl set image deployment/openpage openpage=openpage:v2 -n openpage

# Watch rollout
kubectl rollout status deployment/openpage -n openpage
```

### Restart Pods
```bash
# Restart application
kubectl rollout restart deployment/openpage -n openpage

# Restart DocumentDB (delete pod, Kubernetes will recreate)
kubectl delete pod -n documentdb documentdb-cluster-1
```

### Debug
```bash
# Get shell in app pod
kubectl exec -it -n openpage deployment/openpage -- sh

# Connect to DocumentDB
kubectl run -it --rm mongo-client \
  --image=mongo:7 \
  --restart=Never \
  -n documentdb -- \
  mongosh "mongodb://admin:admin123!@documentdb-service-documentdb-cluster.documentdb.svc.cluster.local:10260/openpage?directConnection=true&authMechanism=SCRAM-SHA-256&tls=true&tlsAllowInvalidCertificates=true&replicaSet=rs0"

# Check events
kubectl get events -n openpage --sort-by='.lastTimestamp'

# Check DocumentDB status
kubectl get documentdb -n documentdb
kubectl describe documentdb documentdb-cluster -n documentdb
```

## Security Notes

⚠️ **WARNING**: The secrets in this directory use default passwords for demonstration purposes.

**For production**:

1. **Update Docker Base Image Regularly**:
   - The Dockerfile uses `node:20.11.1-alpine3.19` for security
   - Check for updates: https://hub.docker.com/_/node
   - Update to latest patch version regularly
   - Scan images with `docker scan openpage:latest`

2. **Change All Default Passwords**:
   - Update all passwords in `documentdb-secrets.yaml`
   - Change `SESSION_SECRET` in `app-secrets.yaml`
   - Use strong, randomly generated passwords

3. **External Secret Management**:
   - Use Vault, AWS Secrets Manager, Azure Key Vault, or GCP Secret Manager
   - Never commit real secrets to git
   - Rotate secrets regularly

4. **Enable Network Policies**:
   - Restrict pod-to-pod communication
   - Only allow necessary ingress/egress

5. **Use TLS for Database Connections**:
   - Enable TLS in DocumentDB cluster
   - Update connection string to use `ssl=true`

6. **Run Security Scans**:
   ```bash
   # Scan Docker image for vulnerabilities
   docker scan openpage:latest

   # Scan Kubernetes manifests
   kubectl kube-score score app-deployment.yaml
   ```

## Cleanup

```bash
# Delete application
kubectl delete namespace openpage

# Delete DocumentDB
kubectl delete namespace documentdb

# Stop Minikube
minikube stop

# Delete cluster
minikube delete
```

## Troubleshooting

### Pods not starting
```bash
# Check pod status
kubectl get pods -n openpage
kubectl describe pod -n openpage <pod-name>

# Check logs
kubectl logs -n openpage <pod-name>
```

### Can't connect to DocumentDB
```bash
# Verify DocumentDB is ready
kubectl get documentdb -n documentdb

# Check service (should be named documentdb-cluster-preview)
kubectl get svc -n documentdb

# Test connection from app pod (port 10260, not 27017)
kubectl exec -it -n openpage deployment/openpage -- \
  nc -zv documentdb-cluster-preview.documentdb.svc.cluster.local 10260

# Check operator logs
kubectl logs -n documentdb-operator -l app.kubernetes.io/name=documentdb-operator

# Check DocumentDB pod logs
kubectl logs -n documentdb documentdb-cluster-preview-0
```

### Image pull errors
```bash
# Ensure you're using Minikube's Docker daemon
eval $(minikube docker-env)

# Rebuild image
docker build -t openpage:latest ..

# Verify image exists
docker images | grep openpage

# Ensure imagePullPolicy is "Never" in app-deployment.yaml
```

## Advanced Topics

See [Chapter 11: Kubernetes Deployment](../docs/DG-11-Kubernetes-Deployment.md) for:
- Horizontal Pod Autoscaling
- Network Policies
- Resource Quotas
- Monitoring with Prometheus/Grafana
- Blue-Green deployments
- Disaster recovery

## Cloud Provider Differences

### AWS EKS
- Change `LoadBalancer` to use AWS-specific annotations
- Use EBS for persistent volumes
- Configure IAM roles for service accounts

### Azure AKS
- Change `LoadBalancer` to use Azure annotations
- Use Azure Disks for persistent volumes
- Configure Managed Identity

### Google GKE
- Change `LoadBalancer` to use GCP annotations
- Use GCE Persistent Disks
- Configure Workload Identity

The core manifests remain the same!