import type { TopicLearningGuide } from './types';

export const LEARNING_PART_B: TopicLearningGuide[] = [
  {
    topicId: 'reverse-proxy-web-server',
    plainExplanation:
      'A reverse proxy sits between clients and internal backend services, acting as the single public front door. It hides backend IPs, terminates SSL/TLS, compresses responses, caches hot content, enforces rate limits, and serves static files directly—even if you only have ONE backend server behind it.',
    realExample:
      'An engineering team puts NGINX in front of a Python/Node app server: NGINX terminates TLS with X.509 certificates, gzip-compresses JSON payloads, serves `/static/*` directly from disk, and proxies `/api/*` to the app process over localhost.',
    tradeOffs: [
      {
        dimension: 'Reverse proxy vs Load balancer',
        optionA: 'Reverse proxy adds value even with 1 backend (TLS, caching, compression, security).',
        optionB: 'Load balancer shines specifically when distributing traffic across multiple identical servers.',
      },
      {
        dimension: 'Centralized edge vs extra hop',
        optionA: 'Offloads TLS/compression and simplifies ops in one place.',
        optionB: 'Adds one network hop and becomes a bottleneck/SPOF if not scaled and monitored.',
      },
    ],
    interviewPhrasing: [
      '"Even before scaling to multiple app servers, a reverse proxy gives us TLS termination, response compression, rate limiting, and hides internal topology."',
      '"In practice tools like NGINX and HAProxy act as both a Layer 7 reverse proxy and load balancer."',
    ],
    quiz: [
      {
        id: 'rp-q1',
        question: 'Which scenario distinguishes a reverse proxy from a pure load balancer?',
        options: [
          'A reverse proxy is still useful even with only a single backend server behind it.',
          'A reverse proxy only works inside the browser.',
          'A load balancer can terminate TLS, whereas a reverse proxy cannot.',
          'A reverse proxy replaces the need for a database.',
        ],
        correctIndex: 0,
        explanation: 'A reverse proxy provides security, TLS termination, compression, caching, and static serving even for one backend server.',
      },
      {
        id: 'rp-q2',
        question: 'What does SSL/TLS termination at the reverse proxy remove from every backend app server?',
        options: [
          'The need for JSON serialization.',
          'Per-server X.509 certificate management and repeated decryption/encryption CPU overhead.',
          'The need for TCP connections.',
          'The need for DNS records.',
        ],
        correctIndex: 1,
        explanation: 'Terminating TLS at the proxy centralizes certificates and spares backend app servers from cryptographic overhead.',
      },
      {
        id: 'rp-q3',
        question: 'What is a key disadvantage of introducing a reverse proxy layer?',
        options: [
          'It exposes every backend server’s internal IP directly to the public Internet.',
          'It adds system complexity and can become a single point of failure if not deployed redundantly.',
          'It prevents compressing HTTP responses.',
          'It disables static file caching.',
        ],
        correctIndex: 1,
        explanation: 'Any extra hop adds configuration complexity and a potential SPOF/bottleneck unless sized and deployed with redundancy.',
      },
    ],
  },
  {
    topicId: 'application-layer',
    plainExplanation:
      'Separating the web/presentation layer from the application (platform) layer lets each scale independently—for example, scaling read APIs without touching write APIs. Microservices split business logic into small independently deployable services, and service discovery (Consul, etcd, DNS) tracks which healthy instances exist right now.',
    realExample:
      'Twitter separates Read API, Write API, Timeline Service, Search Service, and Fan-Out Service so a massive spike in reading tweets scales only the read path without stalling tweet ingestion or search indexing.',
    tradeOffs: [
      {
        dimension: 'Monolith vs Microservices',
        optionA: 'Monolith: faster initial development, simple debugging, in-process calls.',
        optionB: 'Microservices: independent scaling/deploys and fault isolation, but adds network latency, distributed tracing, and ops overhead.',
      },
      {
        dimension: 'Static config vs Service Discovery',
        optionA: 'Hardcoded IPs break immediately under autoscaling and crashes.',
        optionB: 'Service discovery updates healthy endpoints dynamically at the cost of running a registry.',
      },
    ],
    interviewPhrasing: [
      '"I would split read and write APIs logically so we can scale them independently based on our 10:1 read-to-write ratio, rather than over-fragmenting into 20 microservices on day one."',
      '"Once instances autoscale dynamically, we need service discovery plus health checks so callers stop hitting terminated containers."',
    ],
    quiz: [
      {
        id: 'app-q1',
        question: 'What is the main operational advantage of separating Read APIs and Write APIs in the application layer?',
        options: [
          'They can be scaled independently according to their distinct traffic and bottleneck profiles.',
          'It eliminates the need for a database completely.',
          'It removes all network hops between client and server.',
          'It guarantees zero bugs in production.',
        ],
        correctIndex: 0,
        explanation: 'Read-heavy vs write-heavy paths have very different resource bottlenecks; separating them lets you scale each precisely.',
      },
      {
        id: 'app-q2',
        question: 'What problem does Service Discovery solve in a microservices architecture?',
        options: [
          'Compressing PNG images for browsers.',
          'Automatically tracking the network locations and health of dynamically changing service instances.',
          'Encrypting SQL columns at rest.',
          'Replacing unit tests with production traffic.',
        ],
        correctIndex: 1,
        explanation: 'As services autoscale or restart with new IPs, service discovery (Consul, etcd, DNS) lets callers find healthy endpoints.',
      },
      {
        id: 'app-q3',
        question: 'Which disadvantage should you call out when proposing microservices?',
        options: [
          'They make it impossible to use load balancers.',
          'They force every team to use one single programming language.',
          'They add operational, deployment, networking, and debugging complexity across service boundaries.',
          'They prevent horizontal scaling.',
        ],
        correctIndex: 2,
        explanation: 'Microservices trade code-level simplicity for distributed-systems complexity: retries, timeouts, tracing, and versioned contracts.',
      },
    ],
  },
  {
    topicId: 'database',
    plainExplanation:
      'Data storage is usually the hardest tier to scale because it is stateful. Relational DBs (RDBMS) give ACID transactions and joins; scale them via master-slave replicas (more reads), federation (split by feature), sharding (split rows by key), denormalization (fewer joins), and SQL tuning/indexes. NoSQL trades joins/ACID for horizontal write scale and flexible schemas across key-value, document, wide-column, and graph stores.',
    realExample:
      'An e-commerce app keeps orders and payments in PostgreSQL (strong ACID guarantees), splits product catalog vs user profiles via federation, shards orders by `user_id` once a single primary hits disk/write limits, and uses Redis (KV) for hot carts + a graph DB for friend-of-friend recommendations.',
    tradeOffs: [
      {
        dimension: 'SQL vs NoSQL',
        optionA: 'SQL: structured schema, ACID transactions, powerful joins; harder to shard horizontally.',
        optionB: 'NoSQL: easier horizontal scaling & flexible schema for massive write/lookup volume; weaker cross-record joins and transactions.',
      },
      {
        dimension: 'Sharding vs Denormalization',
        optionA: 'Sharding partitions rows across DBs (solves size/write limits), but complicates cross-shard queries and rebalancing.',
        optionB: 'Denormalization copies data to eliminate expensive joins (faster reads), at the cost of extra storage and write sync complexity.',
      },
    ],
    interviewPhrasing: [
      '"I would start with SQL, proper indexes, and read replicas. Only once a single primary’s writes or working set outgrow one box do I introduce sharding—and I would pick a shard key that avoids hot spots and cross-shard joins."',
      '"Choosing SQL vs NoSQL comes down to access patterns: relational integrity and joins favor SQL, while high-velocity simple key lookups or sparse wide rows favor NoSQL."',
    ],
    quiz: [
      {
        id: 'db-q1',
        question: 'Splitting one large database into separate `users`, `products`, and `forums` databases by function is called:',
        options: ['Sharding', 'Federation', 'Denormalization', 'Consistent caching'],
        correctIndex: 1,
        explanation: 'Federation splits databases functionally by domain/feature; sharding splits rows of the same table horizontally across instances.',
      },
      {
        id: 'db-q2',
        question: 'Which disadvantage specifically applies to horizontal sharding?',
        options: [
          'Read queries can no longer use B-tree indexes.',
          'Cross-shard joins become expensive, hot keys can skew load, and rebalancing data adds complexity.',
          'It prevents using master-slave replication.',
          'It requires abandoning TCP.',
        ],
        correctIndex: 1,
        explanation: 'Sharding breaks single-node joins and introduces uneven ("celebrity") shard load plus operational pain when adding shards.',
      },
      {
        id: 'db-q3',
        question: 'Which NoSQL family fits modeling social networks with multi-hop friend-of-friend traversals best?',
        options: ['Key-value store', 'Document store', 'Wide-column store', 'Graph database'],
        correctIndex: 3,
        explanation: 'Graph databases store nodes and edges natively, making multi-hop relationship traversals far faster than repeated SQL joins.',
      },
    ],
  },
  {
    topicId: 'cache',
    plainExplanation:
      'Caches keep hot data in fast memory (RAM) so repeated reads skip expensive DB queries or recomputation. The key design choice is *when to update the cache*: cache-aside (lazy load on miss), write-through (update cache + DB synchronously), write-behind (write cache now, flush DB async—risks data loss!), or refresh-ahead (proactively reload expiring hot keys).',
    realExample:
      'A news homepage stores rendered article objects in Redis using cache-aside with a TTL: 95% of readers hit RAM in ~1–2 ms. To prevent a thundering herd when a breaking-news key expires simultaneously, the app coalesces concurrent misses so only one request queries the DB.',
    tradeOffs: [
      {
        dimension: 'Cache-aside vs Write-through',
        optionA: 'Cache-aside: only caches actually requested data and survives cache crash; first read misses and data can go stale until TTL.',
        optionB: 'Write-through: cache is rarely stale after writes; writes pay extra latency and unused keys still fill memory.',
      },
      {
        dimension: 'Write-behind speed vs durability',
        optionA: 'Fastest write latency and DB write batching.',
        optionB: 'Risk of losing un-flushed writes if the cache node crashes before syncing to disk.',
      },
    ],
    interviewPhrasing: [
      '"For a 90/10 read-heavy workload, cache-aside in Redis cuts DB load dramatically—and I would add request coalescing plus jittered TTLs to survive cold starts and stampedes."',
      '"I would only use write-behind if we can tolerate potential data loss on a cache crash, because durability moves from the DB to RAM until flush."',
    ],
    quiz: [
      {
        id: 'cache-q1',
        question: 'In cache-aside (lazy loading), what happens on a cache MISS?',
        options: [
          'The cache itself permanently deletes the DB row.',
          'The application reads from the database, stores the result in the cache, and returns it to the caller.',
          'The request immediately fails with HTTP 503.',
          'The write skips the database and stays only in RAM.',
        ],
        correctIndex: 1,
        explanation: 'In cache-aside, the application—not the cache—coordinates reading from the DB on miss and populating the cache.',
      },
      {
        id: 'cache-q2',
        question: 'What is the biggest risk of the write-behind (write-back) caching pattern?',
        options: [
          'Cache reads become slower than disk seeks.',
          'Un-flushed updates can be permanently lost if the cache crashes before writing to the database.',
          'It prohibits setting TTLs on keys.',
          'It requires synchronous writes to every read replica.',
        ],
        correctIndex: 1,
        explanation: 'Acknowledging writes before they reach durable DB storage exposes recent updates to loss on cache failure.',
      },
      {
        id: 'cache-q3',
        question: 'Why does a sudden cache flush ("cold start") threaten the database?',
        options: [
          'Because databases cannot serve reads without Redis running.',
          'Because every dynamic read suddenly misses and hammers the database simultaneously (thundering herd / stampede).',
          'Because DNS TTL drops to zero.',
          'Because load balancers stop routing traffic.',
        ],
        correctIndex: 1,
        explanation: 'When hit rate plunges to 0%, DB load spikes by 5x or more (e.g., 20% miss -> 100% miss). Request coalescing and gradual warm-up prevent saturation.',
      },
    ],
  },
  {
    topicId: 'asynchronism',
    plainExplanation:
      'Asynchronous workflows decouple slow or spiky work from user-facing request paths. Producers drop messages or jobs into a durable queue and return quickly, while worker fleets drain the queue at a steady, safe pace. When producers outrun consumers, **back pressure** limits queue growth (returning 503/exponential backoff) instead of exhausting memory and crashing the cluster.',
    realExample:
      'When a user uploads a 4K video, the API stores the raw file in object storage, enqueues a transcoding job in SQS/RabbitMQ, and responds `202 Accepted` in 50 ms. Autoscaled worker nodes transcode resolutions asynchronously so upload spikes never stall API servers.',
    tradeOffs: [
      {
        dimension: 'Sync vs Async processing',
        optionA: 'Sync: simpler mental model, caller gets immediate final result, vulnerable to traffic spikes and slow downstreams.',
        optionB: 'Async queue: smooths spikes and shields DBs from bursts, adds eventual completion, retries, idempotency, and dead-letter queues.',
      },
      {
        dimension: 'Unbounded queue vs Back pressure',
        optionA: 'Unbounded queues silently consume RAM and drive multi-minute latency.',
        optionB: 'Back pressure caps queue depth and returns fast 429/503 with retries so the system stays healthy.',
      },
    ],
    interviewPhrasing: [
      '"Putting a queue in front of the primary DB turns a 3,000 writes/s spike into a bounded backlog that workers drain safely at DB capacity."',
      '"Because queues can deliver messages at least once, consumers must be idempotent—and we need a dead-letter queue plus back pressure limits."',
    ],
    quiz: [
      {
        id: 'async-q1',
        question: 'Why does a queue + worker tier help survive a short, intense write spike?',
        options: [
          'It permanently deletes extra writes so the DB stays idle.',
          'It absorbs bursts above DB capacity in a backlog and drains them smoothly at the rate workers/DB can handle.',
          'It increases primary DB hardware CPU automatically without cost.',
          'It converts writes into CDN static hits.',
        ],
        correctIndex: 1,
        explanation: 'Queues buffer burst traffic over time ("peak shaving"), keeping errors near zero as long as average arrival rate fits drain capacity.',
      },
      {
        id: 'async-q2',
        question: 'What is "back pressure" in a message/task queue system?',
        options: [
          'Compressing messages with gzip before sending.',
          'Limiting queue size and signaling/rejecting producers (e.g., 503 with retry backoff) when backlog threatens memory or latency.',
          'Deleting the dead-letter queue every hour.',
          'Disabling load balancer health checks.',
        ],
        correctIndex: 1,
        explanation: 'Back pressure protects system stability by refusing or slowing new work when queues grow beyond healthy limits.',
      },
      {
        id: 'async-q3',
        question: 'Which property is essential when workers retry failed messages from a queue?',
        options: [
          'Idempotency—processing the same message twice produces the same safe state.',
          'Disabling primary database constraints.',
          'Using UDP instead of TCP.',
          'Storing worker state only in browser cookies.',
        ],
        correctIndex: 0,
        explanation: 'At-least-once delivery means duplicates will happen; idempotent handlers (e.g., via idempotency keys) prevent double charges or duplicate rows.',
      },
    ],
  },
  {
    topicId: 'communication',
    plainExplanation:
      'Systems talk over layered protocols. TCP guarantees ordered, reliable byte streams (HTTP, databases, REST); UDP skips handshakes and retransmits for speed (VoIP, live video, gaming, DNS). At the API layer, REST exposes resource-oriented URLs over HTTP (great for public APIs and caching), while RPC/gRPC invokes typed procedures with compact binary serialization (great for fast internal service-to-service calls).',
    realExample:
      'A mobile client calls a public REST/JSON gateway over HTTPS/TCP (easy to cache, debug, and version for external clients). Behind that gateway, internal microservices talk via gRPC/Protobuf (compact payloads, strict schemas, lower serialization overhead).',
    tradeOffs: [
      {
        dimension: 'TCP vs UDP',
        optionA: 'TCP: reliable, ordered, congestion-controlled; higher overhead and handshake latency.',
        optionB: 'UDP: minimal overhead and no head-of-line blocking; packet loss/order left to the application.',
      },
      {
        dimension: 'REST vs RPC',
        optionA: 'REST: standard HTTP verbs/status codes, cache-friendly, loosely coupled for public APIs.',
        optionB: 'RPC: action-oriented, compact payloads, fast and strict for internal microservice communication.',
      },
    ],
    interviewPhrasing: [
      '"I would expose REST over HTTPS to external clients for browser compatibility and HTTP caching, and reserve RPC/gRPC for internal low-latency service-to-service calls."',
      '"For real-time media or telemetry where a late packet is worthless, UDP beats TCP because TCP retransmits cause head-of-line delays."',
    ],
    quiz: [
      {
        id: 'comm-q1',
        question: 'Which protocol is the better choice for live multiplayer game positions or real-time voice calls?',
        options: ['TCP with strict retries', 'UDP', 'FTP', 'SMTP'],
        correctIndex: 1,
        explanation: 'Waiting for lost old packets in TCP stalls real-time media; UDP delivers the newest state immediately.',
      },
      {
        id: 'comm-q2',
        question: 'Why is REST generally preferred over RPC for public-facing web APIs?',
        options: [
          'REST is binary-only and unreadable by humans.',
          'REST uses standard HTTP verbs/caching semantics and keeps clients loosely coupled to backend internals.',
          'REST eliminates the need for authentication.',
          'REST cannot return JSON.',
        ],
        correctIndex: 1,
        explanation: 'REST leverages ubiquitous HTTP tooling, status codes, CDN/browser caching, and looser client-server coupling.',
      },
      {
        id: 'comm-q3',
        question: 'What does "idempotent" mean for HTTP methods like GET, PUT, and DELETE?',
        options: [
          'The response is always encrypted with TLS 1.3.',
          'Repeating the same request multiple times leaves the server state identical to calling it once.',
          'The method always bypasses the database.',
          'The payload must be under 1 KB.',
        ],
        correctIndex: 1,
        explanation: 'Idempotency makes retries safe across flaky networks; POST is typically non-idempotent unless guarded by an idempotency key.',
      },
    ],
  },
  {
    topicId: 'security',
    plainExplanation:
      'Security is cross-cutting, not an afterthought. At a minimum in every interview, mention: encrypt in transit (HTTPS/TLS) and at rest, validate/sanitize all inputs (prevent SQL injection and XSS), hash & salt passwords, enforce least-privilege network isolation (VPC/private subnets for DBs), authenticate/authorize every request, and rate-limit public endpoints.',
    realExample:
      'Only the reverse proxy/load balancer receives a public IP. App servers sit in private subnets behind security groups allowing only ports 80/443 from the LB, and databases live in isolated subnets accepting connections exclusively from app/worker security groups—never the public Internet.',
    tradeOffs: [
      {
        dimension: 'Defense-in-depth vs convenience',
        optionA: 'Network isolation, parameterized queries, and TLS add minor setup overhead.',
        optionB: 'Skipping them creates single-mistake breach blast radius.',
      },
      {
        dimension: 'Strict rate limits vs burst tolerance',
        optionA: 'Aggressive limits block abusive scraping and DDoS early.',
        optionB: 'Too-tight limits accidentally throttle legitimate bursty users or NAT-shared offices.',
      },
    ],
    interviewPhrasing: [
      '"Quick security pass: TLS everywhere in transit, encryption at rest, parameterized queries against SQLi, private subnets so DBs are never internet-accessible, and auth/rate limiting at the edge."',
    ],
    quiz: [
      {
        id: 'sec-q1',
        question: 'Which practice directly prevents SQL injection vulnerabilities?',
        options: [
          'Concatenating user input directly into SQL strings.',
          'Using parameterized queries / prepared statements.',
          'Enabling browser cookies without HttpOnly.',
          'Lowering DNS TTL to 5 seconds.',
        ],
        correctIndex: 1,
        explanation: 'Parameterized queries separate SQL structure from untrusted data so user input cannot alter query syntax.',
      },
      {
        id: 'sec-q2',
        question: 'Following the principle of least privilege, which component should have a public IP accessible from the Internet?',
        options: [
          'Primary SQL database.',
          'Internal Redis cache cluster.',
          'Load balancer / reverse proxy edge only.',
          'Every background worker node.',
        ],
        correctIndex: 2,
        explanation: 'Exposing only the edge proxy/LB keeps app servers, caches, queues, and databases isolated inside private subnets.',
      },
      {
        id: 'sec-q3',
        question: 'How should user passwords be stored in the database?',
        options: [
          'Plaintext inside an indexed VARCHAR column.',
          'Reversibly encrypted with a single hardcoded key in source code.',
          'Hashed with a slow adaptive password hashing function and unique per-user salt.',
          'Stored only in the browser URL query string.',
        ],
        correctIndex: 2,
        explanation: 'Salted slow hashing resists rainbow tables and brute-force attacks even if the database leaks.',
      },
    ],
  },
  {
    topicId: 'appendix',
    plainExplanation:
      'Back-of-the-envelope estimates rely on a handful of memorized magnitudes: powers of two (`1 KB ≈ 10^3`, `1 MB ≈ 10^6`, `1 GB ≈ 10^9`, `1 TB ≈ 10^12`), latency orders of magnitude (L1 ~ns, RAM ~100 ns, SSD ~150 µs, HDD seek ~10 ms, cross-continent round trip ~150 ms), and time (`1 day ≈ 86,400 ≈ 10^5 s`, `1 month ≈ 2.5M s`).',
    realExample:
      'If 100M daily active users upload 1 KB metadata each, storage is ~100 GB/day ≈ 3 TB/month ≈ 36 TB/year. Average write QPS is `10^8 / 86,400 ≈ 1,150 writes/s` (peak 2–3x ≈ 3,000 writes/s). That single 20-second calculation immediately tells you whether one primary DB can survive.',
    tradeOffs: [
      {
        dimension: 'Rough precision vs speed',
        optionA: 'Rounding to clean powers of 10 keeps interview math fast and error-free.',
        optionB: 'Chasing 4 decimal places burns minutes without changing the architecture.',
      },
      {
        dimension: 'Average vs Peak traffic',
        optionA: 'Sizing for average QPS under-provisions peaks (2x–5x spikes).',
        optionB: 'Always derive both average and peak estimates before choosing instance counts.',
      },
    ],
    interviewPhrasing: [
      '"RAM reads are roughly 1,000x faster than SSD random reads, and intra-datacenter round trips are ~200x faster than worldwide round trips—so keeping hot data in RAM and close to users yields huge wins."',
      '"Rounding 86,400 seconds/day to 10^5 gives us a fast sanity check: 100M requests/day is roughly 1,000 req/s average, so peak could hit 3,000–5,000 req/s."',
    ],
    quiz: [
      {
        id: 'appx-q1',
        question: 'Approximately how much faster is reading 1 MB sequentially from main memory compared to spinning disk (HDD)?',
        options: [
          'About the same speed (~1x).',
          '~1.5x faster.',
          'Roughly 80x faster (main memory ~250 µs vs HDD ~20–30 ms).',
          'HDD is actually faster than RAM.',
        ],
        correctIndex: 2,
        explanation: 'Classic latency numbers show RAM sequential reads are orders of magnitude faster than spinning-disk reads (and SSD sits between them).',
      },
      {
        id: 'appx-q2',
        question: 'Using powers of two, approximately how many bytes is 1 GB (2^30)?',
        options: ['~1 million (10^6)', '~1 billion (10^9)', '~1 trillion (10^12)', '~1 thousand (10^3)'],
        correctIndex: 1,
        explanation: '2^10 ≈ 1 KB (thousand), 2^20 ≈ 1 MB (million), 2^30 ≈ 1 GB (billion), 2^40 ≈ 1 TB (trillion).',
      },
      {
        id: 'appx-q3',
        question: 'Roughly how many round trips per second can a single packet sequence complete within a data center vs worldwide?',
        options: [
          '~2,000/s within a DC vs ~6–7/s worldwide.',
          '~6/s within a DC vs ~2,000/s worldwide.',
          '~10/s in both cases.',
          'Unlimited in both cases.',
        ],
        correctIndex: 0,
        explanation: 'A DC round trip is ~0.5 ms (~2,000/s), while a worldwide round trip is ~150 ms (~6–7/s) bounded by the speed of light in fiber.',
      },
    ],
  },
];
