---
title: MLOps - deploying, serving and monitoring models
summary: What happens after the notebook - packaging a model, batch versus online serving, feature stores and training-serving skew, experiment tracking and a model registry, safe rollouts (shadow, canary, A/B), and monitoring for data drift, concept drift and silent failures.
level: intermediate
minutes: 17
---
A model that scores 0.92 AUC in a notebook has delivered nothing until it makes predictions for real users, reliably, every day, and keeps being right as the world changes. Industry surveys keep finding that many ML projects never reach production, and the reasons are rarely the algorithm. They are missing pipelines, features computed differently in training and serving, no monitoring, and no way to roll back. **MLOps** is the set of practices that fixes this: DevOps ideas (version control, CI/CD, monitoring) applied to data and models. ML engineer and data scientist interviews now often include a round on exactly these topics.

## The ML lifecycle

```flow
title: The ML lifecycle in production
Data -> Features: pipelines
Features -> Training: versioned datasets
Training -> Registry: model plus metrics
Registry -> Deployment: approved version
Deployment -> Monitoring: predictions and inputs
Monitoring -> Data: drift triggers retraining
```

Every arrow is code that runs on a schedule or a trigger, not a person running cells by hand. That is the main mindset shift from a notebook.

## Versioning everything

To reproduce or debug a model you need three things pinned:

- **Code:** in git, like any software.
- **Data:** the exact training set, by snapshot, partition date or a tool such as DVC or a lakehouse table version.
- **Model:** the trained artifact with its parameters and metrics.

**Experiment tracking** tools (MLflow, Weights & Biases) record each training run: code commit, data version, hyperparameters, metrics and the artifact. A **model registry** stores the approved models with stages such as staging and production, so deployment picks a version from the registry instead of a file on someone's laptop.

## Batch versus online prediction

| | Batch (offline) | Online (real-time) |
|---|---|---|
| When | On a schedule, for many rows at once | On request, one or a few rows |
| Latency | Minutes to hours is fine | Usually under 100-200 ms |
| Example | Nightly churn scores, weekly recommendations email | Fraud check at payment, search ranking, feed ranking |
| Serving | A job writes predictions to a table | A model server behind an API |
| Difficulty | Simpler, cheaper | Needs low-latency features, scaling, monitoring per request |

Start with batch whenever the business allows it. Many "real-time" requests turn out to be fine with predictions refreshed every hour.

For online serving, the model is wrapped in a service (FastAPI, TorchServe, Triton, or a managed endpoint), packaged in a container, and scaled like any web service. Interview follow-ups: how to keep latency low (smaller or distilled models, quantisation, caching, batching requests on GPUs) and how to handle the model service being down (a fallback rule or the last good prediction).

## Features and training-serving skew

**Training-serving skew** is the most common silent bug in production ML: the feature is computed one way in the training pipeline (SQL over the warehouse) and another way in the serving code (Java in the app), and the two differ slightly. The model then sees inputs at serving time unlike anything in training, and accuracy drops with no error anywhere.

Ways to prevent it:

- Compute features with **the same code** for training and serving.
- Use a **feature store** (Feast, Tecton, or a cloud one) that serves the same feature definitions offline for training and online at low latency.
- **Point-in-time correctness:** when building a training row for an event at time t, use only feature values known before t. Using later values is **data leakage**, which makes offline metrics look great and production results poor.
- Log the features actually used at serving time and compare their distributions with training.

## CI/CD for models

A typical pipeline when code or data changes:

1. Run unit tests on feature and training code.
2. Validate the data (schema, ranges, nulls, volume).
3. Train the model and evaluate it on a fixed holdout and on important slices (new users, each city, each device).
4. Compare with the current production model. Promote only if it is better on the agreed metric and not worse on key slices or fairness checks.
5. Register the model and deploy through a safe rollout.

## Safe rollouts

Never switch all traffic to a new model at once.

- **Shadow deployment:** the new model receives real requests and makes predictions, but they are only logged, not used. You compare them with the current model with zero user risk.
- **Canary:** send a small share of traffic (1-5%) to the new model, watch metrics and errors, then increase.
- **A/B test:** split users randomly and compare business metrics (conversion, retention, fraud losses), not just model accuracy.
- **Rollback:** keep the previous version ready, so switching back is one config change.

## Monitoring

Watch four layers:

| Layer | What to watch |
|---|---|
| Service health | Latency, error rate, throughput, resource use |
| Data quality | Missing values, out-of-range values, schema changes in inputs |
| Drift | Changes in the distribution of inputs and predictions |
| Model quality | Accuracy, precision and recall, or business metrics, once true labels arrive |

Two kinds of drift come up in interviews:

- **Data drift (covariate shift):** the inputs change. A loan model trained mostly on salaried applicants starts seeing many self-employed ones. Measure with statistics such as the population stability index (PSI) or the Kolmogorov-Smirnov test per feature.
- **Concept drift:** the relationship between inputs and the label changes. Fraudsters change tactics, so the same patterns no longer mean fraud. Input distributions may look the same; only falling accuracy on fresh labels reveals it.

Labels often arrive late (you learn a loan defaulted months later), so use proxy metrics and drift alerts in the meantime, and retrain on a schedule or when drift crosses a threshold.

## Interview questions

**Q:** What is training-serving skew and how do you prevent it?

A difference between how features are computed in training and at serving time, which silently hurts accuracy. Prevent it by sharing feature code, using a feature store, keeping point-in-time correctness, and comparing logged serving features with training distributions.

**Q:** Batch or online prediction for a nightly churn email?

Batch. Predictions are needed once a day for all users, so a scheduled job writing scores to a table is simpler and cheaper than a real-time service.

**Q:** How do you roll out a new fraud model safely?

Run it in shadow mode first, then canary a small share of traffic while watching fraud losses and false positives, then a wider A/B test, with the old model ready for instant rollback.

**Q:** What is the difference between data drift and concept drift?

Data drift is a change in the input distribution; concept drift is a change in the relationship between inputs and labels. Concept drift can happen with no visible change in inputs.

**Q:** What would you log for every online prediction?

Model version, input features, prediction, latency and a request id, so you can join with labels later, debug individual cases and detect drift.

## Further reading

- [Rules of Machine Learning (Google)](https://developers.google.com/machine-learning/guides/rules-of-ml) Martin Zinkevich's best practices for ML engineering
- [ML Ops: Machine Learning Operations (ml-ops.org)](https://ml-ops.org/) principles and the MLOps maturity model
- [Made With ML](https://madewithml.com/) a free course from design to production MLOps
