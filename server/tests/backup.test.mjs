import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, statSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import os from 'node:os'
import path from 'node:path'

const dir = mkdtempSync(path.join(os.tmpdir(), 'silver-storage-'))
const file = path.join(dir, 'solandi.db')
const old = new DatabaseSync(file)
old.exec(`CREATE TABLE runs (id TEXT PRIMARY KEY,handle TEXT NOT NULL,problemId INTEGER NOT NULL,tier TEXT,startedAt INTEGER NOT NULL,endedAt INTEGER,
durationSec INTEGER NOT NULL,result TEXT,timeRemainingSec INTEGER,revealsUsed INTEGER,notes TEXT,webhookOverride TEXT);
INSERT INTO runs VALUES ('old','sample',1012,'S',12,21,1800,'solved',2,0,'예전 기록','must-omit');`)
old.close()
after(() => rmSync(dir, { recursive: true, force: true }))
const tool = (name, out) =>
  spawnSync(process.execPath, ['dist/' + name + '.js', out], {
    env: {
      ...process.env,
      SILVER_DATA: dir,
      NODE_ENV: 'test',
      PUBLIC_ORIGIN: 'http://localhost:8080',
      PORT: '8080',
      TZ: 'Asia/Seoul',
      API_KEY: '',
      DISCORD_WEBHOOK_URL: '',
    },
    encoding: 'utf8',
  })
test('1.x 데이터를 보관하고 내보낸 JSON에 개인 웹훅은 넣지 않는다', () => {
  const out = path.join(dir, 'legacy.json')
  const result = tool('legacy', out)
  assert.equal(result.status, 0, result.stderr)
  const raw = readFileSync(out, 'utf8')
  assert(!raw.includes('must-omit'))
  assert.equal(JSON.parse(raw).runs[0].notes, '예전 기록')
  assert.notEqual(tool('legacy', out).status, 0)
  const source = new DatabaseSync(file, { readOnly: true })
  assert.equal(source.prepare('SELECT count(*) AS n FROM sessions_v2').get().n, 0)
  assert.equal(source.prepare('SELECT count(*) AS n FROM runs').get().n, 1)
  source.close()
})
test('운영 중에도 WAL 내용을 한 파일에 백업하며 같은 경로를 덮어쓰지 않는다', () => {
  const out = path.join(dir, 'snapshot.db')
  const source = new DatabaseSync(file)
  source.exec("INSERT INTO visitors VALUES('one','test',1,1)")
  try {
    const result = tool('backup', out)
    assert.equal(result.status, 0, result.stderr)
    if (process.platform !== 'win32') assert.equal(statSync(out).mode & 0o777, 0o600)
    const backup = new DatabaseSync(out, { readOnly: true })
    assert.equal(backup.prepare('SELECT id FROM visitors').get().id, 'one')
    backup.close()
    assert.notEqual(tool('backup', out).status, 0)
  } finally {
    source.close()
  }
})
