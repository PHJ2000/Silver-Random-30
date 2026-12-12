import { useEffect, useRef } from 'react'
import { usePrefs, exportSettings } from '../store/settings'

// Serialize writes. A newly chosen setting must be the final contents on disk.
export function useSettingsFileSync() {
  const { settings, file, attach } = usePrefs()
  const last = useRef(Promise.resolve())
  useEffect(() => {
    if (!file) return
    const timer = setTimeout(() => {
      last.current = last.current
        .then(async () => {
          if (usePrefs.getState().file !== file) return
          const writable = await file.createWritable()
          try {
            await writable.write(exportSettings(settings))
            await writable.close()
          } catch (e) {
            await writable.abort().catch(() => undefined)
            throw e
          }
        })
        .catch(() => {
          if (usePrefs.getState().file === file)
            attach(null, '파일 동기화가 중지됐습니다. 권한과 저장 공간을 확인하세요.')
        })
    }, 300)
    return () => clearTimeout(timer)
  }, [settings, file, attach])
}
