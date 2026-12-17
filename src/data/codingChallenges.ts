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
  // Write your solution here

}
`,
      python: `def two_sum(nums: list[int], target: int) -> list[int]:
    # Write your solution here
    pass
`,
      java: `class Solution {
    public int[] twoSum(int[] nums, int target) {
        // Write your solution here
        return new int[]{};
    }
}
`,
      c: `#include <stdlib.h>

int* twoSum(const int* nums, int numsSize, int target, int* returnSize) {
    // Write your solution here
    *returnSize = 0;
    return NULL;
}
`,
      cpp: `#include <vector>
using namespace std;

class Solution {
public:
    vector<int> twoSum(vector<int>& nums, int target) {
        // Write your solution here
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
  // Write your solution here

}
`,
      python: `def is_valid(s: str) -> bool:
    # Write your solution here
    pass
`,
      java: `class Solution {
    public boolean isValid(String s) {
        // Write your solution here
        return false;
    }
}
`,
      c: `#include <stdbool.h>

bool isValid(const char* s) {
    // Write your solution here
    return false;
}
`,
      cpp: `#include <string>
using namespace std;

class Solution {
public:
    bool isValid(string s) {
        // Write your solution here
        return false;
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
  // Write your solution here

}
`,
      python: `def max_sub_array(nums: list[int]) -> int:
    # Write your solution here
    pass
`,
      java: `class Solution {
    public int maxSubArray(int[] nums) {
        // Write your solution here
        return 0;
    }
}
`,
      c: `int maxSubArray(const int* nums, int numsSize) {
    // Write your solution here
    return 0;
}
`,
      cpp: `#include <vector>
using namespace std;

class Solution {
public:
    int maxSubArray(vector<int>& nums) {
        // Write your solution here
        return 0;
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
  // Write your solution here

}
`,
      python: `def binary_search(nums: list[int], target: int) -> int:
    # Write your solution here
    pass
`,
      java: `class Solution {
    public int search(int[] nums, int target) {
        // Write your solution here
        return -1;
    }
}
`,
      c: `int binarySearch(const int* nums, int numsSize, int target) {
    // Write your solution here
    return -1;
}
`,
      cpp: `#include <vector>
using namespace std;

class Solution {
public:
    int search(vector<int>& nums, int target) {
        // Write your solution here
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
  // Write your solution here

}
`,
      python: `def merge_intervals(intervals: list[list[int]]) -> list[list[int]]:
    # Write your solution here
    pass
`,
      java: `class Solution {
    public int[][] merge(int[][] intervals) {
        // Write your solution here
        return new int[0][0];
    }
}
`,
      c: `typedef struct { int start; int end; } Interval;

int mergeIntervals(Interval* arr, int n, Interval* out) {
    // Write your solution here
    return 0;
}
`,
      cpp: `#include <vector>
using namespace std;

class Solution {
public:
    vector<vector<int>> merge(vector<vector<int>>& intervals) {
        // Write your solution here
        return {};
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
  // Write your solution here

}
`,
      python: `def is_anagram(s: str, t: str) -> bool:
    # Write your solution here
    pass
`,
      java: `class Solution {
    public boolean isAnagram(String s, String t) {
        // Write your solution here
        return false;
    }
}
`,
      c: `#include <stdbool.h>

bool isAnagram(const char* s, const char* t) {
    // Write your solution here
    return false;
}
`,
      cpp: `#include <string>
using namespace std;

class Solution {
public:
    bool isAnagram(string s, string t) {
        // Write your solution here
        return false;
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
  // Write your solution here

}
`,
      python: `def max_profit(prices: list[int]) -> int:
    # Write your solution here
    pass
`,
      java: `class Solution {
    public int maxProfit(int[] prices) {
        // Write your solution here
        return 0;
    }
}
`,
      c: `int maxProfit(const int* prices, int pricesSize) {
    // Write your solution here
    return 0;
}
`,
      cpp: `#include <vector>
using namespace std;

class Solution {
public:
    int maxProfit(vector<int>& prices) {
        // Write your solution here
        return 0;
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
  // Write your solution here

}
`,
      python: `def length_of_longest_substring(s: str) -> int:
    # Write your solution here
    pass
`,
      java: `class Solution {
    public int lengthOfLongestSubstring(String s) {
        // Write your solution here
        return 0;
    }
}
`,
      c: `int lengthOfLongestSubstring(const char* s) {
    // Write your solution here
    return 0;
}
`,
      cpp: `#include <string>
using namespace std;

class Solution {
public:
    int lengthOfLongestSubstring(string s) {
        // Write your solution here
        return 0;
    }
};
`,
    },
  },
];
