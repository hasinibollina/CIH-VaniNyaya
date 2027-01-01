import type { DraftState } from '../types'

const LEGACY_IDB_NAME = 'vaninyaya_draft_db'
const SESSION_DRAFT_KEY = 'vaninyaya_active_session'

function purgeLegacyIndexedDb(): void {
  try {
    if (typeof indexedDB !== 'undefined') {
      indexedDB.deleteDatabase(LEGACY_IDB_NAME)
    }
  } catch {
    // Ignore storage cleanup errors in restricted browser contexts
  }
}

export async function loadDraft(): Promise<DraftState | null> {
  purgeLegacyIndexedDb()
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return null
    }
    const raw = window.sessionStorage.getItem(SESSION_DRAFT_KEY)
    if (!raw) return null
    return JSON.parse(raw) as DraftState
  } catch {
    return null
  }
}

export async function saveDraft(draft: DraftState): Promise<void> {
  // Keep data isolated strictly to the active browser tab session (never persisted across sessions)
  const sanitized: DraftState = {
    ...draft,
    updatedAt: Date.now(),
  }
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(SESSION_DRAFT_KEY, JSON.stringify(sanitized))
    }
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export async function clearDraft(): Promise<void> {
  purgeLegacyIndexedDb()
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(SESSION_DRAFT_KEY)
    }
  } catch {
    // Ignore
  }
}
