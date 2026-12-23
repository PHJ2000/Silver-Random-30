import { mkdirSync, cpSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Only use an unused directory so a build can never include an existing study database.
const root = fileURLToPath(new URL('../', import.meta.url))
const name = process.argv[2] || 'release'
const dest = path.resolve(root, name)
if (existsSync(dest)) throw Error('새 출력 경로를 지정하세요. npm run stage -- release-2')
mkdirSync(dest, { mode: 0o700 })
for (const file of [
  'README.md',
  'LICENSE',
  '.env.example',
  'app/dist',
  'server/dist',
  'server/package.json',
  'server/package-lock.json',
]) {
  cpSync(path.join(root, file), path.join(dest, file), { recursive: true })
}
const lock = JSON.parse(readFileSync(path.join(root, 'app/package-lock.json'), 'utf8'))
const entries = []
for (const [folder, meta] of Object.entries(lock.packages)) {
  if (!folder || meta.dev || folder.includes('@types/')) continue
  const full = path.join(root, 'app', folder)
  const license = readdirSync(full).find((f) => /^licen[cs]e(\..*)?$/i.test(f))
  if (!license) throw Error(folder + ' 라이선스를 확인하세요.')
  entries.push(
    folder.slice('node_modules/'.length) +
      ' ' +
      meta.version +
      '\n' +
      readFileSync(path.join(full, license), 'utf8'),
  )
}
writeFileSync(path.join(dest, 'APP-LICENSES.txt'), entries.join('\n\n'))
// Pin the source link when packaging a checkout. A source ZIP can be built
// without Git and must not inherit an unrelated parent repository's revision.
function sourceLink() {
  const repo = 'https://github.com/PHJ2000/Silver-Random-30'
  if (!existsSync(path.join(root, '.git'))) return repo
  const git = spawnSync('git', ['rev-parse', '--verify', 'HEAD'], {
    cwd: root,
    timeout: 3000,
    encoding: 'utf8',
  })
  const commit = git.stdout?.trim()
  return git.status === 0 && /^[0-9a-f]{40}$/.test(commit) ? repo + '/tree/' + commit : repo
}

writeFileSync(
  path.join(dest, '시작하기.txt'),
  [
    '실랜디 30 · 실행용 패키지',
    'Node.js 24를 권장합니다. 이 폴더에서 아래 명령을 실행하세요.',
    '서버 모듈도 함께 받은 경우 바로 2번부터 진행합니다.',
    '',
    '1. npm ci --prefix server --omit=dev --ignore-scripts',
    '2. node server/dist/index.js',
    '3. 브라우저에서 http://localhost:8080 열기',
    '',
    '같은 서버의 스터디에서는 연습장의 오늘의 공통 문제를 선택하세요.',
    '기록을 옮기기 전에 README의 2.x 백업 검사와 복원 절차를 확인하세요.',
    '종료는 터미널에서 Ctrl+C입니다. 기록은 data 폴더에 저장됩니다.',
    '압축을 풀어 쓰기 가능한 개인 폴더에서 실행하세요. 설정에서 개인 복구 코드를 보관하세요.',
    'README.md의 설치와 빌드, 개발, Docker 절차는 전체 소스 저장소용입니다.',
    sourceLink(),
  ].join('\n'),
)
console.log('실행 파일 준비 완료 · ' + dest)
