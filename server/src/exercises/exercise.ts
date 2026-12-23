import { randomInt } from 'node:crypto'

// Each exercise has its own visible example and a fresh verification case.
// Only the server retains the latter's answer until the run is finished.
export interface Exercise {
  title: string
  skill: string
  tier: '기본' | '응용' | '도전'
  statement: string
  constraints: string
  sample: string
  output: string
  hint: string
  solution: string
  drills: readonly { title: string; input: string; why: string }[]
  generate: () => string
  solve: (input: string) => string
}
export const int = (n: number) => randomInt(1, n + 1)
export const list = (n: number, fn: () => number) => Array.from({ length: n }, fn)
export const ints = (input: string) => input.split(/\s+/).map(Number)
export const ranges = (n: number) =>
  Array.from({ length: n }, () => {
    const start = int(20)
    return start + ' ' + (start + int(8))
  }).join('\n')
