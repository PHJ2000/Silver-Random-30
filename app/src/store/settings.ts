import { create } from 'zustand'
import { normalize, type Settings } from '../utils/preferences'

const key = 'solandi:settings'
type Snapshot = { settings: Settings; file: FileSystemFileHandle | null; error: string }
type Store = Snapshot & {
  update: (patch: Partial<Settings>) => void
  attach: (file: FileSystemFileHandle | null, error?: string) => void
}
function load(): Snapshot {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || '{}')
    const legacy = raw?.version !== 2
    const settings = normalize(raw?.state?.settings, legacy)
    // Remove secrets and obsolete fields from the old store on first use.
    if (legacy) persist(settings)
    return { settings, file: null, error: '' }
  } catch {
    return { settings: normalize({}), file: null, error: '이 기기에서 이전 설정을 불러올 수 없습니다.' }
  }
}
function persist(settings: Settings) {
  localStorage.setItem(key, JSON.stringify({ version: 2, state: { settings } }))
}
export const usePrefs = create<Store>((set, get) => ({
  ...load(),
  update: (patch) => {
    const settings = normalize({ ...get().settings, ...patch })
    try {
      persist(settings)
      set({ settings, error: '' })
    } catch {
      set({ settings, error: '설정을 이 창에만 적용했습니다. 브라우저의 저장 공간을 확인하세요.' })
    }
  },
  attach: (file, error = '') => set({ file, error }),
}))
export function exportSettings(settings: Settings) {
  return JSON.stringify(normalize(settings, true), null, 2)
}
export function remember(id: number) {
  const { settings, update } = usePrefs.getState()
  update({ recentProblemIds: [id, ...settings.recentProblemIds] })
}
window.addEventListener('storage', (event) => {
  if (event.key === key) usePrefs.setState({ settings: load().settings })
})
