import test from 'node:test'
import assert from 'node:assert/strict'
import { clearPracticeTab, currentRun, draftOutput, rememberRun, saveOutput } from '../src/utils/continuity'

const first = 'afbeaf7b-7bfc-46ba-a876-808d6beffb8c'
const second = 'bb0408b5-3e69-49bb-bc86-73eb2ba30065'
class Memory {
  getItem(key: string) {
    return Reflect.get(this, key) ?? null
  }
  setItem(key: string, value: string) {
    Reflect.set(this, key, value)
  }
  removeItem(key: string) {
    Reflect.deleteProperty(this, key)
  }
}
function tab() {
  const storage = new Memory()
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: storage })
  return storage
}

test('출력값 임시는 풀이별로 격리되며 완료 후에는 서버 결과를 가리키는 번호만 남긴다', () => {
  tab()
  rememberRun(first, true)
  assert.ok(saveOutput(first, '한글\n13 47'))
  rememberRun(first, true)
  assert.equal(currentRun(), first)
  assert.equal(draftOutput(first), '한글\n13 47')
  assert.equal(draftOutput(second), '')
  rememberRun(first, false)
  assert.equal(currentRun(), first)
  assert.equal(draftOutput(first), '')
  rememberRun(null, false)
  assert.equal(currentRun(), null)
})

test('풀이 전환, 명시적 지우기, 잘못된 저장값과 계정 전환', () => {
  const store = tab()
  store.setItem('solandi:current', '?bad/query')
  assert.equal(currentRun(), null)
  rememberRun(first, true)
  saveOutput(first, '1')
  rememberRun(second, true)
  assert.equal(draftOutput(first), '')
  saveOutput(second, '2')
  saveOutput(second, '')
  assert.equal(draftOutput(second), '')
  store.setItem('solandi:output:' + second, 'a'.repeat(1501))
  assert.equal(draftOutput(second), '')
  store.setItem('solandi:note:' + first, '초안')
  store.setItem('unrelated', '남기기')
  clearPracticeTab()
  assert.deepEqual(Object.keys(store), ['unrelated'])
})

test('브라우저 저장소가 차단되어도 입력과 서버 타이머를 막지 않는다', () => {
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    get() {
      throw new Error('denied')
    },
  })
  assert.equal(currentRun(), null)
  assert.equal(draftOutput(first), '')
  assert.equal(saveOutput(first, '123'), false)
  assert.doesNotThrow(() => rememberRun(first, true))
  assert.doesNotThrow(clearPracticeTab)
})
