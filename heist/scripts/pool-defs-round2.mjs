/*
 * Round 2 authoring definitions. See pool-defs-round1.mjs for the rules:
 * references and inputs live here, the generated `expected` strings do not.
 * NEVER import this file from the app.
 */

export const DEFS = [];

DEFS.push(
  {
    code: "T-13",
    languages: ["javascript", "python"],
    entry: "search",
    signature: "search(nums: number[], target: number): number",
    contract:
      "Port the broken binary search to your language with the bug fixed: it must find the last element too. Return the index, or -1.",
    extraSnippet:
      "In the editor: port this to JavaScript (or Python) with the loop condition fixed, and name the function search(nums, target).\nBe ready to tell the volunteer why `while (l < r)` lost the last element.",
    starter: "function search(nums, target) {\n  // Fix the loop bound: the last candidate has to be opened.\n}\n",
    starterPy: "def search(nums, target):\n    # Fix the loop bound: the last candidate has to be opened.\n    pass\n",
    ref: `function search(nums, target) {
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
      "def search(nums, target):\n    lo, hi = 0, len(nums) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if nums[mid] == target:\n            return mid\n        if nums[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1\n",
    visible: [
      { label: "must pass: [1,3,5,7,9] target 9", args: [[1, 3, 5, 7, 9], 9], note: "the case the original condition lost" },
      { label: "must pass: [1,3,5,7,9] target 1", args: [[1, 3, 5, 7, 9], 1] },
    ],
    extra: [
      { label: "must pass: [2,4,6] target 5", args: [[2, 4, 6], 5] },
      { label: "must pass: [7] target 7", args: [[7], 7] },
      { label: "twist: empty array", args: [[], 3] },
      { label: "twist: two elements, the second", args: [[1, 2], 2] },
      { label: "carry: longer array", args: [[-8, -3, 0, 4, 9, 12, 17, 22, 30], 22] },
    ],
  },
  {
    code: "T-14",
    languages: ["python"],
    entry: "add",
    signature: "add(x: int, lst: list | None = None) -> list",
    contract:
      "Each call must get its own fresh list — no shared default. Call add(1) then add(2) and the second call must not remember the first.",
    extraSnippet:
      "In the editor: keep the name `add` and accept an optional second argument.\nadd(1) -> [1]   add(2) -> [2]   add(9, [4]) -> [4, 9]",
    starterPy: "def add(x, lst=None):\n    # The default must not be built once at definition time.\n    pass\n",
    // The bug is Python-specific, but the expected values are computed from this
    // JavaScript equivalent so the pool can be validated without Pyodide.
    ref: `function add(x, lst) {
  if (lst === undefined) lst = [];
  lst.push(x);
  return lst;
}`,
    refPy: "def add(x, lst=None):\n    if lst is None:\n        lst = []\n    lst.append(x)\n    return lst\n",
    visible: [
      { label: "add(1)", args: [1] },
      { label: "add(2) — must not remember add(1)", args: [2], note: "the shared default is the whole bug" },
    ],
    extra: [
      { label: "add(3)", args: [3] },
      { label: "add(9, [4])", args: [9, [4]] },
      { label: "twist: caller's list really is reused", args: [1, [0, 0]] },
      { label: "carry: add(-2)", args: [-2] },
      { label: "carry: add(5, [])", args: [5, []] },
    ],
  },
  {
    code: "T-15",
    languages: ["sql"],
    entry: "sql",
    signature: "One SELECT statement against the table below",
    contract:
      "Return the three crews with the highest total points, highest first, one row per crew: team_id, total. The order is part of the answer — use ORDER BY.",
    starter: "SELECT\n  -- your query\nFROM scores\n",
    sqlCreate: "CREATE TABLE scores (team_id TEXT, round_no INTEGER, points INTEGER);",
    ordered: true,
    refSql:
      "SELECT team_id, SUM(points) AS total FROM scores GROUP BY team_id ORDER BY total DESC LIMIT 3",
    visible: [
      {
        label: "sample: the worksheet table",
        detail: "visible",
        ordered: true,
        rows: [
          ["TLH-03", 1, 60],
          ["TLH-03", 2, 80],
          ["TLH-01", 1, 50],
          ["TLH-01", 2, 70],
          ["TLH-05", 1, 100],
          ["TLH-05", 2, 5],
          ["TLH-07", 1, 40],
          ["TLH-07", 2, 75],
        ],
      },
    ],
    extra: [
      {
        label: "edge: a tie on total",
        // Tied crews may come back in any order, so this one is compared as a set.
        ordered: false,
        rows: [
          ["TLH-09", 1, 50],
          ["TLH-08", 1, 50],
          ["TLH-10", 1, 50],
          ["TLH-11", 1, 10],
        ],
        note: "tied crews may come in any order among themselves",
      },
      {
        label: "edge: fewer than three crews",
        ordered: true,
        rows: [
          ["TLH-02", 1, 30],
          ["TLH-02", 2, 30],
        ],
      },
      {
        label: "twist: zero-point rows still group",
        ordered: true,
        rows: [
          ["TLH-04", 1, 0],
          ["TLH-04", 2, 0],
          ["TLH-06", 1, 5],
          ["TLH-06", 2, 5],
        ],
      },
      {
        label: "carry: six crews, four rounds",
        ordered: true,
        rows: [
          ["TLH-12", 1, 20],
          ["TLH-12", 2, 25],
          ["TLH-13", 1, 40],
          ["TLH-13", 2, 4],
          ["TLH-14", 1, 33],
          ["TLH-14", 2, 33],
          ["TLH-15", 1, 1],
          ["TLH-16", 1, 60],
          ["TLH-16", 2, 2],
        ],
      },
    ],
  },
  {
    code: "T-16",
    languages: ["sql"],
    entry: "sql",
    signature: "One SELECT statement against the table below",
    contract:
      "Every email that appears more than once, with how many times: email, hits. Row order does not matter; the count does.",
    starter: "SELECT\n  -- your query\nFROM registrations\n",
    sqlCreate: "CREATE TABLE registrations (email TEXT, team_name TEXT);",
    refSql: "SELECT email, COUNT(*) AS hits FROM registrations GROUP BY email HAVING COUNT(*) > 1",
    visible: [
      {
        label: "sample: the worksheet table",
        detail: "visible",
        rows: [
          ["mole@campus.edu", "Alpha"],
          ["mole@campus.edu", "Bravo"],
          ["mole@campus.edu", "Delta"],
          ["ghost@campus.edu", "Charlie"],
          ["rat@campus.edu", "Echo"],
          ["rat@campus.edu", "Foxtrot"],
        ],
      },
    ],
    extra: [
      { label: "edge: nothing duplicated", rows: [["a@x.io", "A"], ["b@x.io", "B"]] },
      { label: "edge: one email, many times", rows: [["only@x.io", "A"], ["only@x.io", "B"], ["only@x.io", "C"], ["only@x.io", "D"]] },
      { label: "edge: empty table", rows: [] },
      {
        label: "twist: case is not normalised",
        rows: [["Mole@campus.edu", "A"], ["mole@campus.edu", "B"], ["Mole@campus.edu", "C"]],
        note: "SQLite compares text case-sensitively for = and GROUP BY",
      },
      {
        label: "carry: bigger registration list",
        rows: [
          ["lead@a.io", "One"],
          ["lead@a.io", "Two"],
          ["solo@b.io", "Three"],
          ["pair@c.io", "Four"],
          ["pair@c.io", "Five"],
          ["pair@c.io", "Six"],
          ["fresh@d.io", "Seven"],
        ],
      },
    ],
  },
  {
    code: "T-17",
    languages: ["javascript", "python"],
    entry: "validId",
    signature: "validId(text: string): boolean",
    contract:
      "True only for a whole-string crew id TLH-01 … TLH-99: capital TLH, a dash, exactly two digits, no TLH-00, nothing before or after. Use anchors.",
    starter: "function validId(text) {\n  // Anchor both ends, then pick the two digits carefully.\n}\n",
    starterPy: "def validId(text):\n    # Anchor both ends, then pick the two digits carefully.\n    pass\n",
    ref: `function validId(text) {
  return /^TLH-(0[1-9]|[1-9]\d)$/.test(String(text));
}`,
    refPy:
      "import re\n\nPATTERN = re.compile(r\"TLH-(0[1-9]|[1-9][0-9])$\")\n\n\ndef validId(text):\n    return bool(PATTERN.fullmatch(text))\n",
    visible: [
      { label: "must match: TLH-01", args: ["TLH-01"] },
      { label: "must NOT match: TLH-00", args: ["TLH-00"] },
    ],
    extra: [
      { label: "must match: TLH-99", args: ["TLH-99"] },
      { label: "must match: TLH-42", args: ["TLH-42"] },
      { label: "must NOT match: TLH-100", args: ["TLH-100"] },
      { label: "must NOT match: TLH-0", args: ["TLH-0"] },
      { label: "must NOT match: tlh-05", args: ["tlh-05"], note: "case matters" },
      { label: "must NOT match: TLH01", args: ["TLH01"], note: "the dash is required" },
      { label: "twist: unanchored regex fails here", args: ["TLH-01x"], note: "finding the id is not the same as matching it" },
      { label: "twist: text before the id", args: ["xTLH-01"] },
      { label: "twist: empty string", args: [""] },
    ],
  },
  {
    code: "T-21",
    languages: ["javascript", "python"],
    entry: "repairJson",
    signature: "repairJson(text: string): object",
    contract:
      "The payload arrives broken the way the worksheet shows: single quotes, capitalised True/False, a trailing comma. Return the parsed object with the values unchanged.",
    extraSnippet:
      "In the editor: write repairJson(text) so it returns the parsed object.\nBroken input is shown below; the desk runs your function against payloads like it.",
    starter: 'function repairJson(text) {\n  // Double quotes, lowercase booleans, no trailing comma.\n}\n',
    starterPy: "def repairJson(text):\n    # Double quotes, lowercase booleans, no trailing comma.\n    pass\n",
    ref: `function repairJson(text) {
  let fixed = String(text)
    .replace(/'/g, '"')
    .replace(/\\bTrue\\b/g, "true")
    .replace(/\\bFalse\\b/g, "false")
    .replace(/\\bNone\\b/g, "null")
    .replace(/,(\\s*[}\\]])/g, "$1");
  return JSON.parse(fixed);
}`,
    refPy:
      "import json\nimport re\n\n\ndef repairJson(text):\n    fixed = text.replace(\"'\", '\"')\n    fixed = re.sub(r'\\bTrue\\b', 'true', fixed)\n    fixed = re.sub(r'\\bFalse\\b', 'false', fixed)\n    fixed = re.sub(r'\\bNone\\b', 'null', fixed)\n    fixed = re.sub(r',(\\s*[}\\]])', r'\\1', fixed)\n    return json.loads(fixed)\n",
    visible: [
      {
        label: "sample: the worksheet payload",
        args: ["{\n  'team': \"TLH-07\",\n  \"wanted\": True,\n  \"points\": 40,\n}"],
      },
    ],
    extra: [
      { label: "edge: already valid JSON", args: ['{"team": "TLH-01", "wanted": false, "points": 10}'] },
      { label: "twist: nested trailing comma", args: ["{\n  'crew': ['a', 'b',],\n  'live': True,\n}"] },
      { label: "twist: None becomes null", args: ["{\n  'note': None,\n  'ok': False,\n}"] },
      { label: "carry: a fuller payload", args: ["{\n  'team': 'TLH-12',\n  'round': 3,\n  'stars': [1, 2, 3,],\n  'wanted': False,\n}"] },
    ],
  },
  {
    code: "T-23",
    languages: ["javascript", "python"],
    entry: "decode",
    signature: "decode(text: string): string",
    contract: "Return the exact text hidden in the Base64 input — case, spaces and accents included.",
    starter: "function decode(text) {\n  // Four Base64 characters carry three bytes.\n}\n",
    starterPy: "def decode(text):\n    # Four Base64 characters carry three bytes.\n    pass\n",
    ref: `function decode(text) {
  const raw = atob(String(text).trim());
  // atob hands back bytes; this reads them as UTF-8.
  const bytes = Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}`,
    refPy:
      "import base64\n\n\ndef decode(text):\n    return base64.b64decode(text.strip()).decode(\"utf-8\")\n",
    visible: [
      { label: "sample: the worksheet input", args: ["Q2xlYW4gZXhpdA=="], note: "two words, one space, 10 characters" },
    ],
    extra: [
      { label: "edge: one word", args: ["VmF1bHQ="] },
      { label: "edge: a number", args: ["MDEyMzQ1"] },
      { label: "twist: padding matters", args: ["V0xIXzAx"] },
      { label: "twist: mixed case answer", args: ["VGhlIFZhdWx0"] },
      { label: "carry: a full line", args: ["VGFrZSB0aGUgbW9uZXkgYW5kIHJ1bg=="] },
    ],
  },
  {
    code: "T-24",
    languages: ["javascript", "python"],
    entry: "fact",
    signature: "fact(n: number): number",
    contract: "n! with a real base case, so fact(0) is 1 and nothing recurses forever.",
    starter: "function fact(n) {\n  // A recursion needs a case that returns without recursing.\n}\n",
    starterPy: "def fact(n):\n    # A recursion needs a case that returns without recursing.\n    pass\n",
    ref: `function fact(n) {
  return n <= 1 ? 1 : n * fact(n - 1);
}`,
    refPy: "def fact(n):\n    return 1 if n <= 1 else n * fact(n - 1)\n",
    visible: [
      { label: "must pass: fact(0)", args: [0], note: "the base case" },
      { label: "must pass: fact(5)", args: [5] },
    ],
    extra: [
      { label: "must pass: fact(1)", args: [1] },
      { label: "must pass: fact(10)", args: [10] },
      { label: "twist: fact(15) is big and still exact", args: [15] },
      { label: "carry: fact(7)", args: [7] },
      { label: "carry: fact(12)", args: [12] },
    ],
  },
);
