# Platform POC - Podman + Kind (port 9090) + Crossplane + Simple UI

This is a ready-to-run proof of concept for provisioning **AWS VPCs** from a simple web UI running locally,
using **Crossplane** on a **Kind cluster inside Podman**.

## 🧰 Prerequisites

| Tool | Install instructions |
|------|----------------------|
| **Podman** | https://podman.io/getting-started/installation |
| **Kind** | `curl -Lo ./kind https://kind.sigs.k8s.io/dl/latest/kind-darwin-amd64 && chmod +x ./kind && sudo mv ./kind /usr/local/bin/` |
| **kubectl** | `curl -LO "https://dl.k8s.io/release/$(curl -L -s https://dl.k8s.io/release/stable.txt)/bin/darwin/amd64/kubectl" && chmod +x kubectl && sudo mv kubectl /usr/local/bin/` |
| **Helm** | `curl https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash` |
| **Node.js (LTS)** | https://nodejs.org/en/download |

Ensure Podman machine is running:
```bash
podman machine start
```

Verify tools:
```bash
kind version
kubectl version --client
helm version
node -v
```

---
## ☸️ Step 1 — Create Kind cluster mapped to port 9090

```bash
kind create cluster --name platform --image kindest/node:v1.31.0 --config - <<EOF
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
nodes:
- role: control-plane
  extraPortMappings:
  - containerPort: 9090
    hostPort: 9090
EOF
kubectl cluster-info
```

---
## 🔐 Step 2 — Install cert-manager

```bash
kubectl create namespace cert-manager
helm repo add jetstack https://charts.jetstack.io
helm repo update
helm install cert-manager jetstack/cert-manager --namespace cert-manager --set installCRDs=true
kubectl -n cert-manager rollout status deploy/cert-manager
```

---
## 🧩 Step 3 — Install Crossplane

```bash
kubectl create namespace crossplane-system
helm repo add crossplane-stable https://charts.crossplane.io/stable
helm repo update
helm install crossplane --namespace crossplane-system crossplane-stable/crossplane
kubectl -n crossplane-system rollout status deploy/crossplane
```

---
## ☁️ Step 4 — Configure AWS Provider

```bash
export AWS_ACCESS_KEY_ID="YOUR_AWS_KEY"
export AWS_SECRET_ACCESS_KEY="YOUR_AWS_SECRET"
export AWS_DEFAULT_REGION="us-east-1"

kubectl -n crossplane-system create secret generic aws-creds   --from-literal=key="$AWS_ACCESS_KEY_ID"   --from-literal=secret="$AWS_SECRET_ACCESS_KEY"



cat <<EOF | kubectl apply -f -
apiVersion: pkg.crossplane.io/v1
kind: Provider
metadata:
  name: provider-aws
spec:
  package: xpkg.upbound.io/crossplane-contrib/provider-aws:v0.49.0
EOF



cat <<EOF | kubectl apply -f -
apiVersion: aws.crossplane.io/v1beta1
kind: ProviderConfig
metadata:
  name: default-aws
spec:
  credentials:
    source: Secret
    secretRef:
      namespace: crossplane-system
      name: aws-creds
      key: key
EOF
```

---
## 🧱 Step 5 — Apply Crossplane XRD & Composition

```bash
kubectl apply -f crossplane/xrd-compositevpc.yaml
kubectl apply -f crossplane/composition-vpc-aws.yaml
```

---
## 🖥️ Step 6 — Run the Simple UI

```bash
./start-ui.sh
```
Then open [http://localhost:4000](http://localhost:4000).

Fill in:
- Name: `poc-vpc-1`
- CIDR: `10.50.0.0/16`

Click **Provision**, and Crossplane will create an AWS VPC.

---
## 🔍 Step 7 — Monitor progress

```bash
kubectl get compositevpcs
kubectl get managed -A
kubectl -n crossplane-system logs deploy/crossplane | tail -n 20
```

---
## 🧹 Step 8 — Cleanup

```bash
kubectl delete compositevpc --all
kind delete cluster --name platform
```

---
## 🗺️ Diagram (Mermaid)

```mermaid
flowchart LR
  UI[Simple UI http://localhost:4000]
  UI -->|POST /provision| Backend[Express Backend]
  Backend -->|kubectl apply CompositeVPC| K8s[Kind Cluster in Podman (port 9090)]
  subgraph K8sCluster
    CP[Crossplane Controller]
    CR[CompositeVPC CR]
    CP -->|provider-aws| AWS[AWS Cloud]
  end
  CR --> CP
  AWS --> VPC[AWS VPC Created]
```
