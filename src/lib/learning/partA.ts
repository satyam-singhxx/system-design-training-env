import type { TopicLearningGuide } from './types';

export const LEARNING_PART_A: TopicLearningGuide[] = [
  {
    topicId: 'how-to-approach-a-system-design-interview-question',
    plainExplanation:
      'Think of a system design interview as a collaborative architecture meeting, not a memorized recital. Spend the first 5 minutes clarifying scope and estimating scale, the next 10 drawing a minimal working box diagram, the middle 15 diving into the 2–3 hardest components, and the final 10 identifying bottlenecks, failure modes, and trade-offs.',
    realExample:
      'When asked to design a URL shortener, jumping straight into Kafka and Cassandra wastes time. Asking "read-heavy or write-heavy? custom aliases? link expiration? analytics?" immediately reveals that a 100:1 read ratio makes caching and Base62 encoding far higher leverage than complex stream processing.',
    tradeOffs: [
      {
        dimension: 'Breadth vs depth',
        optionA: 'Sketch the whole end-to-end path early so interviewers see complete coverage.',
        optionB: 'Go deep only on the bottleneck components after agreeing on scope.',
      },
      {
        dimension: 'Simple vs distributed start',
        optionA: 'Start with a single DB and basic APIs to prove correctness.',
        optionB: 'Layer replication, caching, sharding, and queues only when numbers justify them.',
      },
    ],
    interviewPhrasing: [
      '"Before drawing, let me confirm functional scope, non-functional targets like latency and consistency, and rough traffic so our design matches the problem."',
      '"I will start with a minimal end-to-end diagram, then walk through the bottlenecks and how we scale each tier."',
      '"Given 100x more reads than writes, the biggest lever here is caching the hot key path rather than sharding writes first."',
    ],
    quiz: [
      {
        id: 'approach-q1',
        question: 'What is the highest-value action to take in the first 5 minutes of a system design interview?',
        options: [
          'Pick a specific NoSQL database and write out table schemas.',
          'Clarify use cases, constraints, assumptions, and non-functional requirements.',
          'Draw a multi-region Kubernetes deployment with service mesh.',
          'Write pseudocode for consistent hashing.',
        ],
        correctIndex: 1,
        explanation: 'Every architecture decision depends on requirements (scale, read/write ratio, consistency, latency). Drawing boxes before scoping risks solving the wrong problem.',
      },
      {
        id: 'approach-q2',
        question: 'Why do interviewers ask for back-of-the-envelope calculations?',
        options: [
          'To test whether you can multiply large numbers without rounding.',
          'To require exact dollar billing quotes for AWS EC2 instances.',
          'To identify order-of-magnitude bottlenecks (QPS, storage, bandwidth) that drive architecture choices.',
          'To replace Step 2 (high-level design) entirely.',
        ],
        correctIndex: 2,
        explanation: 'Order-of-magnitude math tells you whether one DB suffices (e.g., 50 writes/s) or whether you must shard, cache, or offload blobs to object storage.',
      },
      {
        id: 'approach-q3',
        question: 'In Step 4 (Scale the design), which habit signals senior-level engineering judgment?',
        options: [
          'Adding every distributed component you know to look thorough.',
          'Treating your initial design as flawless and ignoring failure modes.',
          'Proactively naming single points of failure, trade-offs, and the specific bottleneck each added component solves.',
          'Avoiding any discussion of cost or operational complexity.',
        ],
        correctIndex: 2,
        explanation: 'Every component adds cost and failure modes. Strong candidates explicitly tie each scaling step to a concrete bottleneck and name its trade-off.',
      },
    ],
  },
  {
    topicId: 'performance-vs-scalability',
    plainExplanation:
      'Performance is how fast your system handles a single user request right now. Scalability is whether it stays fast when 100x more users or data arrive. A system can be fast for one user yet collapse at 1,000 concurrent users (performant, not scalable), or handle huge load with steady 400 ms responses (scalable, not low-latency).',
    realExample:
      'A reporting script that runs in 10 ms on a laptop with 1,000 rows via an unindexed scan has great single-user performance, but collapses to 20 seconds at 10 million rows. Adding an index fixes performance; partitioning and adding read replicas improve scalability.',
    tradeOffs: [
      {
        dimension: 'Vertical vs horizontal scaling',
        optionA: 'Vertical (bigger machine): simpler operationally, hard ceiling, single point of failure.',
        optionB: 'Horizontal (more machines): scales far further and tolerates node loss, but adds routing and consistency complexity.',
      },
      {
        dimension: 'Optimization focus',
        optionA: 'Performance tuning cuts latency per unit of work (indexes, fewer round trips).',
        optionB: 'Scalability engineering keeps latency constant as total load grows (sharding, caches, queues).',
      },
    ],
    interviewPhrasing: [
      '"If a single request is already slow at low load, that is a performance issue—I would profile the query before adding servers."',
      '"If latency is fine for one user but degrades steeply as concurrency rises, that is a scalability bottleneck we solve with horizontal scaling or caching."',
    ],
    quiz: [
      {
        id: 'perf-scale-q1',
        question: 'A service answers a single request in 8 ms, but p95 jumps to 4 s under 5,000 req/s. How would you classify this?',
        options: [
          'Neither a performance nor a scalability problem.',
          'Primarily a scalability problem.',
          'Strictly a DNS TTL problem.',
          'A single-user CPU branch prediction bug.',
        ],
        correctIndex: 1,
        explanation: 'Low single-request latency with steep degradation under load is the textbook definition of a scalability bottleneck.',
      },
      {
        id: 'perf-scale-q2',
        question: 'A service takes 3 seconds per request even when only one user is connected. What is that?',
        options: [
          'A scalability problem caused by missing load balancers.',
          'A performance problem for a single unit of work.',
          'A CAP theorem partition event.',
          'Proof that horizontal scaling is required immediately.',
        ],
        correctIndex: 1,
        explanation: 'If it is slow for one user with zero contention, you have a performance problem (e.g., slow query, N+1 calls, blocking I/O).',
      },
      {
        id: 'perf-scale-q3',
        question: 'What best describes a truly scalable service?',
        options: [
          'One with zero latency on any network.',
          'One whose performance increases proportionally as you add resources to match rising load.',
          'One that never requires databases.',
          'One that runs entirely on a single vertically scaled server.',
        ],
        correctIndex: 1,
        explanation: 'Scalability means adding resources yields proportional capacity gains so you can sustain rising load without falling over.',
      },
    ],
  },
  {
    topicId: 'latency-vs-throughput',
    plainExplanation:
      'Latency is the time a single action takes from start to finish (e.g., 25 ms per API call). Throughput is the total number of actions completed per unit time (e.g., 10,000 req/s). They often pull against each other: batching writes boosts throughput dramatically while increasing individual request latency.',
    realExample:
      'Kafka producers and analytics pipelines intentionally wait 5–20 ms to batch thousands of events into one network send. Individual event latency rises slightly, but total events/second jumps by an order of magnitude.',
    tradeOffs: [
      {
        dimension: 'Batching & buffering',
        optionA: 'Low batch size / immediate send: minimal latency, lower peak throughput.',
        optionB: 'Larger batch size / queue buffer: much higher throughput, added queueing/wait latency.',
      },
      {
        dimension: 'Target metric',
        optionA: 'Interactive user UIs optimize tail latency (p95/p99).',
        optionB: 'Log ingestion, ETL, and video encoding optimize sustained throughput.',
      },
    ],
    interviewPhrasing: [
      '"Our north star is maximal throughput with acceptable latency—we should set an explicit p99 target so we know how aggressively we can batch or queue."',
      '"Adding a queue does not reduce total work time; it smooths spikes so throughput stays high while keeping user-facing acknowledgment latency low."',
    ],
    quiz: [
      {
        id: 'lat-thr-q1',
        question: 'Which statement accurately contrasts latency and throughput?',
        options: [
          'Latency is requests per second; throughput is milliseconds per request.',
          'Latency is the time to perform one action; throughput is the number of actions completed per unit time.',
          'Doubling throughput always cuts latency in half.',
          'Throughput only applies to disk storage, not networks.',
        ],
        correctIndex: 1,
        explanation: 'Latency measures duration per action; throughput measures rate of completed actions.',
      },
      {
        id: 'lat-thr-q2',
        question: 'A log pipeline switches from sending 1 event per RPC to batching 500 events every 50 ms. What typically happens?',
        options: [
          'Throughput rises substantially; individual event latency increases modestly.',
          'Both latency and throughput drop to zero.',
          'Latency drops to 0 ms because batching eliminates network travel.',
          'Nothing changes in either metric.',
        ],
        correctIndex: 0,
        explanation: 'Batching amortizes per-request overhead (increasing throughput) while delaying the earliest event in the batch (increasing latency).',
      },
      {
        id: 'lat-thr-q3',
        question: 'What is the ideal design goal framed in the System Design Primer?',
        options: [
          'Zero throughput and zero latency.',
          'Minimal latency even if it causes 90% errors.',
          'Maximal throughput with acceptable latency.',
          'Ignore latency entirely for all web applications.',
        ],
        correctIndex: 2,
        explanation: 'Because chasing ever-lower latency can cripple efficiency and cost, aim for maximal throughput within your acceptable latency budget.',
      },
    ],
  },
  {
    topicId: 'availability-vs-consistency',
    plainExplanation:
      'In any distributed network, cables get cut and packets drop—so Partition Tolerance (P) is non-negotiable. CAP theorem says that *during a network partition*, each operation must choose between Consistency (CP: refuse/error rather than serve stale data) and Availability (AP: keep responding, even if replicas temporarily disagree).',
    realExample:
      'An ATM withdrawal or bank ledger transfer should be CP: better to show "temporarily unavailable" than let two ATMs double-spend the same balance during a split. A social media like counter or product view count should be AP: stay online and reconcile counts shortly after the partition heals.',
    tradeOffs: [
      {
        dimension: 'During a network partition',
        optionA: 'CP: Every successful read returns the latest write or an error; sacrifices availability during splits.',
        optionB: 'AP: Every non-failing node responds; may return stale data until partition heals.',
      },
      {
        dimension: 'Normal (unpartitioned) operation',
        optionA: 'CAP does not force you to give up C or A when the network is healthy.',
        optionB: 'Latency vs consistency trade-offs still apply (synchronous vs async replication).',
      },
    ],
    interviewPhrasing: [
      '"Because networks are unreliable, P is mandatory. The real business decision is whether this specific endpoint fails closed for strong consistency (CP) or serves slightly stale reads to stay up (AP)."',
      '"We can mix guarantees in one product—CP for checkout and inventory reservation, AP for product recommendations and view counts."',
    ],
    quiz: [
      {
        id: 'cap-q1',
        question: 'Why are real-world distributed systems typically categorized as CP or AP rather than CA?',
        options: [
          'Because disks cannot store both keys and values.',
          'Because network partitions are unavoidable in distributed systems, so P must be tolerated.',
          'Because CA violates HTTP/1.1 specifications.',
          'Because CP and AP cost zero dollars to operate.',
        ],
        correctIndex: 1,
        explanation: 'Packet loss, switch failures, and fiber cuts happen in real networks. Since you cannot forbid partitions, you must choose C or A when one occurs.',
      },
      {
        id: 'cap-q2',
        question: 'Which feature is the strongest candidate for AP over CP during a partition?',
        options: [
          'Preventing double-booking of the last airline seat.',
          'Deducting funds from a checking account balance.',
          'Showing a user’s home timeline or post like count.',
          'Issuing unique sequential invoice numbers for tax filings.',
        ],
        correctIndex: 2,
        explanation: 'Stale timeline entries or like counts are acceptable for a few seconds and keeping the feed online protects user experience.',
      },
      {
        id: 'cap-q3',
        question: 'In a CP system facing a network partition, how does an isolated minority node handle a request?',
        options: [
          'It silently returns outdated cached data with HTTP 200.',
          'It returns an error or waits/times out until consistency can be guaranteed.',
          'It deletes its local copy of the database.',
          'It permanently promotes itself to global primary.',
        ],
        correctIndex: 1,
        explanation: 'Refusing stale reads or uncoordinated writes preserves consistency at the expense of availability on the partitioned side.',
      },
    ],
  },
  {
    topicId: 'consistency-patterns',
    plainExplanation:
      'Once you have multiple copies of data, consistency patterns describe what a reader sees right after a write finishes. Weak consistency makes no guarantee (great for live video/VoIP). Eventual consistency converges asynchronously within milliseconds–seconds (great for DNS, emails, feeds). Strong consistency replicates synchronously so every subsequent read immediately sees the write (great for databases, payments).',
    realExample:
      'A DNS record update propagates across recursive resolvers over minutes–hours (eventual consistency). A live Zoom audio frame that drops is never replayed because old audio is useless (weak consistency). A PostgreSQL bank transfer with synchronous replication commits only after standby confirms (strong consistency).',
    tradeOffs: [
      {
        dimension: 'Latency vs freshness',
        optionA: 'Strong consistency: synchronous replication adds round-trip write latency.',
        optionB: 'Eventual consistency: fast local writes, risk of read-after-write staleness.',
      },
      {
        dimension: 'Operational complexity',
        optionA: 'Weak/eventual patterns handle high throughput and intermittent connectivity easily.',
        optionB: 'Strong consistency simplifies application logic (no conflict resolution) at higher coordination cost.',
      },
    ],
    interviewPhrasing: [
      '"Instead of saying "we need eventual consistency everywhere," let us distinguish flows: read-your-own-writes for profile edits, eventual consistency for global feeds, and strong consistency for balances."',
      '"Synchronous replication gives zero data loss on primary crash, at the cost of adding one replication round trip to every write."',
    ],
    quiz: [
      {
        id: 'cons-q1',
        question: 'A VoIP call drops packets during a brief Wi-Fi hiccup and skips straight to live audio rather than replaying stale packets. Which pattern is this?',
        options: [
          'Strong consistency',
          'Weak consistency',
          'Strict two-phase commit',
          'Serializable snapshot isolation',
        ],
        correctIndex: 1,
        explanation: 'Weak consistency offers best-effort delivery where losing old real-time frames is preferable to stalling the stream.',
      },
      {
        id: 'cons-q2',
        question: 'Which real-world system is a classic example of eventual consistency?',
        options: [
          'A single-node in-memory mutex.',
          'DNS record propagation across global resolvers.',
          'An atomic CPU compare-and-swap instruction.',
          'A bank ledger with synchronous quorum writes.',
        ],
        correctIndex: 1,
        explanation: 'DNS caches records with TTLs, so different users may see old and new IP addresses briefly until updates propagate.',
      },
      {
        id: 'cons-q3',
        question: 'What is the main cost of guaranteeing strong consistency across replicas on every write?',
        options: [
          'Writes must coordinate synchronously, increasing write latency and reducing availability during partitions.',
          'Reads are no longer allowed on the primary database.',
          'Data cannot be indexed.',
          'All network packets become UDP.',
        ],
        correctIndex: 0,
        explanation: 'Synchronous replication/consensus forces writers to wait for replicas before acknowledging, trading latency and partition availability for freshness.',
      },
    ],
  },
  {
    topicId: 'availability-patterns',
    plainExplanation:
      'High availability eliminates single points of failure by keeping redundant nodes ready to take over. In active-passive failover, a standby waits for heartbeats to stop before taking over; in active-active, all nodes serve traffic simultaneously. Availability math compounds brutally: two 99.9% components in sequence drop to 99.8%, while two in parallel jump to 99.9999%.',
    realExample:
      'AWS Multi-AZ RDS uses active-passive failover: writes go to the primary in AZ-a, while a synchronous standby in AZ-b takes over automatically if AZ-a dies. Meanwhile, stateless web servers behind an ALB run active-active so all AZs share traffic.',
    tradeOffs: [
      {
        dimension: 'Active-passive vs active-active',
        optionA: 'Active-passive: simpler state management, standby hardware sits idle until failover.',
        optionB: 'Active-active: better resource utilization and faster failover, requires shared/replicated state and conflict handling.',
      },
      {
        dimension: 'In sequence vs in parallel',
        optionA: 'Serial chain multiplies availability downward (0.99 × 0.99 = 0.9801).',
        optionB: 'Parallel redundancy multiplies failure probability downward (1 - 0.01 × 0.01 = 0.9999).',
      },
    ],
    interviewPhrasing: [
      '"Putting two 99.9% services in series gives 99.8% combined availability; putting two redundant replicas in parallel turns 99.9% into six nines—assuming failures are independent."',
      '"Failover introduces a small risk of data loss if the active node fails before async replication completes, and split-brain if heartbeats flap."',
    ],
    quiz: [
      {
        id: 'avail-q1',
        question: 'Two independent components each have 99.9% availability. If a request requires BOTH in sequence to succeed, what is the combined availability?',
        options: [
          '99.9999%',
          '99.9%',
          '99.8%',
          '99.5%',
        ],
        correctIndex: 2,
        explanation: 'In sequence: 0.999 × 0.999 = 0.998001 (≈99.8%). Serial dependencies always lower total availability.',
      },
      {
        id: 'avail-q2',
        question: 'Two independent instances each have 99% availability and serve traffic in parallel (either suffices). What is the combined availability?',
        options: [
          '98.01%',
          '99.00%',
          '99.99%',
          '100%',
        ],
        correctIndex: 2,
        explanation: 'In parallel: 1 - (1 - 0.99) × (1 - 0.99) = 1 - 0.0001 = 0.9999 (99.99%).',
      },
      {
        id: 'avail-q3',
        question: 'Approximately how much downtime per year corresponds to 99.99% ("four nines") availability?',
        options: [
          '~8 hours 45 minutes',
          '~52 minutes',
          '~5 minutes',
          '~31 seconds',
        ],
        correctIndex: 1,
        explanation: '0.01% of 525,600 minutes/year ≈ 52.6 minutes. (Three nines ≈ 8.76 hours/year.)',
      },
    ],
  },
  {
    topicId: 'domain-name-system',
    plainExplanation:
      'DNS is the Internet’s distributed phonebook, translating human-readable domains (api.example.com) into IP addresses. Results are cached at browsers, OSes, ISPs, and recursive resolvers according to a TTL. Services like Route 53 use DNS for weighted routing, latency-based routing, and geolocation routing across regions.',
    realExample:
      'When migrating a load balancer IP during a blue/green rollout, teams lower the DNS TTL from 24 hours to 60 seconds a day ahead so clients switch to the new IP rapidly—and still expect stragglers because some resolvers ignore short TTLs.',
    tradeOffs: [
      {
        dimension: 'Short vs long DNS TTL',
        optionA: 'Short TTL (e.g., 30–60 s): faster failover and IP cutovers, higher DNS query load and slight lookup latency.',
        optionB: 'Long TTL (e.g., hours–day): better cache hit rate and lower latency, slow recovery when an IP dies.',
      },
      {
        dimension: 'DNS routing vs reverse proxy',
        optionA: 'DNS is great for coarse multi-region routing and zero data-plane traffic cost.',
        optionB: 'Load balancers react instantaneously to instance health failures without waiting on client TTLs.',
      },
    ],
    interviewPhrasing: [
      '"DNS gives us cheap geographic routing across regions, while load balancers handle instant per-instance health failover inside a region."',
      '"Because clients and ISPs cache DNS responses up to the TTL—and sometimes longer—DNS failover is never instantaneous."',
    ],
    quiz: [
      {
        id: 'dns-q1',
        question: 'Which DNS record type maps a hostname directly to another hostname/alias (e.g., www -> lb.example.com)?',
        options: ['A record', 'CNAME record', 'PTR record', 'MX record'],
        correctIndex: 1,
        explanation: 'CNAME maps an alias domain to a canonical domain name; A maps to IPv4, MX to mail servers.',
      },
      {
        id: 'dns-q2',
        question: 'Why is DNS alone NOT ideal for instant failover when a single app server crashes?',
        options: [
          'DNS can only map domains to local loopback addresses.',
          'Resolvers and clients cache DNS entries according to TTL, causing stale routing.',
          'DNS refuses to return more than one IP in history.',
          'TCP connections cannot connect to IP addresses returned by DNS.',
        ],
        correctIndex: 1,
        explanation: 'Cached DNS records keep sending traffic to the dead IP until TTL expires (and some resolvers ignore low TTLs).',
      },
      {
        id: 'dns-q3',
        question: 'What is a key operational risk of relying on DNS in large architectures?',
        options: [
          'DNS requires storing all application blobs inside TXT records.',
          'DNS adds lookup latency on cache misses and can be targeted by DDoS attacks.',
          'DNS eliminates the need for TLS certificates.',
          'DNS automatically creates database read replicas.',
        ],
        correctIndex: 1,
        explanation: 'Uncached lookups incur round-trip latency, and managed DNS is a critical infrastructure dependency vulnerable to DDoS if unprotected.',
      },
    ],
  },
  {
    topicId: 'content-delivery-network',
    plainExplanation:
      'A CDN places globally distributed edge servers close to users so static assets (images, JS/CSS, video chunks) and sometimes edge-cached API responses avoid crossing oceans to your origin servers. Push CDNs expect you to upload content ahead of time; Pull CDNs fetch from your origin on the first cache miss and cache it for the TTL.',
    realExample:
      'Netflix serves video segments from edge servers colocated inside ISP networks so a viewer in Mumbai pulls frames from a local PoP in milliseconds instead of trans-continental links to US-East, dramatically cutting origin bandwidth and tail latency.',
    tradeOffs: [
      {
        dimension: 'Push vs Pull CDN',
        optionA: 'Push: minimizes origin hits and suits small, rarely changing sites; requires managing uploads/sync.',
        optionB: 'Pull: minimal maintenance and great for high-traffic, dynamic asset catalogs; first requester pays cache-miss latency.',
      },
      {
        dimension: 'Long TTL vs fresh updates',
        optionA: 'Long TTL + content-hashed URLs (app.a8f3.js): near-100% cache hit rate.',
        optionB: 'Short TTL / manual purges: fresher assets, higher origin load and purge complexity.',
      },
    ],
    interviewPhrasing: [
      '"Since 30% of our reads are static assets, putting a pull CDN in front immediately absorbs that traffic at the edge and slashes both origin load and latency."',
      '"I would version static filenames with content hashes so we can set long cache TTLs without worrying about stale deploys."',
    ],
    quiz: [
      {
        id: 'cdn-q1',
        question: 'What happens on the FIRST request for a new image on a Pull CDN?',
        options: [
          'The CDN returns 404 permanently.',
          'The CDN fetches it from the origin server, caches it locally, and returns it to the user.',
          'The origin pushes every file in the bucket to all edge locations first.',
          'DNS reroutes the user straight to the primary SQL database.',
        ],
        correctIndex: 1,
        explanation: 'Pull CDNs populate lazily on cache miss, caching the response at the edge until TTL expires.',
      },
      {
        id: 'cdn-q2',
        question: 'Why do modern web apps pair long CDN TTLs with content-hashed filenames (e.g., bundle.9c12ab.js)?',
        options: [
          'To encrypt the JavaScript source code.',
          'To keep high cache hit rates while ensuring deploys immediately fetch new versions via a new URL.',
          'Because CDNs cannot serve files without hex digits.',
          'To force every browser to bypass the CDN.',
        ],
        correctIndex: 1,
        explanation: 'Immutable versioned URLs eliminate manual cache invalidation pain and keep hit ratios near 100%.',
      },
      {
        id: 'cdn-q3',
        question: 'When is a Push CDN generally a better fit than a Pull CDN?',
        options: [
          'Sites with huge, rapidly churning user-generated uploads.',
          'Smaller sites with modest traffic and infrequently updated assets where you want to avoid origin hits.',
          'Real-time bidirectional stock order books.',
          'Internal database replication traffic.',
        ],
        correctIndex: 1,
        explanation: 'Push CDNs shine when content changes rarely and you want full control over uploading exact assets ahead of user requests.',
      },
    ],
  },
  {
    topicId: 'load-balancer',
    plainExplanation:
      'A load balancer sits in front of a pool of servers, distributes incoming requests (round-robin, least connections, hash), runs health checks to skip dead instances, and often terminates TLS. Layer 4 balances purely on IP/TCP port (fast, dumb); Layer 7 inspects HTTP paths, headers, and cookies (flexible, slightly more CPU).',
    realExample:
      'An e-commerce site routes `/api/search` to CPU-heavy search servers and `/api/checkout` to dedicated payment servers using an L7 ALB—while placing an active-passive pair of LBs across AZs so the LB itself is never a single point of failure.',
    tradeOffs: [
      {
        dimension: 'Layer 4 vs Layer 7',
        optionA: 'L4 (transport): lower latency and CPU overhead, routes by IP/port only.',
        optionB: 'L7 (application): path/header routing, TLS termination, cookie affinity, slightly more compute.',
      },
      {
        dimension: 'Stateful vs stateless backends',
        optionA: 'Stateless servers: any server can handle any request—trivial horizontal scaling.',
        optionB: 'Sticky sessions: pin user to one box, risking uneven load and dropped sessions if that box dies.',
      },
    ],
    interviewPhrasing: [
      '"We should keep the app layer stateless—storing sessions in Redis or signed tokens—so the load balancer can freely drain or replace any instance."',
      '"A single load balancer is itself a single point of failure, so in production we deploy redundant active-passive or active-active LBs."',
    ],
    quiz: [
      {
        id: 'lb-q1',
        question: 'You need to route `/video/*` requests to a streaming fleet and `/api/*` requests to REST servers. Which load balancer layer handles this?',
        options: ['Layer 1 (physical)', 'Layer 2 (data link)', 'Layer 4 (TCP/UDP only)', 'Layer 7 (application / HTTP)'],
        correctIndex: 3,
        explanation: 'Only Layer 7 load balancers inspect HTTP URLs, headers, cookies, and methods.',
      },
      {
        id: 'lb-q2',
        question: 'What is the cleanest way to avoid losing user sessions when horizontally scaling app servers behind a load balancer?',
        options: [
          'Store sessions only in local RAM on each app server with no backup.',
          'Externalize session state to a shared store (e.g., Redis) or use stateless signed tokens.',
          'Turn off health checks so users never leave their original server.',
          'Limit the app tier to a single server.',
        ],
        correctIndex: 1,
        explanation: 'Stateless app tiers let any server handle any request and survive instance restarts cleanly.',
      },
      {
        id: 'lb-q3',
        question: 'Why does adding a load balancer still leave a potential failure point if configured naively?',
        options: [
          'A single load balancer instance becomes a single point of failure unless paired with a standby/active peer.',
          'Load balancers automatically delete database indexes.',
          'Load balancers block all HTTPS traffic.',
          'Load balancers double storage usage on every read.',
        ],
        correctIndex: 0,
        explanation: 'Always consider redundancy at the load balancer tier itself (e.g., active-passive or active-active LBs across AZs).',
      },
    ],
  },
];
