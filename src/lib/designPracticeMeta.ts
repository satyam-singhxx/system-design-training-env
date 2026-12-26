export interface DesignPracticeMeta {
  slug: string;
  promptSummary: string;
  hints: {
    requirements: string[];
    estimates: string[];
    architecture: string[];
    deepDives: string[];
    failures: string[];
  };
  failureDrills: string[];
  rubric: string[];
}

export const DESIGN_PRACTICE_META: Record<string, DesignPracticeMeta> = {
  pastebin: {
    slug: 'pastebin',
    promptSummary: 'Design a service like Pastebin.com (or Bit.ly) where users create short links for text pastes, view them, track analytics, and expire old entries.',
    hints: {
      requirements: [
        'Clarify read vs write ratio (heavily read-skewed), expiration policy, anonymous vs logged-in users, and whether analytics need to be real-time.',
        'Ask about max paste size and whether custom short links are required.',
      ],
      estimates: [
        'Use `1 month ≈ 2.5M seconds` to convert monthly writes and reads into average req/s.',
        'Store only metadata/shortlinks in SQL and large paste bodies in object storage; estimate GB/month accordingly.',
      ],
      architecture: [
        'Separate Write API, Read API, and Analytics workers behind a Web Server.',
        'Pair a relational DB (metadata lookup by shortlink) with Object Store (paste text).',
      ],
      deepDives: [
        'Think about shortlink uniqueness: MD5/hash + Base62 encoding + collision check (or pre-generated key service).',
        'Decide whether to serve raw text directly from Object Store/CDN vs proxying through the Read API.',
      ],
      failures: [
        'Consider DB primary saturation under reads, cache cold starts, expired paste cleanup jobs, and hot/viral paste keys.',
      ],
    },
    failureDrills: [
      'A viral paste gets 10,000 req/s for 20 minutes — how do you keep the primary DB from tipping over?',
      'Two concurrent paste creations generate the same truncated hash — how do you guarantee uniqueness?',
      'The analytics job lags behind by 2 hours — should paste creation or reading fail?',
    ],
    rubric: [
      'Scoped core use cases, out-of-scope items, and read-heavy ratio clearly.',
      'Estimated average/peak QPS, monthly storage, and bandwidth with sensible rounding.',
      'Drew clean separation between Write API, Read API, SQL metadata, and Object Store.',
      'Explained shortlink generation (hash + Base62 + collision handling) and expiration.',
      'Identified hot-key caching, read replicas, CDN, and async analytics scaling.',
      'Addressed SPOFs, security (rate limiting/abuse), and data durability trade-offs.',
    ],
  },
  twitter: {
    slug: 'twitter',
    promptSummary: 'Design a Twitter-like timeline and keyword search system supporting posting tweets, home timeline, user timeline, and search at massive scale.',
    hints: {
      requirements: [
        'Distinguish posting vs reading home timeline vs user timeline vs keyword search.',
        'Clarify fan-out constraints: ordinary users vs celebrity accounts with millions of followers.',
      ],
      estimates: [
        'Remember 1 tweet has small text (~140–280 bytes) plus optional media pointers; home timeline reads dominate writes heavily.',
        'Convert monthly active users and tweets/day into read QPS, write QPS, and fan-out deliveries/second.',
      ],
      architecture: [
        'Split Read API, Write API, and Search API; connect Timeline Service and Fan-Out Service to Memory Cache.',
        'Keep tweet/user metadata in SQL and media blobs in Object Store.',
      ],
      deepDives: [
        'Compare fan-out-on-write (push to follower timelines in RAM) vs fan-out-on-read (pull on timeline load) — especially for celebrities.',
        'Trace how Search Service indexes tweets asynchronously into an inverted index.',
      ],
      failures: [
        'Address Redis/cache node loss holding precomputed timelines, celebrity fan-out storms, and DB lag between write and search.',
      ],
    },
    failureDrills: [
      'A celebrity with 50M followers posts a tweet — what breaks with pure fan-out-on-write, and how does a hybrid approach fix it?',
      'Your timeline Memory Cache cluster loses a shard — how do you rebuild affected user timelines without overwhelming SQL?',
    ],
    rubric: [
      'Clarified tweets, home/user timelines, search, and read-vs-write skew.',
      'Estimated write QPS, read QPS, fan-out rate, and storage growth.',
      'Separated Read/Write/Search APIs plus Timeline, Fan-Out, and Cache tiers.',
      'Articulated push vs pull fan-out trade-off including the celebrity edge case.',
      'Designed keyword search indexing and horizontal scaling (replicas, sharding, CDN).',
      'Called out cache loss recovery, replication lag, and eventual consistency of timelines.',
    ],
  },
  web_crawler: {
    slug: 'web_crawler',
    promptSummary: 'Design a distributed web crawler that discovers and fetches pages, avoids duplicates and cycles, updates stale results, and powers basic keyword search.',
    hints: {
      requirements: [
        'Clarify crawl freshness, robots.txt politeness, cycle/duplicate detection, and search query serving.',
        'Ask whether you need full web scale or a bounded document corpus.',
      ],
      estimates: [
        'Estimate total pages stored, average HTML/text size per page, crawl rate (pages/sec), and search QPS.',
        'Check network bandwidth needed to fetch millions/billions of pages continuously.',
      ],
      architecture: [
        'Decouple crawling from user search: Crawler Service pushes fetched pages into Queues for Reverse Index Service and Document Service.',
        'Keep crawled link graph/state in NoSQL or key-value store for high write throughput.',
      ],
      deepDives: [
        'Explain duplicate/cycle detection: URL frontier normalization, visited set, and content signatures/fingerprints.',
        'Describe how you handle crawler traps (infinite calendar URLs) and per-host politeness throttling.',
      ],
      failures: [
        'What happens if a worker crashes mid-crawl, a site stalls with slow timeouts, or the reverse index queue backs up?',
      ],
    },
    failureDrills: [
      'One domain generates infinite dynamically parameterized links (spider trap) — how do you detect and stop it?',
      'A crawler worker crashes after fetching a page but before acknowledging the queue — how do you stay safe?',
    ],
    rubric: [
      'Scoped crawl freshness, politeness, deduplication, and user search.',
      'Estimated pages, storage footprint, crawl rate, and bandwidth.',
      'Decoupled async crawler pipeline from synchronous Query API.',
      'Explained URL normalization, visited tracking, and duplicate page detection.',
      'Scaled index/document services, queues, and NoSQL storage horizontally.',
      'Handled spider traps, slow hosts, retries, and idempotent indexing.',
    ],
  },
  mint: {
    slug: 'mint',
    promptSummary: 'Design Mint.com: users connect financial accounts, the system extracts and categorizes transactions automatically, tracks budgets, and sends notifications.',
    hints: {
      requirements: [
        'Clarify daily sync cadence vs on-demand refresh, categorization rules, manual overrides, and budget alerts.',
        'Note security/PCI sensitivity of financial credentials and PII.',
      ],
      estimates: [
        'Estimate total users, linked accounts per user, transactions/month, and batch sync burst window.',
        'Calculate storage growth for years of transaction history.',
      ],
      architecture: [
        'Use Accounts API -> Queue -> Transaction Extraction Service fanning out to Category, Budget, and Notification services.',
        'Store structured accounts/transactions in SQL; raw logs/statements in Object Store.',
      ],
      deepDives: [
        'Walk through seller-to-category mapping, handling user manual overrides, and MapReduce/batch spending aggregation.',
        'Explain idempotent transaction ingestion so repeated syncs never duplicate charges.',
      ],
      failures: [
        'Consider flaky third-party bank APIs, credential rotation, queue retry storms, and PII encryption.',
      ],
    },
    failureDrills: [
      'A bank API goes down for 4 hours during nightly sync — how do you avoid losing syncs or hammering the bank on recovery?',
      'The extraction worker runs twice for the same date range — how do you prevent duplicate transactions in a user’s budget?',
    ],
    rubric: [
      'Scoped account linking, extraction, categorization, budgets, and notifications.',
      'Estimated accounts, transactions/month, sync throughput, and storage.',
      'Modeled async extraction queue decoupling slow bank APIs from user APIs.',
      'Explained categorization rules, manual overrides, and duplicate prevention.',
      'Described batch aggregation/MapReduce, caching, and SQL read scaling.',
      'Addressed encryption, least-privilege access, retries, and third-party outages.',
    ],
  },
  social_graph: {
    slug: 'social_graph',
    promptSummary: 'Design the data structures and distributed services for a social network that finds the shortest path (degrees of separation) between two users.',
    hints: {
      requirements: [
        'Focus on graph lookup and shortest-path queries (like LinkedIn/Facebook degrees of separation) across huge user counts.',
        'Clarify whether the graph is undirected and how fresh friendships need to be.',
      ],
      estimates: [
        'Estimate total users, average friends per user, total edges, and memory needed to hold graph adjacency lists.',
        'Check whether a single machine can hold the entire graph in RAM.',
      ],
      architecture: [
        'Put Search API in front of a User Graph Service backed by a Lookup Service (maps user ID -> shard) and sharded Person Servers.',
      ],
      deepDives: [
        'Compare BFS vs bidirectional BFS and trace batching lookups per hop to avoid excessive cross-server RPCs.',
        'Explain how sharding affects locality and cross-machine jumps.',
      ],
      failures: [
        'Consider hot/celebrity nodes with millions of edges, Person Server crashes, and disconnected components.',
      ],
    },
    failureDrills: [
      'One user has 500,000 connections and sits 1 hop away from both endpoints — how does BFS blow up and how do you guard against it?',
      'A Person Server shard goes offline — how should shortest-path search degrade gracefully?',
    ],
    rubric: [
      'Clarified graph directionality, scale, and shortest-path depth constraints.',
      'Estimated nodes, edges, RAM footprint, and query latency bounds.',
      'Separated Lookup Service and sharded Person Servers cleanly.',
      'Explained BFS / bidirectional BFS and minimizing cross-shard hops.',
      'Discussed caching, shard locality, and batching friend-list fetches.',
      'Addressed super-nodes, cycles (visited set), and shard failure degradation.',
    ],
  },
  query_cache: {
    slug: 'query_cache',
    promptSummary: 'Design a distributed key-value memory cache that stores the results of the most recent web server search queries with fast eviction and high hit rate.',
    hints: {
      requirements: [
        'Focus on get/put latency, eviction policy (LRU), expiration/freshness, and multi-machine memory scaling.',
      ],
      estimates: [
        'Estimate unique queries/sec, cached entry size (query key + snippet payload), total RAM budget, and cluster node count.',
      ],
      architecture: [
        'Place Query API between Web Server and Reverse Index / Document services, consulting Memory Cache first.',
      ],
      deepDives: [
        'Design the single-node LRU cache data structure (hash map + doubly linked list) for O(1) get/put/eviction.',
        'Explain how to shard the cache across machines (consistent hashing / modulo) so memory scales linearly.',
      ],
      failures: [
        'Think through cache node failures (cold misses / DB spike), invalidation of stale search results, and hot queries.',
      ],
    },
    failureDrills: [
      '1 of 10 cache nodes crashes — compare naive `hash(key) % N` vs consistent hashing for how many keys miss.',
      'A breaking news query suddenly takes 30% of all traffic — how do you protect a single cache shard from saturating?',
    ],
    rubric: [
      'Scoped O(1) cache ops, LRU eviction, expiration, and distributed scaling.',
      'Estimated query QPS, payload size, and total cluster RAM.',
      'Placed Memory Cache cleanly on the Query API read path.',
      'Explained hash map + doubly linked list LRU internals and thread safety.',
      'Explained distributed sharding (consistent hashing) and cache replication/hot keys.',
      'Addressed stale result invalidation and cache-node failure fallback.',
    ],
  },
  sales_rank: {
    slug: 'sales_rank',
    promptSummary: 'Design Amazon’s "most popular products by category" sales ranking feature updated periodically across millions of products and thousands of categories.',
    hints: {
      requirements: [
        'Clarify ranking window (past week), update frequency (hourly), number of categories, and read-vs-write patterns.',
      ],
      estimates: [
        'Estimate orders/month, transactions/sec, products/categories count, and log/storage volume for rolling 7-day sales.',
      ],
      architecture: [
        'Decouple live checkout writes from ranking computation: Sales API + Read API talk to SQL/Object Store; offline Sales Rank Service processes logs.',
      ],
      deepDives: [
        'Trace the multi-step MapReduce pipeline: aggregate `(category, product_id) -> quantity`, then sort/rank top items per category.',
        'Discuss how new hourly results swap cleanly into SQL/cache without blocking reads.',
      ],
      failures: [
        'Consider late-arriving logs, corrupted hourly batch runs, rolling-window boundary errors, and cache stampedes on refresh.',
      ],
    },
    failureDrills: [
      'An hourly ranking batch job fails halfway through — how do you keep users seeing the previous valid rankings?',
      'A flash sale causes 20x normal reads on the "Electronics" bestseller page — how do you serve it cleanly?',
    ],
    rubric: [
      'Clarified rolling window, freshness SLA, and read-heavy bestseller pages.',
      'Estimated orders, product/category counts, and log storage.',
      'Separated live Sales API, Read API, and offline Sales Rank Service.',
      'Walked through MapReduce aggregation + sorting and atomic result publishing.',
      'Scaled reads via cache, replicas, and CDN while batching writes asynchronously.',
      'Handled failed batch jobs, late events, and cache refresh without downtime.',
    ],
  },
  scaling_aws: {
    slug: 'scaling_aws',
    promptSummary: 'Design a web application on AWS that starts simple for a handful of users and evolves step by step to serve millions of users reliably.',
    hints: {
      requirements: [
        'Outline progressive scale milestones (1 -> thousands -> millions of users) and basic read/write/static requirements.',
      ],
      estimates: [
        'Calculate baseline QPS, read/write ratio, static asset bandwidth, and DB growth as user count multiplies.',
      ],
      architecture: [
        'Start with the simplest possible single-box diagram (Client -> DNS -> Web Server) before splitting tiers.',
      ],
      deepDives: [
        'Walk step-by-step: separate DB & Object Store -> add CDN + LB + Write/Read API -> add Memory Cache & Read Replicas -> add Autoscaling -> add async Queues/Workers, NoSQL, sharding/federation.',
      ],
      failures: [
        'At each stage, identify the exact new bottleneck and single point of failure you just introduced.',
      ],
    },
    failureDrills: [
      'After adding an ALB and autoscaling web servers, what is now the next single point of failure?',
      'At what point does adding more read replicas stop helping, and what pattern comes next?',
    ],
    rubric: [
      'Started simple instead of over-engineering a multi-region mesh on step 1.',
      'Estimated QPS/storage growth across user tiers.',
      'Showed clean single-box baseline before scaling.',
      'Justified each AWS/infrastructure addition (S3/CDN, ELB, ElastiCache, RDS replicas, SQS) by a concrete bottleneck.',
      'Introduced autoscaling, async workers, NoSQL, and SQL sharding/federation appropriately.',
      'Named SPOFs, security groups/VPC isolation, and cost/complexity trade-offs.',
    ],
  },
};
