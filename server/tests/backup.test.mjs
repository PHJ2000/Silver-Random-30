import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, statSync, rmSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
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
const tool = (name, ...args) =>
  spawnSync(process.execPath, ['dist/' + name + '.js', ...args], {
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

test('복원 전 사본을 검사하고 새 디렉터리에만 동일한 내용을 기록한다', () => {
  const backup = path.join(dir, 'before-upgrade.db')
  const target = path.join(dir, '한글 복원본')
  assert.equal(tool('backup', backup).status, 0)
  const original = readFileSync(backup)
  const before = readdirSync(dir).sort()
  const check = tool('restore', backup)
  assert.equal(check.status, 0, check.stderr)
  assert.match(check.stdout, /검사 완료/)
  assert(!check.stdout.includes('must-omit'))
  assert.deepEqual(readdirSync(dir).sort(), before)
  const saved = tool('restore', backup, '--to', target)
  assert.equal(saved.status, 0, saved.stderr)
  const out = path.join(target, 'solandi.db')
  assert.deepEqual(readFileSync(out), original)
  if (process.platform !== 'win32') {
    assert.equal(statSync(target).mode & 0o777, 0o700)
    assert.equal(statSync(out).mode & 0o777, 0o600)
  }
  writeFileSync(out, '현재 작업은 유지')
  assert.notEqual(tool('restore', backup, '--to', target).status, 0)
  assert.equal(readFileSync(out, 'utf8'), '현재 작업은 유지')
  assert.deepEqual(readFileSync(backup), original)
})

test('부분 복사·다른 DB·WAL 동반 파일은 새 디렉터리 생성 전 중단한다', () => {
  const suspect = path.join(dir, 'bad.db')
  const target = path.join(dir, 'unused')
  const other = new DatabaseSync(suspect)
  other.exec('CREATE TABLE messages (id INTEGER PRIMARY KEY)')
  other.close()
  assert.notEqual(tool('restore', suspect, '--to', target).status, 0)
  writeFileSync(suspect, readFileSync(file).subarray(0, 196))
  assert.notEqual(tool('restore', suspect, '--to', target).status, 0)
  writeFileSync(suspect + '-wal', 'pending')
  assert.match(tool('restore', suspect, '--to', target).stderr, /보조 파일/)
  assert.equal(existsSync(target), false)
})
