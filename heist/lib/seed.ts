import "server-only";

import { hashPassword, verifyPassword } from "./auth";
import {
  adminsCol,
  tasksCol,
  teamTasksCol,
  missionsCol,
  stateCol as stateColRef,
} from "./collections";
import { GRADING } from "./case-pools";
import { DEFAULT_STATE, ensureAdmin, getEventState, updateEventState } from "./game";
import type { Task, TaskType } from "./types";

/*
 * The published target pool for Cash, Chaos & Code.
 *
 * Technical targets come from the event task-pool sheet (`cash-chaos-code-task-pool.pdf`):
 * three tiers of twelve, T-01 -> T-36, at 10 / 15 / 25 points, solved in the browser
 * in JavaScript, Python or SQL (a browser cannot run C++ or Java without shipping a
 * compiler, so those were dropped when the editor landed). Physical targets are the six
 * station games.
 *
 * Points follow the sheet exactly. Cash is deliberately NOT the sheet's numbers:
 * cash is the tool currency (clues, bribes, the endgame fund) and keeps the
 * magnitudes the rest of the economy is priced in — see DEFAULT_STATE.
 *
 * Grading data for the coding tiers lives in `lib/case-pools.ts` and is merged
 * in by `toTask()` using the "T-01" code at the front of the title: entry point,
 * signature, starter code and the case pool the browser runs. A technical target
 * with no entry there is signed off at the desk, exactly as before, so adding
 * cases is incremental and never blocks an event.
 *
 * `shared` on a technical target means "every crew runs this tier", which is how
 * the sheet reads. Twelve targets cannot be dealt one-per-crew to twenty crews,
 * so shared tiers are dealt round-robin instead of the one-crew-each rule.
 *
 * Four sheet items were dropped rather than loaded: T-18 (git command recall),
 * T-19 (Big-O), T-20 (HTTP status matching) and T-22 (CSS centring). None of
 * them can be signed off by running the crew's answer against test cases, and
 * every technical target on this board is verified by a desk running the answer.
 * `snippet` carries the code or the test data a crew is asked to work on.
 */

/** Grading data for a published target, looked up by its "T-01" style code. */
function gradingOf(title: string) {
  const match = /^\s*(T-\d{2})\b/.exec(title);
  return match ? GRADING[match[1]] ?? null : null;
}

/** Round shape of the published format: 20 → 10 → 5 across three rounds. */
export const PUBLISHED_FORMAT = {
  totalRounds: 3,
  maxTeams: 20,
  physicalPerRound: 2,
  // Five distinct technical targets per crew, dealt by lib/dealing.ts.
  technicalPerRound: 5,
} as const;

/** Points, cash and clue price per tier, straight from the task-pool sheet. */
const TIER = {
  1: { points: 10, money: 600, clue: 250 },
  2: { points: 15, money: 900, clue: 350 },
  3: { points: 25, money: 1_500, clue: 500 },
} as const;

/** The final vault is worth more than any single round target. */
const ENDGAME_POINTS = 50;
const ENDGAME_MONEY = 8_000;
const ENDGAME_CLUE = 1_500;

type SeedTask = [
  title: string,
  description: string,
  type: TaskType,
  round: number,
  points: number,
  money: number,
  hint: string,
  hintCost: number,
  /** Technical tiers shared by every crew instead of dealt one crew each. */
  shared?: boolean,
  /** Code or test data the crew works on, shown as a monospace block. */
  snippet?: string,
  /** Where in the city a station job is run. Shown on the mission card. */
  station?: string,
];

const PHYSICAL: SeedTask[] = [
  /*
   * Six station jobs. Each one is a real game a volunteer runs with a prop, so
   * the rule text stays plain and checkable - the packaging on top is for the
   * crew reading the log in a corridor with forty other crews in the building.
   */
  // Round 1
  [
    "The Warm-Up · Head-On Push-Ups",
    "Every job starts the same way: face to face with a referee who has no idea who you are. Line up with the desk referee. On the whistle, drop and press — every rep a clean ninety degrees at the elbow, head up, the crew counting out loud as one voice. One broken rep and the count starts again from zero. Target: ten perfect reps, one member finishing the set.",
    "physical",
    1,
    TIER[1].points,
    TIER[1].money,
    "Breathe out on the way up and keep the count in one voice — the desk stops the set the moment the voices split.",
    TIER[1].clue,
    false,
    undefined,
    "The Gym",
  ],
  [
    "The Safehouse Deck · Memory",
    "The plan is on this table and only one of you memorised it. Twelve face-down cards — six heist pairs — are spread out. Crew members flip two cards each in turn, then hand over. Find all six pairs and call each pair by name to the desk. Five minutes on the clock, no notes, no phones.",
    "physical",
    1,
    TIER[1].points,
    TIER[1].money,
    "Say every card out loud as it flips. A crew that narrates remembers further than any one player staring at the table.",
    TIER[1].clue,
    false,
    undefined,
    "The Safehouse",
  ],
  // Round 2
  [
    "Blind Drop · Blindfold Drawing",
    "The drop goes down blind and the crew is the only map. One crew member wears the blindfold and holds the marker. The rest see the target picture but may not name it — shapes, directions and distances only. Ninety seconds to draw, then the desk holds your drawing against the original.",
    "physical",
    2,
    TIER[2].points,
    TIER[2].money,
    "Give directions in inches and clock positions, never the object's name. Describe the outline first, details last.",
    TIER[2].clue,
    false,
    undefined,
    "The Billiard Hall",
  ],
  [
    "Silent Partner · Emoji Charades",
    "Nobody says a word on this one — the walls have ears and the desk has a stopwatch. The actor draws three emoji cards and acts them out one at a time: no speech, no lip-reading, no writing or drawing. The crew calls out each emoji, then the phrase all three form together. Two minutes for the set.",
    "physical",
    2,
    TIER[2].points,
    TIER[2].money,
    "Act the emoji literally first, then the sound its name makes. Most misses here are homophones, not bad acting.",
    TIER[2].clue,
    false,
    undefined,
    "The Neon Club",
  ],
  // Round 3
  [
    "Round the Block · Prize Relay",
    "The bag sits in the middle of the circle and half the building wants it. The crew sits tight, prize cup centre. One runner carries the hanky around the outside while the circle passes it hand to hand behind their backs; the catch is made on the drop, not on the stand-up. Three clean rounds — both feet outside the circle, no shoving, no cutting through the middle.",
    "physical",
    3,
    TIER[3].points,
    TIER[3].money,
    "The sprint begins the instant the hanky touches the ground. Leave one crew member dedicated to spotting the drop.",
    TIER[3].clue,
    false,
    undefined,
    "Market Street",
  ],
  [
    "Clean Getaway · Baton Relay",
    "Four legs, one cone, and a route the police are already driving. Four runners, baton in hand: round the cone and bring it home inside the take-over zone, hand-off made on the move. Drop the baton and whoever dropped it runs the leg again. The whole crew is home inside two minutes.",
    "physical",
    3,
    TIER[3].points,
    TIER[3].money,
    "Put your quickest turn on leg two and start the hand-off early — a baton passed at full speed is worth a second a leg.",
    TIER[3].clue,
    false,
    undefined,
    "The Customs Garage",
  ],
];

const TECHNICAL: SeedTask[] = [
  /* ---------------------------------------------------------------- */
  /* Round 1 — Quick Breaches (12 tasks, 10 points each, 5-8 minutes)  */
  /* ---------------------------------------------------------------- */
  [
    "T-01 Vault Pair Key · Array / Hash · 8 min",
    "Return the indices of the two numbers in nums that add up to target. Every input has exactly one answer and you may not use the same element twice. Sample: nums = [2,7,11,15], target = 9 -> [0,1].",
    "technical",
    1,
    TIER[1].points,
    TIER[1].money,
    "A double loop is O(n^2) and you do not have time for it. Walk the array once and remember what you have already seen, keyed by what it would need as a partner.",
    TIER[1].clue,
    true,
  ],
  [
    "T-02 Mirror Passcode · Strings · 5 min",
    "Check whether a string is a palindrome when case is ignored and every character that is not a letter or digit is thrown away. Sample: \"A man, a plan, a canal: Panama\" -> true.",
    "technical",
    1,
    TIER[1].points,
    TIER[1].money,
    "Clean the string first, then compare from both ends inward — or compare the string against its own reverse once it is lowercase.",
    TIER[1].clue,
    true,
  ],
  [
    "T-03 Missing Badge ID · Math / XOR · 5 min",
    "Given n distinct numbers drawn from the range [0, n], exactly one number is missing. Find it. Sample: [3,0,1] -> 2.",
    "technical",
    1,
    TIER[1].points,
    TIER[1].money,
    "You know what the complete set would sum to: n * (n + 1) / 2. Subtract what you were actually handed.",
    TIER[1].clue,
    true,
  ],
  [
    "T-04 Zero-Out Decoys · Two Pointers · 7 min",
    "Move every 0 to the end of the array without changing the relative order of the non-zero values. Do it in place, no second array. Sample: [0,1,0,3,12] -> [1,3,12,0,0].",
    "technical",
    1,
    TIER[1].points,
    TIER[1].money,
    "Keep one pointer at the next slot that wants a real value, and sweep the other pointer across the array copying non-zeros into it.",
    TIER[1].clue,
    true,
  ],
  [
    "T-05 First Clean Mole · Frequency Map · 7 min",
    "Return the index of the first character that appears exactly once in the string, or -1 if there is none. Sample: \"loveheist\" -> 0.",
    "technical",
    1,
    TIER[1].points,
    TIER[1].money,
    "Two passes: count everything first, then scan from the left again and stop at the first character whose count is one.",
    TIER[1].clue,
    true,
  ],
  [
    "T-06 Scrambled Alias · Strings / Sort · 5 min",
    "Return true if string t is an anagram of string s — same letters, same counts, any order. Sample: \"listen\", \"silent\" -> true.",
    "technical",
    1,
    TIER[1].points,
    TIER[1].money,
    "Sort both and compare, or count the letters of one and spend the counts with the other.",
    TIER[1].clue,
    true,
  ],
  [
    "T-07 Binary Lockpick · Binary Search · 7 min",
    "Find the index of target in a sorted array in O(log n), or -1 when it is not there. Sample: [-1,0,3,5,9,12], target = 9 -> 4.",
    "technical",
    1,
    TIER[1].points,
    TIER[1].money,
    "Halve the window each step and keep the bounds honest. Getting the loop condition and the mid off by one is the whole task.",
    TIER[1].clue,
    true,
  ],
  [
    "T-08 Lone Agent · Bitwise XOR · 5 min",
    "Every element appears exactly twice except for one element, which appears once. Find that element using O(1) extra space. Sample: [4,1,2,1,2] -> 4.",
    "technical",
    1,
    TIER[1].points,
    TIER[1].money,
    "Pairs cancel themselves out under XOR, and zero is the identity. Fold the whole array with one operator.",
    TIER[1].clue,
    true,
  ],
  [
    "T-09 Laser Grid Count · Strings · 5 min",
    "Count the vowels and the consonants in a string, ignoring spaces and digits. Report the pair (vowels, consonants). Sample: \"Heist 2026\" -> (2, 3).",
    "technical",
    1,
    TIER[1].points,
    TIER[1].money,
    "Lowercase the character first, then test membership in \"aeiou\". Anything that is not a letter at all is skipped, not counted as a consonant.",
    TIER[1].clue,
    true,
    "count(\"Heist 2026\")   -> (2, 3)      H e i s t  -> vowels: e, i   consonants: h, s, t\ncount(\"Vault 42\")     -> (1, 3)\ncount(\"12345\")        -> (0, 0)\n\nReturn the pair (vowels, consonants). Digits and spaces count as neither.",
  ],
  [
    "T-10 Flip the Dispatch · Strings · 6 min",
    "Reverse the order of the words in a sentence and collapse every run of extra spaces down to a single space, with no leading or trailing space. Sample: \"  the   vault \" -> \"vault the\".",
    "technical",
    1,
    TIER[1].points,
    TIER[1].money,
    "Split on whitespace while discarding empty pieces, reverse the list of words, then join with one space.",
    TIER[1].clue,
    true,
  ],
  [
    "T-11 Heist Fizz Protocol · Loops / Modulo · 5 min",
    "For every number from 1 to n print Cash if it divides by 3, Chaos if it divides by 5, Code if it divides by both, and the number itself otherwise. Sample n = 5 -> 1, 2, Cash, 4, Chaos.",
    "technical",
    1,
    TIER[1].points,
    TIER[1].money,
    "Test the divisible-by-both case first. Check it last and the number prints a word that is only half right.",
    TIER[1].clue,
    true,
    "protocol(5)  ->  1  2  Cash  4  Chaos\nprotocol(15) ->  1 2 Cash 4 Chaos 6 7 8 Cash 11 12 Chaos 13 14 Code\n\nOne line per number, in order, space separated.",
  ],
  [
    "T-12 Peak Loot Streak · Array / Greedy · 8 min",
    "Return the largest sum of any contiguous subarray. All negatives is a legal input. Sample: [-2,1,-3,4,-1,2,1,-5,4] -> 6.",
    "technical",
    1,
    TIER[1].points,
    TIER[1].money,
    "At each position decide once: extend the streak you are carrying, or abandon it and start here. Keep the best total ever seen.",
    TIER[1].clue,
    true,
  ],

  /* ---------------------------------------------------------------- */
  /* Round 2 - Vault Debugging (8 x 15 points, 5-7 min)                 */
  /* Signed off by running the crew's answer against the cases below.   */
  /* ---------------------------------------------------------------- */
  [
    "T-13 Off-by-One Alarm · Debugging · 5 min",
    "This binary search returns -1 when the target happens to be the last element of the array. Fix it, and be ready to say why the old condition failed. The desk runs your fixed function against the four cases below.",
    "technical",
    2,
    TIER[2].points,
    TIER[2].money,
    "Ask what happens when l and r land on the same index. That single remaining candidate is the one the loop never opens.",
    TIER[2].clue,
    true,
    "int search(int a[], int n, int t) {\n  int l = 0, r = n - 1;\n  while (l < r) {                  // <-- the bug is here\n    int m = (l + r) / 2;\n    if (a[m] == t) return m;\n    if (a[m] < t) l = m + 1;\n    else r = m - 1;\n  }\n  return -1;\n}\n\nMust pass:\n  [1, 3, 5, 7, 9], t = 9  ->  4\n  [1, 3, 5, 7, 9], t = 1  ->  0\n  [2, 4, 6],       t = 5  -> -1\n  [7],             t = 7  ->  0",
  ],
  [
    "T-14 Mutable Trap · Python Output · 5 min",
    "Say out loud what these two calls print, then fix the function so each call gets its own fresh list. The desk runs your fixed version against the cases below.",
    "technical",
    2,
    TIER[2].points,
    TIER[2].money,
    "The default value is built once, when the function is defined, and every later call shares that one list.",
    TIER[2].clue,
    true,
    "def add(x, lst=[]):\n    lst.append(x)\n    return lst\n\nprint(add(1))   # what does this print?\nprint(add(2))   # and this?\n\nBroken output: [1] then [1, 2]\n\nMust pass after the fix:\n  add(1) -> [1]\n  add(2) -> [2]\n  add(3) -> [3]      # each call independent\n  add(9, [4]) -> [4, 9]",
  ],
  [
    "T-15 Top Crew Query · SQL · 7 min",
    "Against the scores table below, write one query that returns the three crews with the highest total points, highest first, one row per crew. The desk runs your query on the sample data and checks the output.",
    "technical",
    2,
    TIER[2].points,
    TIER[2].money,
    "SUM(points) with GROUP BY team_id, then ORDER BY the total descending and LIMIT 3.",
    TIER[2].clue,
    true,
    "scores(team_id TEXT, round_no INT, points INT)\n\n  TLH-03 | 1 |  60      TLH-01 | 1 |  50      TLH-07 | 1 |  40\n  TLH-03 | 2 |  80      TLH-01 | 2 |  70      TLH-07 | 2 |  75\n  TLH-05 | 1 | 100      TLH-05 | 2 |   5\n\nExpected (team_id, total):\n  TLH-03  140\n  TLH-01  120\n  TLH-07  115",
  ],
  [
    "T-16 Duplicate Mole Check · SQL · 7 min",
    "Against the registrations table below, write one query that lists every email signed up more than once, with how many times it appears. The desk runs it on the sample data.",
    "technical",
    2,
    TIER[2].points,
    TIER[2].money,
    "GROUP BY email and then filter the groups with HAVING COUNT(*) > 1 - a WHERE clause cannot see an aggregate.",
    TIER[2].clue,
    true,
    "registrations(email TEXT, team_name TEXT)\n\n  mole@campus.edu | Alpha        ghost@campus.edu | Charlie\n  mole@campus.edu | Bravo        rat@campus.edu   | Echo\n  mole@campus.edu | Delta        rat@campus.edu   | Foxtrot\n\nExpected (email, hits):\n  mole@campus.edu  3\n  rat@campus.edu   2",
  ],
  [
    "T-17 Team ID Validator · Regex · 6 min",
    "Write a regular expression that matches exactly the valid crew ids TLH-01 through TLH-99: two digits, no TLH-00, no TLH-100, and nothing before or after the id. The desk runs it against every case below.",
    "technical",
    2,
    TIER[2].points,
    TIER[2].money,
    "Anchor both ends with ^ and $, then allow either a leading zero followed by 1-9, or any two-digit number that does not start with zero.",
    TIER[2].clue,
    true,
    "Must match:      TLH-01   TLH-07   TLH-42   TLH-99\nMust NOT match:  TLH-00   TLH-0    TLH-100  TLH-7\n                 tlh-05   TLH01    TLH-01x  xTLH-01\n\nAnchors matter: a regex that merely finds TLH-01 inside\"TLH-01x\" fails.",
  ],
  [
    "T-21 Broken JSON Payload · JSON / Syntax · 5 min",
    "This payload has exactly three syntax errors. Fix all three so a JSON parser accepts it, and keep the values unchanged. The desk pastes your answer into a parser.",
    "technical",
    2,
    TIER[2].points,
    TIER[2].money,
    "Strings take double quotes, booleans are lowercase, and the last item in an object carries no trailing comma.",
    TIER[2].clue,
    true,
    "Broken:\n{\n  'team': \"TLH-07\",\n  \"wanted\": True,\n  \"points\": 40,\n}\n\nMust parse, and must still read back as:\n  team = \"TLH-07\"\n  wanted = true\n  points = 40",
  ],
  [
    "T-23 Base64 Cipher · Encoding · 5 min",
    "Decode this Base64 string and hand the desk the exact text it hides. Case and spacing are part of the answer.",
    "technical",
    2,
    TIER[2].points,
    TIER[2].money,
    "Four Base64 characters carry three bytes. Decode the first group by hand and the first word appears immediately.",
    TIER[2].clue,
    true,
    "input   : Q2xlYW4gZXhpdA==\nanswer  : <the decoded text, exactly as it comes out>\n\nCheck: the answer is two words, 10 characters, one space,\nno trailing padding in what you hand over.",
  ],
  [
    "T-24 Infinite Recursion Fix · Debugging · 6 min",
    "This function raises RecursionError instead of returning a number. Find the cause, fix it, and keep it to one line if you can. The desk runs the cases below.",
    "technical",
    2,
    TIER[2].points,
    TIER[2].money,
    "A recursion needs a case that returns without recursing. Pick the input where the multiplication must simply stop.",
    TIER[2].clue,
    true,
    "def fact(n):\n    return n * fact(n - 1)\n\nMust pass:\n  fact(0) -> 1\n  fact(1) -> 1\n  fact(5) -> 120\n  fact(10) -> 3628800",
  ],


  /* ---------------------------------------------------------------- */
  /* Round 3 — Heist Finals (12 tasks, 25 points each, 10-14 min)      */
  /* ---------------------------------------------------------------- */
  [
    "T-25 Balanced Brackets · Stack · 10 min",
    "Check whether a string of ( ) [ ] { } closes in the right order. Sample: \"({[]})\" -> true, \"([)]\" -> false.",
    "technical",
    3,
    TIER[3].points,
    TIER[3].money,
    "Push every opener. On a closer, the only legal match is whatever sits on top of the stack — and the stack must be empty at the end.",
    TIER[3].clue,
    true,
  ],
  [
    "T-26 Merge Two Ledgers · Two Pointers · 10 min",
    "Merge two sorted arrays into one sorted array in O(n + m), without calling a built-in sort. Sample: [1,4,7] + [2,3,9] -> [1,2,3,4,7,9].",
    "technical",
    3,
    TIER[3].points,
    TIER[3].money,
    "One pointer per array, always take the smaller head, and when one array runs out copy the rest of the other whole.",
    TIER[3].clue,
    true,
  ],
  [
    "T-27 Escape Stairs · Dynamic Programming · 10 min",
    "Count the distinct ways to climb n stairs when each step takes either 1 or 2 stairs. Sample: n = 5 -> 8.",
    "technical",
    3,
    TIER[3].points,
    TIER[3].money,
    "The ways to reach step n is the sum of the ways to reach the two steps below it. Two variables are enough; a plain recursive function will time out.",
    TIER[3].clue,
    true,
  ],
  [
    "T-28 Best Crypto Flip · Greedy / Array · 10 min",
    "Given prices on consecutive days, return the maximum profit from exactly one buy followed by one later sell, or 0 when no profit is possible. Sample: [7,1,5,3,6,4] -> 5.",
    "technical",
    3,
    TIER[3].points,
    TIER[3].money,
    "Walk once, carrying the cheapest price seen so far, and keep the best sell-after-that-cheap-buy.",
    TIER[3].clue,
    true,
  ],
  [
    "T-29 Group Crew Aliases · Hash Map · 12 min",
    "Group an array of strings into buckets of anagrams and return how many buckets there are. Sample: [\"eat\",\"tea\",\"tan\",\"ate\",\"nat\",\"bat\"] -> 3 groups.",
    "technical",
    3,
    TIER[3].points,
    TIER[3].money,
    "Give every word a canonical key — its letters in sorted order, or a 26-count signature — and use that key in a map of buckets.",
    TIER[3].clue,
    true,
  ],
  [
    "T-30 Top K Frequent · Heap / Bucket · 12 min",
    "Return the k most frequent elements of an array. Order within the answer does not matter. Sample: [1,1,1,2,2,3], k = 2 -> [1,2].",
    "technical",
    3,
    TIER[3].points,
    TIER[3].money,
    "Count first. Then either sort the counts or drop them into buckets indexed by frequency and read the top buckets off.",
    TIER[3].clue,
    true,
  ],
  [
    "T-31 Shared Prefix · Strings · 10 min",
    "Find the longest common prefix shared by every string in an array. Sample: [\"tlh-01\",\"tlh-02\",\"tlh-19\"] -> \"tlh-\".",
    "technical",
    3,
    TIER[3].points,
    TIER[3].money,
    "Compare column by column across all strings and stop at the first column where they disagree, or when the shortest string runs out.",
    TIER[3].clue,
    true,
  ],
  [
    "T-32 Rotate the Dial · Array · 10 min",
    "Rotate an array to the right by k steps, in place. k may be larger than the array length. Sample: [1,2,3,4,5], k = 2 -> [4,5,1,2,3].",
    "technical",
    3,
    TIER[3].points,
    TIER[3].money,
    "Reduce k modulo the length first, then either reverse the whole array and each half, or follow the cycles with a temp variable.",
    TIER[3].clue,
    true,
  ],
  [
    "T-33 Product Sans Self · Prefix / Suffix · 14 min",
    "Return an array where ans[i] is the product of every element of nums except nums[i]. Division is not allowed and you should do it in O(n). Sample: [1,2,3,4] -> [24,12,8,6].",
    "technical",
    3,
    TIER[3].points,
    TIER[3].money,
    "Two passes: sweep left to right writing the running prefix product, then sweep right to left multiplying the suffix product into it.",
    TIER[3].clue,
    true,
  ],
  [
    "T-34 Matrix Vault Diagonals · 2D Matrix · 10 min",
    "Sum both diagonals of an n x n matrix. The centre cell belongs to both diagonals and must be counted once. Sample: a 3x3 of ones -> 5.",
    "technical",
    3,
    TIER[3].points,
    TIER[3].money,
    "Element [i][i] is the first diagonal and [i][n-1-i] the second; subtract the middle term only when n is odd.",
    TIER[3].clue,
    true,
    "[[1, 2, 3],\n [4, 5, 6],\n [7, 8, 9]]   ->  1+5+9 + 3+7  =  25\n\n[[1, 1],\n [1, 1]]           ->  4\n\n[[1]]                ->  1",
  ],
  [
    "T-35 Queue via Two Stacks · Stack / Queue · 12 min",
    "Implement a FIFO queue — push, pop, peek, empty — using only two stacks and no other collection. The desk drives your four methods in the order below.",
    "technical",
    3,
    TIER[3].points,
    TIER[3].money,
    "One stack for arrivals, one for departures. Pour the arrivals into the departures stack only when it is empty, and the order flips back to FIFO.",
    TIER[3].clue,
    true,
    "push(1); push(2); push(3);\npop()   -> 1      // oldest in, not newest\npeek()  -> 2\npush(4);\npop()   -> 2\npop()   -> 3\npop()   -> 4\nempty() -> true\npeek()  -> null / None / error, your call - state it at the desk",
  ],
  [
    "T-36 K-th Largest Loot · Sorting / Heap · 10 min",
    "Return the k-th largest element in an unsorted array, by rank rather than by distinct value. Sample: [3,2,1,5,6,4], k = 2 -> 5.",
    "technical",
    3,
    TIER[3].points,
    TIER[3].money,
    "Sort a copy and index from the end, or keep a min-heap of the k best seen so far.",
    TIER[3].clue,
    true,
  ],
];

const ENDGAME: SeedTask[] = [
  [
    "The Payday",
    "Escape with the cash. All of it.",
    "technical",
    3,
    ENDGAME_POINTS,
    ENDGAME_MONEY,
    "The bag was swapped an hour ago.",
    ENDGAME_CLUE,
  ],
  [
    "The Getaway",
    "Make the getaway with the crew intact.",
    "technical",
    3,
    ENDGAME_POINTS,
    ENDGAME_MONEY,
    "Leave the second car behind.",
    ENDGAME_CLUE,
  ],
  [
    "The Double Cross",
    "Flip the buyer and walk away clean.",
    "technical",
    3,
    ENDGAME_POINTS,
    ENDGAME_MONEY,
    "They were planning to double you.",
    ENDGAME_CLUE,
  ],
  [
    "The Clean Getaway",
    "Leave no trail at all.",
    "technical",
    3,
    ENDGAME_POINTS,
    ENDGAME_MONEY,
    "Burn the ledger, not the map.",
    ENDGAME_CLUE,
  ],
];

const MISSIONS: {
  title: string;
  description: string;
  round: number;
  difficulty: "easy" | "medium" | "hard";
  points: number;
  money: number;
}[] = [
  {
    title: "Dexter Spotted: The Informant",
    description:
      "One of your crew spotted an informant talking to a badge. Corner the informant before the info spreads.",
    round: 1,
    difficulty: "easy",
    points: 15,
    money: 900,
  },
  {
    title: "Dexter Spotted: The Forger",
    description:
      "A master forger is loose in the venue. Track the forged handwriting and make them an offer.",
    round: 1,
    difficulty: "easy",
    points: 20,
    money: 1_200,
  },
  {
    title: "Dexter Spotted: The Snitch",
    description:
      "Somebody on the guest list is feeding the police. Find them and they find a car that does not start.",
    round: 2,
    difficulty: "medium",
    points: 25,
    money: 1_600,
  },
  {
    title: "Dexter Spotted: The Insider",
    description:
      "There is a leak in the plan. Only one crew member knew the vault code. Make the leak disappear.",
    round: 2,
    difficulty: "medium",
    points: 30,
    money: 2_000,
  },
  {
    title: "Dexter Spotted: The Mole",
    description:
      "The mole is closer than you think. Tail them through the service corridors and cut them off.",
    round: 3,
    difficulty: "hard",
    points: 40,
    money: 2_500,
  },
  {
    title: "Dexter Spotted: The Ghost",
    description:
      "A ghost from a past job has resurfaced tonight. Settle the old score before it settles yours.",
    round: 3,
    difficulty: "hard",
    points: 45,
    money: 3_000,
  },
];

/** The task-pool sheet keeps its time limit in the title, e.g. "… · 8 min". */
function minutesOf(title: string): number | undefined {
  const match = /·\s*(\d+)\s*min\s*$/.exec(title);
  return match ? Number(match[1]) : undefined;
}

function toTask(seed: SeedTask, isEndgame = false): Task {
  const now = new Date();
  const minutes = minutesOf(seed[0]);
  const graded = !isEndgame ? gradingOf(seed[0]) : null;
  const worksheet = graded?.worksheet;
  const snippet = [seed[9] ?? "", worksheet ?? ""].filter(Boolean).join("\n\n");
  return {
    ...(minutes ? { minutes } : {}),
    ...(graded
      ? {
          languages: graded.languages,
          entryPoint: graded.entryPoint,
          signature: graded.signature,
          starterCode: graded.starterCode,
          starters: graded.starters,
          contract: graded.contract,
          casePool: graded.casePool,
          gradingMode: "auto" as const,
        }
      : seed[2] === "technical" && !isEndgame
        ? { gradingMode: "manual" as const }
        : {}),
    title: seed[0],
    ...(seed[10] ? { station: seed[10] } : {}),
    description: seed[1],
    type: seed[2],
    round: seed[3],
    points: seed[4],
    money: seed[5],
    hint: seed[6],
    hintCost: seed[7],
    shared: seed[8] ?? false,
    snippet,
    isEndgame,
    active: true,
    createdAt: now,
    updatedAt: now,
  };
}

/** Every target the published pool defines, ready to insert. */
export function publishedPool(): Task[] {
  return [
    ...PHYSICAL.map((t) => toTask(t)),
    ...TECHNICAL.map((t) => toTask(t)),
    ...ENDGAME.map((t) => toTask(t, true)),
  ];
}

export async function seedTaskPool(): Promise<{ tasks: number; missions: number }> {
  const tasks = await tasksCol();
  const missions = await missionsCol();

  let taskCount = 0;
  const existing = await tasks.countDocuments({});
  if (existing === 0) {
    const docs = publishedPool();
    await tasks.insertMany(docs);
    taskCount = docs.length;
  }

  let missionCount = 0;
  const existingMissions = await missions.countDocuments({});
  if (existingMissions === 0) {
    const now = new Date();
    await missions.insertMany(
      MISSIONS.map((m) => ({
        ...m,
        scope: "all" as const,
        teamIds: [] as string[],
        active: true,
        completions: 0,
        createdAt: now,
        updatedAt: now,
      })),
    );
    missionCount = MISSIONS.length;
  }

  return { tasks: taskCount, missions: missionCount };
}

export interface PoolSwapResult {
  ok: boolean;
  message: string;
  inserted: number;
  updated: number;
  removed: number;
  archived: number;
  dropped: number;
}

/**
 * Replace the working pool with the published one.
 *
 * This is the "change the task sheet mid-build" button, so it is careful:
 * a target a crew has already banked is never deleted, only switched off,
 * because its allotment still has to resolve on the crew's board and on the
 * scoreboard. Everything else goes, along with the pending allotments that
 * pointed at it. The swap writes by title, so running it twice is a refresh
 * rather than a duplicate. It is wrapped in a restore point by the action
 * that calls it, so the Undo button puts the old pool back.
 */
export async function swapTaskPool(): Promise<PoolSwapResult> {
  const empty: PoolSwapResult = {
    ok: false,
    message: "",
    inserted: 0,
    updated: 0,
    removed: 0,
    archived: 0,
    dropped: 0,
  };

  const state = await getEventState();
  if (state.eventEnded) {
    return {
      ...empty,
      message: "The event is closed. Reopen it (or roll back the crowning) before swapping the pool.",
    };
  }

  const tasks = await tasksCol();
  const tt = await teamTasksCol();

  // Retire the working pool. Banked targets stay, switched off, so history resolves.
  const old = await tasks.find({ isEndgame: false }, { projection: { _id: 1 } }).toArray();
  const ids = old.map((t) => t._id as NonNullable<typeof t._id>);
  let archived = 0;
  let removed = 0;
  let dropped = 0;
  if (ids.length > 0) {
    const banked = await tt.distinct("taskId", { taskId: { $in: ids }, status: "completed" });
    const bankedIds = new Set(banked.map(String));
    const keep = ids.filter((id) => bankedIds.has(String(id)));
    const gone = ids.filter((id) => !bankedIds.has(String(id)));
    if (keep.length > 0) {
      await tasks.updateMany(
        { _id: { $in: keep } },
        { $set: { active: false, updatedAt: new Date() } },
      );
      archived = keep.length;
    }
    if (gone.length > 0) {
      dropped =
        (await tt.deleteMany({ taskId: { $in: gone }, status: "pending" })).deletedCount ?? 0;
      removed = (await tasks.deleteMany({ _id: { $in: gone } })).deletedCount ?? 0;
    }
  }

  // Write the published pool, and reprice the endgame targets from the same source.
  let inserted = 0;
  let updated = 0;
  for (const doc of publishedPool()) {
    const { createdAt, ...rest } = doc;
    const res = await tasks.updateOne(
      { title: doc.title, isEndgame: doc.isEndgame },
      { $set: rest, $setOnInsert: { createdAt } },
      { upsert: true },
    );
    if (res.upsertedCount > 0) inserted += 1;
    else if (res.modifiedCount > 0) updated += 1;
  }

  // The published format is three rounds of 20 → 10 → 5.
  await updateEventState({ ...PUBLISHED_FORMAT });

  return {
    ok: true,
    inserted,
    updated,
    removed,
    archived,
    dropped,
    message:
      `Pool swapped — ${TECHNICAL.length} technical and ${PHYSICAL.length} physical targets loaded ` +
      `(${inserted} new, ${updated} refreshed). Retired ${removed} old targets` +
      (archived ? `, kept ${archived} banked target(s) switched off` : "") +
      (dropped ? `, cleared ${dropped} pending allotment(s)` : "") +
      `. Format set to ${PUBLISHED_FORMAT.totalRounds} rounds, ${PUBLISHED_FORMAT.maxTeams} slots. ` +
      `Allocate this round's targets when you are ready.`,
  };
}

/**
 * Keeps the control-room account in step with ADMIN_USERNAME / ADMIN_PASSWORD:
 * it is created if missing, and its passcode follows the env value, so changing
 * the variable and redeploying is how the passcode is changed. There is no
 * built-in default login.
 */
export async function bootstrapAdmin(): Promise<void> {
  const col = await adminsCol();
  const username = process.env.ADMIN_USERNAME?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!username || !password || password.length < 12) {
    if ((await col.estimatedDocumentCount()) > 0) return;
    // No operator exists and none can be created: refuse loudly instead of running open or with a default.
    throw new Error(
      "No control-room account exists. Set ADMIN_USERNAME and ADMIN_PASSWORD (12+ characters) and redeploy.",
    );
  }
  const existing = await col.findOne({ username });
  if (!existing) {
    await ensureAdmin(username, password, "Event Control");
    return;
  }
  if (!(await verifyPassword(password, existing.passwordHash))) {
    await col.updateOne({ username }, { $set: { passwordHash: await hashPassword(password) } });
  }
}

export async function seedEverything(): Promise<{
  tasks: number;
  missions: number;
}> {
  const stateCol = await stateColRef();
  await stateCol.updateOne(
    { _id: "state" },
    { $setOnInsert: { ...DEFAULT_STATE, _id: "state", updatedAt: new Date() } },
    { upsert: true },
  );
  await bootstrapAdmin();
  return seedTaskPool();
}
