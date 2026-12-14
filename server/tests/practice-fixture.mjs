import { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'

const secret = randomBytes(24).toString('hex')
const folder = mkdtempSync(path.join(os.tmpdir(), 'sr-unit-'))
Object.assign(process.env, {
  NODE_ENV: 'test',
  SILVER_DATA: folder,
  API_KEY: secret,
  TZ: 'Asia/Seoul',
  DISCORD_WEBHOOK_URL: '',
  PUBLIC_ORIGIN: 'http://127.0.0.1:8080',
  PORT: '8080',
})
const { app } = await import('../dist/index.js')
const { db } = await import('../dist/db.js')
const { book } = await import('../dist/workbook.js')
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port + '/api/'
const nativeFetch = globalThis.fetch
after(async () => {
  server.close()
  await once(server, 'close')
  db.close()
  rmSync(folder, { recursive: true, force: true })
})
function browser() {
  let cookie = ''
  return async (url, payload, expected = 200, extra = {}) => {
    const res = await nativeFetch(base + url, {
      method: payload ? 'POST' : 'GET',
      headers: { cookie, 'Content-Type': 'application/json', ...extra },
      body: payload && JSON.stringify(payload),
    })
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
    const result = await res.json()
    assert.equal(res.status, expected, url + ' · ' + (result.error || res.status))
    return result
  }
}
async function enter() {
  const api = browser()
  await api('session', { key: secret })
  return api
}
async function draw(api, id = -1) {
  return api('problems/random', { source: id < 0 ? 'workbook' : 'manual', ids: [id] })
}
async function start(api, id, params = {}) {
  const candidate = await draw(api, id)
  return (await api('runs', { token: candidate.token, ...params }, 201)).run
}

export { browser, enter, draw, start, book, secret, db, nativeFetch }
