import fs from 'node:fs'
import { db } from './db.js'
const file = process.argv[2]
if (!file) throw Error('저장할 새 파일 경로를 인자로 지정하세요.')
if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='runs'").get())
  throw Error('이 데이터베이스에서 1.x 기록을 찾지 못했습니다.')
const runs = db
  .prepare(
    'SELECT id,handle,problemId,tier,startedAt,endedAt,durationSec,result,timeRemainingSec,revealsUsed,notes FROM runs ORDER BY startedAt',
  )
  .all()
fs.writeFileSync(file, JSON.stringify({ format: 1, runs }, null, 2), { flag: 'wx', mode: 0o600 })
console.log(runs.length + '건을 저장했습니다.')
db.close()
