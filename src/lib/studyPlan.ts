export type StudyPlanItem =
  | { bucket: 'primer'; id: string; label: string }
  | { bucket: 'designs'; id: string; label: string }
  | { bucket: 'ood'; id: string; label: string }
  | { bucket: 'deck'; deckSlug: string; label: string };

export interface StudyWeek {
  week: number;
  title: string;
  goal: string;
  items: StudyPlanItem[];
}

// Structured 8-week study sequence referencing only real extracted items.
// Labeled in the UI under "My Explanations" (derived curriculum, not verbatim upstream text).
export const EIGHT_WEEK_PLAN: StudyWeek[] = [
  {
    week: 1,
    title: 'Foundations & Interview Framework',
    goal: 'Learn the 4-step interview approach and core trade-offs between performance, scalability, latency, and consistency.',
    items: [
      { bucket: 'primer', id: 'study-guide', label: 'Study guide' },
      { bucket: 'primer', id: 'how-to-approach-a-system-design-interview-question', label: 'How to approach a system design interview question' },
      { bucket: 'primer', id: 'system-design-topics-start-here', label: 'System design topics: start here' },
      { bucket: 'primer', id: 'performance-vs-scalability', label: 'Performance vs scalability' },
      { bucket: 'primer', id: 'latency-vs-throughput', label: 'Latency vs throughput' },
      { bucket: 'primer', id: 'availability-vs-consistency', label: 'Availability vs consistency (CAP)' },
      { bucket: 'primer', id: 'consistency-patterns', label: 'Consistency patterns' },
      { bucket: 'primer', id: 'availability-patterns', label: 'Availability patterns' },
    ],
  },
  {
    week: 2,
    title: 'Edge, Traffic Routing & Compute Layer',
    goal: 'Trace a request from DNS through CDN, load balancers, reverse proxies, and application servers.',
    items: [
      { bucket: 'primer', id: 'domain-name-system', label: 'Domain name system (DNS)' },
      { bucket: 'primer', id: 'content-delivery-network', label: 'Content delivery network (CDN)' },
      { bucket: 'primer', id: 'load-balancer', label: 'Load balancer' },
      { bucket: 'primer', id: 'reverse-proxy-web-server', label: 'Reverse proxy (web server)' },
      { bucket: 'primer', id: 'application-layer', label: 'Application layer & microservices' },
      { bucket: 'designs', id: 'scaling_aws', label: 'Design: Scale to millions of users on AWS' },
    ],
  },
  {
    week: 3,
    title: 'Data Storage, Caching & Async Processing',
    goal: 'Master RDBMS scaling, NoSQL trade-offs, cache update strategies, and queues/back pressure.',
    items: [
      { bucket: 'primer', id: 'database', label: 'Database (RDBMS, sharding, federation, NoSQL)' },
      { bucket: 'primer', id: 'cache', label: 'Cache (locations & update strategies)' },
      { bucket: 'primer', id: 'asynchronism', label: 'Asynchronism (queues & back pressure)' },
      { bucket: 'ood', id: 'lru_cache', label: 'OOD: LRU Cache' },
      { bucket: 'ood', id: 'hash_table', label: 'OOD: Hash Map' },
    ],
  },
  {
    week: 4,
    title: 'Communication, Security & First Design Pair',
    goal: 'Compare HTTP/TCP/UDP/REST/RPC, review security & latency numbers, and walk through two foundational designs.',
    items: [
      { bucket: 'primer', id: 'communication', label: 'Communication (HTTP, TCP, UDP, RPC, REST)' },
      { bucket: 'primer', id: 'security', label: 'Security' },
      { bucket: 'primer', id: 'appendix', label: 'Appendix (powers of two & latency numbers)' },
      { bucket: 'designs', id: 'pastebin', label: 'Design: Pastebin.com (or Bit.ly)' },
      { bucket: 'designs', id: 'query_cache', label: 'Design: Key-value query cache' },
    ],
  },
  {
    week: 5,
    title: 'Read-Heavy Feeds & Graph Systems',
    goal: 'Practice fan-out, timeline caching, search indexes, and distributed graph traversal.',
    items: [
      { bucket: 'designs', id: 'twitter', label: 'Design: Twitter timeline and search' },
      { bucket: 'designs', id: 'social_graph', label: 'Design: Social network data structures' },
      { bucket: 'ood', id: 'online_chat', label: 'OOD: Online Chat' },
      { bucket: 'deck', deckSlug: 'system-design', label: 'Anki deck: System Design (42 cards)' },
    ],
  },
  {
    week: 6,
    title: 'Crawling, Batch Pipelines & MapReduce',
    goal: 'Practice asynchronous pipelines, deduplication, offline aggregation, and ranking.',
    items: [
      { bucket: 'designs', id: 'web_crawler', label: 'Design: Web crawler' },
      { bucket: 'designs', id: 'sales_rank', label: 'Design: Amazon sales rank by category' },
      { bucket: 'designs', id: 'mint', label: 'Design: Mint.com' },
    ],
  },
  {
    week: 7,
    title: 'Object-Oriented Design Interviews',
    goal: 'Strengthen class modeling, state transitions, and interface clarity across classic OOD prompts.',
    items: [
      { bucket: 'ood', id: 'call_center', label: 'OOD: Call Center' },
      { bucket: 'ood', id: 'deck_of_cards', label: 'OOD: Deck of Cards' },
      { bucket: 'ood', id: 'parking_lot', label: 'OOD: Parking Lot' },
      { bucket: 'deck', deckSlug: 'oo-design', label: 'Anki deck: OO Design (6 cards)' },
    ],
  },
  {
    week: 8,
    title: 'Full Synthesis & Flashcard Review',
    goal: 'Review remaining exercises deck, revisit weak topics, and reinforce numbers & trade-offs.',
    items: [
      { bucket: 'deck', deckSlug: 'system-design-exercises', label: 'Anki deck: System Design Exercises (8 cards)' },
      { bucket: 'primer', id: 'index-of-system-design-topics', label: 'Review: Index of system design topics' },
      { bucket: 'primer', id: 'system-design-interview-questions-with-solutions', label: 'Review: System design questions overview' },
      { bucket: 'primer', id: 'object-oriented-design-interview-questions-with-solutions', label: 'Review: OOD questions overview' },
    ],
  },
];
