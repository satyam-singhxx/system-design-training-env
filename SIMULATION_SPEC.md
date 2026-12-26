# Simulation Engine Specification (Milestones 2 & 3)

> **Status:** Implemented and unit-tested in `src/simulation/` (`engine.ts`, `missions.ts`, `engine.test.ts`, `missions.test.ts`).

## Architecture Principle

The simulation engine lives in a pure, framework-free TypeScript module (e.g., `src/simulation/`) with:
- Zero React, DOM, or React Flow imports.
- Deterministic execution using a fixed time step (`dt`, e.g., `0.1 s` simulated time per tick) independent of browser frame rate.
- Seeded PRNG (only if stochastic jitter is ever explicitly added; default routing and hit-rate math are deterministic).
- Unit tests runnable directly under Vitest/Node without a browser.

## Component Types & Per-Instance Parameters

| Component | Capacity (`req/s`) | Base Latency (`ms`) | Monthly Cost (`$`) | Notes |
| --- | ---: | ---: | ---: | --- |
| `client` | Unlimited | 0 | 0 | Traffic generator |
| `dns` | Unlimited | 0 | 0 | Free, no limit; exempt from M2 kill requirement |
| `cdn` | 50,000 | 10 | 100 | Serves static reads if connected; exempt from M2 kill requirement |
| `lb` | 50,000 | 1 | 50 | Load balancer |
| `app` | 1,000 | 20 | 100 | Application server |
| `cache` | 20,000 | 2 | 150 | Dynamic-read cache (80% steady-state hit rate) |
| `primary` | 2,000 | 10 | 400 | Primary database (handles writes + read share) |
| `replica` | 2,000 | 10 | 300 | Read replica (handles read share; promotion candidate) |
| `queue` | 20,000 | 5 | 100 | Durable write queue (acknowledges writes when connected) |
| `worker` | 200 | 50 | 80 | Drains queue into primary |

### Cloud, Container & Kubernetes Extensions (Playground)

Added after Milestone 4 so the playground supports cloud-native topologies without altering the original 10 component specs or Missions 1–5 proofs:

| Component | Capacity (`req/s`) | Base Latency (`ms`) | Monthly Cost (`$`) | Routing / Scaling Role |
| --- | ---: | ---: | ---: | --- |
| `waf` | 100,000 | 3 | 60 | Edge security/DDoS filter between Client/DNS and downstream tiers |
| `gateway` | 40,000 | 4 | 90 | API Gateway (auth/TLS/rate-limit) before LB / K8s Ingress |
| `object_storage` | 60,000 | 15 | 25 | S3-style blob store serving static reads (directly, or 20% origin fetch behind CDN) |
| `ingress` | 50,000 | 2 | 40 | Kubernetes Ingress controller load-balancing compute pool (`app`/`container`/`pod`) |
| `container` | 1,200 | 18 | 60 | Docker container workload (supports `replicas` & HPA autoscaling) |
| `pod` | 1,500 | 15 | 70 | Kubernetes Pod workload (supports `replicas` & HPA autoscaling) |
| `hpa` | Unlimited | 0 | 20 | Kubernetes Horizontal Pod Autoscaler targeting linked scalable nodes |

- **Replica multiplier:** Scalable nodes (`app`, `container`, `pod`, `worker`) support `replicas` (default `1`). Effective capacity and monthly cost scale linearly as `perInstance × replicas`.
- **Deterministic HPA autoscaling:** When `autoscale` is enabled directly on a node or a healthy `hpa` node is wired to it, each tick checks utilisation after a `2.0 s` simulated cooldown: scales **+1** replica when utilisation `> 70%` (up to `maxReplicas`) and **−1** replica when utilisation `< 30%` (down to `minReplicas`).

## Supported Graph & Fault Controls

- **Graph editing:** add, connect, configure, delete components.
- **Fault injection:** kill instance, slow down instance (latency multiplier / degraded capacity), disconnect edge/node.
- **Traffic controls:** total `req/s`, read ratio (`0..1`), spike trigger, pause, step, reset.
- **Mobile & accessibility:** tap to add and connect, pinch zoom, bottom config panel, full keyboard navigation.

## Routing Rules

1. **Static vs dynamic reads:** 30% of reads are static.
   - If a healthy `cdn` is connected on the read path, static reads are served by the `cdn`.
   - Otherwise, static reads route through the `app` layer like dynamic requests.
2. **Ingress to app layer:** Non-CDN requests flow `lb -> app`.
   - If no healthy `lb` is connected, only **one** `app` instance receives traffic (all other `app` instances sit idle).
3. **Dynamic reads:**
   - If a healthy `cache` is connected, dynamic reads hit the cache first with steady-state hit rate `80%` (adjustable during flush/recovery in Mission 3).
   - Cache misses (or all dynamic reads when no cache is connected) split evenly across healthy `primary` and healthy `replica` instances.
   - If **request coalescing** is enabled (Mission 3 toggle), DB misses during cache miss storms are reduced by `80%` (i.e., multiplied by `0.2`).
4. **Writes:**
   - Writes always skip the `cache`.
   - Without a `queue`: `app -> primary` synchronously.
   - With a `queue`: writes are acknowledged at the `queue`; healthy `worker` instances drain the queue backlog into the `primary` at up to `sum(worker capacity)` limited by available `primary` capacity.
5. **Load sharing & isolation:**
   - Healthy same-type connected instances share incoming load evenly.
   - Unconnected components receive `0 req/s` and contribute `0` capacity.
6. **Primary failure & promotion:**
   - When the `primary` dies:
     - Without a `queue`: writes fail for `10 s`.
     - With a `queue`: writes wait in the queue backlog for `10 s`.
   - After `10 s`, one healthy `replica` (if connected) is promoted to `primary`.

## Metrics (Teaching Approximation)

- **Utilisation:** `u = min(offeredLoad / effectiveCapacity, 1.0)` (capped at `0.95` inside the latency formula).
- **Stage latency:**
  ```
  stageLatencyMs = baseLatencyMs / (1 - min(utilisation, 0.95))
  ```
- **End-to-end latency:** Sum stage latencies along each traffic path, then report the **traffic-weighted AVERAGE** across successful paths (explicitly labeled as a teaching approximation, not p95/p99).
- **Errors:** Load above a component's effective capacity is rejected and counted as errors (plus writes failing when no primary/queue can accept them).
- **Cost:** Sum of monthly cost of every deployed instance (including idle or killed instances unless deleted — to be confirmed in Milestone 2 design).
- **Bottleneck identification:** Name the single stage/component driving the highest utilisation or error rejection in plain words (e.g., *"Primary DB saturated at 100% — rejecting 400 writes/s"*).

## Mission Specifications (Milestone 3)

Users must **predict the outcome** before each simulation run. Automated unit tests must prove each mission is solvable; if any constraint proves mathematically unsolvable, adjust and document the reason here.

1. **Mission 1 — Cost-Efficient Read-Heavy Scale**
   - Load: `10,000 req/s`, `90%` reads (`9,000 r/s`, `1,000 w/s`).
   - Pass: monthly cost `<= $2,500`, errors `< 1%`, average latency `< 100 ms`.
2. **Mission 2 — Single-Instance Failure Resilience**
   - Load: `2,000 req/s`.
   - Fault: kill any single instance of `lb`, `app`, `cache`, `primary`, or `replica` (`cdn` and `dns` exempt).
   - Pass: errors `< 1%` after `15 s` post-failure, monthly cost `<= $2,000`.
3. **Mission 3 — Cache Flush / Stampede**
   - Load: `5,000 req/s` (`90%` reads: `1,350` static CDN, `3,150` dynamic reads, `500` writes).
   - Fault: cache flushes to `0%` hit rate at `t = 0` and recovers linearly to `80%` over `30 s`.
   - Starter topology (final fix pass adjustment): `1 CDN + 1 LB + 4 App + 1 Cache + 1 Primary` (`0` Replicas, coalescing `OFF`). Healthy in steady state (`1,130 req/s` on Primary = `0.00%` errors), fails clearly on flush (**`33.00%` peak errors** at `t = 0`, up from `1.50%` when starter included a replica).
   - Feature toggle: **Request coalescing** cuts DB misses by `80%`.
   - Pass: errors `< 1%` throughout recovery (with coalescing `ON`: Primary sees `1,130 req/s`, **`0.00%` peak errors**).
4. **Mission 4 — Zero Data Loss Failover**
   - Replica lag model:
     ```
     replicaLagSec = 0.1 / (1 - min(utilisation, 0.95))
     ```
   - Fault: crash the `primary`.
   - Feature toggle: **Synchronous replication** adds `+10 ms` to write latency and brings lag to `0 s`.
   - Pass: lose `0` acknowledged writes.
5. **Mission 5 — Write Spike & Queue Drain**
   - Baseline: `2,000 req/s`, `90%` reads (`1,800 r/s`, `200 w/s`).
   - Spike: writes jump to `3,000 w/s` for `60 s`, then return to baseline.
   - Pass: `0` errors during and after spike, and queue backlog drains to `0` within `120 s` after the spike ends.
