export const VALID_MODES = ['english', 'code'];

export const PASSAGES = {
  english: [
    {
      id: 'en-1',
      mode: 'english',
      language: 'english',
      title: 'The Rhythm of Practice',
      text: 'Typing swiftly is less about frantically slamming the keys and more about finding a calm, steady rhythm. When your fingers memorize common letter pairs, accuracy flows naturally and speed follows without effort.',
    },
    {
      id: 'en-2',
      mode: 'english',
      language: 'english',
      title: 'Ocean Currents',
      text: 'Deep beneath the surface of the Pacific, vast ribbons of water carry warmth across entire hemispheres. These invisible rivers shape coastal climates, guide migrating wildlife, and quietly balance the temperature of the planet.',
    },
    {
      id: 'en-3',
      mode: 'english',
      language: 'english',
      title: 'Morning Workshop',
      text: 'Sunlight spilled across the oak workbench as the clockmaker adjusted a tiny brass gear. One careless breath could send the spring across the room, so patience mattered far more than rushing the final turn.',
    },
    {
      id: 'en-4',
      mode: 'english',
      language: 'english',
      title: 'Distributed Systems',
      text: 'Reliable networks are built on the assumption that individual machines will eventually stall or fail. By designing services to recover gracefully and keep clear logs, engineers turn fragile parts into resilient platforms.',
    },
    {
      id: 'en-5',
      mode: 'english',
      language: 'english',
      title: 'Library Silence',
      text: 'Between tall shelves of weathered paperbacks, the quiet hum of fluorescent lights gave every turning page a crisp weight. Students gathered near the window tables, trading notes and highlighting key arguments before dusk.',
    },
    {
      id: 'en-6',
      mode: 'english',
      language: 'english',
      title: 'Mountain Weather',
      text: 'Clouds can gather along a granite ridge in a matter of minutes, turning a bright afternoon hike into a brisk test of preparation. Seasoned climbers always pack an extra layer and respect the shifting wind.',
    },
    {
      id: 'en-7',
      mode: 'english',
      language: 'english',
      title: 'Clear Communication',
      text: 'Great writing strips away clutter until only the sharpest idea remains. Short, direct sentences help readers move smoothly from one thought to the next without pausing to untangle unnecessary jargon.',
    },
    {
      id: 'en-8',
      mode: 'english',
      language: 'english',
      title: 'Night Sky',
      text: 'Far from the glow of city streets, the sky opens into a dense tapestry of distant suns. Tracing ancient constellations reminds us how patiently humans have mapped the dark using nothing more than curiosity and light.',
    },
  ],
  code: [
    {
      id: 'js-1',
      mode: 'code',
      language: 'javascript',
      title: 'Debounce Utility',
      text: `function debounce(fn, delay) {
  let timerId = null;
  return (...args) => {
    clearTimeout(timerId);
    timerId = setTimeout(() => fn(...args), delay);
  };
}`,
    },
    {
      id: 'js-2',
      mode: 'code',
      language: 'javascript',
      title: 'Group By Key',
      text: `export function groupBy(items, getKey) {
  return items.reduce((acc, item) => {
    const key = getKey(item);
    acc[key] = acc[key] ? [...acc[key], item] : [item];
    return acc;
  }, {});
}`,
    },
    {
      id: 'js-3',
      mode: 'code',
      language: 'javascript',
      title: 'Async Retry Helper',
      text: `async function retry(task, attempts = 3) {
  for (let i = 0; i < attempts; i++) {
    try {
      return await task();
    } catch (err) {
      if (i === attempts - 1) throw err;
    }
  }
}`,
    },
    {
      id: 'py-1',
      mode: 'code',
      language: 'python',
      title: 'Binary Search',
      text: `def binary_search(nums, target):
    left, right = 0, len(nums) - 1
    while left <= right:
        mid = (left + right) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1`,
    },
    {
      id: 'py-2',
      mode: 'code',
      language: 'python',
      title: 'Two Sum Lookup',
      text: `def two_sum(nums, target):
    seen = {}
    for index, value in enumerate(nums):
        complement = target - value
        if complement in seen:
            return [seen[complement], index]
        seen[value] = index
    return []`,
    },
    {
      id: 'py-3',
      mode: 'code',
      language: 'python',
      title: 'Merge Intervals',
      text: `def merge_intervals(intervals):
    intervals.sort(key=lambda pair: pair[0])
    merged = []
    for start, end in intervals:
        if not merged or start > merged[-1][1]:
            merged.append([start, end])
        else:
            merged[-1][1] = max(merged[-1][1], end)
    return merged`,
    },
    {
      id: 'cpp-1',
      mode: 'code',
      language: 'cpp',
      title: 'Fast Exponentiation',
      text: `long long modPow(long long base, long long exp, long long mod) {
    long long result = 1;
    base %= mod;
    while (exp > 0) {
        if (exp & 1) result = (result * base) % mod;
        base = (base * base) % mod;
        exp >>= 1;
    }
    return result;
}`,
    },
    {
      id: 'cpp-2',
      mode: 'code',
      language: 'cpp',
      title: 'Disjoint Set Find',
      text: `int findRoot(std::vector<int>& parent, int node) {
    if (parent[node] == node) {
        return node;
    }
    parent[node] = findRoot(parent, parent[node]);
    return parent[node];
}`,
    },
    {
      id: 'cpp-3',
      mode: 'code',
      language: 'cpp',
      title: 'Kadane Max Subarray',
      text: `int maxSubarraySum(const std::vector<int>& nums) {
    int best = nums[0];
    int current = nums[0];
    for (size_t i = 1; i < nums.size(); ++i) {
        current = std::max(nums[i], current + nums[i]);
        best = std::max(best, current);
    }
    return best;
}`,
    },
  ],
};

export function getRandomPassage(mode = 'english', excludeId = null) {
  if (!VALID_MODES.includes(mode)) {
    throw new Error(`Invalid mode: ${mode}`);
  }
  const pool = PASSAGES[mode];
  const candidates =
    excludeId && pool.length > 1 ? pool.filter((p) => p.id !== excludeId) : pool;
  const selected = candidates[Math.floor(Math.random() * candidates.length)];
  return { ...selected };
}
