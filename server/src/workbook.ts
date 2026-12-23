import type { Problem, DrillResult } from '../../shared/types.js'
import { ProblemError } from './errors.js'
import type { Exercise } from './exercises/exercise.js'
import { library, points, stage, slow } from './exercises/windows.js'
import { rooftop, radio } from './exercises/intervals.js'
import { gallery, recordings, photos, labels } from './exercises/optimization.js'
import { lights, shuttle } from './exercises/graphs.js'

export type { Exercise } from './exercises/exercise.js'

// Negative problem IDs, backups and daily rotations depend on this order.
// Append new exercises at the end, regardless of the topic file they live in.
export const book: Exercise[] = [
  library, // -1
  rooftop, // -2
  radio, // -3
  points, // -4
  stage, // -5
  gallery, // -6
  recordings, // -7
  lights, // -8
  photos, // -9
  slow, // -10
  labels, // -11
  shuttle, // -12
]

export function fromBook(id: number): { problem: Problem; expected: string } {
  const e = book[-id - 1]
  if (!e) throw new ProblemError('등록되지 않은 연습 문제입니다.', 404)
  const input = e.generate()
  return {
    problem: {
      source: 'workbook',
      problemId: id,
      titleKo: e.title,
      tier: e.tier,
      tags: [e.skill],
      exercise: {
        statement: e.statement,
        constraints: e.constraints,
        sampleInput: e.sample,
        sampleOutput: e.output,
        hint: e.hint,
        input,
      },
    },
    expected: e.solve(input),
  }
}
export function normalize(answer: string) {
  return answer.trim().split(/\s+/).join(' ')
}

export function checkDrill(exercise: Exercise, index: number, answer: string | null): DrillResult {
  const drill = exercise.drills[index]
  if (!drill) throw new ProblemError('연습할 입력을 다시 선택하세요.', 404)
  const expected = exercise.solve(drill.input)
  if (answer !== null) {
    const wanted = normalize(expected).split(' ')
    const given = normalize(answer).split(' ')
    for (let i = 0; i < Math.max(wanted.length, given.length); i++) {
      if (wanted[i] !== given[i]) {
        return {
          status: 'different',
          position: i + 1,
          kind: given[i] === undefined ? 'missing' : wanted[i] === undefined ? 'extra' : 'value',
        }
      }
    }
  }
  return { status: answer === null ? 'shown' : 'correct', expected, why: drill.why }
}
