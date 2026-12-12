import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'

const key = randomBytes(32).toString('hex')
function check(origin, secret = '') {
  return spawnSync(process.execPath, ['dist/config.js'], {
    env: {
      ...process.env,
      PORT: '8080',
      PUBLIC_ORIGIN: origin,
      TZ: 'Asia/Seoul',
      API_KEY: secret,
      NODE_ENV: 'test',
    },
    encoding: 'utf8',
  }).status
}
test('외부 서비스는 HTTPS와 24자 이상의 스터디 키가 있어야 시작한다', () => {
  assert.notEqual(check('http://study.example.org', key), 0)
  assert.notEqual(check('https://study.example.org'), 0)
  assert.notEqual(check('https://study.example.org', 'no'), 0)
  assert.notEqual(check('https://study.example.org/path', key), 0)
  assert.equal(check('https://study.example.org', key), 0)
  assert.equal(check('http://127.0.0.1:8080'), 0)
})
