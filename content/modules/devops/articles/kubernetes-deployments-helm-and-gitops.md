---
title: Kubernetes deployments, Helm and GitOps
summary: How changes actually reach a Kubernetes cluster - Deployment rollouts and rollbacks, readiness and liveness probes, blue-green and canary releases, packaging with Helm charts and values, and GitOps with Argo CD, with the interview questions each one brings.
level: intermediate
minutes: 17
---
Knowing what a Pod is gets you through the first five minutes of a Kubernetes interview. The rest is about how software is released safely: how a Deployment replaces old Pods with new ones, how the cluster knows a Pod is ready, how you roll back, how teams package many manifests as one release, and how Git becomes the source of truth. This lesson covers that release path end to end.

## Deployments and rolling updates

A **Deployment** declares the desired state: which image, how many replicas, which labels. Behind it, a **ReplicaSet** keeps that many Pods running. When you change the Pod template (usually the image tag), the Deployment creates a new ReplicaSet and shifts Pods over step by step.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
spec:
  replicas: 4
  selector:
    matchLabels: { app: api }
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1          # at most 1 extra Pod above 4 during the rollout
      maxUnavailable: 0    # never drop below 4 ready Pods
  template:
    metadata:
      labels: { app: api }
    spec:
      containers:
        - name: api
          image: ghcr.io/acme/api:1.8.2
          ports: [{ containerPort: 8080 }]
          resources:
            requests: { cpu: 200m, memory: 256Mi }
            limits:   { memory: 512Mi }
          readinessProbe:
            httpGet: { path: /ready, port: 8080 }
            periodSeconds: 5
          livenessProbe:
            httpGet: { path: /health, port: 8080 }
            initialDelaySeconds: 15
```

With `maxSurge: 1` and `maxUnavailable: 0`, Kubernetes starts one new Pod, waits until it is **ready**, then removes one old Pod, and repeats. Capacity never drops, at the cost of a slightly longer rollout.

The other strategy, `Recreate`, kills all old Pods before starting new ones. It causes downtime but is needed when two versions cannot run side by side (for example, a single-writer database migration).

Useful commands:

```bash
kubectl set image deployment/api api=ghcr.io/acme/api:1.8.3
kubectl rollout status deployment/api       # watch progress
kubectl rollout history deployment/api
kubectl rollout undo deployment/api         # back to the previous ReplicaSet
kubectl rollout undo deployment/api --to-revision=3
```

## Probes decide when traffic flows

- **Readiness probe:** "can this Pod take traffic now?" If it fails, the Pod is removed from the Service's endpoints but not restarted. Rollouts wait for readiness, so a bad version that never becomes ready stalls the rollout instead of taking the site down.
- **Liveness probe:** "is this process stuck?" If it fails repeatedly, the kubelet restarts the container. Make it cheap and independent of databases, or one slow dependency will restart every Pod at once.
- **Startup probe:** for slow-starting apps; liveness checks wait until startup succeeds.

A classic interview bug: a liveness probe that calls the database. When the database slows down, every Pod fails liveness, all restart together, and a small incident becomes a full outage.

## Release strategies beyond rolling updates

| Strategy | How it works | Good for |
|---|---|---|
| Rolling update | Replace Pods gradually | Most stateless services |
| Blue-green | Run the full new version beside the old, switch the Service selector at once | Instant switch and instant rollback |
| Canary | Send a small share of traffic (say 5%) to the new version, watch metrics, then increase | Catching bad releases with few users affected |
| Feature flags | Ship code dark, turn features on per user | Separating deploy from release |

Plain Deployments approximate a canary by replica count (1 canary Pod out of 20 gets about 5% of traffic). Precise percentages need a service mesh or an ingress controller, or a tool such as Argo Rollouts that automates the steps and rolls back when error rates rise.

## Helm: packaging many manifests as one release

A real service is a Deployment, a Service, an Ingress, a ConfigMap, a HorizontalPodAutoscaler and maybe a ServiceAccount. Copying these per environment leads to drift. **Helm** packages them as a **chart**: templates plus a `values.yaml` file of settings.

```text
api-chart/
  Chart.yaml          # name, version
  values.yaml         # defaults
  templates/
    deployment.yaml
    service.yaml
    ingress.yaml
```

A template uses values:

```yaml
spec:
  replicas: {{ .Values.replicas }}
  template:
    spec:
      containers:
        - name: api
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
```

Each environment overrides only what differs:

```bash
helm install api ./api-chart -f values-staging.yaml
helm upgrade api ./api-chart -f values-prod.yaml --set image.tag=1.8.3
helm history api
helm rollback api 2
```

Helm records each install or upgrade as a numbered **revision**, so rollback restores the whole set of objects, not just one Deployment. Alternatives you may be asked about: **Kustomize** (built into kubectl) layers patches on plain YAML without templates.

## GitOps with Argo CD

In a push model, the CI pipeline runs `kubectl apply` or `helm upgrade` against the cluster, so CI needs cluster credentials and nobody can be sure the cluster matches Git.

**GitOps** flips this. Git holds the desired state of every environment. An agent inside the cluster, such as **Argo CD** or Flux, continuously compares the cluster with Git and **syncs** differences.

```flow
title: GitOps release flow
Developer -> App repo: merge code
App repo -> CI: build and test
CI -> Registry: push image 1.8.3
CI -> Config repo: PR bumps image tag
Config repo -> Argo CD: change detected
Argo CD -> Cluster: sync to new state
```

Benefits to name in an interview:

- **Audit trail:** every change to production is a Git commit with a reviewer.
- **Rollback:** `git revert` the commit and Argo CD syncs back.
- **Drift detection:** if someone edits the cluster by hand, Argo CD shows it as OutOfSync and can revert it (self-heal).
- **Fewer credentials:** CI no longer needs write access to the cluster.

## Putting it together

A good answer to "how would you deploy a new version of a service safely?" covers: build an immutable image tagged with the commit, update the tag in the config repo through a reviewed PR, let Argo CD sync, roll out with readiness probes and `maxUnavailable: 0`, start as a canary watching error rate and latency, and roll back by reverting the commit if the metrics go bad. Database schema changes ship separately and stay backward compatible (expand, then contract) so the old and new versions can run at the same time.

## Interview questions

**Q:** What is the difference between a readiness and a liveness probe?

Readiness controls whether a Pod receives traffic; failing it removes the Pod from the Service. Liveness controls restarts; failing it repeatedly restarts the container.

**Q:** What do maxSurge and maxUnavailable do?

They bound a rolling update: how many extra Pods may exist above the desired count, and how many may be unavailable. `maxSurge: 1, maxUnavailable: 0` keeps full capacity throughout.

**Q:** How do you roll back a bad Deployment?

`kubectl rollout undo deployment/<name>`, `helm rollback <release> <revision>`, or in GitOps, revert the commit and let the agent sync.

**Q:** Blue-green versus canary?

Blue-green runs a full copy of the new version and switches all traffic at once; canary shifts a small share first and grows it while watching metrics.

**Q:** What problem does GitOps solve?

It makes Git the single source of truth, gives every change a review and history, detects manual drift, and removes cluster credentials from CI.

## Further reading

- [Kubernetes docs: Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/) rollouts, rollbacks and strategies from the source
- [Using Helm](https://helm.sh/docs/intro/using_helm/) charts, releases, upgrades and rollbacks
- [Argo CD documentation](https://argo-cd.readthedocs.io/en/stable/) how GitOps sync, drift detection and self-heal work
