// Never import db.ts here. Opening the configured live database also migrates it.
import {
  chmodSync,
  closeSync,
  constants,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readSync,
  rmSync,
  rmdirSync,
  unlinkSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

class RestoreError extends Error {}
function requireSnapshot(file: string) {
  if (!existsSync(file) || !lstatSync(file).isFile() || !lstatSync(file).size)
    throw new RestoreError('비어 있지 않은 단일 백업 파일을 선택하세요.')
  if (['-wal', '-shm', '-journal'].some((suffix) => existsSync(file + suffix)))
    throw new RestoreError(
      '보조 파일이 있습니다. 실행 중인 DB를 직접 복사하지 말고 백업 명령을 사용하세요.',
    )
}

function digest(file: string) {
  const fd = openSync(file, 'r')
  try {
    const bytes = Buffer.alloc(128 * 1024)
    const sum = createHash('sha256')
    for (;;) {
      const size = readSync(fd, bytes, 0, bytes.length, null)
      if (!size) return sum.digest('hex')
      sum.update(bytes.subarray(0, size))
    }
  } finally {
    closeSync(fd)
  }
}

function inspect(file: string) {
  const snapshot = new DatabaseSync(file, { readOnly: true })
  try {
    snapshot.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON')
    if (
      snapshot.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok' ||
      snapshot.prepare('PRAGMA foreign_key_check').get()
    )
      throw new RestoreError('백업 데이터의 무결성을 확인할 수 없습니다.')
    const tables = snapshot
      .prepare("SELECT name FROM sqlite_schema WHERE type='table'")
      .all()
      .map((r) => r.name)
    for (const table of ['visitors', 'sessions_v2', 'candidates']) {
      if (!tables.includes(table)) throw new RestoreError('실랜디 30의 2.x 백업이 필요합니다.')
    }
    const count = (sql: string) => Number(snapshot.prepare(sql).get()?.n)
    const people = count('SELECT count(id) AS n FROM visitors')
    const runs = count('SELECT count(id) AS n FROM sessions_v2')
    const running = count('SELECT count(id) AS n FROM sessions_v2 WHERE ended IS NULL')
    const sharedDays = tables.includes('study_inputs')
      ? count('SELECT count(day) AS n FROM study_inputs')
      : 0
    if (
      snapshot
        .prepare(
          `SELECT owner FROM sessions_v2 WHERE NOT json_valid(content)
        OR NOT json_valid(reveals) OR json_extract(content,'$.problemId') IS NOT problem
        UNION ALL SELECT owner FROM candidates WHERE NOT json_valid(content) LIMIT 1`,
        )
        .get()
    )
      throw new RestoreError('저장된 문제 또는 풀이 기록을 읽을 수 없습니다.')
    // Snapshots taken before common exercises existed have no study_inputs table.
    if (
      tables.includes('study_inputs') &&
      snapshot
        .prepare(
          `SELECT day FROM study_inputs WHERE NOT json_valid(content)
       OR json_extract(content,'$.studyDay') IS NOT day LIMIT 1`,
        )
        .get()
    )
      throw new RestoreError('날짜별 공통 문제를 확인하세요.')
    return { people, runs, running, sharedDays }
  } finally {
    snapshot.close()
  }
}

function restore(args: string[]) {
  if (!(args.length === 1 || (args.length === 3 && args[1] === '--to' && args[2])) || !args[0])
    throw new RestoreError('사용법  node server/dist/restore.js 백업.db [--to 새폴더]')
  const source = resolve(args[0])
  requireSnapshot(source)
  const staging = mkdtempSync(join(tmpdir(), 'solandi-restore-'))
  try {
    const draft = join(staging, 'copy.db')
    copyFileSync(source, draft, constants.COPYFILE_EXCL)
    chmodSync(draft, 0o600)
    const report = inspect(draft)
    const sha = digest(draft)
    requireSnapshot(source)
    if (sha !== digest(source)) throw new RestoreError('검사 중 원본이 변경됐습니다.')
    console.log(
      `계정 ${report.people}개 · 풀이 ${report.runs}건 · 진행 중 ${report.running}건 · 공통 문제 ${report.sharedDays}일`,
    )
    console.log('SHA-256 ' + sha)
    if (!args[2]) {
      console.log('검사 완료. 복원 폴더를 만들려면 --to 뒤에 새 경로를 지정하세요.')
      return
    }
    const dir = resolve(args[2])
    const target = join(dir, 'solandi.db')
    if (existsSync(dir)) throw new RestoreError('이미 있는 폴더나 파일은 사용할 수 없습니다.')
    mkdirSync(dir, { mode: 0o700 })
    let wrote = false
    try {
      copyFileSync(draft, target, constants.COPYFILE_EXCL)
      wrote = true
      chmodSync(target, 0o600)
      if (digest(target) !== sha) throw new RestoreError('복원된 파일이 백업과 다릅니다.')
    } catch (err) {
      if (wrote) unlinkSync(target)
      try {
        rmdirSync(dir)
      } catch {
        /* Never remove unexpected contents. */
      }
      throw err
    }
    console.log(
      '새 폴더에 solandi.db를 복원했습니다. 기존 서비스를 중지한 뒤 SILVER_DATA를 새 폴더로 지정하세요.',
    )
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}
try {
  restore(process.argv.slice(2))
} catch (error) {
  console.error(
    error instanceof RestoreError
      ? error.message
      : '백업을 복원하지 못했습니다. 파일 형식과 경로, 권한 및 여유 공간을 확인하세요.',
  )
  process.exitCode = 1
}
