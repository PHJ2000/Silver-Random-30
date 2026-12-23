// Test inputs shared by the two builds. Expected values are independent of either timer.
export function* clockCases() {
  const midnight = Date.UTC(2026, 11, 31, 15) // 서울 새해 자정
  for (const now of [0, midnight - 1, midnight, 2_147_483_648_000]) {
    for (const seconds of [60, 300, 1800, 10800]) {
      const full = seconds * 1000
      // Paused clocks keep sub-second precision even when wall time changes.
      for (const remaining of [0, 1, 1031, full]) {
        yield { now, seconds, deadline: null, remaining, expected: remaining }
      }
      // A running clock follows its deadline even if the stored value is stale.
      for (const [delta, expected] of [
        [-1, 0],
        [0, 0],
        [1, 1],
        [full - 1, full - 1],
        [full, full],
        [full + 1, full],
      ]) {
        yield { now, seconds, deadline: now + delta, remaining: 2500, expected }
      }
    }
  }
}
