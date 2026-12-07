export type ExpressAttemptModality = 'direct' | 'pix' | 'carne'

// Only opaque attemptKey and minimal non-sensitive store/account/modality context are persisted locally.
// NEVER store PIN, authorization token, customer CPF, prices, or sensitive sale data here.
export type StoredExpressAttemptRef = {
  attemptKey: string
  storeId: number
  userId?: string | null
  modality: ExpressAttemptModality
  createdAt: string
}

const STORAGE_PREFIX = 'mb_optical_express_attempt_v1'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function normalizeUserScope(userId?: string | null): string | null {
  if (typeof userId !== 'string') return null
  const trimmed = userId.trim()
  return UUID_RE.test(trimmed) ? trimmed : null
}

function buildStorageKey(storeId: number, userId?: string | null) {
  const scopedUser = normalizeUserScope(userId)
  return scopedUser ? `${STORAGE_PREFIX}:${storeId}:${scopedUser}` : `${STORAGE_PREFIX}:${storeId}`
}

export function readStoredExpressAttemptRef(
  storeId: number,
  storage: Pick<Storage, 'getItem'> | null | undefined = typeof window !== 'undefined' ? window.localStorage : null,
  userId?: string | null
): StoredExpressAttemptRef | null {
  if (!storage || !Number.isSafeInteger(storeId) || storeId <= 0) return null
  const scopedUser = normalizeUserScope(userId)
  try {
    const raw = storage.getItem(buildStorageKey(storeId, scopedUser))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredExpressAttemptRef>
    if (
      typeof parsed.attemptKey !== 'string'
      || !UUID_RE.test(parsed.attemptKey)
      || Number(parsed.storeId) !== storeId
      || (parsed.modality !== 'direct' && parsed.modality !== 'pix' && parsed.modality !== 'carne')
      || typeof parsed.createdAt !== 'string'
    ) {
      return null
    }
    if (scopedUser && parsed.userId && parsed.userId !== scopedUser) {
      return null
    }
    return {
      attemptKey: parsed.attemptKey,
      storeId,
      userId: scopedUser ?? (typeof parsed.userId === 'string' && UUID_RE.test(parsed.userId) ? parsed.userId : null),
      modality: parsed.modality,
      createdAt: parsed.createdAt,
    }
  } catch {
    return null
  }
}

export function writeStoredExpressAttemptRef(
  ref: StoredExpressAttemptRef,
  storage: Pick<Storage, 'setItem'> | null | undefined = typeof window !== 'undefined' ? window.localStorage : null
): boolean {
  if (!storage || !Number.isSafeInteger(ref.storeId) || ref.storeId <= 0 || !UUID_RE.test(ref.attemptKey)) {
    return false
  }
  const scopedUser = normalizeUserScope(ref.userId)
  const minimal: StoredExpressAttemptRef = {
    attemptKey: ref.attemptKey,
    storeId: ref.storeId,
    ...(scopedUser ? { userId: scopedUser } : {}),
    modality: ref.modality,
    createdAt: ref.createdAt,
  }
  try {
    storage.setItem(buildStorageKey(ref.storeId, scopedUser), JSON.stringify(minimal))
    return true
  } catch {
    return false
  }
}

export function clearStoredExpressAttemptRef(
  storeId: number,
  storage: Pick<Storage, 'removeItem'> | null | undefined = typeof window !== 'undefined' ? window.localStorage : null,
  userId?: string | null
) {
  if (!storage || !Number.isSafeInteger(storeId) || storeId <= 0) return
  try {
    storage.removeItem(buildStorageKey(storeId, userId))
  } catch {
    // ignore storage errors
  }
}
