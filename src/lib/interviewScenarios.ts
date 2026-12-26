export type InterviewLevel = 'beginner' | 'intermediate' | 'timed';

export interface InterviewChoice {
  id: string;
  label: string;
  followUp: string;
  tag: 'strong' | 'tradeoff' | 'risky';
}

export interface InterviewStep {
  id: string;
  phase: string;
  kind: 'question' | 'requirement_change' | 'failure_injection';
  prompt: string;
  choices?: InterviewChoice[];
  guidance: string;
}

export interface InterviewScenario {
  id: string;
  title: string;
  level: InterviewLevel;
  timeLimitMin: number | null; // null = untimed
  sourceOrigin: 'primer' | 'custom_exercise';
  primerSlug?: string;
  sourcePath?: string;
  relatedTopicIds: string[];
  summary: string;
  defaultComponents: string[];
  steps: InterviewStep[];
  rubric: string[];
}

export const ALL_DIAGRAM_COMPONENTS = [
  'Client',
  'DNS',
  'CDN',
  'Load Balancer',
  'Reverse Proxy',
  'App Servers',
  'Cache (Redis)',
  'Primary DB (SQL)',
  'Read Replicas',
  'NoSQL Store',
  'Queue',
  'Workers',
  'Object Store',
  'Search Index',
];

export const INTERVIEW_SCENARIOS: InterviewScenario[] = [
  {
    id: 'int-pastebin',
    title: 'Design Pastebin.com (or Bit.ly)',
    level: 'beginner',
    timeLimitMin: null,
    sourceOrigin: 'primer',
    primerSlug: 'pastebin',
    sourcePath: 'solutions/system_design/pastebin/README.md',
    relatedTopicIds: ['how-to-approach-a-system-design-interview-question', 'cache', 'database'],
    summary: 'Untimed guided mock interview covering scoping, read-heavy scaling, and a sudden primary DB outage.',
    defaultComponents: ['Client', 'DNS', 'CDN', 'Load Balancer', 'App Servers', 'Cache (Redis)', 'Primary DB (SQL)', 'Read Replicas', 'Object Store'],
    steps: [
      {
        id: 'p-1',
        phase: 'Step 1 · Requirements',
        kind: 'question',
        prompt: 'We need a Pastebin/short-link service. Walk me through your core use cases, non-functional requirements, and quick QPS/storage estimates before drawing.',
        guidance: 'Separate functional (create paste, fetch paste, expire, analytics) from non-functional (10:1+ read ratio, low read latency, high availability).',
      },
      {
        id: 'p-2',
        phase: 'Step 2 · Storage Choice',
        kind: 'question',
        prompt: 'Where should we store the shortlink metadata versus the multi-KB paste text bodies?',
        choices: [
          {
            id: 'both-sql',
            label: 'Put both shortlink metadata and full paste text inside one SQL table.',
            followUp: 'Simple to start, but large text blobs bloat the DB buffer pool and backups. Ask when you would split blobs out.',
            tag: 'tradeoff',
          },
          {
            id: 'split-sql-obj',
            label: 'Metadata/expiration index in SQL; immutable paste bodies in Object Store behind CDN.',
            followUp: 'Strong choice: SQL stays small and fast in RAM while Object Store + CDN handle bulk read bandwidth cheaply.',
            tag: 'strong',
          },
          {
            id: 'cache-only',
            label: 'Keep pastes only in Redis RAM for maximum speed.',
            followUp: 'Risky: Redis is volatile/expensive for durable retention. You need persistent backing storage.',
            tag: 'risky',
          },
        ],
        guidance: 'State why splitting hot lookup indexes from large immutable blobs saves RAM and improves cache hit ratios.',
      },
      {
        id: 'p-3',
        phase: 'Step 3 · Requirement Change',
        kind: 'requirement_change',
        prompt: 'Plot twist: a celebrity tweets a single paste link, driving 10,000 reads/s to that ONE key for 30 minutes. How does your design survive?',
        choices: [
          {
            id: 'cdn-cache',
            label: 'Serve immutable pastes via CDN + cache-aside with request coalescing on cache miss.',
            followUp: 'Great: CDN absorbs repeat reads at the edge and request coalescing stops stampeding the DB if the key expires.',
            tag: 'strong',
          },
          {
            id: 'shard-db',
            label: 'Immediately shard the SQL database by shortlink hash.',
            followUp: 'Sharding does NOT fix a single hot key—all 10,000 req/s still hammer the one shard owning that key!',
            tag: 'risky',
          },
        ],
        guidance: 'Distinguish horizontal data scale (sharding) from single hot-key read spikes (CDN + caching + coalescing).',
      },
      {
        id: 'p-4',
        phase: 'Step 4 · Failure Injected',
        kind: 'failure_injection',
        prompt: 'Your Primary DB crashes abruptly. What happens to reads vs writes, and how do you recover cleanly?',
        guidance: 'Reads continue via CDN/Cache/Replicas; direct writes fail during failover until a healthy replica is promoted (~10 s) or wait in a durable queue.',
      },
    ],
    rubric: [
      'Clarified functional scope, expiration, and read-vs-write skew upfront.',
      'Included reasonable QPS and storage math before picking infrastructure.',
      'Chose SQL metadata + Object Store/CDN cleanly with clear justification.',
      'Solved the single hot-key spike with caching/CDN rather than sharding.',
      'Explained read vs write behavior and failover recovery during Primary DB crash.',
      'Named at least one security or abuse concern (rate limiting, TTL cleanup, size cap).',
    ],
  },
  {
    id: 'int-scaling-aws',
    title: 'Design a System Scaling to Millions on AWS',
    level: 'beginner',
    timeLimitMin: null,
    sourceOrigin: 'primer',
    primerSlug: 'scaling_aws',
    sourcePath: 'solutions/system_design/scaling_aws/README.md',
    relatedTopicIds: ['domain-name-system', 'content-delivery-network', 'load-balancer', 'application-layer'],
    summary: 'Untimed progressive scaling interview: evolve a single box step by step to serve millions of users on AWS.',
    defaultComponents: ['Client', 'DNS', 'CDN', 'Load Balancer', 'App Servers', 'Cache (Redis)', 'Primary DB (SQL)', 'Read Replicas', 'Queue', 'Workers', 'Object Store'],
    steps: [
      {
        id: 'a-1',
        phase: 'Step 1 · Single-Box Baseline',
        kind: 'question',
        prompt: 'Start with just a few hundred users. What is the simplest AWS architecture you deploy first, and what is your first bottleneck when traffic grows?',
        guidance: 'Begin simple (Client -> Route 53 DNS -> single EC2 running web+DB), then separate DB and Object Store (S3) once disk/CPU contend.',
      },
      {
        id: 'a-2',
        phase: 'Step 2 · Scaling Reads',
        kind: 'question',
        prompt: 'Users grow 100x and reads dominate writes. Which combination scales reads with the best cost/effort leverage first?',
        choices: [
          {
            id: 'cdn-cache-rep',
            label: 'Add CDN for static assets, ElastiCache/Redis for hot reads, and RDS Read Replicas behind ALB.',
            followUp: 'Solid progression! Solves static bandwidth, hot queries, and read QPS without premature sharding.',
            tag: 'strong',
          },
          {
            id: 'shard-first',
            label: 'Immediately shard SQL across 16 instances before adding caching or replicas.',
            followUp: 'Premature complexity: sharding breaks joins and adds operational pain before easier read levers are exhausted.',
            tag: 'risky',
          },
        ],
        guidance: 'Order scaling steps by leverage: static CDN -> caching -> read replicas -> autoscaling -> async queues -> sharding/federation.',
      },
      {
        id: 'a-3',
        phase: 'Step 3 · Requirement Change',
        kind: 'requirement_change',
        prompt: 'Traffic now swings 10x between day and night, and a slow image-processing task blocks web server threads. How do you evolve the architecture?',
        guidance: 'Add Auto Scaling groups across AZs for stateless web/API servers, and offload slow jobs to SQS + autoscaled Worker EC2s/containers.',
      },
      {
        id: 'a-4',
        phase: 'Step 4 · Failure Injected',
        kind: 'failure_injection',
        prompt: 'An entire Availability Zone loses power. Walk through which components survive automatically and where downtime could still happen.',
        guidance: 'Multi-AZ ALB + autoscaled stateless apps keep serving; Multi-AZ RDS fails over to synchronous standby; verify CDN/S3 regional resilience.',
      },
    ],
    rubric: [
      'Started with a minimal single-box baseline instead of over-engineering day one.',
      'Separated DB and static Object Store cleanly when splitting the monolith.',
      'Prioritized CDN, caching, and read replicas ahead of SQL sharding.',
      'Used autoscaling + SQS/workers to absorb diurnal spikes and slow tasks.',
      'Evaluated Multi-AZ failure isolation and remaining single points of failure.',
      'Addressed VPC/security group isolation (DBs only in private subnets).',
    ],
  },
  {
    id: 'int-query-cache',
    title: 'Design a Distributed Query Cache',
    level: 'intermediate',
    timeLimitMin: 35,
    sourceOrigin: 'primer',
    primerSlug: 'query_cache',
    sourcePath: 'solutions/system_design/query_cache/README.md',
    relatedTopicIds: ['cache', 'performance-vs-scalability', 'consistency-patterns'],
    summary: 'Intermediate mock interview covering O(1) LRU cache design, cluster sharding, and cache-node failure storms.',
    defaultComponents: ['Client', 'DNS', 'Load Balancer', 'App Servers', 'Cache (Redis)', 'Search Index'],
    steps: [
      {
        id: 'qc-1',
        phase: 'Step 1 · Single-Node Data Structure',
        kind: 'question',
        prompt: 'Design the in-memory data structure on a single cache node for O(1) lookup, insert, and LRU eviction. Estimate RAM for 10M cached queries.',
        guidance: 'Pair a hash map (query -> node pointer) with a doubly linked list (MRU at head, LRU at tail); multiply entry count by avg payload size.',
      },
      {
        id: 'qc-2',
        phase: 'Step 2 · Distributing Across Machines',
        kind: 'question',
        prompt: 'The working set exceeds one machine’s RAM. How should Query API servers pick which cache shard owns a query key?',
        choices: [
          {
            id: 'mod-hash',
            label: 'Simple `hash(query) % N` across N cache nodes.',
            followUp: 'Works statically, but adding or losing 1 node remaps nearly every key and triggers a massive cold-miss storm.',
            tag: 'tradeoff',
          },
          {
            id: 'consistent-hash',
            label: 'Consistent hashing ring with virtual nodes.',
            followUp: 'Strong: adding/losing 1 node only remaps ~1/N of the keys, keeping cluster hit ratio high.',
            tag: 'strong',
          },
          {
            id: 'broadcast-all',
            label: 'Query every cache node in parallel and return the first hit.',
            followUp: 'Multiplies network/CPU load by N and wastes cluster capacity on duplicate work.',
            tag: 'risky',
          },
        ],
        guidance: 'Contrast modulo hashing vs consistent hashing when cluster membership changes.',
      },
      {
        id: 'qc-3',
        phase: 'Step 3 · Requirement Change',
        kind: 'requirement_change',
        prompt: 'Search index pages now update frequently, and users complain about seeing stale snippets for hours. How do you tune freshness without killing hit rate?',
        guidance: 'Add TTL expiration with jitter, event-driven invalidation for hot updated documents, and optional refresh-ahead for top queries.',
      },
      {
        id: 'qc-4',
        phase: 'Step 4 · Failure Injected',
        kind: 'failure_injection',
        prompt: 'One cache shard dies while a breaking news query drives 30% of all traffic to that key. How do you keep the Search Index alive?',
        guidance: 'Failover/replicate hot keys, coalesce identical in-flight misses so only 1 request queries the index, and serve short-lived L1 local cache for ultra-hot queries.',
      },
    ],
    rubric: [
      'Explained O(1) hash map + doubly linked list LRU structure clearly.',
      'Estimated working-set RAM and node count before picking sharding.',
      'Chose consistent hashing over modulo hashing to survive node churn.',
      'Addressed stale result invalidation (TTL + jitter / selective purge).',
      'Handled hot-key saturation and cold-miss storms with coalescing/L1 cache.',
      'Discussed thread safety/locking or single-threaded event-loop trade-offs.',
    ],
  },
  {
    id: 'int-social-feed',
    title: 'Design Twitter Timeline & Search',
    level: 'intermediate',
    timeLimitMin: 35,
    sourceOrigin: 'primer',
    primerSlug: 'twitter',
    sourcePath: 'solutions/system_design/twitter/README.md',
    relatedTopicIds: ['cache', 'asynchronism', 'availability-vs-consistency', 'database'],
    summary: 'Intermediate mock interview focusing on fan-out trade-offs, celebrity accounts, and cache shard loss.',
    defaultComponents: ['Client', 'DNS', 'CDN', 'Load Balancer', 'App Servers', 'Cache (Redis)', 'Primary DB (SQL)', 'Read Replicas', 'Queue', 'Workers', 'Object Store', 'Search Index'],
    steps: [
      {
        id: 'f-1',
        phase: 'Step 1 · Requirements & CAP',
        kind: 'question',
        prompt: 'Users post tweets, read a chronological home timeline, and search keywords. Should the timeline favor CP or AP during a network partition, and why?',
        guidance: 'Timelines are classic AP / eventually consistent reads: showing a slightly stale feed beats returning HTTP 503.',
      },
      {
        id: 'f-2',
        phase: 'Step 2 · Fan-Out Architecture',
        kind: 'question',
        prompt: 'How do you generate each user’s home timeline when someone posts?',
        choices: [
          {
            id: 'pull-only',
            label: 'Fan-out on read: query and merge followed accounts’ latest posts on every load.',
            followUp: 'Simple writes, but heavy read latency for users following 1,000+ accounts at peak traffic.',
            tag: 'tradeoff',
          },
          {
            id: 'push-only',
            label: 'Fan-out on write: push the post ID into every follower’s precomputed Redis timeline list.',
            followUp: 'Ultra-fast timeline reads—until a celebrity with 50M followers posts and explodes write queues!',
            tag: 'tradeoff',
          },
          {
            id: 'hybrid',
            label: 'Hybrid: push for ordinary users, pull/merge on read for high-follower celebrity accounts.',
            followUp: 'Production-proven balance! Keeps ordinary reads O(1) while protecting the fan-out fleet from celebrity write storms.',
            tag: 'strong',
          },
        ],
        guidance: 'Contrast read amplification vs write amplification and mention the celebrity threshold.',
      },
      {
        id: 'f-3',
        phase: 'Step 3 · Requirement Change',
        kind: 'requirement_change',
        prompt: 'Product launches live viral video replies, and a user with 40M followers posts during a major event. How do you protect timeline latency?',
        guidance: 'Exclude celebrity accounts from push fan-out, merge their cached recent posts at read time, and put video chunks behind CDN + Object Store.',
      },
      {
        id: 'f-4',
        phase: 'Step 4 · Failure Injected',
        kind: 'failure_injection',
        prompt: 'One Redis shard holding 10% of precomputed timelines crashes and restarts cold. How do you rebuild without crushing SQL?',
        guidance: 'Fallback lazily on miss via cache-aside + request coalescing, serve stale/partial feeds if needed, and rate-limit rebuild concurrency with backoff.',
      },
    ],
    rubric: [
      'Framed CAP/consistency choice clearly (AP/eventual for timeline reads).',
      'Explained push vs pull fan-out trade-offs and selected hybrid for celebrities.',
      'Separated media/video delivery via CDN + Object Store from timeline metadata.',
      'Protected SQL from cold cache rebuild storms using coalescing/rate limiting.',
      'Mentioned async workers/queues for fan-out decoupling and retries.',
      'Identified concrete monitoring signals (cache hit rate, fan-out lag, p99 read latency).',
    ],
  },
  {
    id: 'int-mint',
    title: 'Design Mint.com',
    level: 'intermediate',
    timeLimitMin: 35,
    sourceOrigin: 'primer',
    primerSlug: 'mint',
    sourcePath: 'solutions/system_design/mint/README.md',
    relatedTopicIds: ['asynchronism', 'database', 'security'],
    summary: 'Intermediate mock interview covering bank account extraction queues, categorization rules, and PII protection.',
    defaultComponents: ['Client', 'DNS', 'Load Balancer', 'App Servers', 'Cache (Redis)', 'Primary DB (SQL)', 'Read Replicas', 'Queue', 'Workers', 'Object Store'],
    steps: [
      {
        id: 'm-1',
        phase: 'Step 1 · Requirements & Sync Window',
        kind: 'question',
        prompt: 'Users connect bank accounts so the system extracts transactions daily, categorizes spending, and alerts on budgets. How do you scope sync cadence and storage?',
        guidance: 'Clarify automated daily sync vs manual refresh, transaction retention (years), seller categorization rules, and user manual overrides.',
      },
      {
        id: 'm-2',
        phase: 'Step 2 · Ingestion Pipeline',
        kind: 'question',
        prompt: 'External bank APIs are slow and flaky. How should Accounts API trigger transaction extraction?',
        choices: [
          {
            id: 'sync-http',
            label: 'Fetch all bank transactions synchronously inside the user’s HTTP request.',
            followUp: 'Risky: slow banks tie up API threads, time out browsers, and fail whole dashboards.',
            tag: 'risky',
          },
          {
            id: 'async-queue',
            label: 'Enqueue extraction jobs onto a durable queue; workers extract and fan out to category/budget/notification services.',
            followUp: 'Strong! Decouples slow third-party APIs, enables exponential backoff retries, and keeps user reads fast.',
            tag: 'strong',
          },
        ],
        guidance: 'Always isolate slow, unreliable third-party dependencies behind async queues and worker timeouts.',
      },
      {
        id: 'm-3',
        phase: 'Step 3 · Requirement Change',
        kind: 'requirement_change',
        prompt: 'Users now demand instant manual recategorization ("treat all Starbucks as Work Expenses") AND real-time budget alert notifications.',
        guidance: 'Layer per-user override rules ahead of the global seller-to-category map, recompute affected monthly aggregates incrementally, and publish alert events to the notification queue.',
      },
      {
        id: 'm-4',
        phase: 'Step 4 · Failure Injected',
        kind: 'failure_injection',
        prompt: 'A bank API goes down for 4 hours during nightly sync, and later your extraction job accidentally runs twice for the same date range. How do you stay accurate?',
        guidance: 'Retry with jittered exponential backoff + DLQ, and deduplicate ingested transactions via idempotent composite keys (`account_id`, external `tx_id`) so budgets never double-count.',
      },
    ],
    rubric: [
      'Scoped daily sync, categorization, manual overrides, and budget alerts.',
      'Estimated accounts, monthly transactions, and multi-year SQL/log storage.',
      'Isolated flaky bank APIs behind durable queues and worker pools.',
      'Explained idempotent transaction ingestion preventing duplicate charges.',
      'Described aggregation (batch/MapReduce or incremental rollups) and caching.',
      'Addressed encryption at rest/in transit, token vaults, and PII access controls.',
    ],
  },
  {
    id: 'int-social-graph',
    title: 'Design Social Network Graph Data Structures',
    level: 'intermediate',
    timeLimitMin: 35,
    sourceOrigin: 'primer',
    primerSlug: 'social_graph',
    sourcePath: 'solutions/system_design/social_graph/README.md',
    relatedTopicIds: ['database', 'cache', 'latency-vs-throughput'],
    summary: 'Intermediate mock interview covering distributed adjacency lists, Lookup Service, and shortest-path BFS.',
    defaultComponents: ['Client', 'DNS', 'Load Balancer', 'App Servers', 'Cache (Redis)', 'NoSQL Store'],
    steps: [
      {
        id: 'sg-1',
        phase: 'Step 1 · Graph Scale & Representation',
        kind: 'question',
        prompt: 'Design a service that finds the shortest path (degrees of separation) between two users across 100M+ users. Estimate edges and RAM footprint.',
        guidance: '100M users × ~50–100 friends ≈ 5B–10B edges. Adjacency lists of 64-bit IDs exceed one server’s RAM quickly, requiring sharding.',
      },
      {
        id: 'sg-2',
        phase: 'Step 2 · Shortest Path Search',
        kind: 'question',
        prompt: 'How do you find the shortest connection path efficiently across sharded Person Servers?',
        choices: [
          {
            id: 'dfs',
            label: 'Depth-first search (DFS) traversing one friend at a time.',
            followUp: 'DFS does NOT guarantee shortest path and can wander deep into irrelevant subgraphs.',
            tag: 'risky',
          },
          {
            id: 'bfs-single',
            label: 'Unidirectional BFS from the source user.',
            followUp: 'Correct shortest path, though branching factor b^d grows exponentially with hop depth d.',
            tag: 'tradeoff',
          },
          {
            id: 'bibfs',
            label: 'Bidirectional BFS expanding from source and target simultaneously, batching friend lookups per shard.',
            followUp: 'Strong! Drops explored nodes dramatically (~b^(d/2)) and cuts round-trip RPCs via batched fetches.',
            tag: 'strong',
          },
        ],
        guidance: 'Show both algorithmic speedup (bidirectional BFS) and network speedup (batching lookups per shard).',
      },
      {
        id: 'sg-3',
        phase: 'Step 3 · Requirement Change',
        kind: 'requirement_change',
        prompt: 'Product wants paths to rank mutual-interest colleagues first and cap search latency under 300 ms even when a user has 50,000 connections.',
        guidance: 'Introduce strict hop/expansion budgets, skip/defer ultra-high-degree super-nodes if needed, and cache hot adjacency lists + frequent path queries.',
      },
      {
        id: 'sg-4',
        phase: 'Step 4 · Failure Injected',
        kind: 'failure_injection',
        prompt: 'One Person Server shard fails mid-traversal while Lookup Service returns stale shard pointers. How do you degrade gracefully?',
        guidance: 'Replicate shards across nodes, invalidate Lookup Service cache on connection errors, and return best-effort partial results with retry/timeout budgets rather than hanging.',
      },
    ],
    rubric: [
      'Estimated users, edges, and memory footprint to justify sharding.',
      'Separated Lookup Service (user -> shard) from sharded Person Servers.',
      'Chose bidirectional BFS with visited-set cycle protection.',
      'Batched cross-shard RPCs to minimize round-trip latency.',
      'Discussed super-node blowup mitigation and caching hot adjacency lists.',
      'Addressed shard replication and graceful timeout/failure degradation.',
    ],
  },
  {
    id: 'int-sales-rank',
    title: "Design Amazon's Sales Rank by Category",
    level: 'timed',
    timeLimitMin: 40,
    sourceOrigin: 'primer',
    primerSlug: 'sales_rank',
    sourcePath: 'solutions/system_design/sales_rank/README.md',
    relatedTopicIds: ['asynchronism', 'database', 'cache'],
    summary: 'Timed senior mock interview: rolling 7-day sales aggregation via MapReduce, atomic swap, and batch outage recovery.',
    defaultComponents: ['Client', 'DNS', 'CDN', 'Load Balancer', 'App Servers', 'Cache (Redis)', 'Primary DB (SQL)', 'Read Replicas', 'Object Store', 'Queue', 'Workers'],
    steps: [
      {
        id: 'sr-1',
        phase: 'Step 1 · Requirements & Math',
        kind: 'question',
        prompt: 'Design Amazon’s hourly updated "most popular products by category" over the past week. Clarify freshness, categories, and order QPS/storage.',
        guidance: 'Check total orders/month, rolling 7-day window, read-vs-write skew on bestseller pages, and whether exact real-time ordering is needed.',
      },
      {
        id: 'sr-2',
        phase: 'Step 2 · Ranking Computation',
        kind: 'question',
        prompt: 'How should you compute the top-ranked products per category every hour?',
        choices: [
          {
            id: 'live-groupby',
            label: 'Run `SELECT category, product_id, SUM(qty) ... GROUP BY` on the live checkout SQL primary on every page view.',
            followUp: 'Dangerous: massive aggregation scans crush checkout writes and violate read latency SLAs.',
            tag: 'risky',
          },
          {
            id: 'mapreduce-batch',
            label: 'Log sales events to Object Store and run periodic MapReduce/batch jobs: aggregate by `(category, product)`, then sort per category.',
            followUp: 'Strong! Completely decouples analytics from checkout traffic and serves ranked lists straight from cache/SQL replicas.',
            tag: 'strong',
          },
        ],
        guidance: 'Decouple heavy analytical aggregations from OLTP checkout databases.',
      },
      {
        id: 'sr-3',
        phase: 'Step 3 · Requirement Change',
        kind: 'requirement_change',
        prompt: 'A major Prime Day sale brings 20x normal reads to the Electronics bestseller list, and merchants now want the ranking window updated every 10 minutes instead of hourly.',
        guidance: 'Serve hot category pages from CDN + Redis with stale-while-revalidate; transition from full 7-day re-scans to incremental hourly/10-minute rolling bucket subtraction/addition.',
      },
      {
        id: 'sr-4',
        phase: 'Step 4 · Failure Injected',
        kind: 'failure_injection',
        prompt: 'The batch ranking job crashes halfway through writing new ranks into SQL. How do you ensure shoppers never see half-empty or corrupted bestseller lists?',
        guidance: 'Write new results to a staging table/versioned key, validate row counts, then swap atomically (pointer flip or transaction rename) so prior valid rankings stay live until success.',
      },
    ],
    rubric: [
      'Clarified rolling window, update SLA, and read-heavy bestseller traffic.',
      'Estimated orders, product/category counts, and log storage.',
      'Decoupled live checkout DB from offline MapReduce/batch ranking.',
      'Explained aggregate-then-sort pipeline and incremental window optimization.',
      'Used atomic staging/swap publishing so failed runs never corrupt reads.',
      'Cached top category lists via Redis/CDN to absorb flash-sale read spikes.',
    ],
  },
  {
    id: 'int-crawler',
    title: 'Design a Web Crawler',
    level: 'timed',
    timeLimitMin: 40,
    sourceOrigin: 'primer',
    primerSlug: 'web_crawler',
    sourcePath: 'solutions/system_design/web_crawler/README.md',
    relatedTopicIds: ['asynchronism', 'communication', 'database', 'appendix'],
    summary: 'Timed senior mock interview: async crawling pipeline, freshness SLA shift, and spider trap mitigation.',
    defaultComponents: ['Client', 'DNS', 'Load Balancer', 'App Servers', 'Cache (Redis)', 'NoSQL Store', 'Queue', 'Workers', 'Search Index'],
    steps: [
      {
        id: 'w-1',
        phase: 'Step 1 · Pipeline & Estimates',
        kind: 'question',
        prompt: 'Design a web crawler indexing 1 billion pages refreshed weekly. Estimate pages/sec, storage, and sketch the decoupled crawl vs query flow.',
        guidance: '10^9 / ~600,000 s ≈ 1,600 pages/s. Decouple async Crawler/Queues/Workers from synchronous Query API + Reverse Index.',
      },
      {
        id: 'w-2',
        phase: 'Step 2 · Deduplication Strategy',
        kind: 'question',
        prompt: 'How do you avoid crawling the same URL twice or indexing identical mirrored pages?',
        choices: [
          {
            id: 'in-mem-set',
            label: 'Store every visited URL in a Python set inside one crawler process.',
            followUp: 'Breaks immediately on scale and crashes—1B URLs exceed one machine’s memory and lose state on restart.',
            tag: 'risky',
          },
          {
            id: 'norm-hash-nosql',
            label: 'Normalize URLs, keep distributed visited/frontier store (NoSQL/Bloom filter), and hash page content signatures.',
            followUp: 'Strong: handles both URL cycles and near-duplicate mirrored content durably across workers.',
            tag: 'strong',
          },
        ],
        guidance: 'Separate URL deduplication from content deduplication.',
      },
      {
        id: 'w-3',
        phase: 'Step 3 · Requirement Change',
        kind: 'requirement_change',
        prompt: 'Breaking news partners now require <5 minute freshness on news domains while static blogs stay weekly. How do you change scheduling?',
        guidance: 'Replace a single FIFO queue with priority/multi-tier frontier queues ranked by domain change frequency and importance.',
      },
      {
        id: 'w-4',
        phase: 'Step 4 · Failure Injected',
        kind: 'failure_injection',
        prompt: 'One domain generates an infinite calendar URL spider trap AND stalls HTTP connections for 30 s each. How do you keep worker throughput healthy?',
        guidance: 'Enforce strict per-host politeness/concurrency caps, max URL depth & cycle detection, aggressive connect/read timeouts, and circuit-breaker domain throttling.',
      },
    ],
    rubric: [
      'Estimated crawl rate (pages/s), storage footprint, and network bandwidth.',
      'Decoupled async crawler pipeline from synchronous user search API.',
      'Handled URL normalization, distributed visited state, and duplicate content.',
      'Adapted frontier scheduling with priority queues for breaking-news freshness.',
      'Protected workers against spider traps, slow hosts, and timeouts.',
      'Mentioned robots.txt politeness, retries, and idempotent index updates.',
    ],
  },
  {
    id: 'int-payments',
    title: 'High-Throughput Order & Payment Pipeline',
    level: 'timed',
    timeLimitMin: 40,
    sourceOrigin: 'custom_exercise',
    relatedTopicIds: ['consistency-patterns', 'availability-patterns', 'asynchronism', 'security'],
    summary: 'Custom exercise (not from The System Design Primer): strict payment durability, flash-sale write burst, and simultaneous crash recovery.',
    defaultComponents: ['Client', 'DNS', 'Load Balancer', 'Reverse Proxy', 'App Servers', 'Primary DB (SQL)', 'Read Replicas', 'Queue', 'Workers'],
    steps: [
      {
        id: 'o-1',
        phase: 'Step 1 · Consistency & Idempotency',
        kind: 'question',
        prompt: 'Design checkout & order placement. If a mobile client times out and retries POST /orders, how do you guarantee the customer is NEVER charged twice?',
        guidance: 'Require client-generated idempotency keys persisted with a unique constraint inside the same transactional boundary.',
      },
      {
        id: 'o-2',
        phase: 'Step 2 · Replication Durability',
        kind: 'question',
        prompt: 'For payment records, how do you configure Primary-to-Standby replication?',
        choices: [
          {
            id: 'async-fast',
            label: 'Asynchronous replication for minimum write latency.',
            followUp: 'Risky! A primary crash loses acknowledged writes inside the replica lag window (`0.1 / (1 - util)`). Unacceptable for payments.',
            tag: 'risky',
          },
          {
            id: 'sync-durable',
            label: 'Synchronous replication (+write round-trip latency) so zero acknowledged writes are lost.',
            followUp: 'Strong engineering bar: you explicitly pay +10 ms latency to guarantee zero data loss on primary failure.',
            tag: 'strong',
          },
        ],
        guidance: 'State the exact latency-vs-durability trade-off explicitly.',
      },
      {
        id: 'o-3',
        phase: 'Step 3 · Requirement Change',
        kind: 'requirement_change',
        prompt: 'A flash sale spikes incoming order writes from 200/s to 3,000/s for 60 seconds. Your DB primary peaks at 2,000/s. How do you accept orders with zero errors and drain cleanly?',
        guidance: 'Acknowledge durably into a queue, size worker fleet >= required average drain rate (e.g., 6 workers @ 200/s drain 108k backlog in ~108 s <= 120 s), and enforce back pressure limits.',
      },
      {
        id: 'o-4',
        phase: 'Step 4 · Failure Injected',
        kind: 'failure_injection',
        prompt: 'During the spike, a payment worker dies mid-execution AND the primary DB crashes right after. Walk through recovery with zero double-charges and zero lost orders.',
        guidance: 'Queue redelivers unacked worker job -> idempotency key prevents double charge; sync standby promotes cleanly with zero lost committed orders.',
      },
    ],
    rubric: [
      'Enforced idempotency keys with DB uniqueness constraints for safe retries.',
      'Chose synchronous replication/CP durability with explicit latency trade-off.',
      'Used durable queue + sized workers to absorb 3,000/s spike and drain backlog.',
      'Defined back pressure and dead-letter queue handling for poison messages.',
      'Walked through simultaneous worker + primary crash recovery safely.',
      'Addressed PCI/TLS, private DB subnets, and parameterized queries.',
    ],
  },
];

export function formatArchitectureDiagram(components: string[], customNotes: string): string {
  const ordered = ALL_DIAGRAM_COMPONENTS.filter((c) => components.includes(c));
  const chain = ordered.length > 0 ? ordered.join(' -> ') : '(no components selected)';
  const custom = customNotes.trim();
  return custom ? `Components: ${chain}\n\nCustom Diagram:\n${custom}` : `Components: ${chain}`;
}

export function buildAiGradingPrompt(params: {
  scenario: InterviewScenario;
  elapsedLabel: string;
  answers: Record<string, string>;
  choices: Record<string, string>;
  components: string[];
  customDiagram: string;
  rubricChecks: boolean[];
}): string {
  const { scenario, elapsedLabel, answers, choices, components, customDiagram, rubricChecks } = params;
  const selfScore = rubricChecks.filter(Boolean).length;
  const originLabel =
    scenario.sourceOrigin === 'primer'
      ? `The System Design Primer (source/${scenario.sourcePath})`
      : 'Custom exercise (authored for this app, not from the Primer)';

  const lines: string[] = [
    `You are a strict Senior/Staff System Design Interviewer. Grade my mock interview performance honestly and concisely.`,
    ``,
    `## Interview`,
    `- **Scenario:** ${scenario.title}`,
    `- **Source:** ${originLabel}`,
    `- **Level:** ${scenario.level}`,
    `- **Time:** ${elapsedLabel}`,
    ``,
    `## Architecture Diagram`,
    '```text',
    formatArchitectureDiagram(components, customDiagram),
    '```',
    ``,
    `## Questions & My Responses`,
  ];

  scenario.steps.forEach((st, idx) => {
    lines.push(``, `### ${idx + 1}. ${st.phase} (${st.kind.replace('_', ' ')})`);
    lines.push(`**Interviewer:** ${st.prompt}`);
    if (st.choices && choices[st.id]) {
      const ch = st.choices.find((c) => c.id === choices[st.id]);
      if (ch) lines.push(`**My Choice:** ${ch.label}`);
    }
    const ans = (answers[st.id] ?? '').trim();
    lines.push(`**My Answer:** ${ans || '(no written answer provided)'}`);
  });

  lines.push(
    ``,
    `## Self-Score Rubric (${selfScore}/${scenario.rubric.length})`,
    ...scenario.rubric.map((r, i) => `- [${rubricChecks[i] ? 'x' : ' '}] ${r}`),
    ``,
    `## Grading Request`,
    `1. Give a realistic hire signal (No Hire / Lean No / Lean Hire / Hire / Strong Hire) and justify it.`,
    `2. Audit each rubric item (Pass / Partial / Miss) — challenge my self-score where I was too generous.`,
    `3. Identify the top 3 gaps, trade-offs, or failure modes I missed.`,
    `4. Rewrite my weakest answer into 2–3 crisp sentences a senior candidate would say aloud.`
  );

  return lines.join('\n');
}
