import { useState, type FormEvent, type ReactNode } from 'react'
import { ArrowDownTrayIcon, CheckIcon } from '@heroicons/react/24/outline'
import { publish, type Practice } from '../hooks/usePractice'
import { usePrefs, exportSettings } from '../store/settings'
import { aliasPattern, handlePattern, tagPattern, readSettings } from '../utils/preferences'
import { api } from '../utils/api'
import { askPermission } from '../utils/notifications'
import { playAlarm } from '../utils/alarm'

function labelTags(raw: string) {
  const tags = raw.trim() ? raw.trim().split(/[\s,]+/) : []
  if (tags.length > 6 || !tags.every((t) => tagPattern.test(t)))
    throw Error('태그는 영문, 숫자, 밑줄을 사용해 6개까지 지정할 수 있습니다.')
  return [...new Set(tags)]
}
function Options({ app }: { app: Practice }) {
  const { settings: s, config, report, setSuccess, setError } = app
  const update = usePrefs((state) => state.update)
  const [volume, setVolume] = useState(s.volume)
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (name: string) => String(form.get(name) || '').trim()
    const on = (name: string) => form.get(name) === 'on'
    const name = value('name'),
      bojHandle = value('bojHandle')
    setError('')
    try {
      if (!aliasPattern.test(name))
        throw Error('별명은 한글, 영문, 숫자, 밑줄과 붙임표를 사용해 1~20자로 입력하세요.')
      if (!handlePattern.test(bojHandle)) throw Error('백준 아이디는 영문, 숫자, 밑줄만 입력하세요.')
      const includeTags = labelTags(value('includeTags')),
        excludeTags = labelTags(value('excludeTags'))
      if (includeTags.some((t) => excludeTags.includes(t)))
        throw Error('같은 태그를 포함과 제외에 함께 입력했습니다.')
      if (on('desktop')) await askPermission()
      update({
        name,
        bojHandle,
        includeTags,
        excludeTags,
        excludeSolved: on('excludeSolved'),
        excludeTried: on('excludeTried'),
        language: value('language') === 'any' ? 'any' : 'ko',
        defaultDurationMin: Number(value('duration')),
        extendStepMin: Number(value('extend')),
        hideTier: on('hideTier'),
        hideTags: on('hideTags'),
        autoReveal: on('autoReveal'),
        autoStartOnOpen: on('autoStartOnOpen'),
        sound: on('sound'),
        volume,
        desktop: on('desktop'),
        discord: config.hasDiscordWebhook && on('discord'),
        historyLimit: Number(value('limit')),
      })
      setSuccess('설정을 저장했습니다.')
    } catch (e) {
      report(e)
    }
  }
  const toggle = (name: keyof typeof s, title: ReactNode) => (
    <label className="toggle">
      <input type="checkbox" defaultChecked={!!s[name]} name={name} />
      {title}
    </label>
  )
  return (
    <form className="stack" onSubmit={save}>
      <div className="card stack">
        <h2>연습 환경</h2>
        <div className="columns">
          <label>
            별명
            <input name="name" defaultValue={s.name} maxLength={20} required />
          </label>
          <label>
            백준 아이디 (선택)
            <input name="bojHandle" maxLength={30} defaultValue={s.bojHandle} autoComplete="off" />
          </label>
          <label>
            기본 시간 (분)
            <input
              name="duration"
              type="number"
              min="1"
              max="180"
              defaultValue={s.defaultDurationMin}
              required
            />
          </label>
          <label>
            연장 단위 (분)
            <input name="extend" type="number" min="1" max="30" defaultValue={s.extendStepMin} required />
          </label>
        </div>
        <p>
          별명은 순위에 참여하거나 Discord 알림을 사용할 때 공개됩니다. 진행 중인 풀이의 별명과 기본 시간은
          그대로 유지됩니다.
        </p>
        {toggle('hideTier', '난이도 가리기')}
        {toggle('hideTags', '처음에는 알고리즘 유형 가리기')}
        {toggle('autoReveal', '풀이 15분 뒤 유형 자동 공개')}
        <p className="small">유형을 처음부터 보거나 자동으로 공개해도 해결 점수에서 2점을 뺍니다.</p>
        {toggle('autoStartOnOpen', '백준 문제를 열 때 자동 시작')}
      </div>
      <div className="card stack">
        <h2>실버 랜덤 검색</h2>
        <p>아이디를 지정하면 검색 조건과 제출 조회에 사용하며 solved.ac로 전송됩니다.</p>
        <div className="columns">
          <label>
            문제 언어
            <select name="language" defaultValue={s.language}>
              <option value="ko">한국어</option>
              <option value="any">전체</option>
            </select>
          </label>
          <label>
            최근 문제 제외 수
            <input type="number" name="limit" min={1} max={200} defaultValue={s.historyLimit} required />
          </label>
          <label>
            포함 태그
            <input
              name="includeTags"
              defaultValue={s.includeTags.join(', ')}
              maxLength={320}
              placeholder="예) dp, math"
            />
          </label>
          <label>
            제외 태그
            <input
              name="excludeTags"
              defaultValue={s.excludeTags.join(', ')}
              maxLength={320}
              placeholder="예) greedy"
            />
          </label>
        </div>
        {toggle('excludeSolved', '이미 해결한 문제 제외')}
        {toggle('excludeTried', '시도한 문제 제외')}
        <button
          disabled={!s.recentProblemIds.length}
          type="button"
          onClick={() => {
            update({ recentProblemIds: [] })
            setSuccess('최근 출제 목록을 비웠습니다. 풀이 기록은 유지됩니다.')
          }}
        >
          최근 출제 목록 비우기 ({s.recentProblemIds.length})
        </button>
      </div>
      <div className="card stack">
        <h2>시간 종료 알림</h2>
        {toggle('sound', '알림음 재생')}
        <div className="row apart">
          <label>
            크기 {Math.round(volume * 100)}%
            <input
              type="range"
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              min={0}
              max={1}
              step={0.01}
            />
          </label>
          <button type="button" onClick={() => playAlarm(volume)}>
            미리 듣기
          </button>
        </div>
        {toggle('desktop', '브라우저 알림 사용')}
        <p>
          연습장이나 미니 창이 하나 이상 열려 있어야 합니다. 백그라운드에서는 알림이 늦어질 수 있습니다.
        </p>
        {config.hasDiscordWebhook ? (
          <div className="stack inset">
            {toggle('discord', '새 풀이의 진행 상황을 서버의 Discord 채널에 전송')}
            <p>
              별명, 문제 번호, 시작·종료, 5분 전과 만료 시각, 결과, 점수가 공유됩니다. 개인 메모는 보내지
              않습니다.
            </p>
            <button
              type="button"
              onClick={async () => {
                if (!confirm('스터디 Discord 채널에 연결 확인 메시지 한 건을 보낼까요?')) return
                try {
                  await api('webhook/discord/test', {})
                  setSuccess('연결 확인 메시지를 보냈습니다.')
                } catch (e) {
                  report(e)
                }
              }}
            >
              Discord 연결 확인 메시지 보내기
            </button>
          </div>
        ) : (
          <p className="small">이 서버는 Discord 알림을 사용하지 않습니다.</p>
        )}
      </div>
      <button className="primary save large">
        <CheckIcon />
        연습 설정 저장
      </button>
    </form>
  )
}

type FilePicker = Window & {
  showSaveFilePicker?: (o: { suggestedName: string }) => Promise<FileSystemFileHandle>
}
function Files({ app, reset }: { app: Practice; reset: () => void }) {
  const { file, attach, settings, update } = usePrefs()
  const { report, setSuccess } = app
  function download() {
    const url = URL.createObjectURL(new Blob([exportSettings(settings)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'silver-settings.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
  async function restore(file: File) {
    try {
      if (file.size > 65536) throw Error('설정 파일은 64KB까지 지원합니다.')
      const imported = readSettings(await file.text())
      if (!confirm('저장된 연습 설정을 바꾸고 공유와 데스크톱 알림을 끌까요?')) return
      attach(null)
      update(imported)
      reset()
      setSuccess('설정을 가져왔습니다.')
    } catch (e) {
      report(e)
    }
  }
  async function sync() {
    if (file) {
      attach(null)
      return
    }
    if (!confirm('저장할 설정 파일을 선택하세요. 선택한 파일은 현재 설정과 이후 변경 내용으로 덮어씁니다.'))
      return
    try {
      const selected = await (window as FilePicker).showSaveFilePicker?.({
        suggestedName: 'silver-settings.json',
      })
      if (selected) attach(selected)
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) report(e)
    }
  }
  return (
    <section className="card stack">
      <h2>저장된 설정</h2>
      <p>백준 아이디와 최근 문제 목록을 포함합니다. 공유 동의와 복구 코드는 파일에 보관하지 않습니다.</p>
      <button onClick={download}>
        <ArrowDownTrayIcon />
        설정 파일 저장
      </button>
      <label>
        설정 가져오기
        <input
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void restore(f)
            e.target.value = ''
          }}
        />
      </label>
      {'showSaveFilePicker' in window && (
        <button onClick={sync}>
          {file ? file.name + ' 동기화 끄기' : '이 창에서 설정 파일 자동 저장'}
        </button>
      )}
    </section>
  )
}

function Identity({ app }: { app: Practice }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const { report } = app
  async function run(kind: 'recovery' | 'restore' | 'logout' | 'erase', restore?: string) {
    if (busy) return
    const confirmText = {
      recovery: '새 코드를 만들면 이전 코드는 무효가 됩니다. 계속할까요?',
      restore: '이 브라우저를 다른 기록으로 연결합니다. 현재 계정의 복구 코드를 보관했나요?',
      logout: '쿠키와 기기 설정을 제거합니다. 다시 보려면 복구 코드가 필요합니다. 연결을 끊을까요?',
      erase: '모든 기기에서 이 계정의 풀이, 메모, 순위와 복구 코드를 영구 삭제합니다. 계속할까요?',
    }
    if (!confirm(confirmText[kind])) return
    if (kind === 'erase' && prompt('삭제하려면 기록 삭제를 입력하세요.') !== '기록 삭제') return
    setBusy(true)
    try {
      if (kind === 'recovery') {
        setCode((await api<{ restore: string }>('session/recovery', {})).restore)
        return
      }
      if (kind === 'restore') await api('session', { restore })
      else await api('session/' + kind, kind === 'erase' ? { confirm: '기록 삭제' } : {})
      publish(true)
      try {
        localStorage.removeItem('solandi:settings')
        Object.keys(sessionStorage)
          .filter((key) => key.startsWith('solandi:note:'))
          .forEach((key) => sessionStorage.removeItem(key))
      } catch {
        /* restricted storage */
      }
      location.replace('/')
    } catch (e) {
      report(e)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="card stack">
      <h2>기록과 복구</h2>
      <p>
        이 브라우저의 쿠키로 기록을 찾습니다. 쿠키를 지우거나 다른 기기에서 열기 전에 개인 복구 코드를
        만들어 안전하게 보관하세요.
      </p>
      <button disabled={busy} onClick={() => run('recovery')}>
        복구 코드 새로 발급
      </button>
      {code && (
        <div className="stack inset">
          <p>
            이 화면을 벗어나면 다시 표시되지 않습니다. 코드를 가진 사람은 기록을 열고 삭제할 수 있습니다.
          </p>
          <label>
            내 복구 코드
            <input readOnly onFocus={(e) => e.target.select()} value={code} />
          </label>
          <button onClick={() => setCode('')}>보관 완료</button>
        </div>
      )}
      <form
        className="stack tight"
        onSubmit={(event) => {
          event.preventDefault()
          void run('restore', String(new FormData(event.currentTarget).get('restore')))
        }}
      >
        <label>
          기존 복구 코드
          <input required name="restore" minLength={43} maxLength={43} type="password" autoComplete="off" />
        </label>
        <button disabled={busy}>기존 기록 연결</button>
      </form>
      <hr />
      <a className="button" href="/api/runs/export" download>
        <ArrowDownTrayIcon />내 기록 JSON 저장
      </a>
      <p>보관용 JSON에는 메모와 아이디가 포함됩니다. 로그인이나 서버 복원에는 복구 코드를 사용하세요.</p>
      <button disabled={busy} onClick={() => run('logout')}>
        이 브라우저 연결 끊기
      </button>
      <button className="danger" disabled={busy} onClick={() => run('erase')}>
        내 서버 기록 영구 삭제
      </button>
    </section>
  )
}

export default function SettingsPanel({ app }: { app: Practice }) {
  const [key, setKey] = useState(0)
  const { settings, update } = usePrefs()
  return (
    <>
      <div className="heading">
        <div>
          <span className="eyebrow">PREFERENCES</span>
          <h1>설정</h1>
        </div>
        <label className="theme">
          화면
          <select
            aria-label="화면"
            value={settings.theme}
            onChange={(e) => update({ theme: e.target.value as typeof settings.theme })}
          >
            <option value="system">기기 설정</option>
            <option value="light">밝게</option>
            <option value="dark">어둡게</option>
          </select>
        </label>
      </div>
      <div className="layout settings">
        <Options key={key} app={app} />
        <aside className="stack">
          <Identity app={app} />
          <Files app={app} reset={() => setKey((k) => k + 1)} />
        </aside>
      </div>
    </>
  )
}
