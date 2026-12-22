import { useState, useEffect } from 'react'
import type { Run } from 'shared/types'
import { acknowledgeNote } from '../utils/continuity'

type Draft = { base: string; notes: string }
export function useNotes(run: Run) {
  const storageKey = 'solandi:note:' + run.id
  const [draft, setDraft] = useState<Draft | null>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null')
      return typeof saved?.base === 'string' && typeof saved?.notes === 'string' ? saved : null
    } catch {
      return null
    }
  })
  const [warning, setWarning] = useState('')
  function change(text: string) {
    const next = run.notes === text ? null : { notes: text, base: draft?.base ?? run.notes }
    setDraft(next)
    try {
      if (next) sessionStorage.setItem(storageKey, JSON.stringify(next))
      else sessionStorage.removeItem(storageKey)
    } catch {
      setWarning('이 창을 닫기 전에 메모를 저장해 주세요.')
    }
  }
  useEffect(() => {
    if (draft && run.notes === draft.notes) {
      setDraft(null)
      acknowledgeNote(run.id, run.notes)
    }
  }, [draft, run.id, run.notes])
  const conflict = !!draft && run.notes !== draft.base && run.notes !== draft.notes
  return {
    notes: draft?.notes ?? run.notes,
    change,
    conflict,
    warning,
    check: () => !conflict || confirm('다른 창에서 저장한 메모를 이 창의 내용으로 바꿀까요?'),
  }
}
