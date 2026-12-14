import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowTopRightOnSquareIcon,
  ArrowUturnLeftIcon,
  PlayIcon,
  PauseIcon,
  PlusIcon,
  ClockIcon,
} from '@heroicons/react/24/solid'
import type { Practice } from '../hooks/usePractice'
import { usePrefs } from '../store/settings'
import { display } from '../utils/time'
import { wakeAudio } from '../utils/alarm'

export default function TimerPanel({
  app,
  ms,
  mini = false,
}: {
  app: Practice
  ms: number
  mini?: boolean
}) {
  const { busy, act, start, state, settings, config } = app
  const run = state?.active,
    draw = state?.draw
  const { defaultDurationMin: duration, extendStepMin: extra } = settings
  const update = usePrefs((s) => s.update)
  const paused = run?.deadline === null,
    ended = !!run && ms === 0
  const progress = ms / (run ? run.durationSec * 1000 : duration * 60000)
  const label = ended
    ? '시간 종료'
    : paused
      ? '일시 정지'
      : run
        ? '집중 중'
        : draw
          ? '시작 전'
          : '연습 시간'
  const share = config.weeklyReport
    ? '주간 상위 10명의 별명과 성적은 Discord에도 올라갑니다.'
    : '주간 순위에 별명과 성적이 표시됩니다.'
  const edit = (type: 'pause' | 'resume' | 'extend' | 'reset') => {
    if (!run || busy) return
    if (
      type === 'reset' &&
      !confirm('현재 시간을 처음으로 돌리고 일시 정지할까요? 메모와 열어 본 힌트는 남습니다.')
    )
      return
    if (type === 'resume' && settings.sound) wakeAudio()
    if (type === 'extend') void act(run, { type, minutes: extra })
    else void act(run, { type })
  }
  useEffect(() => {
    if (!run) return
    const onKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.isComposing
      )
        return
      if (
        event.target instanceof HTMLElement &&
        event.target.closest('button, input, textarea, a, select, summary, [contenteditable]')
      )
        return
      if (event.code === 'Space' && !ended) {
        event.preventDefault()
        edit(paused ? 'resume' : 'pause')
      } else if (event.code === 'KeyR') edit('reset')
      else if (event.code === 'KeyE') edit('extend')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  return (
    <section id="timer" className={'card timer' + (ended ? ' expired' : '')} aria-label="풀이 시간">
      <div className="row apart">
        {mini ? (
          <h1>{run?.problem.titleKo || '실랜디 30'}</h1>
        ) : (
          <h2>
            <ClockIcon /> 타이머
          </h2>
        )}
        {mini ? (
          <Link to="/" className="small">
            연습장
          </Link>
        ) : (
          <button
            className="plain small"
            onClick={() => {
              window.open('/mini', 'solandi-timer', 'popup,width=390,height=590')
            }}
          >
            미니 창 <ArrowTopRightOnSquareIcon />
          </button>
        )}
      </div>
      <div className="dial">
        <svg aria-hidden="true" viewBox="0 0 240 240" fill="none">
          <circle cx="120" cy="120" r="111" strokeWidth="8" className="ring-bg" />
          <circle
            cx="120"
            cy="120"
            r="111"
            strokeWidth="8"
            strokeLinecap="round"
            className="ring"
            strokeDasharray="100"
            pathLength="100"
            strokeDashoffset={100 * (1 - progress)}
            transform="rotate(-90 120 120)"
          />
          {Array.from({ length: 60 }, (_, i) => (
            <path
              key={i}
              d={i % 5 === 0 ? 'M120 20v7' : 'M120 20v3'}
              strokeWidth="1.4"
              transform={'rotate(' + i * 6 + ' 120 120)'}
              className="tick"
            />
          ))}
        </svg>
        <div>
          <span className="eyebrow" role="status">
            {label}
          </span>
          <strong role="timer" aria-label="남은 시간">
            {display(ms)}
          </strong>
          <small>{run ? Math.round(run.durationSec / 60) + '분 세션' : '분 / 초'}</small>
        </div>
      </div>
      {run ? (
        <div className="stack tight">
          <div className="row even">
            <button
              className="primary"
              onClick={() => edit(paused ? 'resume' : 'pause')}
              disabled={ended || busy}
            >
              {paused ? <PlayIcon /> : <PauseIcon />}
              {paused ? '이어서 풀기' : '일시 정지'}
            </button>
            <button disabled={busy || run.durationSec + extra * 60 > 14400} onClick={() => edit('extend')}>
              <PlusIcon />
              {extra}분
            </button>
            <button
              disabled={busy}
              title="시간 초기화"
              aria-label="시간 초기화"
              onClick={() => edit('reset')}
            >
              <ArrowUturnLeftIcon />
            </button>
          </div>
          {ended ? (
            <p role="status">
              시간이 끝났습니다. 결과를 남기거나 시간을 연장하세요. 주간 순위에는 반영되지 않습니다.
            </p>
          ) : run.sharing ? (
            <p>30분 도전 중입니다. 시간을 조정하거나 멈추면 개인 연습으로 전환됩니다.</p>
          ) : (
            <p>개인 연습으로 기록됩니다.</p>
          )}
          {(run.sharing || run.notifications) && (
            <button className="plain small" disabled={busy} onClick={() => act(run, { type: 'unshare' })}>
              순위 공개와 Discord 전송 중단
            </button>
          )}
          {!mini && (
            <div className="shortcuts">
              <kbd>Space</kbd> 정지·재개 <kbd>E</kbd> 연장 <kbd>R</kbd> 초기화
            </div>
          )}
        </div>
      ) : mini ? (
        <p>연습장에서 문제를 고르고 시작하세요.</p>
      ) : (
        <div className="stack tight">
          <div className="row even durations">
            {[15, 30, 45, 60].map((n) => (
              <button
                aria-pressed={duration === n}
                disabled={busy}
                key={n}
                onClick={() => update({ defaultDurationMin: n })}
              >
                {n}분
              </button>
            ))}
          </div>
          {duration === 30 ? (
            <label className="toggle">
              <input
                type="checkbox"
                checked={settings.sharing}
                onChange={(e) => update({ sharing: e.target.checked })}
              />
              주간 순위 참여 <span className="small">{settings.name}</span>
            </label>
          ) : (
            <p className="small">30분을 선택하면 주간 순위에 참여할 수 있어요.</p>
          )}
          {duration === 30 && settings.sharing && <p className="small">{share}</p>}
          {config.hasDiscordWebhook && settings.discord && (
            <p>시작·남은 시간·결과를 Discord로 전송합니다.</p>
          )}
          {draw ? (
            <button
              className="primary large"
              onClick={start}
              disabled={busy || (!!draw.problem.studyDay && draw.problem.studyDay !== state?.daily.day)}
            >
              <PlayIcon />
              {duration}분 시작
            </button>
          ) : (
            <p className="tip">문제를 고른 뒤 시작해 주세요.</p>
          )}
          <Link to="/settings" className="small center">
            시간과 알림 설정
          </Link>
        </div>
      )}
    </section>
  )
}
