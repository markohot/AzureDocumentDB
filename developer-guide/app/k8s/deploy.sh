#!/bin/bash

# Kubernetes Deployment Script for Openpage with DocumentDB
# This script automates the entire deployment process

set -e  # Exit on any error

echo "==========================================="
echo "Openpage + DocumentDB Kubernetes Deployment"
echo "Using Microsoft DocumentDB Operator"
echo "==========================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if Minikube is installed
if ! command -v minikube &> /dev/null; then
    echo -e "${RED}Error: Minikube is not installed${NC}"
    echo "Install from: https://minikube.sigs.k8s.io/docs/start/"
    exit 1
fi

# Check if kubectl is installed
if ! command -v kubectl &> /dev/null; then
    echo -e "${RED}Error: kubectl is not installed${NC}"
    echo "Install from: https://kubernetes.io/docs/tasks/tools/"
    exit 1
fi

# Check if Helm is installed
if ! command -v helm &> /dev/null; then
    echo -e "${RED}Error: Helm is not installed${NC}"
    echo "Install from: https://helm.sh/docs/intro/install/"
    exit 1
fi

echo -e "${GREEN}✓ All required tools are installed${NC}"
echo ""

# Step 1: Start or verify Minikube
echo "Step 1: Starting Minikube cluster..."
echo "-------------------------------------"

if minikube status &> /dev/null; then
    echo -e "${YELLOW}Minikube is already running${NC}"
else
    echo "Starting Minikube with 4GB RAM and 2 CPUs..."
    minikube start --memory=4096 --cpus=2
    echo -e "${GREEN}✓ Minikube started${NC}"
fi

# Verify kubectl can connect
echo "Verifying kubectl connection..."
if kubectl cluster-info &> /dev/null; then
    echo -e "${GREEN}✓ kubectl connected to cluster${NC}"
else
    echo -e "${RED}Error: kubectl cannot connect to cluster${NC}"
    exit 1
fi

echo ""

# Step 2: Install cert-manager (required by DocumentDB operator)
echo "Step 2: Installing cert-manager..."
echo "-----------------------------------"

if helm list -n cert-manager 2>/dev/null | grep -q cert-manager; then
    echo -e "${YELLOW}cert-manager is already installed${NC}"
else
    echo "Installing cert-manager using Helm (required by DocumentDB operator)..."

    # Add jetstack Helm repository
    if helm repo list | grep -q jetstack; then
        echo "jetstack Helm repo already added"
    else
        echo "Adding jetstack Helm repository..."
        helm repo add jetstack https://charts.jetstack.io
    fi

    helm repo update

    # Install cert-manager with CRDs
    helm install cert-manager jetstack/cert-manager \
      --namespace cert-manager \
      --create-namespace \
      --set installCRDs=true

    echo "Waiting for cert-manager to be ready..."
    kubectl wait --for=condition=ready pod \
      -l app.kubernetes.io/instance=cert-manager \
      -n cert-manager \
      --timeout=120s
    echo -e "${GREEN}✓ cert-manager installed${NC}"
fi

echo ""

# Step 3: Configure Docker to use Minikube's daemon
echo "Step 3: Configuring Docker environment..."
echo "-----------------------------------------"
echo -e "${YELLOW}Setting up Docker to use Minikube's daemon${NC}"
eval $(minikube docker-env)
echo -e "${GREEN}✓ Docker environment configured${NC}"
echo ""

# Step 4: Build Docker image
echo "Step 4: Building Docker image..."
echo "--------------------------------"
echo "Building openpage:latest in Minikube's Docker daemon..."

cd ..  # Go to app directory
if docker build -t openpage:latest .; then
    echo -e "${GREEN}✓ Docker image built successfully${NC}"
else
    echo -e "${RED}Error: Docker build failed${NC}"
    exit 1
fi

# Verify image exists
if docker images | grep -q openpage; then
    echo -e "${GREEN}✓ Image 'openpage:latest' is available in Minikube${NC}"
else
    echo -e "${RED}Error: Image not found after build${NC}"
    exit 1
fi

cd k8s  # Return to k8s directory
echo ""

# Step 4: Install cert-manager (required by DocumentDB operator)
echo "Step 4: Installing cert-manager..."
echo "-----------------------------------"

if kubectl get namespace cert-manager &> /dev/null; then
    echo -e "${YELLOW}cert-manager namespace already exists${NC}"
else
    echo "Installing cert-manager (required by DocumentDB operator)..."
    kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/v1.13.0/cert-manager.yaml

    echo "Waiting for cert-manager to be ready..."
    kubectl wait --for=condition=ready pod -l app.kubernetes.io/instance=cert-manager -n cert-manager --timeout=120s
    echo -e "${GREEN}✓ cert-manager installed${NC}"
fi

echo ""

# Step 5: Install Microsoft DocumentDB Operator
echo "Step 5: Installing Microsoft DocumentDB Operator..."
echo "----------------------------------------------------"

# Create documentdb-operator namespace
if kubectl get namespace documentdb-operator &> /dev/null; then
    echo "Namespace 'documentdb-operator' already exists"
else
    echo "Creating namespace 'documentdb-operator'..."
    kubectl create namespace documentdb-operator
fi

# Check if operator is already installed
if helm list -n documentdb-operator | grep -q documentdb-operator; then
    echo -e "${YELLOW}DocumentDB operator already installed${NC}"
else
    echo "Installing Microsoft DocumentDB operator from OCI registry..."
    helm install documentdb-operator \
      oci://ghcr.io/microsoft/documentdb-operator \
      --namespace documentdb-operator \
      --create-namespace
    echo -e "${GREEN}✓ DocumentDB operator installed${NC}"

    # Wait for operator to be ready
    echo "Waiting for operator deployment to be ready..."
    kubectl wait --for=condition=available deployment/documentdb-operator \
      -n documentdb-operator \
      --timeout=120s
fi

echo ""

# Step 6: Deploy DocumentDB Cluster
echo "Step 6: Deploying DocumentDB Cluster..."
echo "----------------------------------------"

# Create documentdb namespace
if kubectl get namespace documentdb &> /dev/null; then
    echo "Namespace 'documentdb' already exists"
else
    echo "Creating namespace 'documentdb'..."
    kubectl create namespace documentdb
fi

# Apply secrets
echo "Creating DocumentDB credentials secret..."
kubectl apply -f documentdb-secrets.yaml

# Apply cluster configuration
echo "Creating DocumentDB cluster (single-node for Minikube)..."
kubectl apply -f documentdb-cluster.yaml

echo -e "${YELLOW}Waiting for DocumentDB cluster to be ready (this may take 5-10 minutes)...${NC}"
echo "You can watch the progress in another terminal with:"
echo "  kubectl get documentdb -n documentdb --watch"
echo "  kubectl get pods -n documentdb --watch"
echo ""

# Wait for the cluster to be ready
max_attempts=120  # 10 minutes (120 * 5 seconds)
attempt=0

while [ $attempt -lt $max_attempts ]; do
    ready=$(kubectl get documentdb documentdb-cluster -n documentdb -o jsonpath='{.status.phase}' 2>/dev/null || echo "")

    if [ "$ready" = "Running" ] || [ "$ready" = "Ready" ]; then
        echo -e "${GREEN}✓ DocumentDB cluster is ready!${NC}"
        break
    fi

    if [ $((attempt % 12)) -eq 0 ]; then  # Print every minute
        echo "Still waiting... (attempt $attempt/$max_attempts) - Current status: $ready"
    fi

    sleep 5
    attempt=$((attempt + 1))
done

if [ $attempt -eq $max_attempts ]; then
    echo -e "${RED}Warning: Timeout waiting for DocumentDB cluster${NC}"
    echo "Check status with: kubectl get documentdb -n documentdb"
    echo "Check operator logs with: kubectl logs -n documentdb-operator -l app.kubernetes.io/name=documentdb-operator"
    echo "Check DocumentDB logs with: kubectl logs -n documentdb documentdb-cluster-preview-0"
    echo ""
    echo "Continue anyway? (y/n)"
    read -r response
    if [[ ! "$response" =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

echo ""

# Step 7: Deploy Application
echo "Step 7: Deploying Openpage application..."
echo "------------------------------------------"

# Create openpage namespace
if kubectl get namespace openpage &> /dev/null; then
    echo "Namespace 'openpage' already exists"
else
    echo "Creating namespace 'openpage'..."
    kubectl create namespace openpage
fi

# Apply application manifests
echo "Creating application secrets..."
kubectl apply -f app-secrets.yaml

echo "Creating application deployment..."
kubectl apply -f app-deployment.yaml

echo "Creating application service..."
kubectl apply -f app-service.yaml

echo -e "${YELLOW}Waiting for application pods to be ready...${NC}"
kubectl wait --for=condition=ready pod -l app=openpage -n openpage --timeout=120s

echo -e "${GREEN}✓ Application deployed successfully!${NC}"
echo ""

# Step 8: Display access information
echo "======================================"
echo "Deployment Complete!"
echo "======================================"
echo ""

echo -e "${GREEN}DocumentDB Cluster:${NC}"
kubectl get documentdb -n documentdb
echo ""
kubectl get pods -n documentdb
echo ""

echo -e "${GREEN}Application Pods:${NC}"
kubectl get pods -n openpage
echo ""

echo -e "${GREEN}Services:${NC}"
kubectl get svc -n openpage
echo ""

echo "======================================"
echo "How to Access the Application"
echo "======================================"
echo ""

echo "Option 1: Using Minikube Service (Recommended)"
echo "------------------------------------------------"
echo -e "${YELLOW}Run this command to open the app in your browser:${NC}"
echo "  minikube service openpage -n openpage"
echo ""

echo "Option 2: Port Forwarding"
echo "-------------------------"
echo -e "${YELLOW}Run this command and visit http://localhost:3001${NC}"
echo "  kubectl port-forward -n openpage svc/openpage 3001:80"
echo ""

echo "Option 3: Get the Service URL"
echo "------------------------------"
echo -e "${YELLOW}Run this command to get the URL:${NC}"
echo "  minikube service openpage -n openpage --url"
echo ""

echo "======================================"
echo "Useful Commands"
echo "======================================"
echo ""
echo "View application logs:"
echo "  kubectl logs -n openpage -l app=openpage -f"
echo ""
echo "View DocumentDB gateway logs:"
echo "  kubectl logs -n documentdb documentdb-cluster-preview-0 -f"
echo ""
echo "View PostgreSQL storage logs:"
echo "  kubectl logs -n documentdb -l cnpg.io/cluster=documentdb-cluster-preview-postgres -f"
echo ""
echo "Check DocumentDB status:"
echo "  kubectl get documentdb -n documentdb"
echo "  kubectl describe documentdb documentdb-cluster -n documentdb"
echo ""
echo "Scale application:"
echo "  kubectl scale deployment openpage --replicas=5 -n openpage"
echo ""
echo "Restart application:"
echo "  kubectl rollout restart deployment/openpage -n openpage"
echo ""
echo "Delete everything:"
echo "  kubectl delete namespace openpage documentdb documentdb-operator"
echo "  kubectl delete namespace cert-manager"
echo ""

echo -e "${GREEN}Deployment script completed successfully!${NC}"
echo ""
echo "Note: DocumentDB uses port 10260 (not 27017) and requires TLS + SCRAM-SHA-256 auth."