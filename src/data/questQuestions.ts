export type QuestLevelId =
  | 'hr-round'
  | 'aptitude'
  | 'technical'
  | 'coding-dsa'
  | 'final-round';

export interface QuestQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

export interface QuestLevel {
  id: QuestLevelId;
  levelNumber: number;
  title: string;
  summary: string;
  questions: QuestQuestion[];
}

export const QUEST_ROUND_SIZE = 6;
export const QUEST_UNLOCK_THRESHOLD = 4;

export const QUEST_LEVELS: QuestLevel[] = [
  {
    id: 'hr-round',
    levelNumber: 1,
    title: 'HR Round',
    summary: 'Behavioral stories, communication clarity, ownership, and offer conversations.',
    questions: [
      {
        id: 'hr-1',
        question: 'What does the "R" stand for in the STAR behavioral interview framework?',
        options: [
          'Result — the measurable outcome and impact of your actions',
          'Requirement — the manager instructions you received first',
          'Review — the performance rating given at year end',
          'Reflection — the list of tools you plan to learn next',
        ],
        correctIndex: 0,
        explanation:
          'STAR stands for Situation, Task, Action, and Result. Ending with concrete results proves the impact of your actions.',
      },
      {
        id: 'hr-2',
        question: 'What is the strongest way to structure your answer to "Tell me about yourself"?',
        options: [
          'Recite your resume line by line from high school onward',
          'Share your current focus, key relevant wins, and why this role fits next',
          'List every programming language and tool you have ever tried',
          'Ask the interviewer which parts of your background they want to hear',
        ],
        correctIndex: 1,
        explanation:
          'A crisp Present–Past–Future summary keeps the response under 90 seconds and connects your experience directly to the role.',
      },
      {
        id: 'hr-3',
        question: 'How should you answer "What is your greatest weakness?"',
        options: [
          'Claim you have no weaknesses because you work hard',
          'Disguise a strength such as working too much as a flaw',
          'Share a real, non-blocking skill gap and the concrete steps you take to improve it',
          'Mention a core requirement of the job that you dislike doing',
        ],
        correctIndex: 2,
        explanation:
          'Interviewers value self-awareness and growth habits. Naming a genuine area of improvement paired with real action shows maturity.',
      },
      {
        id: 'hr-4',
        question: 'When describing a disagreement with a teammate, what should you emphasize?',
        options: [
          'Why the teammate was difficult and refused to listen',
          'How you bypassed them by escalating immediately to leadership',
          'How you understood their perspective, aligned on shared goals, and resolved it objectively',
          'Why you avoid technical debates altogether to keep peace',
        ],
        correctIndex: 2,
        explanation:
          'Hiring teams look for collaborative problem solving, active listening, and focus on user or business outcomes over ego.',
      },
      {
        id: 'hr-5',
        question: 'If asked for salary expectations early before full role scope is clear, what is the best approach?',
        options: [
          'Give an arbitrary low number so you look easy to hire',
          'Refuse to discuss compensation at any stage of interviewing',
          'Ask about the role scope and budgeted band, or share a researched market range',
          'Name the highest salary you saw online regardless of level',
        ],
        correctIndex: 2,
        explanation:
          'Anchoring on researched market data and total role scope keeps the conversation professional and prevents undervaluing yourself.',
      },
      {
        id: 'hr-6',
        question: 'What makes an answer to "Why do you want to work at this company?" stand out?',
        options: [
          'Saying the company pays well and has a convenient office',
          'Connecting specific products, challenges, or mission details to your skills and goals',
          'Repeating the tagline from the company homepage word for word',
          'Mentioning that you applied to every opening in the industry',
        ],
        correctIndex: 1,
        explanation:
          'Specific product or engineering context paired with how your strengths contribute shows genuine preparation and intent.',
      },
      {
        id: 'hr-7',
        question: 'When an interviewer asks about a past failure or mistake, what are they evaluating most?',
        options: [
          'Whether you have made zero mistakes in your career',
          'Whether another teammate caused the issue instead of you',
          'Accountability, reflection on root cause, and what habit or process you changed',
          'How quickly you can change the subject to a success story',
        ],
        correctIndex: 2,
        explanation:
          'Owning a mistake cleanly and explaining the safeguard or lesson learned demonstrates reliability and growth.',
      },
      {
        id: 'hr-8',
        question: 'Which question is strongest to ask at the end of an HR or hiring manager interview?',
        options: [
          'How many vacation days can I take in my first month?',
          'What does success look like for this role in the first 90 days?',
          'What does your company actually build?',
          'Did I pass this round?',
        ],
        correctIndex: 1,
        explanation:
          'Asking about 90-day success criteria shows initiative, clarifies expectations, and helps you assess role alignment.',
      },
      {
        id: 'hr-9',
        question: 'Two urgent deadlines land on your plate at the same time. What is the best first step?',
        options: [
          'Work silently on whichever task feels easiest first',
          'Clarify business impact and deadlines with stakeholders, then reprioritize and communicate early',
          'Split your time evenly without telling anyone one item will slip',
          'Wait until the end of the week to see which requester follows up',
        ],
        correctIndex: 1,
        explanation:
          'Proactive prioritization and early communication prevent surprises and let stakeholders align on trade-offs.',
      },
      {
        id: 'hr-10',
        question: 'What is the best way to explain why you are leaving your current job?',
        options: [
          'Explain in detail how poorly your current manager runs projects',
          'Say you are bored and looking for less responsibility',
          'Keep it constructive and forward-looking, focusing on growth and alignment with the new role',
          'Say you prefer not to answer questions about past jobs',
        ],
        correctIndex: 2,
        explanation:
          'Framing transitions around career growth, new challenges, and role fit stays professional and builds trust.',
      },
    ],
  },
  {
    id: 'aptitude',
    levelNumber: 2,
    title: 'Aptitude',
    summary: 'Quantitative reasoning, ratios, probability, percentages, and number patterns.',
    questions: [
      {
        id: 'apt-1',
        question: 'A train 150 meters long passes a stationary pole in 15 seconds. What is its speed in km/h?',
        options: ['24 km/h', '36 km/h', '45 km/h', '54 km/h'],
        correctIndex: 1,
        explanation:
          'Speed = 150 m / 15 s = 10 m/s. Multiplying by 18/5 converts m/s to km/h: 10 × (18/5) = 36 km/h.',
      },
      {
        id: 'apt-2',
        question: 'If an item price increases by 20% and is later reduced by 20%, what is the net change?',
        options: ['No change (0%)', '2% decrease', '4% decrease', '4% increase'],
        correctIndex: 2,
        explanation:
          'Starting at 100, a 20% increase gives 120. A 20% discount off 120 removes 24, leaving 96 — a net 4% decrease.',
      },
      {
        id: 'apt-3',
        question: 'Alice completes a task in 12 days and Bob completes it in 6 days. Working together, how long will they take?',
        options: ['3 days', '4 days', '6 days', '9 days'],
        correctIndex: 1,
        explanation:
          'Combined work rate is 1/12 + 1/6 = 3/12 = 1/4 of the task per day, so together they finish in 4 days.',
      },
      {
        id: 'apt-4',
        question: 'Two fair six-sided dice are rolled. What is the probability that the sum of the two dice is 7?',
        options: ['1/12', '1/6', '1/4', '5/36'],
        correctIndex: 1,
        explanation:
          'Out of 36 total outcomes, 6 pairs sum to 7: (1,6), (2,5), (3,4), (4,3), (5,2), and (6,1). 6/36 simplifies to 1/6.',
      },
      {
        id: 'apt-5',
        question: 'Two numbers are in the ratio 3:5 and their sum is 64. What is the larger number?',
        options: ['24', '32', '40', '48'],
        correctIndex: 2,
        explanation:
          '3k + 5k = 8k = 64, so k = 8. The larger number is 5 × 8 = 40.',
      },
      {
        id: 'apt-6',
        question: 'The average of 5 numbers is 18. When one number is removed, the average becomes 16. Which number was removed?',
        options: ['20', '24', '26', '28'],
        correctIndex: 2,
        explanation:
          'Sum of 5 numbers = 5 × 18 = 90. Sum of remaining 4 = 4 × 16 = 64. Removed number = 90 − 64 = 26.',
      },
      {
        id: 'apt-7',
        question: 'A product bought for $80 is sold for $100. What is the profit percentage based on cost price?',
        options: ['20%', '25%', '30%', '80%'],
        correctIndex: 1,
        explanation:
          'Profit is $100 − $80 = $20. Dividing by cost price $80 gives 20/80 = 0.25, or 25%.',
      },
      {
        id: 'apt-8',
        question: 'What is the next number in the sequence: 2, 6, 12, 20, 30, ...?',
        options: ['38', '40', '42', '44'],
        correctIndex: 2,
        explanation:
          'Consecutive differences increase by 2 (+4, +6, +8, +10), so the next difference is +12: 30 + 12 = 42.',
      },
      {
        id: 'apt-9',
        question: '$1,000 is invested at 10% annual compound interest, compounded once per year. What is the amount after 2 years?',
        options: ['$1,100', '$1,200', '$1,210', '$1,220'],
        correctIndex: 2,
        explanation:
          'After year 1: $1,000 × 1.10 = $1,100. After year 2: $1,100 × 1.10 = $1,210.',
      },
      {
        id: 'apt-10',
        question: 'In how many distinct ways can all letters of the word "CODE" be arranged?',
        options: ['12', '16', '24', '48'],
        correctIndex: 2,
        explanation:
          '"CODE" has 4 distinct letters, so the number of permutations is 4! = 4 × 3 × 2 × 1 = 24.',
      },
    ],
  },
  {
    id: 'technical',
    levelNumber: 3,
    title: 'Technical',
    summary: 'Web APIs, databases, networking, operating systems, memory, and security.',
    questions: [
      {
        id: 'tech-1',
        question: 'Which HTTP status code indicates that a request succeeded and created a new resource on the server?',
        options: ['200 OK', '201 Created', '204 No Content', '304 Not Modified'],
        correctIndex: 1,
        explanation:
          '201 Created specifically signals that the request was fulfilled and resulted in one or more new resources being created.',
      },
      {
        id: 'tech-2',
        question: 'Which HTTP method is NOT idempotent by specification?',
        options: ['GET', 'PUT', 'DELETE', 'POST'],
        correctIndex: 3,
        explanation:
          'Repeating a POST request can create duplicate resources or side effects, whereas GET, PUT, and DELETE are designed to be idempotent.',
      },
      {
        id: 'tech-3',
        question: 'What is the primary trade-off when adding several indexes to a SQL table?',
        options: [
          'Select queries become slower while inserts become faster',
          'Read lookups speed up while writes slow down and storage usage increases',
          'Foreign key constraints stop working during joins',
          'Transactions lose durability after server restarts',
        ],
        correctIndex: 1,
        explanation:
          'Indexes accelerate read filtering and sorting, but every INSERT, UPDATE, or DELETE must also update each index.',
      },
      {
        id: 'tech-4',
        question: 'In ACID database transactions, what does "Isolation" ensure?',
        options: [
          'Committed data survives power loss',
          'Concurrent transactions do not corrupt or expose uncommitted intermediate states',
          'All tables are stored on separate physical disks',
          'Queries automatically run without locks',
        ],
        correctIndex: 1,
        explanation:
          'Isolation keeps concurrent transactions from interfering with each other so outcomes match a safe execution order.',
      },
      {
        id: 'tech-5',
        question: 'Why is UDP often chosen over TCP for live voice calls and video streaming?',
        options: [
          'UDP guarantees every packet arrives in exact order',
          'UDP avoids handshake and retransmission stalls, keeping latency low',
          'UDP encrypts payloads automatically at the transport layer',
          'UDP has larger headers that carry extra media metadata',
        ],
        correctIndex: 1,
        explanation:
          'Real-time media prefers timely delivery over waiting to retransmit old dropped packets, so UDP avoids TCP head-of-line blocking.',
      },
      {
        id: 'tech-6',
        question: 'Which deadlock condition occurs when a process holds at least one resource while waiting for another?',
        options: [
          'Mutual Exclusion',
          'Hold and Wait',
          'No Preemption',
          'Context Switching',
        ],
        correctIndex: 1,
        explanation:
          'Hold and Wait is one of Coffman’s four necessary deadlock conditions, alongside Mutual Exclusion, No Preemption, and Circular Wait.',
      },
      {
        id: 'tech-7',
        question: 'What is the primary purpose of DNS on the internet?',
        options: [
          'Encrypting HTTP payloads between browser and server',
          'Translating human-readable domain names into IP addresses',
          'Compressing static CSS and JavaScript bundles',
          'Assigning MAC addresses to network cards',
        ],
        correctIndex: 1,
        explanation:
          'DNS (Domain Name System) resolves domain names such as example.com into the IP addresses routers use to reach servers.',
      },
      {
        id: 'tech-8',
        question: 'When should a REST API return 401 Unauthorized rather than 403 Forbidden?',
        options: [
          'When the user is logged in but lacks admin permissions',
          'When the request is missing valid authentication credentials',
          'When the requested record ID does not exist',
          'When the JSON request body fails validation',
        ],
        correctIndex: 1,
        explanation:
          '401 means the client is unauthenticated (missing or invalid token), while 403 means the identity is known but lacks permission.',
      },
      {
        id: 'tech-9',
        question: 'How does stack memory differ from heap memory in most runtimes?',
        options: [
          'Stack memory is slower and requires manual garbage collection',
          'Stack memory stores LIFO function frames cleanly, while heap memory handles dynamic lifetimes',
          'Heap memory can only store integers and booleans',
          'Stack memory is shared globally across unrelated processes',
        ],
        correctIndex: 1,
        explanation:
          'The call stack grows and shrinks deterministically with function calls, whereas heap allocations persist until freed or collected.',
      },
      {
        id: 'tech-10',
        question: 'What core security guarantees does TLS provide for HTTPS traffic?',
        options: [
          'Automatic SQL injection sanitization on the backend',
          'Encryption, message integrity, and server identity verification',
          'Permanent prevention of client-side cross-site scripting',
          'Static IP address masking like a proxy server',
        ],
        correctIndex: 1,
        explanation:
          'TLS encrypts traffic in transit, detects tampering via MAC/AEAD integrity checks, and authenticates the server via certificates.',
      },
    ],
  },
  {
    id: 'coding-dsa',
    levelNumber: 4,
    title: 'Coding and DSA',
    summary: 'Time and space complexity, core data structures, and classic interview algorithms.',
    questions: [
      {
        id: 'dsa-1',
        question: 'What is the worst-case time complexity of binary search on a sorted array of n elements?',
        options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
        correctIndex: 1,
        explanation:
          'Binary search halves the remaining search interval on every comparison, taking at most log2(n) steps.',
      },
      {
        id: 'dsa-2',
        question: 'What is the average-case time complexity of looking up a key in a properly sized hash table?',
        options: ['O(1)', 'O(log n)', 'O(n)', 'O(n^2)'],
        correctIndex: 0,
        explanation:
          'A hash function maps keys directly to bucket indices, giving constant O(1) expected lookup time when load factor stays bounded.',
      },
      {
        id: 'dsa-3',
        question: 'Floyd’s fast-and-slow pointer algorithm detects a cycle in a singly linked list using what complexity?',
        options: [
          'O(n) time and O(n) space',
          'O(n) time and O(1) space',
          'O(n log n) time and O(1) space',
          'O(1) time and O(1) space',
        ],
        correctIndex: 1,
        explanation:
          'The fast pointer advances two steps while the slow pointer advances one, meeting inside any cycle in linear time and constant space.',
      },
      {
        id: 'dsa-4',
        question: 'Which graph traversal guarantees finding the shortest path (fewest edges) in an unweighted graph?',
        options: [
          'Depth-First Search (DFS)',
          'Breadth-First Search (BFS)',
          'Topological Sort',
          'Post-order Traversal',
        ],
        correctIndex: 1,
        explanation:
          'BFS explores vertices layer by layer in order of distance from the source, so the first time it reaches a target is a shortest path.',
      },
      {
        id: 'dsa-5',
        question: 'Which data structure directly solves the "Valid Parentheses" bracket-matching problem?',
        options: ['Queue', 'Stack', 'Min-Heap', 'Trie'],
        correctIndex: 1,
        explanation:
          'A stack tracks the most recently opened bracket in LIFO order so each closing bracket can be checked immediately.',
      },
      {
        id: 'dsa-6',
        question: 'What is the worst-case time complexity of Merge Sort on an array of n items?',
        options: ['O(n)', 'O(n log n)', 'O(n^2)', 'O(log n)'],
        correctIndex: 1,
        explanation:
          'Merge Sort splits the array in half log n times and merges n elements at each level, keeping worst-case time at O(n log n).',
      },
      {
        id: 'dsa-7',
        question: 'Which traversal of a Binary Search Tree visits node values in sorted ascending order?',
        options: [
          'Pre-order traversal',
          'In-order traversal',
          'Post-order traversal',
          'Level-order traversal',
        ],
        correctIndex: 1,
        explanation:
          'In-order traversal visits Left subtree, then Root, then Right subtree, producing ascending values in a valid BST.',
      },
      {
        id: 'dsa-8',
        question: 'Which two properties indicate that a problem can be solved efficiently with dynamic programming?',
        options: [
          'Sorted input and unique keys',
          'Overlapping subproblems and optimal substructure',
          'Acyclic directed edges and balanced degrees',
          'Constant branching factor and randomized pivots',
        ],
        correctIndex: 1,
        explanation:
          'Optimal substructure lets solutions build from subproblems, while overlapping subproblems make memoizing or tabulating worthwhile.',
      },
      {
        id: 'dsa-9',
        question: 'In a binary min-heap of size n, what are the time complexities to peek at and extract the minimum element?',
        options: [
          'O(1) peek and O(1) extract',
          'O(1) peek and O(log n) extract',
          'O(log n) peek and O(log n) extract',
          'O(n) peek and O(1) extract',
        ],
        correctIndex: 1,
        explanation:
          'The minimum is always at the root (O(1) peek), and extracting it requires sifting down along the tree height O(log n).',
      },
      {
        id: 'dsa-10',
        question: 'Using opposite-end two pointers to find two numbers summing to a target in a sorted array takes:',
        options: [
          'O(n^2) time and O(1) space',
          'O(n log n) time and O(n) space',
          'O(n) time and O(1) extra space',
          'O(log n) time and O(1) extra space',
        ],
        correctIndex: 2,
        explanation:
          'Each step moves either the left pointer right or the right pointer left, visiting at most n elements with constant extra memory.',
      },
    ],
  },
  {
    id: 'final-round',
    levelNumber: 5,
    title: 'Final Round',
    summary: 'Mixed capstone scenarios combining system design, algorithms, aptitude, and ownership.',
    questions: [
      {
        id: 'final-1',
        question: 'Which rate-limiting algorithm allows short bursts up to a cap while refilling capacity steadily over time?',
        options: ['Fixed Window Counter', 'Token Bucket', 'Round Robin', 'Bloom Filter'],
        correctIndex: 1,
        explanation:
          'A Token Bucket accumulates tokens at a fixed refill rate up to a maximum capacity, naturally absorbing brief traffic bursts.',
      },
      {
        id: 'final-2',
        question: 'Why do distributed caches commonly use consistent hashing instead of `hash(key) % N`?',
        options: [
          'Consistent hashing eliminates network latency between regions',
          'Adding or removing a node remaps only a small fraction of keys rather than almost all keys',
          'Modulo hashing cannot hash string keys',
          'Consistent hashing guarantees zero cache misses',
        ],
        correctIndex: 1,
        explanation:
          'With `hash(key) % N`, changing N shifts nearly every key. Consistent hashing only moves keys adjacent to the changed node on the hash ring.',
      },
      {
        id: 'final-3',
        question: 'Why is a Trie (prefix tree) well suited for search-bar autocomplete?',
        options: [
          'It sorts integers in O(1) space',
          'It traverses a prefix directly and enumerates matching completions without scanning unrelated words',
          'It hashes entire sentences into fixed 32-bit numbers',
          'It automatically balances binary search trees on every insert',
        ],
        correctIndex: 1,
        explanation:
          'Walking the prefix characters leads straight to the subtree containing only words that share that prefix.',
      },
      {
        id: 'final-4',
        question: 'What is the auxiliary space complexity of standard recursive DFS on a binary tree of height h?',
        options: ['O(1)', 'O(h)', 'O(n^2)', 'O(h log n)'],
        correctIndex: 1,
        explanation:
          'The recursion call stack holds at most h active frames along a root-to-leaf path (O(log n) balanced, O(n) skewed).',
      },
      {
        id: 'final-5',
        question: 'Improving a cache hit rate from 80% to 90% drops database miss requests from 20% to 10%. By how much did DB misses fall?',
        options: ['10% reduction', '25% reduction', '50% reduction', '90% reduction'],
        correctIndex: 2,
        explanation:
          'Misses dropped from 20% of traffic to 10% of traffic — cutting database miss load in half (a 50% reduction).',
      },
      {
        id: 'final-6',
        question: 'Under the CAP theorem, when a network partition (P) occurs, a distributed store must trade off between:',
        options: [
          'Latency and Throughput',
          'Consistency and Availability',
          'Durability and Isolation',
          'Authentication and Authorization',
        ],
        correctIndex: 1,
        explanation:
          'During a network split, nodes must either reject some writes/reads to stay strictly consistent (CP) or serve potentially stale responses (AP).',
      },
      {
        id: 'final-7',
        question: 'After an outage caused by a change you merged, what is the best engineering approach in the post-incident review?',
        options: [
          'Downplay the severity so the report stays brief',
          'Focus on blameless root-cause analysis and add automated tests or guardrails to prevent recurrence',
          'Point out that QA approved the ticket too',
          'Revert monitoring alerts so false positives decrease',
        ],
        correctIndex: 1,
        explanation:
          'Blameless postmortems focus on system resilience — uncovering root causes and strengthening tests, rollouts, or alerts.',
      },
      {
        id: 'final-8',
        question: 'Appending to a dynamic array that doubles capacity whenever full has what amortized time complexity per push?',
        options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
        correctIndex: 0,
        explanation:
          'Because capacity doubles geometrically, expensive resize copies happen rarely enough that total copy work across n pushes is O(n), or O(1) amortized.',
      },
      {
        id: 'final-9',
        question: 'Why do payment APIs accept an idempotency key on retryable POST checkout requests?',
        options: [
          'To compress credit card payloads over mobile networks',
          'To prevent duplicate charges when a client safely retries after a timeout',
          'To skip server-side authentication checks on mobile devices',
          'To allow multiple users to share one payment token',
        ],
        correctIndex: 1,
        explanation:
          'An idempotency key lets the server recognize a retried request and return the original result without charging twice.',
      },
      {
        id: 'final-10',
        question: 'Two days before launch you find a subtle data-loss edge case in a new feature. What should you do?',
        options: [
          'Ship quietly and plan to patch it next sprint if users notice',
          'Raise the risk immediately with stakeholders, share mitigation options, and prioritize data safety',
          'Hide the affected UI button without telling anyone',
          'Delete the failing edge-case test so CI turns green',
        ],
        correctIndex: 1,
        explanation:
          'Surfacing critical data risks early with clear options enables responsible release decisions and protects user trust.',
      },
    ],
  },
];
