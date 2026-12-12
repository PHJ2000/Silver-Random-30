import { DatabaseSync } from 'node:sqlite'
import { closeSync, openSync, unlinkSync } from 'node:fs'
import { db } from './db.js'

const target = process.argv[2]
if (!target) throw Error('백업을 저장할 새 파일 경로가 필요합니다.')
// Refuse to replace even a zero-length file. The service account owns this directory.
closeSync(openSync(target, 'wx', 0o600))
try {
  db.prepare('VACUUM INTO ?').run(target)
  const snapshot = new DatabaseSync(target, { readOnly: true })
  try {
    const ok = snapshot.prepare('PRAGMA integrity_check').get()?.integrity_check === 'ok'
    if (!ok || snapshot.prepare('PRAGMA foreign_key_check').get())
      throw Error('백업 데이터의 무결성을 확인할 수 없습니다.')
    const count = snapshot.prepare('SELECT count(*) AS count FROM sessions_v2').get()?.count
    console.log('백업 무결성 확인 · 2.x 풀이 ' + count + '건')
  } finally {
    snapshot.close()
  }
} catch (error) {
  unlinkSync(target)
  throw error
} finally {
  db.close()
}
