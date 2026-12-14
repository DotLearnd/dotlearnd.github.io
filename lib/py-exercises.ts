// Python practice exercises, run and checked in the browser (see lib/py-runner.ts).
// Original problems tied to DSA articles, and to subject articles for the courses (those
// set `module`). Reference solutions live in
// lib/py-solutions.ts, which only the tests import, so they never reach the site.
import type { Compare, TestCase } from './py-runner';
import { POINTS, type Difficulty } from './dsa';

export interface PyExercise {
  id: string;
  title: string;
  topic: string;
  /** Article slug for "Learn the idea": a DSA article, or one in `module` when that is set. */
  article: string;
  /** Subject module the exercise belongs to (its course's practice). Unset for DSA. */
  module?: string;
  difficulty: Extract<Difficulty, 'Easy' | 'Medium'>;
  /** The function the tests call. */
  fn: string;
  /** Plain text; `code` in backticks; blank lines split paragraphs. */
  prompt: string;
  starter: string;
  tests: TestCase[];
  hidden: TestCase[];
  compare?: Compare;
}

const t = (expected: unknown, ...args: unknown[]): TestCase => ({ args, expected });

export const PY_EXERCISES: PyExercise[] = [
  {
    id: 'pair-sum',
    title: 'Pair with target sum',
    topic: 'Two pointers',
    article: 'two-pointers',
    difficulty: 'Easy',
    fn: 'pair_with_sum',
    prompt:
      'You get a list of distinct integers `nums` sorted in increasing order and an integer `target`. Return the indexes `[i, j]` (with `i < j`) of two numbers that add up to `target`. If no such pair exists, return `[]`. When there are several pairs, return the one with the smallest `i`.\n\nAim for O(n) time and O(1) extra space: start one pointer at each end and move them towards each other.',
    starter:
      'def pair_with_sum(nums, target):\n    # Your code here\n    return []\n\n\nif __name__ == "__main__":\n    print(pair_with_sum([1, 2, 4, 7, 11], 9))  # expect [1, 3]\n',
    tests: [t([1, 3], [1, 2, 4, 7, 11], 9), t([0, 1], [2, 3], 5), t([], [1, 2, 3], 10), t([], [], 4), t([0, 4], [-3, 0, 1, 2, 5], 2)],
    hidden: [t([0, 1], [4, 6], 10), t([], [7], 7), t([1, 4], [-10, -4, 0, 3, 6, 9], 2)],
  },
  {
    id: 'clean-palindrome',
    title: 'Palindrome, ignoring punctuation',
    topic: 'Two pointers',
    article: 'string-matching',
    difficulty: 'Easy',
    fn: 'is_clean_palindrome',
    prompt:
      'Return `True` if the string `s` reads the same forwards and backwards when you ignore case and every character that is not a letter or a digit, otherwise `False`. An empty string counts as a palindrome.\n\nTry it without building a new string: skip unwanted characters with two pointers.',
    starter:
      'def is_clean_palindrome(s):\n    # Your code here\n    return False\n\n\nif __name__ == "__main__":\n    print(is_clean_palindrome("Never odd or even!"))  # expect True\n',
    tests: [t(true, 'Never odd or even!'), t(false, 'Korkai'), t(true, ''), t(true, 'A1b, B1a'), t(false, 'ab2a')],
    hidden: [t(true, '.,!'), t(true, 'Step on no pets'), t(false, 'race a car')],
  },
  {
    id: 'window-sum',
    title: 'Best sum of k in a row',
    topic: 'Sliding window',
    article: 'sliding-window',
    difficulty: 'Easy',
    fn: 'max_window_sum',
    prompt:
      'Given a list of integers `nums` and a whole number `k` (1 ≤ k ≤ len(nums)), return the largest sum of `k` consecutive numbers.\n\nAdding up every window again is O(n·k). Keep one running sum instead: add the number entering the window and subtract the one leaving it.',
    starter:
      'def max_window_sum(nums, k):\n    # Your code here\n    return 0\n\n\nif __name__ == "__main__":\n    print(max_window_sum([2, 1, 5, 1, 3, 2], 3))  # expect 9\n',
    tests: [t(9, [2, 1, 5, 1, 3, 2], 3), t(7, [7], 1), t(-3, [-5, -1, -2, -8], 2), t(10, [1, 2, 3, 4], 4)],
    hidden: [t(9, [4, -1, 6, 3, -9, 8, 0], 3), t(0, [0, 0, 0], 2), t(-1, [-4, -1, -7], 1)],
  },
  {
    id: 'longest-unique',
    title: 'Longest stretch without repeats',
    topic: 'Sliding window',
    article: 'sliding-window',
    difficulty: 'Medium',
    fn: 'longest_unique',
    prompt:
      'Return the length of the longest substring of `s` in which no character appears twice.\n\nGrow a window to the right; when the new character is already inside the window, move the left edge past its previous position. A dictionary of "last seen index" makes this O(n).',
    starter:
      'def longest_unique(s):\n    # Your code here\n    return 0\n\n\nif __name__ == "__main__":\n    print(longest_unique("abcabcbb"))  # expect 3\n',
    tests: [t(3, 'abcabcbb'), t(1, 'bbbb'), t(0, ''), t(3, 'pwwkew'), t(2, 'abba')],
    hidden: [t(5, 'dvdfxyd'), t(1, ' '), t(26, 'abcdefghijklmnopqrstuvwxyz'), t(3, 'tmmzu')],
  },
  {
    id: 'first-unique',
    title: 'First character that appears once',
    topic: 'Hashing',
    article: 'hashing-and-counting',
    difficulty: 'Easy',
    fn: 'first_unique',
    prompt:
      'Return the index of the first character in `s` that appears exactly once in the whole string, or `-1` if every character repeats.\n\nCount first (a dict or collections.Counter), then make a second pass to find the first count of 1.',
    starter:
      'def first_unique(s):\n    # Your code here\n    return -1\n\n\nif __name__ == "__main__":\n    print(first_unique("swiss"))  # expect 1\n',
    tests: [t(1, 'swiss'), t(-1, 'aabb'), t(0, 'z'), t(-1, ''), t(2, 'xxyzz')],
    hidden: [t(8, 'aabbccdde'), t(0, 'xcbacba'), t(-1, 'ababab')],
  },
  {
    id: 'anagram-groups',
    title: 'Group the anagrams',
    topic: 'Hashing',
    article: 'hashing-and-counting',
    difficulty: 'Medium',
    fn: 'group_anagrams',
    prompt:
      'Group the words in `words` so that words made of the same letters (anagrams) are in the same group. Return a list of groups, each a list of words. The order of groups and of words inside a group does not matter, and a word that appears twice stays twice.\n\nUse a dictionary whose key is something every anagram shares, such as the sorted letters.',
    starter:
      'def group_anagrams(words):\n    # Your code here\n    return []\n\n\nif __name__ == "__main__":\n    print(group_anagrams(["eat", "tea", "tan", "ate", "nat", "bat"]))\n',
    compare: 'groups',
    tests: [
      t([['eat', 'tea', 'ate'], ['tan', 'nat'], ['bat']], ['eat', 'tea', 'tan', 'ate', 'nat', 'bat']),
      t([], []),
      t([['a']], ['a']),
      t([['ab', 'ba', 'ab'], ['c']], ['ab', 'ba', 'c', 'ab']),
    ],
    hidden: [t([['listen', 'silent', 'enlist'], ['google']], ['listen', 'google', 'silent', 'enlist']), t([[''], ['x']], ['', 'x'])],
  },
  {
    id: 'balanced-brackets',
    title: 'Balanced brackets',
    topic: 'Stack',
    article: 'stacks-and-monotonic-stack',
    difficulty: 'Easy',
    fn: 'is_balanced',
    prompt:
      'The string `s` may contain the brackets `()`, `[]` and `{}` and any other characters. Return `True` if every bracket is closed by the right kind, in the right order, otherwise `False`. Other characters are ignored.\n\nPush opening brackets on a stack; a closing bracket must match the top.',
    starter:
      'def is_balanced(s):\n    # Your code here\n    return False\n\n\nif __name__ == "__main__":\n    print(is_balanced("f(a[1]) { ok }"))  # expect True\n',
    tests: [t(true, 'f(a[1]) { ok }'), t(false, '(]'), t(true, ''), t(false, '(('), t(false, ')(')],
    hidden: [t(true, '{[()()]}'), t(false, '{[(])}'), t(false, ']')],
  },
  {
    id: 'next-warmer',
    title: 'Next bigger number to the right',
    topic: 'Stack',
    article: 'stacks-and-monotonic-stack',
    difficulty: 'Medium',
    fn: 'next_greater',
    prompt:
      'For each number in `nums`, find the first number to its right that is strictly bigger. Return a list of those numbers, using `-1` where there is none.\n\nA stack that holds indexes still waiting for their answer (a monotonic stack) solves this in one pass.',
    starter:
      'def next_greater(nums):\n    # Your code here\n    return []\n\n\nif __name__ == "__main__":\n    print(next_greater([2, 7, 3, 5, 4, 6, 8]))  # expect [7, 8, 5, 6, 6, 8, -1]\n',
    tests: [t([7, 8, 5, 6, 6, 8, -1], [2, 7, 3, 5, 4, 6, 8]), t([], []), t([-1, -1, -1], [3, 2, 1]), t([2, 3, -1], [1, 2, 3]), t([-1, -1], [5, 5])],
    hidden: [t([4, -1, 4, -1], [1, 4, 2, 4]), t([-1], [9]), t([3, 10, 10, -1], [1, 3, 2, 10])],
  },
  {
    id: 'first-position',
    title: 'First position of a value',
    topic: 'Binary search',
    article: 'binary-search',
    difficulty: 'Easy',
    fn: 'first_index',
    prompt:
      'The list `nums` is sorted in increasing order and may contain repeats. Return the index of the first occurrence of `target`, or `-1` if it is not there.\n\nUse binary search in O(log n): when you find the target, remember it and keep searching to the left.',
    starter:
      'def first_index(nums, target):\n    # Your code here\n    return -1\n\n\nif __name__ == "__main__":\n    print(first_index([1, 2, 2, 2, 5], 2))  # expect 1\n',
    tests: [t(1, [1, 2, 2, 2, 5], 2), t(-1, [1, 3, 5], 4), t(-1, [], 1), t(0, [7, 7, 7], 7), t(4, [1, 2, 3, 4, 5], 5)],
    hidden: [t(-1, [2, 4, 6], 1), t(-1, [2, 4, 6], 7), t(3, [0, 0, 0, 1, 1], 1)],
  },
  {
    id: 'flatten',
    title: 'Flatten nested lists',
    topic: 'Recursion',
    article: 'recursion',
    difficulty: 'Easy',
    fn: 'flatten',
    prompt:
      'A list may contain numbers and other lists, nested to any depth. Return one flat list with all the numbers in the same left-to-right order.\n\nThink recursively: a list flattens to the flattened pieces of its items, and a number flattens to itself.',
    starter:
      'def flatten(items):\n    # Your code here\n    return []\n\n\nif __name__ == "__main__":\n    print(flatten([1, [2, [3, 4]], 5]))  # expect [1, 2, 3, 4, 5]\n',
    tests: [t([1, 2, 3, 4, 5], [1, [2, [3, 4]], 5]), t([], []), t([], [[], [[]]]), t([1, 2, 3], [1, 2, 3])],
    hidden: [t([7], [[[[[7]]]]]), t([1, 2, 3, 4], [[1, 2], [3, [4]]])],
  },
  {
    id: 'merge-meetings',
    title: 'Merge overlapping meetings',
    topic: 'Sorting',
    article: 'sorting',
    difficulty: 'Medium',
    fn: 'merge_meetings',
    prompt:
      'Each meeting is `[start, end]` with `start <= end`. Merge every group of meetings that overlap or touch (one ends exactly when the next starts) and return the merged meetings sorted by start time.\n\nSort by start first; then each meeting either extends the last merged one or starts a new one.',
    starter:
      'def merge_meetings(meetings):\n    # Your code here\n    return []\n\n\nif __name__ == "__main__":\n    print(merge_meetings([[1, 3], [8, 10], [2, 6], [15, 18]]))  # expect [[1, 6], [8, 10], [15, 18]]\n',
    tests: [
      t([[1, 6], [8, 10], [15, 18]], [[1, 3], [8, 10], [2, 6], [15, 18]]),
      t([[1, 5]], [[1, 4], [4, 5]]),
      t([], []),
      t([[1, 10]], [[2, 3], [1, 10], [4, 5]]),
    ],
    hidden: [t([[0, 0], [1, 2]], [[1, 2], [0, 0]]), t([[1, 7]], [[5, 7], [1, 2], [2, 5]]), t([[3, 4]], [[3, 4]])],
  },
  {
    id: 'run-length',
    title: 'Squeeze repeated letters',
    topic: 'Strings',
    article: 'string-matching',
    difficulty: 'Easy',
    fn: 'squeeze',
    prompt:
      'Compress `s` by replacing each run of the same character with the character followed by the run length, leaving out the count when the run has length 1. For example `"aaabcc"` becomes `"a3bc2"`.\n\nWalk through the string once, counting how long the current run is. Join pieces with "".join(...) rather than adding strings in a loop.',
    starter:
      'def squeeze(s):\n    # Your code here\n    return s\n\n\nif __name__ == "__main__":\n    print(squeeze("aaabcc"))  # expect "a3bc2"\n',
    tests: [t('a3bc2', 'aaabcc'), t('', ''), t('xyz', 'xyz'), t('z12', 'zzzzzzzzzzzz')],
    hidden: [t('ab2a', 'abba'), t(' 2a', '  a'), t('a2b3a', 'aabbba')],
  },
  // ---------- course practice: subject modules ----------
  {
    id: 'trim-history',
    title: 'Fit a chat into the context budget',
    topic: 'LLM calls',
    module: 'ai-agents',
    article: 'llm-calls-for-engineers',
    difficulty: 'Easy',
    fn: 'trim_history',
    prompt:
      'A chat is a list of token counts, one per message, oldest first. Message 0 holds the instructions and is always kept. Keep as many of the newest messages as fit, so that the total stays at or under `budget`: walk back from the newest message and stop at the first one that does not fit.\n\nReturn the indexes you keep, in increasing order. If message 0 alone is over the budget, return `[0]`.',
    starter:
      'def trim_history(tokens, budget):\n    # Your code here\n    return [0]\n\n\nif __name__ == "__main__":\n    print(trim_history([100, 40, 30, 20], 160))  # expect [0, 2, 3]\n',
    tests: [t([0, 2, 3], [100, 40, 30, 20], 160), t([0, 1, 2, 3], [10, 10, 10, 10], 40), t([0], [500, 10], 100), t([0], [50], 60)],
    hidden: [t([0, 3], [30, 5, 50, 10], 45), t([0, 1, 2], [1, 2, 3], 6), t([0, 4], [10, 1, 1, 50, 5], 20)],
  },
  {
    id: 'check-tool-args',
    title: 'Check a tool call\'s arguments',
    topic: 'Tool calling',
    module: 'ai-agents',
    article: 'tool-calling-and-structured-output',
    difficulty: 'Medium',
    fn: 'check_args',
    prompt:
      'A model asked to call a tool. `schema` maps each allowed argument name to its type, `"string"`, `"integer"` or `"boolean"`; `required` lists the names that must be present; `args` is what the model sent.\n\nReturn a sorted list of problems, each one of `"missing: NAME"`, `"unknown: NAME"` or `"wrong type: NAME"`. An empty list means the call is safe to run. `True` and `False` are not integers here, even though Python treats bool as a kind of int.',
    starter:
      'def check_args(schema, required, args):\n    # Your code here\n    return []\n\n\nif __name__ == "__main__":\n    print(check_args({"order_id": "string"}, ["order_id"], {}))  # expect ["missing: order_id"]\n',
    tests: [
      t(['missing: order_id'], { order_id: 'string' }, ['order_id'], {}),
      t([], { order_id: 'string', limit: 'integer' }, ['order_id'], { order_id: 'A-1', limit: 5 }),
      t(['unknown: page', 'wrong type: limit'], { order_id: 'string', limit: 'integer' }, ['order_id'], { order_id: 'A-1', limit: '5', page: 2 }),
      t(['wrong type: limit'], { limit: 'integer' }, [], { limit: true }),
    ],
    hidden: [
      t([], { urgent: 'boolean' }, ['urgent'], { urgent: false }),
      t(['missing: a', 'missing: b'], { a: 'string', b: 'string' }, ['b', 'a'], {}),
      t(['wrong type: name'], { name: 'string' }, ['name'], { name: 7 }),
    ],
  },
  {
    id: 'company-key',
    title: 'Company key from an email address',
    topic: 'CRM data',
    module: 'gtm',
    article: 'crm-data-and-apis',
    difficulty: 'Easy',
    fn: 'company_key',
    prompt:
      'Return the company key for a lead\'s email address: the part after the `@`, in lower case, with spaces trimmed and a leading `www.` removed.\n\nReturn `None` when the address has no `@`, has nothing after it, or uses a free mail domain: `gmail.com`, `yahoo.com`, `outlook.com` or `hotmail.com`. A free address says nothing about the employer.',
    starter:
      'FREE_MAIL = {"gmail.com", "yahoo.com", "outlook.com", "hotmail.com"}\n\n\ndef company_key(email):\n    # Your code here\n    return None\n\n\nif __name__ == "__main__":\n    print(company_key("Priya@Acme.com"))  # expect "acme.com"\n',
    tests: [t('acme.com', 'Priya@Acme.com'), t(null, 'sam@gmail.com'), t(null, 'not-an-email'), t('globex.io', '  lee@www.Globex.io ')],
    hidden: [t(null, 'x@'), t(null, 'A@HOTMAIL.COM'), t('data.acme.co.in', 'ops@data.acme.co.in')],
  },
  {
    id: 'waterfall-enrich',
    title: 'Waterfall enrichment',
    topic: 'Enrichment',
    module: 'gtm',
    article: 'enrichment-scoring-and-routing',
    difficulty: 'Easy',
    fn: 'waterfall',
    prompt:
      '`providers` is a list of answers from data providers, in the order you trust them; each answer is a dictionary of field to value. For every field in `fields`, take the value from the first provider that has it with a value that is not `None` and not an empty string.\n\nReturn a dictionary of the fields you found. Leave out fields no provider had.',
    starter:
      'def waterfall(providers, fields):\n    # Your code here\n    return {}\n\n\nif __name__ == "__main__":\n    print(waterfall([{"industry": ""}, {"industry": "fintech"}], ["industry"]))  # expect {"industry": "fintech"}\n',
    tests: [
      t({ industry: 'fintech' }, [{ industry: '' }, { industry: 'fintech' }], ['industry']),
      t({ industry: 'retail', employees: 120 }, [{ industry: 'retail' }, { employees: 120, industry: 'software' }], ['industry', 'employees']),
      t({}, [{}, { country: null }], ['country']),
      t({}, [], ['industry']),
    ],
    hidden: [t({ employees: 0 }, [{ employees: 0 }, { employees: 50 }], ['employees']), t({ country: 'IN' }, [{ country: 'IN', city: 'Pune' }], ['country']), t({ a: 1, b: 2 }, [{ a: 1 }, { b: 2 }, { a: 3, b: 4 }], ['b', 'a'])],
  },
  {
    id: 'mixed-dates',
    title: 'Dates in three formats',
    topic: 'Messy data',
    module: 'fde',
    article: 'building-in-customer-environments',
    difficulty: 'Easy',
    fn: 'to_iso',
    prompt:
      'A customer\'s export writes dates three ways: `2025-04-03`, `03/04/2025` (day first) and `3 Apr 2025`. Turn each text in the list `texts` into `YYYY-MM-DD`, or `None` when it matches none of the formats. Ignore spaces at either end.\n\nUse `datetime.strptime` with the formats `%Y-%m-%d`, `%d/%m/%Y` and `%d %b %Y`, trying each in turn. Never guess a date you can\'t read: return `None` so someone can look at it.',
    starter:
      'from datetime import datetime\n\n\ndef to_iso(texts):\n    # Your code here\n    return []\n\n\nif __name__ == "__main__":\n    print(to_iso(["2025-04-03", "03/04/2025", "3 Apr 2025", "soon"]))\n',
    tests: [
      t(['2025-04-03', '2025-04-03', '2025-04-03', null], ['2025-04-03', '03/04/2025', '3 Apr 2025', 'soon']),
      t([], []),
      t(['2024-12-31'], [' 31/12/2024 ']),
      t([null, '2026-01-09'], ['2026-13-01', '9 Jan 2026']),
    ],
    hidden: [t([null], ['']), t(['2020-02-29'], ['29/02/2020']), t([null], ['31/02/2021'])],
  },
  {
    id: 'conversion-lift',
    title: 'Lift of an A/B test',
    topic: 'A/B tests',
    module: 'analytics',
    article: 'hypothesis-testing-and-ab-tests',
    difficulty: 'Easy',
    fn: 'lift',
    prompt:
      'Version A had `a_users` visitors and `a_conv` conversions; version B had `b_users` and `b_conv`. Return the relative lift of B over A in percent, `(rate_b - rate_a) / rate_a * 100`, rounded to 1 decimal place with `round`.\n\nReturn `None` when either group has no visitors or A\'s conversion rate is 0, since the lift is then undefined.',
    starter:
      'def lift(a_users, a_conv, b_users, b_conv):\n    # Your code here\n    return None\n\n\nif __name__ == "__main__":\n    print(lift(1000, 50, 1000, 60))  # expect 20.0\n',
    tests: [t(20, 1000, 50, 1000, 60), t(-50, 200, 20, 200, 10), t(null, 100, 0, 100, 5), t(null, 0, 0, 10, 1)],
    hidden: [t(0, 500, 25, 1000, 50), t(12.5, 800, 40, 800, 45), t(null, 10, 1, 0, 0)],
  },
  {
    id: 'precision-recall',
    title: 'Precision and recall',
    topic: 'Model evaluation',
    module: 'ml',
    article: 'evaluation-metrics',
    difficulty: 'Easy',
    fn: 'precision_recall',
    prompt:
      '`actual` and `predicted` are lists of 0s and 1s of the same length, where 1 means "positive". Return `[precision, recall]`, each rounded to 3 decimal places.\n\nPrecision is true positives divided by everything predicted positive; recall is true positives divided by everything actually positive. When a denominator is 0, that value is `0.0`.',
    starter:
      'def precision_recall(actual, predicted):\n    # Your code here\n    return [0.0, 0.0]\n\n\nif __name__ == "__main__":\n    print(precision_recall([1, 0, 1, 1], [1, 1, 0, 1]))  # expect [0.667, 0.667]\n',
    tests: [t([0.667, 0.667], [1, 0, 1, 1], [1, 1, 0, 1]), t([1, 0.5], [1, 1, 0, 0], [1, 0, 0, 0]), t([0, 0], [0, 0, 0], [0, 0, 0]), t([0, 0], [1, 1], [0, 0])],
    hidden: [t([0.5, 1], [1, 0], [1, 1]), t([1, 1], [1], [1]), t([0.333, 1], [0, 1, 0], [1, 1, 1])],
  },
  {
    id: 'latest-records',
    title: 'Keep the latest version of each record',
    topic: 'Data quality',
    module: 'data-eng',
    article: 'data-quality-and-sql',
    difficulty: 'Medium',
    fn: 'latest',
    prompt:
      'A change feed sent some records more than once. Each record is a dictionary with an `id` and an `updated` time as an ISO text such as `"2026-03-01T10:00:00"`, which sorts correctly as text. Keep one record per `id`: the one with the latest `updated`. When two copies have the same `updated`, keep the one that came later in the list.\n\nReturn the kept records sorted by `id`. Re-running a load on its own output must change nothing, which is what makes it idempotent.',
    starter:
      'def latest(records):\n    # Your code here\n    return records\n\n\nif __name__ == "__main__":\n    print(latest([{"id": 2, "updated": "2026-01-02"}, {"id": 2, "updated": "2026-01-01"}]))\n',
    tests: [
      t([{ id: 2, updated: '2026-01-02' }], [{ id: 2, updated: '2026-01-02' }, { id: 2, updated: '2026-01-01' }]),
      t([], []),
      t([{ id: 1, updated: 'b', v: 2 }, { id: 3, updated: 'a', v: 1 }], [{ id: 3, updated: 'a', v: 1 }, { id: 1, updated: 'a', v: 1 }, { id: 1, updated: 'b', v: 2 }]),
      t([{ id: 5, updated: 'x', v: 'new' }], [{ id: 5, updated: 'x', v: 'old' }, { id: 5, updated: 'x', v: 'new' }]),
    ],
    hidden: [
      t([{ id: 1, updated: '2026-05-01' }, { id: 2, updated: '2026-04-01' }], [{ id: 2, updated: '2026-04-01' }, { id: 1, updated: '2026-05-01' }]),
      t([{ id: 'a', updated: '2026-02-10T09:00:00' }], [{ id: 'a', updated: '2026-02-10T09:00:00' }, { id: 'a', updated: '2026-02-09T23:59:59' }]),
    ],
  },
  {
    id: 'sliding-rate-limit',
    title: 'A sliding-window rate limiter',
    topic: 'Backend',
    module: 'backend',
    article: 'caching-and-performance',
    difficulty: 'Medium',
    fn: 'allowed',
    prompt:
      'Requests arrive at the times in `times` (seconds, in increasing order). A request is allowed when fewer than `limit` allowed requests happened in the `window` seconds before it, that is at times greater than `t - window`. Rejected requests do not count.\n\nReturn a list of `True` or `False`, one per request.',
    starter:
      'def allowed(times, limit, window):\n    # Your code here\n    return [True for _ in times]\n\n\nif __name__ == "__main__":\n    print(allowed([0, 1, 2, 3], 2, 10))  # expect [True, True, False, False]\n',
    tests: [t([true, true, false, false], [0, 1, 2, 3], 2, 10), t([true, true, true], [0, 10, 20], 1, 10), t([], [], 3, 5), t([true, false, true], [0, 5, 10], 1, 10)],
    hidden: [t([true, true, true, false, true], [0, 1, 2, 3, 11], 3, 10), t([true, false, false], [5, 5, 5], 1, 1), t([true, true], [0, 0.5], 2, 1)],
  },
  {
    id: 'server-error-rate',
    title: 'Error rate from access logs',
    topic: 'Observability',
    module: 'devops',
    article: 'observability-and-sre',
    difficulty: 'Easy',
    fn: 'error_rate',
    prompt:
      'Each line of `lines` looks like `"GET /orders 200 35ms"`: method, path, status code and time. Return the share of requests with a 5xx status (500 to 599) as a percentage rounded to 1 decimal place. Skip lines that do not have four parts or whose status is not a number. Return `0.0` when no line counts.',
    starter:
      'def error_rate(lines):\n    # Your code here\n    return 0.0\n\n\nif __name__ == "__main__":\n    print(error_rate(["GET / 200 5ms", "POST /pay 503 900ms"]))  # expect 50.0\n',
    tests: [t(50, ['GET / 200 5ms', 'POST /pay 503 900ms']), t(0, []), t(33.3, ['GET /a 500 1ms', 'GET /b 404 2ms', 'GET /c 200 3ms']), t(0, ['garbage', 'GET /x abc 1ms'])],
    hidden: [t(100, ['PUT /x 599 1ms']), t(0, ['GET /x 600 1ms', 'GET /y 499 1ms']), t(25, ['GET /a 502 1ms', 'bad line', 'GET /b 200 1ms', 'GET /c 201 1ms', 'GET /d 204 1ms'])],
  },
];

export const pyKey = (id: string) => `py:${id}`;

export function pyExercise(id: string): PyExercise | undefined {
  return PY_EXERCISES.find(e => e.id === id);
}

/** Points for solving an exercise: the same as a practice problem of that difficulty. */
export function pyPoints(e: Pick<PyExercise, 'difficulty'>): number {
  return POINTS[e.difficulty];
}

/** Points for a done key such as "py:pair-sum" (0 when the key is unknown). */
export function pointsForPyKey(key: string): number {
  const e = key.startsWith('py:') ? pyExercise(key.slice(3)) : undefined;
  return e ? pyPoints(e) : 0;
}
