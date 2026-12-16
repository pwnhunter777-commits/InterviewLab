import { CodingLanguage, CodingTestCase, DifficultyLevel } from '../types/interview';

export interface CodingChallenge {
  id: string;
  title: string;
  difficulty: DifficultyLevel;
  topic: string;
  prompt: string;
  constraints: string[];
  expectedComplexity: {
    time: string;
    space: string;
  };
  expectedKeywords: string[];
  idealAnswerGuide: string;
  hints: string[];
  /** JS entry function name invoked cleanly inside the browser Web Worker sandbox */
  jsFunctionName: string;
  testCases: CodingTestCase[];
  starterCode: Record<CodingLanguage, string>;
}

export const CODING_LANGUAGE_LABELS: Record<CodingLanguage, string> = {
  python: 'Python 3',
  javascript: 'JavaScript (ES2022)',
  java: 'Java 17',
  c: 'C (C17)',
  cpp: 'C++ (C++20)',
};

export const CODING_CHALLENGES: CodingChallenge[] = [
  {
    id: 'code_two_sum',
    title: 'Two Sum',
    difficulty: 'Easy',
    topic: 'Hash Map',
    prompt:
      'Given an array of integers nums and an integer target, return the two distinct indices [i, j] such that nums[i] + nums[j] === target. Assume exactly one valid solution exists.',
    constraints: ['2 <= nums.length <= 10^4', 'Target O(n) time and O(n) space'],
    expectedComplexity: { time: 'O(n)', space: 'O(n)' },
    expectedKeywords: ['hash map', 'complement', 'O(n)', 'index'],
    idealAnswerGuide:
      'Store value-to-index in a hash map while iterating; if (target - nums[i]) already exists in the map, return [map[target - nums[i]], i].',
    hints: [
      'Avoid nested O(n^2) loops by checking seen complements in O(1) lookup time.',
      'Store the number in the map only after checking for its complement so you never reuse the same index.',
    ],
    jsFunctionName: 'twoSum',
    testCases: [
      {
        input: 'nums = [2, 7, 11, 15], target = 9',
        expectedOutput: '[0, 1]',
        explanation: 'nums[0] + nums[1] = 2 + 7 = 9',
        args: [[2, 7, 11, 15], 9],
        expectedValue: [0, 1],
      },
      {
        input: 'nums = [3, 2, 4], target = 6',
        expectedOutput: '[1, 2]',
        explanation: 'Does not reuse index 0 twice',
        args: [[3, 2, 4], 6],
        expectedValue: [1, 2],
      },
      {
        input: 'nums = [3, 3], target = 6',
        expectedOutput: '[0, 1]',
        explanation: 'Handles duplicate numbers cleanly',
        args: [[3, 3], 6],
        expectedValue: [0, 1],
      },
    ],
    starterCode: {
      javascript: `function twoSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) {
      return [seen.get(need), i];
    }
    seen.set(nums[i], i);
  }
  return [];
}
`,
      python: `def two_sum(nums: list[int], target: int) -> list[int]:
    seen = {}
    for i, num in enumerate(nums):
        need = target - num
        if need in seen:
            return [seen[need], i]
        seen[num] = i
    return []
`,
      java: `import java.util.*;

class Solution {
    public int[] twoSum(int[] nums, int target) {
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            int need = target - nums[i];
            if (seen.containsKey(need)) {
                return new int[]{seen.get(need), i};
            }
            seen.put(nums[i], i);
        }
        return new int[]{};
    }
}
`,
      c: `#include <stdlib.h>

int* twoSum(const int* nums, int numsSize, int target, int* returnSize) {
    *returnSize = 2;
    int* result = (int*)malloc(2 * sizeof(int));
    for (int i = 0; i < numsSize; i++) {
        for (int j = i + 1; j < numsSize; j++) {
            if (nums[i] + nums[j] == target) {
                result[0] = i;
                result[1] = j;
                return result;
            }
        }
    }
    *returnSize = 0;
    return result;
}
`,
      cpp: `#include <vector>
#include <unordered_map>
using namespace std;

class Solution {
public:
    vector<int> twoSum(vector<int>& nums, int target) {
        unordered_map<int, int> seen;
        for (int i = 0; i < (int)nums.size(); i++) {
            int need = target - nums[i];
            if (seen.count(need)) return {seen[need], i};
            seen[nums[i]] = i;
        }
        return {};
    }
};
`,
    },
  },
  {
    id: 'code_valid_parentheses',
    title: 'Valid Balanced Brackets',
    difficulty: 'Easy',
    topic: 'Stack',
    prompt:
      'Given a string s containing just the characters "(", ")", "{", "}", "[" and "]", return true if the input string is valid and properly closed in order, otherwise false.',
    constraints: ['1 <= s.length <= 10^4', 'Target O(n) time and O(n) space'],
    expectedComplexity: { time: 'O(n)', space: 'O(n)' },
    expectedKeywords: ['stack', 'LIFO', 'pair', 'empty'],
    idealAnswerGuide:
      'Use a stack: push opening brackets and match closing brackets against stack top, returning stack.length === 0.',
    hints: [
      'Map each closing bracket to its matching opening bracket.',
      'Fail fast if you see a closing bracket while the stack is empty.',
    ],
    jsFunctionName: 'isValid',
    testCases: [
      { input: 's = "()[]{}"', expectedOutput: 'true', args: ['()[]{}'], expectedValue: true },
      { input: 's = "({[]})"', expectedOutput: 'true', args: ['({[]})'], expectedValue: true },
      { input: 's = "(]"', expectedOutput: 'false', args: ['(]'], expectedValue: false },
      { input: 's = "((("', expectedOutput: 'false', args: ['((('], expectedValue: false },
    ],
    starterCode: {
      javascript: `function isValid(s) {
  const pairs = { ')': '(', ']': '[', '}': '{' };
  const stack = [];
  for (const ch of s) {
    if (ch === '(' || ch === '[' || ch === '{') {
      stack.push(ch);
    } else if (stack.pop() !== pairs[ch]) {
      return false;
    }
  }
  return stack.length === 0;
}
`,
      python: `def is_valid(s: str) -> bool:
    pairs = {')': '(', ']': '[', '}': '{'}
    stack = []
    for ch in s:
        if ch in '([{':
            stack.append(ch)
        elif not stack or stack.pop() != pairs.get(ch):
            return False
    return len(stack) == 0
`,
      java: `import java.util.*;

class Solution {
    public boolean isValid(String s) {
        Deque<Character> stack = new ArrayDeque<>();
        for (char ch : s.toCharArray()) {
            if (ch == '(') stack.push(')');
            else if (ch == '[') stack.push(']');
            else if (ch == '{') stack.push('}');
            else if (stack.isEmpty() || stack.pop() != ch) return false;
        }
        return stack.isEmpty();
    }
}
`,
      c: `#include <stdbool.h>
#include <string.h>

bool isValid(const char* s) {
    int n = (int)strlen(s);
    char stack[10005];
    int top = -1;
    for (int i = 0; i < n; i++) {
        char c = s[i];
        if (c == '(' || c == '[' || c == '{') {
            stack[++top] = c;
        } else {
            if (top < 0) return false;
            char open = stack[top--];
            if ((c == ')' && open != '(') || (c == ']' && open != '[') || (c == '}' && open != '{')) {
                return false;
            }
        }
    }
    return top == -1;
}
`,
      cpp: `#include <stack>
#include <string>
using namespace std;

class Solution {
public:
    bool isValid(string s) {
        stack<char> st;
        for (char c : s) {
            if (c == '(' || c == '[' || c == '{') st.push(c);
            else {
                if (st.empty()) return false;
                char top = st.top(); st.pop();
                if ((c == ')' && top != '(') || (c == ']' && top != '[') || (c == '}' && top != '{')) return false;
            }
        }
        return st.empty();
    }
};
`,
    },
  },
  {
    id: 'code_max_subarray',
    title: 'Maximum Subarray Sum (Kadane)',
    difficulty: 'Medium',
    topic: 'Dynamic Programming / Greedy',
    prompt:
      'Given an integer array nums, find the contiguous non-empty subarray with the largest sum and return its sum.',
    constraints: ['1 <= nums.length <= 10^5', 'Target O(n) time and O(1) extra space'],
    expectedComplexity: { time: 'O(n)', space: 'O(1)' },
    expectedKeywords: ['Kadane', 'O(n)', 'running sum', 'negative'],
    idealAnswerGuide:
      'Initialize current = best = nums[0]; for each subsequent element, set current = max(num, current + num) and best = max(best, current).',
    hints: [
      'Initialize best to nums[0], NOT 0, so arrays with all negative numbers return the largest single negative value.',
      'Reset the prefix sum whenever starting fresh at nums[i] beats extending the old prefix.',
    ],
    jsFunctionName: 'maxSubArray',
    testCases: [
      { input: 'nums = [-2,1,-3,4,-1,2,1,-5,4]', expectedOutput: '6', args: [[-2, 1, -3, 4, -1, 2, 1, -5, 4]], expectedValue: 6 },
      { input: 'nums = [-5,-2,-8]', expectedOutput: '-2', args: [[-5, -2, -8]], expectedValue: -2 },
      { input: 'nums = [1]', expectedOutput: '1', args: [[1]], expectedValue: 1 },
    ],
    starterCode: {
      javascript: `function maxSubArray(nums) {
  let curr = nums[0];
  let best = nums[0];
  for (let i = 1; i < nums.length; i++) {
    curr = Math.max(nums[i], curr + nums[i]);
    best = Math.max(best, curr);
  }
  return best;
}
`,
      python: `def max_sub_array(nums: list[int]) -> int:
    curr = best = nums[0]
    for n in nums[1:]:
        curr = max(n, curr + n)
        best = max(best, curr)
    return best
`,
      java: `class Solution {
    public int maxSubArray(int[] nums) {
        int curr = nums[0], best = nums[0];
        for (int i = 1; i < nums.length; i++) {
            curr = Math.max(nums[i], curr + nums[i]);
            best = Math.max(best, curr);
        }
        return best;
    }
}
`,
      c: `int maxSubArray(const int* nums, int numsSize) {
    int curr = nums[0], best = nums[0];
    for (int i = 1; i < numsSize; i++) {
        curr = (nums[i] > curr + nums[i]) ? nums[i] : (curr + nums[i]);
        if (curr > best) best = curr;
    }
    return best;
}
`,
      cpp: `#include <vector>
#include <algorithm>
using namespace std;

class Solution {
public:
    int maxSubArray(vector<int>& nums) {
        int curr = nums[0], best = nums[0];
        for (size_t i = 1; i < nums.size(); i++) {
            curr = max(nums[i], curr + nums[i]);
            best = max(best, curr);
        }
        return best;
    }
};
`,
    },
  },
  {
    id: 'code_binary_search',
    title: 'Binary Search',
    difficulty: 'Easy',
    topic: 'Binary Search',
    prompt:
      'Given an array of integers nums sorted in ascending order and an integer target, return the index of target if it exists, otherwise return -1. Must run in O(log n) time.',
    constraints: ['Sorted distinct integers', 'Target O(log n) time and O(1) space'],
    expectedComplexity: { time: 'O(log n)', space: 'O(1)' },
    expectedKeywords: ['binary search', 'O(log n)', 'mid', 'pointers'],
    idealAnswerGuide:
      'Maintain left=0 and right=n-1; compute mid = left + Math.floor((right - left) / 2) and halve the search interval on each comparison.',
    hints: [
      'Loop condition should be left <= right.',
      'Avoid integer overflow in C/Java/C++ by computing mid = left + (right - left) / 2.',
    ],
    jsFunctionName: 'binarySearch',
    testCases: [
      { input: 'nums = [-1,0,3,5,9,12], target = 9', expectedOutput: '4', args: [[-1, 0, 3, 5, 9, 12], 9], expectedValue: 4 },
      { input: 'nums = [-1,0,3,5,9,12], target = 2', expectedOutput: '-1', args: [[-1, 0, 3, 5, 9, 12], 2], expectedValue: -1 },
      { input: 'nums = [5], target = 5', expectedOutput: '0', args: [[5], 5], expectedValue: 0 },
    ],
    starterCode: {
      javascript: `function binarySearch(nums, target) {
  let left = 0, right = nums.length - 1;
  while (left <= right) {
    const mid = left + Math.floor((right - left) / 2);
    if (nums[mid] === target) return mid;
    if (nums[mid] < target) left = mid + 1;
    else right = mid - 1;
  }
  return -1;
}
`,
      python: `def binary_search(nums: list[int], target: int) -> int:
    left, right = 0, len(nums) - 1
    while left <= right:
        mid = left + (right - left) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1
`,
      java: `class Solution {
    public int search(int[] nums, int target) {
        int left = 0, right = nums.length - 1;
        while (left <= right) {
            int mid = left + (right - left) / 2;
            if (nums[mid] == target) return mid;
            if (nums[mid] < target) left = mid + 1;
            else right = mid - 1;
        }
        return -1;
    }
}
`,
      c: `int binarySearch(const int* nums, int numsSize, int target) {
    int left = 0, right = numsSize - 1;
    while (left <= right) {
        int mid = left + (right - left) / 2;
        if (nums[mid] == target) return mid;
        if (nums[mid] < target) left = mid + 1;
        else right = mid - 1;
    }
    return -1;
}
`,
      cpp: `#include <vector>
using namespace std;

class Solution {
public:
    int search(vector<int>& nums, int target) {
        int left = 0, right = (int)nums.size() - 1;
        while (left <= right) {
            int mid = left + (right - left) / 2;
            if (nums[mid] == target) return mid;
            if (nums[mid] < target) left = mid + 1;
            else right = mid - 1;
        }
        return -1;
    }
};
`,
    },
  },
  {
    id: 'code_merge_intervals',
    title: 'Merge Overlapping Intervals',
    difficulty: 'Hard',
    topic: 'Sorting & Intervals',
    prompt:
      'Given an array of intervals where intervals[i] = [start, end], merge all overlapping intervals and return an array of the non-overlapping intervals sorted by start time.',
    constraints: ['0 <= intervals.length <= 10^4', 'Target O(n log n) time'],
    expectedComplexity: { time: 'O(n log n)', space: 'O(n)' },
    expectedKeywords: ['sort', 'overlap', 'max', 'O(n log n)'],
    idealAnswerGuide:
      'Sort intervals by start time, push the first interval, then merge each next interval if next[0] <= last[1] by setting last[1] = max(last[1], next[1]).',
    hints: [
      'Sort ascending by interval start before scanning.',
      'Touching intervals such as [1,4] and [4,5] should merge into [1,5].',
    ],
    jsFunctionName: 'mergeIntervals',
    testCases: [
      { input: '[[1,3],[2,6],[8,10],[15,18]]', expectedOutput: '[[1,6],[8,10],[15,18]]', args: [[[1, 3], [2, 6], [8, 10], [15, 18]]], expectedValue: [[1, 6], [8, 10], [15, 18]] },
      { input: '[[1,4],[4,5]]', expectedOutput: '[[1,5]]', args: [[[1, 4], [4, 5]]], expectedValue: [[1, 5]] },
      { input: '[]', expectedOutput: '[]', args: [[]], expectedValue: [] },
    ],
    starterCode: {
      javascript: `function mergeIntervals(intervals) {
  if (!intervals.length) return [];
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const merged = [[...sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    const last = merged[merged.length - 1];
    if (sorted[i][0] <= last[1]) {
      last[1] = Math.max(last[1], sorted[i][1]);
    } else {
      merged.push([...sorted[i]]);
    }
  }
  return merged;
}
`,
      python: `def merge_intervals(intervals: list[list[int]]) -> list[list[int]]:
    if not intervals:
        return []
    intervals.sort(key=lambda x: x[0])
    merged = [intervals[0][:]]
    for start, end in intervals[1:]:
        if start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged
`,
      java: `import java.util.*;

class Solution {
    public int[][] merge(int[][] intervals) {
        if (intervals.length == 0) return new int[0][0];
        Arrays.sort(intervals, Comparator.comparingInt(a -> a[0]));
        List<int[]> merged = new ArrayList<>();
        merged.add(new int[]{intervals[0][0], intervals[0][1]});
        for (int i = 1; i < intervals.length; i++) {
            int[] last = merged.get(merged.size() - 1);
            if (intervals[i][0] <= last[1]) {
                last[1] = Math.max(last[1], intervals[i][1]);
            } else {
                merged.add(new int[]{intervals[i][0], intervals[i][1]});
            }
        }
        return merged.toArray(new int[0][]);
    }
}
`,
      c: `#include <stdlib.h>

typedef struct { int start; int end; } Interval;

int cmpInterval(const void* a, const void* b) {
    return ((const Interval*)a)->start - ((const Interval*)b)->start;
}

int mergeIntervals(Interval* arr, int n, Interval* out) {
    if (n == 0) return 0;
    qsort(arr, n, sizeof(Interval), cmpInterval);
    int count = 0;
    out[0] = arr[0];
    for (int i = 1; i < n; i++) {
        if (arr[i].start <= out[count].end) {
            if (arr[i].end > out[count].end) out[count].end = arr[i].end;
        } else {
            out[++count] = arr[i];
        }
    }
    return count + 1;
}
`,
      cpp: `#include <vector>
#include <algorithm>
using namespace std;

class Solution {
public:
    vector<vector<int>> merge(vector<vector<int>>& intervals) {
        if (intervals.empty()) return {};
        sort(intervals.begin(), intervals.end());
        vector<vector<int>> res = {intervals[0]};
        for (size_t i = 1; i < intervals.size(); i++) {
            if (intervals[i][0] <= res.back()[1]) {
                res.back()[1] = max(res.back()[1], intervals[i][1]);
            } else {
                res.push_back(intervals[i]);
            }
        }
        return res;
    }
};
`,
    },
  },
  {
    id: 'code_anagram',
    title: 'Valid Anagram',
    difficulty: 'Easy',
    topic: 'Strings & Frequency',
    prompt:
      'Given two strings s and t, return true if t is an anagram of s, and false otherwise.',
    constraints: ['1 <= s.length, t.length <= 5 * 10^4', 'Lowercase English letters'],
    expectedComplexity: { time: 'O(n)', space: 'O(1)' },
    expectedKeywords: ['frequency map', 'length check', 'O(n)', 'ASCII'],
    idealAnswerGuide:
      'Check lengths match first, then count character frequencies in a 26-letter array or hash map.',
    hints: [
      'Return false immediately when s.length !== t.length.',
      'Increment counts for s and decrement for t in one pass.',
    ],
    jsFunctionName: 'isAnagram',
    testCases: [
      { input: 's = "anagram", t = "nagaram"', expectedOutput: 'true', args: ['anagram', 'nagaram'], expectedValue: true },
      { input: 's = "rat", t = "car"', expectedOutput: 'false', args: ['rat', 'car'], expectedValue: false },
      { input: 's = "a", t = "ab"', expectedOutput: 'false', args: ['a', 'ab'], expectedValue: false },
    ],
    starterCode: {
      javascript: `function isAnagram(s, t) {
  if (s.length !== t.length) return false;
  const counts = {};
  for (const ch of s) counts[ch] = (counts[ch] || 0) + 1;
  for (const ch of t) {
    if (!counts[ch]) return false;
    counts[ch]--;
  }
  return true;
}
`,
      python: `def is_anagram(s: str, t: str) -> bool:
    if len(s) != len(t):
        return False
    counts = {}
    for ch in s:
        counts[ch] = counts.get(ch, 0) + 1
    for ch in t:
        if counts.get(ch, 0) == 0:
            return False
        counts[ch] -= 1
    return True
`,
      java: `class Solution {
    public boolean isAnagram(String s, String t) {
        if (s.length() != t.length()) return false;
        int[] freq = new int[26];
        for (int i = 0; i < s.length(); i++) {
            freq[s.charAt(i) - 'a']++;
            freq[t.charAt(i) - 'a']--;
        }
        for (int f : freq) if (f != 0) return false;
        return true;
    }
}
`,
      c: `#include <stdbool.h>
#include <string.h>

bool isAnagram(const char* s, const char* t) {
    if (strlen(s) != strlen(t)) return false;
    int freq[26] = {0};
    for (int i = 0; s[i]; i++) {
        freq[s[i] - 'a']++;
        freq[t[i] - 'a']--;
    }
    for (int i = 0; i < 26; i++) {
        if (freq[i] != 0) return false;
    }
    return true;
}
`,
      cpp: `#include <string>
using namespace std;

class Solution {
public:
    bool isAnagram(string s, string t) {
        if (s.size() != t.size()) return false;
        int freq[26] = {0};
        for (size_t i = 0; i < s.size(); i++) {
            freq[s[i] - 'a']++;
            freq[t[i] - 'a']--;
        }
        for (int f : freq) if (f != 0) return false;
        return true;
    }
};
`,
    },
  },
  {
    id: 'code_max_profit',
    title: 'Best Time to Buy and Sell Stock',
    difficulty: 'Easy',
    topic: 'Sliding Window / Greedy',
    prompt:
      'Given an array prices where prices[i] is the price of a stock on day i, return the maximum profit achievable from one buy followed by one sell on a future day (0 if none).',
    constraints: ['1 <= prices.length <= 10^5', 'Target O(n) time and O(1) space'],
    expectedComplexity: { time: 'O(n)', space: 'O(1)' },
    expectedKeywords: ['minimum price', 'single pass', 'O(n)', 'O(1) space'],
    idealAnswerGuide:
      'Track minPrice seen so far and update maxProfit = max(maxProfit, price - minPrice) in a single left-to-right pass.',
    hints: [
      'Track the lowest historical buying price up to today.',
      'Compute candidate profit today as price - minPrice.',
    ],
    jsFunctionName: 'maxProfit',
    testCases: [
      { input: 'prices = [7,1,5,3,6,4]', expectedOutput: '5', args: [[7, 1, 5, 3, 6, 4]], expectedValue: 5 },
      { input: 'prices = [7,6,4,3,1]', expectedOutput: '0', args: [[7, 6, 4, 3, 1]], expectedValue: 0 },
    ],
    starterCode: {
      javascript: `function maxProfit(prices) {
  let minPrice = Infinity;
  let best = 0;
  for (const p of prices) {
    if (p < minPrice) minPrice = p;
    else if (p - minPrice > best) best = p - minPrice;
  }
  return best;
}
`,
      python: `def max_profit(prices: list[int]) -> int:
    min_price = float('inf')
    best = 0
    for p in prices:
        min_price = min(min_price, p)
        best = max(best, p - min_price)
    return int(best)
`,
      java: `class Solution {
    public int maxProfit(int[] prices) {
        int minPrice = Integer.MAX_VALUE, best = 0;
        for (int p : prices) {
            if (p < minPrice) minPrice = p;
            else best = Math.max(best, p - minPrice);
        }
        return best;
    }
}
`,
      c: `int maxProfit(const int* prices, int pricesSize) {
    if (pricesSize <= 0) return 0;
    int minPrice = prices[0], best = 0;
    for (int i = 1; i < pricesSize; i++) {
        if (prices[i] < minPrice) minPrice = prices[i];
        else if (prices[i] - minPrice > best) best = prices[i] - minPrice;
    }
    return best;
}
`,
      cpp: `#include <vector>
#include <algorithm>
using namespace std;

class Solution {
public:
    int maxProfit(vector<int>& prices) {
        int minPrice = prices[0], best = 0;
        for (int p : prices) {
            minPrice = min(minPrice, p);
            best = max(best, p - minPrice);
        }
        return best;
    }
};
`,
    },
  },
  {
    id: 'code_longest_unique',
    title: 'Longest Substring Without Repeating Characters',
    difficulty: 'Medium',
    topic: 'Sliding Window',
    prompt:
      'Given a string s, find the length of the longest substring without duplicate characters.',
    constraints: ['0 <= s.length <= 5 * 10^4', 'Target O(n) time'],
    expectedComplexity: { time: 'O(n)', space: 'O(min(n, charset))' },
    expectedKeywords: ['sliding window', 'two pointers', 'last index', 'O(n)'],
    idealAnswerGuide:
      'Use a sliding window with a map recording each character’s latest index; move left forward to max(left, lastSeen[ch] + 1) when duplicates appear.',
    hints: [
      'Ensure left pointer never moves backward when updating from lastSeen.',
      'Window length at right is (right - left + 1).',
    ],
    jsFunctionName: 'lengthOfLongestSubstring',
    testCases: [
      { input: 's = "abcabcbb"', expectedOutput: '3', args: ['abcabcbb'], expectedValue: 3 },
      { input: 's = "bbbbb"', expectedOutput: '1', args: ['bbbbb'], expectedValue: 1 },
      { input: 's = "pwwkew"', expectedOutput: '3', args: ['pwwkew'], expectedValue: 3 },
    ],
    starterCode: {
      javascript: `function lengthOfLongestSubstring(s) {
  const lastSeen = new Map();
  let left = 0, best = 0;
  for (let right = 0; right < s.length; right++) {
    const ch = s[right];
    if (lastSeen.has(ch) && lastSeen.get(ch) >= left) {
      left = lastSeen.get(ch) + 1;
    }
    lastSeen.set(ch, right);
    best = Math.max(best, right - left + 1);
  }
  return best;
}
`,
      python: `def length_of_longest_substring(s: str) -> int:
    last_seen = {}
    left = best = 0
    for right, ch in enumerate(s):
        if ch in last_seen and last_seen[ch] >= left:
            left = last_seen[ch] + 1
        last_seen[ch] = right
        best = max(best, right - left + 1)
    return best
`,
      java: `import java.util.*;

class Solution {
    public int lengthOfLongestSubstring(String s) {
        Map<Character, Integer> lastSeen = new HashMap<>();
        int left = 0, best = 0;
        for (int right = 0; right < s.length(); right++) {
            char ch = s.charAt(right);
            if (lastSeen.containsKey(ch) && lastSeen.get(ch) >= left) {
                left = lastSeen.get(ch) + 1;
            }
            lastSeen.put(ch, right);
            best = Math.max(best, right - left + 1);
        }
        return best;
    }
}
`,
      c: `#include <string.h>

int lengthOfLongestSubstring(const char* s) {
    int last[256];
    for (int i = 0; i < 256; i++) last[i] = -1;
    int left = 0, best = 0;
    for (int right = 0; s[right]; right++) {
        unsigned char ch = (unsigned char)s[right];
        if (last[ch] >= left) left = last[ch] + 1;
        last[ch] = right;
        int len = right - left + 1;
        if (len > best) best = len;
    }
    return best;
}
`,
      cpp: `#include <string>
#include <vector>
#include <algorithm>
using namespace std;

class Solution {
public:
    int lengthOfLongestSubstring(string s) {
        vector<int> last(256, -1);
        int left = 0, best = 0;
        for (int right = 0; right < (int)s.size(); right++) {
            unsigned char ch = (unsigned char)s[right];
            if (last[ch] >= left) left = last[ch] + 1;
            last[ch] = right;
            best = max(best, right - left + 1);
        }
        return best;
    }
};
`,
    },
  },
];
