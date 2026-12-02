/*
 * Round 3 authoring definitions. See pool-defs-round1.mjs for the rules.
 * NEVER import this file from the app — it contains the answers.
 */

export const DEFS = [];

DEFS.push(
  {
    code: "T-25",
    languages: ["javascript", "python"],
    entry: "isValid",
    signature: "isValid(text: string): boolean",
    contract: "True when ( ) [ ] { } close in the right order and nothing is left open.",
    starter: "function isValid(text) {\n  // Push openers; a closer must match the top of the stack.\n}\n",
    starterPy: "def isValid(text):\n    # Push openers; a closer must match the top of the stack.\n    pass\n",
    ref: `function isValid(text) {
  const pairs = { ")": "(", "]": "[", "}": "{" };
  const stack = [];
  for (const ch of String(text)) {
    if (ch === "(" || ch === "[" || ch === "{") stack.push(ch);
    else if (pairs[ch]) {
      if (stack.pop() !== pairs[ch]) return false;
    }
  }
  return stack.length === 0;
}`,
    refPy:
      'def isValid(text):\n    pairs = {")": "(", "]": "[", "}": "{"}\n    stack = []\n    for ch in text:\n        if ch in "([{":\n            stack.append(ch)\n        elif ch in pairs:\n            if not stack or stack.pop() != pairs[ch]:\n                return False\n    return not stack\n',
    visible: [
      { label: 'sample: "({[]})"', args: ["({[]})"] },
      { label: 'sample: "([)]"', args: ["([)]"] },
    ],
    extra: [
      { label: "edge: empty string", args: [""] },
      { label: "edge: one opener left open", args: ["("] },
      { label: "edge: one closer with nothing open", args: ["]"] },
      { label: "twist: interleaved same type", args: ["(()"] },
      { label: "twist: anything that is not a bracket is ignored", args: ["a(b[c]d)e{f}"] },
      { label: "carry: deep nesting", args: ["{[()[]()]}[()]"] },
      { label: "carry: wrong near the end", args: ["{[()[]}"] },
    ],
  },
  {
    code: "T-26",
    languages: ["javascript", "python"],
    entry: "merge",
    signature: "merge(a: number[], b: number[]): number[]",
    contract: "Merge two sorted arrays into one sorted array. Order matters here — no built-in sort.",
    starter: "function merge(a, b) {\n  // One pointer per array, always take the smaller head.\n}\n",
    starterPy: "def merge(a, b):\n    # One pointer per array, always take the smaller head.\n    pass\n",
    ref: `function merge(a, b) {
  const out = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] <= b[j]) out.push(a[i++]);
    else out.push(b[j++]);
  }
  while (i < a.length) out.push(a[i++]);
  while (j < b.length) out.push(b[j++]);
  return out;
}`,
    refPy:
      "def merge(a, b):\n    out = []\n    i = j = 0\n    while i < len(a) and j < len(b):\n        if a[i] <= b[j]:\n            out.append(a[i]); i += 1\n        else:\n            out.append(b[j]); j += 1\n    out.extend(a[i:])\n    out.extend(b[j:])\n    return out\n",
    visible: [
      { label: "sample: [1,4,7] + [2,3,9]", args: [[1, 4, 7], [2, 3, 9]] },
      { label: "sample: [] + [1]", args: [[], [1]] },
    ],
    extra: [
      { label: "edge: both empty", args: [[], []] },
      { label: "edge: one side empty", args: [[5, 6], []] },
      { label: "twist: duplicates on both sides", args: [[2, 2, 5], [2, 4]] },
      { label: "twist: one array entirely smaller", args: [[1, 2], [8, 9, 10]] },
      { label: "twist: negatives", args: [[-9, -1], [-5, 0]] },
      { label: "carry: uneven ledgers", args: [[1, 4, 7, 11, 14], [2, 3, 9]] },
    ],
  },
  {
    code: "T-27",
    languages: ["javascript", "python"],
    entry: "climbWays",
    signature: "climbWays(n: number): number",
    contract: "Distinct ways to climb n stairs taking 1 or 2 at a time. A plain recursive function will hit the 2 s case limit.",
    starter: "function climbWays(n) {\n  // Two variables, one loop. Do not recurse.\n}\n",
    starterPy: "def climbWays(n):\n    # Two variables, one loop. Do not recurse.\n    pass\n",
    ref: `function climbWays(n) {
  let a = 1;
  let b = 1;
  for (let i = 2; i <= n; i += 1) {
    const next = a + b;
    a = b;
    b = next;
  }
  return b;
}`,
    refPy:
      "def climbWays(n):\n    a, b = 1, 1\n    for _ in range(2, n + 1):\n        a, b = b, a + b\n    return b\n",
    visible: [
      { label: "sample: n = 5", args: [5] },
      { label: "sample: n = 2", args: [2] },
    ],
    extra: [
      { label: "edge: n = 0, one way to stand still", args: [0] },
      { label: "edge: n = 1", args: [1] },
      { label: "twist: n = 45 fits but a naive recursion never finishes", args: [45] },
      { label: "carry: n = 10", args: [10] },
      { label: "carry: n = 30", args: [30] },
    ],
  },
  {
    code: "T-28",
    languages: ["javascript", "python"],
    entry: "maxProfit",
    signature: "maxProfit(prices: number[]): number",
    contract: "Best profit from one buy then one later sell, or 0 when no profit is possible. Never a negative answer.",
    starter: "function maxProfit(prices) {\n  // Walk once carrying the cheapest buy so far.\n}\n",
    starterPy: "def maxProfit(prices):\n    # Walk once carrying the cheapest buy so far.\n    pass\n",
    ref: `function maxProfit(prices) {
  let buy = Infinity;
  let best = 0;
  for (const price of prices) {
    if (price < buy) buy = price;
    else if (price - buy > best) best = price - buy;
  }
  return best;
}`,
    refPy:
      "def maxProfit(prices):\n    buy = float(\"inf\")\n    best = 0\n    for price in prices:\n        if price < buy:\n            buy = price\n        elif price - buy > best:\n            best = price - buy\n    return best\n",
    visible: [
      { label: "sample: [7,1,5,3,6,4]", args: [[7, 1, 5, 3, 6, 4]] },
      { label: "sample: [7,6,4,3,1]", args: [[7, 6, 4, 3, 1]] },
    ],
    extra: [
      { label: "edge: empty market", args: [[]] },
      { label: "edge: one price", args: [[5]] },
      { label: "twist: the best sell is the last day", args: [[1, 2, 3, 4, 5]] },
      { label: "twist: equal prices are not profit", args: [[3, 3, 3]] },
      { label: "twist: the dip is at the very end", args: [[9, 8, 7, 1]] },
      { label: "carry: long price feed", args: [[31, 41, 28, 12, 35, 19, 4, 29, 33]] },
    ],
  },
  {
    code: "T-29",
    languages: ["javascript", "python"],
    entry: "anagramGroups",
    signature: "anagramGroups(words: string[]): number",
    contract: "How many anagram buckets the list falls into.",
    starter: "function anagramGroups(words) {\n  // Give every word a canonical key, then count distinct keys.\n}\n",
    starterPy: "def anagramGroups(words):\n    # Give every word a canonical key, then count distinct keys.\n    pass\n",
    ref: `function anagramGroups(words) {
  const keys = new Set(words.map((w) => String(w).split("").sort().join("")));
  return keys.size;
}`,
    refPy: "def anagramGroups(words):\n    return len({\"\".join(sorted(w)) for w in words})\n",
    visible: [
      { label: 'sample: ["eat","tea","tan","ate","nat","bat"]', args: [["eat", "tea", "tan", "ate", "nat", "bat"]] },
      { label: 'sample: ["a"]', args: [["a"]] },
    ],
    extra: [
      { label: "edge: empty list", args: [[]] },
      { label: "twist: empty word is its own bucket", args: [["", "a", "a"]] },
      { label: "twist: case makes different words", args: [["Ab", "ab", "ba"]] },
      { label: "twist: all distinct", args: [["one", "two", "three"]] },
      { label: "carry: alias roster", args: [["loop", "pool", "loot", "tale", "late", "ealt", "zip"]] },
    ],
  },
  {
    code: "T-30",
    languages: ["javascript", "python"],
    entry: "topK",
    signature: "topK(nums: number[], k: number): number[]",
    contract: "The k most frequent values. Order inside your answer does not matter.",
    starter: "function topK(nums, k) {\n  // Count first, then read the top k off.\n}\n",
    starterPy: "def topK(nums, k):\n    # Count first, then read the top k off.\n    pass\n",
    compare: "items",
    ref: `function topK(nums, k) {
  const counts = new Map();
  for (const n of nums) counts.set(n, (counts.get(n) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, k).map((e) => e[0]);
}`,
    refPy:
      "def topK(nums, k):\n    counts = {}\n    for n in nums:\n        counts[n] = counts.get(n, 0) + 1\n    ordered = sorted(counts.items(), key=lambda kv: -kv[1])\n    return [value for value, _ in ordered[:k]]\n",
    visible: [
      { label: "sample: [1,1,1,2,2,3] k = 2", args: [[1, 1, 1, 2, 2, 3], 2] },
      { label: "sample: [1] k = 1", args: [[1], 1] },
    ],
    extra: [
      { label: "edge: k equals the distinct count", args: [[4, 5, 6], 3] },
      { label: "twist: ties — any of the tied values is right only if the counts really are equal", args: [[1, 1, 2, 2, 3], 2] },
      { label: "twist: negatives count too", args: [[-2, -2, -1, 0, 0, 0], 1] },
      { label: "carry: noisy ledger", args: [[5, 5, 5, 3, 3, 1, 7, 7, 7, 7, 2], 3] },
      { label: "carry: everything the same", args: [[9, 9, 9, 9], 1] },
    ],
  },
  {
    code: "T-31",
    languages: ["javascript", "python"],
    entry: "longestPrefix",
    signature: "longestPrefix(words: string[]): string",
    contract: "The longest prefix every word in the list starts with. Empty string when they disagree at once.",
    starter: 'function longestPrefix(words) {\n  // Compare column by column and stop at the first disagreement.\n}\n',
    starterPy: 'def longestPrefix(words):\n    # Compare column by column and stop at the first disagreement.\n    pass\n',
    ref: `function longestPrefix(words) {
  if (words.length === 0) return "";
  let prefix = words[0];
  for (const word of words) {
    while (!word.startsWith(prefix)) prefix = prefix.slice(0, -1);
    if (prefix === "") return "";
  }
  return prefix;
}`,
    refPy:
      "def longestPrefix(words):\n    if not words:\n        return \"\"\n    prefix = words[0]\n    for word in words:\n        while not word.startswith(prefix):\n            prefix = prefix[:-1]\n            if not prefix:\n                return \"\"\n    return prefix\n",
    visible: [
      { label: 'sample: ["tlh-01","tlh-02","tlh-19"]', args: [["tlh-01", "tlh-02", "tlh-19"]] },
      { label: 'sample: ["flower","flow","flight"]', args: [["flower", "flow", "flight"]] },
    ],
    extra: [
      { label: "edge: single word", args: [["solo"]] },
      { label: "edge: empty list", args: [[]] },
      { label: "edge: no prefix at all", args: [["dog", "racecar", "car"]] },
      { label: "twist: the shortest word is the prefix", args: [["ab", "abc", "abcd"]] },
      { label: "twist: an empty word ends it", args: [["pre", ""]] },
      { label: "carry: id batch", args: [["TLH-100", "TLH-101", "TLH-109", "TLH-10"]] },
    ],
  },
  {
    code: "T-32",
    languages: ["javascript", "python"],
    entry: "rotate",
    signature: "rotate(nums: number[], k: number): number[]",
    contract: "The array rotated right by k steps. k may be larger than the length. Return the rotated array.",
    starter: "function rotate(nums, k) {\n  // Reduce k modulo the length first.\n}\n",
    starterPy: "def rotate(nums, k):\n    # Reduce k modulo the length first.\n    pass\n",
    ref: `function rotate(nums, k) {
  if (nums.length === 0) return [];
  const shift = ((k % nums.length) + nums.length) % nums.length;
  const cut = nums.length - shift;
  return [...nums.slice(cut), ...nums.slice(0, cut)];
}`,
    refPy:
      "def rotate(nums, k):\n    if not nums:\n        return []\n    shift = k % len(nums)\n    cut = len(nums) - shift\n    return nums[cut:] + nums[:cut]\n",
    visible: [
      { label: "sample: [1,2,3,4,5] k = 2", args: [[1, 2, 3, 4, 5], 2] },
      { label: "sample: [-1,-100,3,99] k = 2", args: [[-1, -100, 3, 99], 2] },
    ],
    extra: [
      { label: "edge: empty array", args: [[], 3] },
      { label: "edge: k = 0", args: [[1, 2, 3], 0] },
      { label: "twist: k is a whole turn", args: [[1, 2, 3], 3] },
      { label: "twist: k far past the length", args: [[7, 8, 9, 10], 11] },
      { label: "carry: longer dial", args: [[1, 2, 3, 4, 5, 6, 7], 10] },
    ],
  },
  {
    code: "T-33",
    languages: ["javascript", "python"],
    entry: "productExceptSelf",
    signature: "productExceptSelf(nums: number[]): number[]",
    contract: "ans[i] is the product of every element except nums[i]. No division, O(n).",
    starter: "function productExceptSelf(nums) {\n  // Prefix pass one way, suffix pass the other.\n}\n",
    starterPy: "def productExceptSelf(nums):\n    # Prefix pass one way, suffix pass the other.\n    pass\n",
    ref: `function productExceptSelf(nums) {
  const out = new Array(nums.length).fill(1);
  let prefix = 1;
  for (let i = 0; i < nums.length; i += 1) {
    out[i] = prefix;
    prefix *= nums[i];
  }
  let suffix = 1;
  for (let i = nums.length - 1; i >= 0; i -= 1) {
    out[i] *= suffix;
    suffix *= nums[i];
  }
  return out;
}`,
    refPy:
      "def productExceptSelf(nums):\n    out = [1] * len(nums)\n    prefix = 1\n    for i, value in enumerate(nums):\n        out[i] = prefix\n        prefix *= value\n    suffix = 1\n    for i in range(len(nums) - 1, -1, -1):\n        out[i] *= suffix\n        suffix *= nums[i]\n    return out\n",
    visible: [
      { label: "sample: [1,2,3,4]", args: [[1, 2, 3, 4]] },
      { label: "sample: [-1,1,0,-3,3]", args: [[-1, 1, 0, -3, 3]] },
    ],
    extra: [
      { label: "edge: two elements", args: [[2, 3]] },
      { label: "edge: single element", args: [[5]], note: "the product of nothing is 1" },
      { label: "twist: two zeros", args: [[0, 0, 4]] },
      { label: "twist: negatives", args: [[-2, 3, -4]] },
      { label: "carry: longer ledger", args: [[2, 4, 6, 8, 10]] },
    ],
  },
  {
    code: "T-34",
    languages: ["javascript", "python"],
    entry: "diagonalSum",
    signature: "diagonalSum(grid: number[][]): number",
    contract: "Both diagonals of an n x n grid, with the centre cell counted once when n is odd.",
    starter: "function diagonalSum(grid) {\n  // grid[i][i] one way, grid[i][n-1-i] the other.\n}\n",
    starterPy: "def diagonalSum(grid):\n    # grid[i][i] one way, grid[i][n-1-i] the other.\n    pass\n",
    ref: `function diagonalSum(grid) {
  const n = grid.length;
  let total = 0;
  for (let i = 0; i < n; i += 1) {
    total += grid[i][i];
    if (i !== n - 1 - i) total += grid[i][n - 1 - i];
  }
  return total;
}`,
    refPy:
      "def diagonalSum(grid):\n    n = len(grid)\n    total = 0\n    for i in range(n):\n        total += grid[i][i]\n        if i != n - 1 - i:\n            total += grid[i][n - 1 - i]\n    return total\n",
    visible: [
      { label: "sample: 3x3 of 1..9", args: [[[1, 2, 3], [4, 5, 6], [7, 8, 9]]] },
      { label: "sample: 2x2 of ones", args: [[[1, 1], [1, 1]]] },
    ],
    extra: [
      { label: "edge: 1x1", args: [[[1]]] },
      { label: "edge: 4x4, no centre cell", args: [[[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16]]] },
      { label: "twist: the centre is counted once", args: [[[0, 0, 0], [0, 9, 0], [0, 0, 0]]] },
      { label: "twist: negatives", args: [[[-1, 2], [3, -4]]] },
      { label: "carry: 5x5 grid", args: [[[1, 0, 0, 0, 1], [0, 2, 0, 2, 0], [0, 0, 3, 0, 0], [0, 2, 0, 2, 0], [1, 0, 0, 0, 1]]] },
    ],
  },
  {
    code: "T-35",
    languages: ["javascript", "python"],
    entry: "runOps",
    signature: "runOps(ops: [string, number?][]): (number | null)[]",
    contract:
      'Drive a FIFO queue built from two stacks. ops holds ["push",n], ["pop"], ["peek"], ["empty"]; return the result of every pop / peek / empty in order (null when the queue is empty, 1/0 or true/false for empty — see the note).',
    extraSnippet:
      'Answer convention: ["empty"] returns true/false; ["pop"] and ["peek"] return the value, or null when the queue is empty.\nBuild it from two stacks and nothing else.',
    starter: 'function runOps(ops) {\n  // One stack for arrivals, one for departures.\n}\n',
    starterPy: 'def runOps(ops):\n    # One stack for arrivals, one for departures.\n    pass\n',
    ref: `function runOps(ops) {
  const inbox = [];
  const outbox = [];
  const results = [];
  const pour = () => {
    if (outbox.length === 0) {
      while (inbox.length > 0) outbox.push(inbox.pop());
    }
  };
  for (const op of ops) {
    if (op[0] === "push") inbox.push(op[1]);
    else if (op[0] === "pop") {
      pour();
      results.push(outbox.length > 0 ? outbox.pop() : null);
    } else if (op[0] === "peek") {
      pour();
      results.push(outbox.length > 0 ? outbox[outbox.length - 1] : null);
    } else if (op[0] === "empty") {
      results.push(inbox.length === 0 && outbox.length === 0);
    }
  }
  return results;
}`,
    refPy:
      'def runOps(ops):\n    inbox, outbox, results = [], [], []\n\n    def pour():\n        if not outbox:\n            while inbox:\n                outbox.append(inbox.pop())\n\n    for op in ops:\n        name = op[0]\n        if name == "push":\n            inbox.append(op[1])\n        elif name == "pop":\n            pour()\n            results.append(outbox.pop() if outbox else None)\n        elif name == "peek":\n            pour()\n            results.append(outbox[-1] if outbox else None)\n        elif name == "empty":\n            results.append(not inbox and not outbox)\n    return results\n',
    visible: [
      {
        label: "sample: push 1,2,3 then pop peek",
        args: [[["push", 1], ["push", 2], ["push", 3], ["pop"], ["peek"], ["pop"], ["pop"], ["pop"], ["empty"]]],
        note: "oldest in, not newest",
      },
      { label: "edge: pop from an empty queue", args: [[["pop"], ["empty"]]] },
    ],
    extra: [
      { label: "edge: no ops at all", args: [[]] },
      { label: "twist: pour happens once, then pushes pile up", args: [[["push", 1], ["push", 2], ["pop"], ["push", 3], ["pop"], ["pop"]]] },
      { label: "twist: peek does not remove", args: [[["push", 7], ["peek"], ["peek"], ["pop"], ["empty"]]] },
      { label: "carry: interleaved traffic", args: [[["push", 5], ["push", 6], ["peek"], ["pop"], ["push", 7], ["push", 8], ["pop"], ["pop"], ["empty"]]] },
    ],
  },
  {
    code: "T-36",
    languages: ["javascript", "python"],
    entry: "kthLargest",
    signature: "kthLargest(nums: number[], k: number): number",
    contract: "The k-th largest value by rank, duplicates included.",
    starter: "function kthLargest(nums, k) {\n  // Sort a copy and index from the end.\n}\n",
    starterPy: "def kthLargest(nums, k):\n    # Sort a copy and index from the end.\n    pass\n",
    ref: `function kthLargest(nums, k) {
  return [...nums].sort((a, b) => b - a)[k - 1];
}`,
    refPy: "def kthLargest(nums, k):\n    return sorted(nums, reverse=True)[k - 1]\n",
    visible: [
      { label: "sample: [3,2,1,5,6,4] k = 2", args: [[3, 2, 1, 5, 6, 4], 2] },
      { label: "sample: [3,2,3,1,2,4,5,5,6] k = 4", args: [[3, 2, 3, 1, 2, 4, 5, 5, 6], 4] },
    ],
    extra: [
      { label: "edge: single element", args: [[7], 1] },
      { label: "twist: duplicates count twice", args: [[2, 2, 2], 2] },
      { label: "twist: k is the whole array", args: [[1, 2, 3], 3] },
      { label: "twist: negatives", args: [[-5, -1, -3], 2] },
      { label: "carry: long loot list", args: [[17, 3, 29, 3, 8, 29, 44, 1, 60], 5] },
    ],
  },
);
