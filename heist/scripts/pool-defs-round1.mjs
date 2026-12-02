/*
 * Authoring definitions for the graded targets: entry point, signature, starter
 * code, a known-good reference solution, and the case INPUTS.
 *
 * `scripts/author-case-pools.mjs` runs every reference against every case and
 * writes the normalised `expected` strings into `lib/case-pools.ts`. That is how
 * the pool stays honest: nobody hand-computes 200 answers, and
 * `scripts/validate-case-pool.mjs` fails the build if a reference stops passing.
 *
 * NEVER import this file from the app — it contains the answers.
 *
 * Case inputs are hand-picked, in the spirit of the sheet: two worksheet samples
 * as `visible`, then real edge cases as `extra` (empty input, all negatives,
 * the off-by-one boundary, one "twist" that is easy to get wrong).
 */

/** @typedef {{label: string, args: any[], note?: string}} CaseInput */

export const DEFS = [];

/* ------------------------------------------------------------------ */
/* Round 1 — Quick Breaches (10 pts)                                    */
/* ------------------------------------------------------------------ */

DEFS.push(
  {
    code: "T-01",
    languages: ["javascript", "python"],
    entry: "twoSum",
    signature: "twoSum(nums: number[], target: number): number[]",
    contract:
      "Return the two indices as [smaller, larger]. Never use the same element twice; every input has exactly one answer.",
    starter:
      "function twoSum(nums, target) {\n  // Your code here. Return [smallerIndex, largerIndex].\n}\n",
    starterPy: "def twoSum(nums, target):\n    # Your code here. Return [smaller_index, larger_index].\n    pass\n",
    ref: `function twoSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i += 1) {
    const need = target - nums[i];
    if (seen.has(need)) return [seen.get(need), i].sort((a, b) => a - b);
    seen.set(nums[i], i);
  }
  return [];
}`,
    refPy: "def twoSum(nums, target):\n    seen = {}\n    for i, n in enumerate(nums):\n        need = target - n\n        if need in seen:\n            return sorted([seen[need], i])\n        seen[n] = i\n    return []\n",
    visible: [
      { label: "sample: [2,7,11,15] target 9", args: [[2, 7, 11, 15], 9] },
      { label: "sample: [3,2,4] target 6", args: [[3, 2, 4], 6] },
    ],
    extra: [
      { label: "edge: answer at the ends", args: [[1, 5, 8, 3, 12], 13] },
      { label: "edge: all negative", args: [[-1, -2, -3, -4, -5], -8] },
      { label: "edge: duplicates", args: [[3, 3], 6], note: "two equal values, two different indices" },
      { label: "edge: zero values", args: [[0, 4, 3, 0], 0] },
      { label: "twist: the pair is not adjacent", args: [[7, 15, 2, 4], 9] },
      { label: "edge: shortest possible", args: [[-3, 4, 3, 90], 0] },
      { label: "carry: mid list", args: [[16, 5, 22, 11, 10, 33], 15] },
    ],
  },
  {
    code: "T-02",
    languages: ["javascript", "python"],
    entry: "isPalindrome",
    signature: "isPalindrome(s: string): boolean",
    contract:
      "Ignore case and every character that is not a letter or a digit, then check the rest reads the same both ways.",
    starter:
      "function isPalindrome(s) {\n  // Clean the string first, then compare from both ends.\n}\n",
    starterPy: "def isPalindrome(s):\n    # Clean the string first, then compare from both ends.\n    pass\n",
    ref: `function isPalindrome(s) {
  const clean = String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
  let l = 0;
  let r = clean.length - 1;
  while (l < r) {
    if (clean[l] !== clean[r]) return false;
    l += 1;
    r -= 1;
  }
  return true;
}`,
    refPy:
      "def isPalindrome(s):\n    clean = ''.join(c for c in s.lower() if c.isalnum())\n    return clean == clean[::-1]\n",
    visible: [
      { label: 'sample: "A man, a plan, a canal: Panama"', args: ["A man, a plan, a canal: Panama"] },
      { label: 'sample: "race a heist"', args: ["race a heist"] },
    ],
    extra: [
      { label: "edge: empty string", args: [""] },
      { label: "edge: only punctuation", args: [".,;:"], note: "nothing left to compare, so it reads the same both ways" },
      { label: "edge: one character", args: ["7"] },
      { label: "twist: digits count, spaces do not", args: ["123 21"] },
      { label: "twist: mixed case mirror", args: ["No 'x' in Nixon"] },
      { label: "carry: longer passcode", args: ["TLH-01 10-HTL"] },
    ],
  },
  {
    code: "T-03",
    languages: ["javascript", "python"],
    entry: "missingNumber",
    signature: "missingNumber(nums: number[]): number",
    contract: "nums holds n distinct values taken from 0..n, so exactly one number of that range is absent.",
    starter: "function missingNumber(nums) {\n  // What would the complete set sum to?\n}\n",
    starterPy: "def missingNumber(nums):\n    # What would the complete set sum to?\n    pass\n",
    ref: `function missingNumber(nums) {
  const n = nums.length;
  let total = (n * (n + 1)) / 2;
  for (const value of nums) total -= value;
  return total;
}`,
    refPy: "def missingNumber(nums):\n    n = len(nums)\n    return n * (n + 1) // 2 - sum(nums)\n",
    visible: [
      { label: "sample: [3,0,1]", args: [[3, 0, 1]] },
      { label: "sample: [0,1]", args: [[0, 1]] },
    ],
    extra: [
      { label: "edge: missing zero", args: [[1, 2, 3, 4]] },
      { label: "edge: missing the top", args: [[0, 1, 2, 3]] },
      { label: "edge: single element, zero present", args: [[0]] },
      { label: "edge: single element, zero missing", args: [[1]] },
      { label: "carry: bigger range", args: [[9, 6, 4, 2, 3, 5, 7, 0, 1]] },
      { label: "carry: shuffled mid", args: [[5, 2, 0, 3, 1]] },
    ],
  },
  {
    code: "T-04",
    languages: ["javascript", "python"],
    entry: "moveZeroes",
    signature: "moveZeroes(nums: number[]): number[]",
    contract:
      "Return the array with every 0 at the end and the non-zero values in their original relative order. Return the new array — the desk grades what you return.",
    starter: "function moveZeroes(nums) {\n  // Two pointers: the next slot that wants a real value.\n}\n",
    starterPy: "def moveZeroes(nums):\n    # Two pointers: the next slot that wants a real value.\n    pass\n",
    ref: `function moveZeroes(nums) {
  const out = nums.filter((n) => n !== 0);
  while (out.length < nums.length) out.push(0);
  return out;
}`,
    refPy: "def moveZeroes(nums):\n    out = [n for n in nums if n != 0]\n    return out + [0] * (len(nums) - len(out))\n",
    visible: [
      { label: "sample: [0,1,0,3,12]", args: [[0, 1, 0, 3, 12]] },
      { label: "sample: [0]", args: [[0]] },
    ],
    extra: [
      { label: "edge: no zeroes", args: [[1, 2, 3]] },
      { label: "edge: all zeroes", args: [[0, 0, 0]] },
      { label: "edge: empty array", args: [[]] },
      { label: "twist: order of the rest matters", args: [[0, 2, 0, 1, 0, 5]], note: "2, 1, 5 keep their order" },
      { label: "twist: negative zeroes are not zeroes", args: [[-1, 0, -2, 0, 3]] },
      { label: "carry: longer ledger", args: [[7, 0, 0, 8, 0, 9, 1, 0]] },
    ],
  },
  {
    code: "T-05",
    languages: ["javascript", "python"],
    entry: "firstUniqueIndex",
    signature: "firstUniqueIndex(s: string): number",
    contract: "Index of the first character that appears exactly once, or -1 when every character repeats.",
    starter: "function firstUniqueIndex(s) {\n  // Pass one counts, pass two scans from the left.\n}\n",
    starterPy: "def firstUniqueIndex(s):\n    # Pass one counts, pass two scans from the left.\n    pass\n",
    ref: `function firstUniqueIndex(s) {
  const counts = new Map();
  for (const ch of s) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  for (let i = 0; i < s.length; i += 1) {
    if (counts.get(s[i]) === 1) return i;
  }
  return -1;
}`,
    refPy:
      "def firstUniqueIndex(s):\n    counts = {}\n    for ch in s:\n        counts[ch] = counts.get(ch, 0) + 1\n    for i, ch in enumerate(s):\n        if counts[ch] == 1:\n            return i\n    return -1\n",
    visible: [
      { label: 'sample: "loveheist"', args: ["loveheist"] },
      { label: 'sample: "aabb"', args: ["aabb"] },
    ],
    extra: [
      { label: "edge: empty string", args: [""] },
      { label: "edge: single character", args: ["z"] },
      { label: "twist: the unique one is last", args: ["aabbc"] },
      { label: "twist: case makes them different letters", args: ["AaBbC"], note: "'A' and 'a' are different characters" },
      { label: "carry: dispatch text", args: ["meet at the vault door"] },
      { label: "carry: repeats everywhere", args: ["xxxyyy"] },
    ],
  },
  {
    code: "T-06",
    languages: ["javascript", "python"],
    entry: "isAnagram",
    signature: "isAnagram(s: string, t: string): boolean",
    contract: "True when t uses exactly the same letters the same number of times as s. Case matters; spaces are characters too.",
    starter: "function isAnagram(s, t) {\n  // Count one, spend with the other.\n}\n",
    starterPy: "def isAnagram(s, t):\n    # Count one, spend with the other.\n    pass\n",
    ref: `function isAnagram(s, t) {
  if (s.length !== t.length) return false;
  const counts = new Map();
  for (const ch of s) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  for (const ch of t) {
    const left = counts.get(ch) ?? 0;
    if (left === 0) return false;
    counts.set(ch, left - 1);
  }
  return true;
}`,
    refPy:
      "def isAnagram(s, t):\n    if len(s) != len(t):\n        return False\n    counts = {}\n    for ch in s:\n        counts[ch] = counts.get(ch, 0) + 1\n    for ch in t:\n        left = counts.get(ch, 0)\n        if left == 0:\n            return False\n        counts[ch] = left - 1\n    return True\n",
    visible: [
      { label: 'sample: "listen", "silent"', args: ["listen", "silent"] },
      { label: 'sample: "hello", "world"', args: ["hello", "world"] },
    ],
    extra: [
      { label: "edge: both empty", args: ["", ""] },
      { label: "edge: same letters, different length", args: ["aab", "ab"] },
      { label: "twist: case matters", args: ["Listen", "silent"] },
      { label: "twist: counts, not just presence", args: ["aab", "abb"] },
      { label: "carry: crew aliases", args: ["Mole Trap", "Palm Ooter"] },
      { label: "carry: digits too", args: ["tlh-01", "01-lht"] },
    ],
  },
  {
    code: "T-07",
    languages: ["javascript", "python"],
    entry: "binarySearch",
    signature: "binarySearch(nums: number[], target: number): number",
    contract: "Index of target in a sorted array, or -1. O(log n) — and the whole task is the loop bounds.",
    starter: "function binarySearch(nums, target) {\n  // Halve the window. Mind the bounds.\n}\n",
    starterPy: "def binarySearch(nums, target):\n    # Halve the window. Mind the bounds.\n    pass\n",
    ref: `function binarySearch(nums, target) {
  let l = 0;
  let r = nums.length - 1;
  while (l <= r) {
    const m = Math.floor((l + r) / 2);
    if (nums[m] === target) return m;
    if (nums[m] < target) l = m + 1;
    else r = m - 1;
  }
  return -1;
}`,
    refPy:
      "def binarySearch(nums, target):\n    lo, hi = 0, len(nums) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if nums[mid] == target:\n            return mid\n        if nums[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1\n",
    visible: [
      { label: "sample: [-1,0,3,5,9,12] target 9", args: [[-1, 0, 3, 5, 9, 12], 9] },
      { label: "sample: same array, target 2", args: [[-1, 0, 3, 5, 9, 12], 2] },
    ],
    extra: [
      { label: "edge: target is the last element", args: [[1, 3, 5, 7, 9], 9], note: "the bound that trips people up" },
      { label: "edge: target is the first element", args: [[1, 3, 5, 7, 9], 1] },
      { label: "edge: single element, hit", args: [[7], 7] },
      { label: "edge: single element, miss", args: [[7], 3] },
      { label: "edge: empty array", args: [[], 5] },
      { label: "twist: just past the top", args: [[2, 4, 6, 8], 7] },
      { label: "carry: longer lock", args: [[-40, -12, -3, 0, 4, 17, 25, 61, 88, 91], 61] },
    ],
  },
  {
    code: "T-08",
    languages: ["javascript", "python"],
    entry: "singleNumber",
    signature: "singleNumber(nums: number[]): number",
    contract: "Every value appears twice except one, which appears once. Return it using O(1) extra space.",
    starter: "function singleNumber(nums) {\n  // One operator folds the whole array.\n}\n",
    starterPy: "def singleNumber(nums):\n    # One operator folds the whole array.\n    pass\n",
    ref: `function singleNumber(nums) {
  let acc = 0;
  for (const value of nums) acc ^= value;
  return acc;
}`,
    refPy: "def singleNumber(nums):\n    acc = 0\n    for value in nums:\n        acc ^= value\n    return acc\n",
    visible: [
      { label: "sample: [4,1,2,1,2]", args: [[4, 1, 2, 1, 2]] },
      { label: "sample: [1]", args: [[1]] },
    ],
    extra: [
      { label: "sample: [2,2,1]", args: [[2, 2, 1]] },
      { label: "twist: the lone one is first", args: [[9, 5, 5, 3, 3]] },
      { label: "twist: negatives pair too", args: [[-2, -2, -7]] },
      { label: "twist: zero is a real value", args: [[0, 6, 6]] },
      { label: "carry: long roster", args: [[13, 7, 3, 7, 13, 21, 4, 4, 21]] },
      { label: "carry: pairs shuffled hard", args: [[8, 1, 8, 2, 3, 1, 2]] },
    ],
  },
  {
    code: "T-09",
    languages: ["javascript", "python"],
    entry: "countLetters",
    signature: "countLetters(s: string): number[]",
    contract: 'Return [vowels, consonants] after lowercasing. Digits, spaces and punctuation count as neither.',
    starter: 'function countLetters(s) {\n  // Return [vowels, consonants].\n}\n',
    starterPy: "def countLetters(s):\n    # Return (vowels, consonants) as a two-item list.\n    pass\n",
    ref: `function countLetters(s) {
  let vowels = 0;
  let consonants = 0;
  for (const raw of String(s)) {
    const ch = raw.toLowerCase();
    if ("aeiou".includes(ch)) vowels += 1;
    else if (ch >= "a" && ch <= "z") consonants += 1;
  }
  return [vowels, consonants];
}`,
    refPy:
      'def countLetters(s):\n    vowels = consonants = 0\n    for ch in s.lower():\n        if ch in "aeiou":\n            vowels += 1\n        elif "a" <= ch <= "z":\n            consonants += 1\n    return [vowels, consonants]\n',
    visible: [
      { label: 'sample: "Heist 2026"', args: ["Heist 2026"], note: "vowels e, i — consonants h, s, t" },
      { label: 'sample: "Vault 42"', args: ["Vault 42"] },
    ],
    extra: [
      { label: "edge: no letters at all", args: ["12345"] },
      { label: "edge: empty string", args: [""] },
      { label: "twist: uppercase vowels count once", args: ["AEIOU"] },
      { label: "twist: y is a consonant", args: ["yacht"] },
      { label: "carry: dispatch line", args: ["The vault opens at midnight"] },
      { label: "carry: mixed noise", args: ["TLH-07: breach!"] },
    ],
  },
  {
    code: "T-10",
    languages: ["javascript", "python"],
    entry: "reverseWords",
    signature: "reverseWords(s: string): string",
    contract: "Reverse the word order and collapse every run of spaces to one, with no leading or trailing space.",
    starter: 'function reverseWords(s) {\n  // Split on whitespace, drop the empty pieces, reverse, join with " ".\n}\n',
    starterPy: 'def reverseWords(s):\n    # Split on whitespace, drop the empty pieces, reverse, join with " ".\n    pass\n',
    ref: `function reverseWords(s) {
  return String(s).trim().split(/\\s+/).filter(Boolean).reverse().join(" ");
}`,
    refPy: 'def reverseWords(s):\n    return " ".join(reversed(s.split()))\n',
    visible: [
      { label: 'sample: "  the   vault "', args: ["  the   vault "] },
      { label: 'sample: "take the money"', args: ["take the money"] },
    ],
    extra: [
      { label: "edge: empty string", args: [""] },
      { label: "edge: only spaces", args: ["     "] },
      { label: "edge: one word, no padding", args: ["run"] },
      { label: "twist: tabs and newlines are whitespace", args: ["a\tb\nc"] },
      { label: "twist: single word wrapped in spaces", args: ["   hi  "] },
      { label: "carry: full sentence", args: ["  Leave no   trail at all  "] },
    ],
  },
  {
    code: "T-11",
    languages: ["javascript", "python"],
    entry: "protocol",
    signature: "protocol(n: number): string[]",
    contract:
      'One entry per number from 1 to n, as text: "Cash" for multiples of 3, "Chaos" for 5, "Code" for both, otherwise the number itself written out as a string.',
    starter: 'function protocol(n) {\n  // Test divisible-by-both first.\n}\n',
    starterPy: 'def protocol(n):\n    # Test divisible-by-both first.\n    pass\n',
    ref: `function protocol(n) {
  const out = [];
  for (let i = 1; i <= n; i += 1) {
    if (i % 15 === 0) out.push("Code");
    else if (i % 3 === 0) out.push("Cash");
    else if (i % 5 === 0) out.push("Chaos");
    else out.push(String(i));
  }
  return out;
}`,
    refPy:
      'def protocol(n):\n    out = []\n    for i in range(1, n + 1):\n        if i % 15 == 0:\n            out.append("Code")\n        elif i % 3 == 0:\n            out.append("Cash")\n        elif i % 5 == 0:\n            out.append("Chaos")\n        else:\n            out.append(str(i))\n    return out\n',
    visible: [
      { label: "sample: n = 5", args: [5] },
      { label: "sample: n = 16", args: [16] },
    ],
    extra: [
      { label: "edge: n = 0 gives nothing", args: [0] },
      { label: "edge: n = 1", args: [1] },
      { label: "twist: the first Code is at 15", args: [15] },
      { label: "twist: 30 is Code, not Cash", args: [30] },
      { label: "carry: short dispatch", args: [8] },
    ],
  },
  {
    code: "T-12",
    languages: ["javascript", "python"],
    entry: "maxSubArray",
    signature: "maxSubArray(nums: number[]): number",
    contract: "Largest sum of any contiguous run of elements. All negatives is a legal input — then the answer is the least bad single value.",
    starter: "function maxSubArray(nums) {\n  // Extend the streak or start here; keep the best ever.\n}\n",
    starterPy: "def maxSubArray(nums):\n    # Extend the streak or start here; keep the best ever.\n    pass\n",
    ref: `function maxSubArray(nums) {
  let best = nums[0];
  let current = nums[0];
  for (let i = 1; i < nums.length; i += 1) {
    current = Math.max(nums[i], current + nums[i]);
    best = Math.max(best, current);
  }
  return best;
}`,
    refPy:
      "def maxSubArray(nums):\n    best = current = nums[0]\n    for value in nums[1:]:\n        current = max(value, current + value)\n        best = max(best, current)\n    return best\n",
    visible: [
      { label: "sample: [-2,1,-3,4,-1,2,1,-5,4]", args: [[-2, 1, -3, 4, -1, 2, 1, -5, 4]] },
      { label: "sample: [1]", args: [[1]] },
    ],
    extra: [
      { label: "edge: all negative", args: [[-5, -2, -9]] },
      { label: "edge: one negative", args: [[-3]] },
      { label: "twist: whole array is the answer", args: [[1, 2, 3, 4]] },
      { label: "twist: zero in the middle", args: [[-2, 0, -1]] },
      { label: "twist: the best run is at the end", args: [[-10, 5, -2, 8]] },
      { label: "carry: long ledger", args: [[8, -19, 5, -4, 20, -4, -2, -5, 9, -2]] },
    ],
  },
);
