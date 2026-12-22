// Keep only a pointer and the current local output in this tab. The server
// authenticates every restore and remains authoritative for time and scores.
const pointer = 'solandi:current'
const output = 'solandi:output:'

export function currentRun(): string | null {
  try {
    const id = sessionStorage.getItem(pointer)
    return id && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
      ? id
      : null
  } catch {
    return null
  }
}

export function rememberRun(id: string | null, active: boolean) {
  try {
    const previous = currentRun()
    if (previous && (previous !== id || !active)) sessionStorage.removeItem(output + previous)
    if (id) sessionStorage.setItem(pointer, id)
    else sessionStorage.removeItem(pointer)
  } catch {
    // The server can still recover an in-progress timer without browser storage.
  }
}

export function draftOutput(id: string) {
  try {
    const draft = sessionStorage.getItem(output + id) || ''
    return draft.length <= 1500 ? draft : ''
  } catch {
    return ''
  }
}

export function saveOutput(id: string, value: string) {
  try {
    if (value) sessionStorage.setItem(output + id, value)
    else sessionStorage.removeItem(output + id)
    return true
  } catch {
    // Avoid restoring a stale answer after a quota error.
    try {
      sessionStorage.removeItem(output + id)
    } catch {
      // Access to this storage may be disabled entirely.
    }
    return false
  }
}

export function clearPracticeTab() {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key === pointer || key.startsWith(output) || key.startsWith('solandi:note:'))
        sessionStorage.removeItem(key)
    }
  } catch {
    // Storage may be disabled independently of cookies.
  }
}

// A response can arrive after the next edit. Only discard the text the
// server just accepted, even when the worklog remounts in review mode.
export function acknowledgeNote(id: string, saved: string) {
  const key = 'solandi:note:' + id
  try {
    const draft = JSON.parse(sessionStorage.getItem(key) || 'null')
    if (draft?.notes === saved) sessionStorage.removeItem(key)
  } catch {
    // Keep any unrecognized draft intact.
  }
}
