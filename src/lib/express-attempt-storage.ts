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

function parseStoredEntry(
  candidate: unknown,
  storeId: number,
  scopedUser: string | null
): StoredExpressAttemptRef | null {
  if (!candidate || typeof candidate !== 'object') return null
  const parsed = candidate as Partial<StoredExpressAttemptRef>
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
}

export function readAllStoredExpressAttemptRefs(
  storeId: number,
  storage: Pick<Storage, 'getItem'> | null | undefined = typeof window !== 'undefined' ? window.localStorage : null,
  userId?: string | null
): StoredExpressAttemptRef[] {
  if (!storage || !Number.isSafeInteger(storeId) || storeId <= 0) return []
  const scopedUser = normalizeUserScope(userId)
  try {
    const raw = storage.getItem(buildStorageKey(storeId, scopedUser))
    if (!raw) return []
    const parsedJson = JSON.parse(raw) as unknown
    const items = Array.isArray(parsedJson) ? parsedJson : [parsedJson]
    const seen = new Set<string>()
    const valid: StoredExpressAttemptRef[] = []
    for (const item of items) {
      const normalized = parseStoredEntry(item, storeId, scopedUser)
      if (!normalized || seen.has(normalized.attemptKey)) continue
      seen.add(normalized.attemptKey)
      valid.push(normalized)
    }
    return valid
  } catch {
    return []
  }
}

export function readStoredExpressAttemptRef(
  storeId: number,
  storage: Pick<Storage, 'getItem'> | null | undefined = typeof window !== 'undefined' ? window.localStorage : null,
  userId?: string | null
): StoredExpressAttemptRef | null {
  return readAllStoredExpressAttemptRefs(storeId, storage, userId)[0] ?? null
}

export function writeStoredExpressAttemptRef(
  ref: StoredExpressAttemptRef,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined = typeof window !== 'undefined' ? window.localStorage : null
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
    const existing = typeof storage.getItem === 'function'
      ? readAllStoredExpressAttemptRefs(ref.storeId, storage, scopedUser).filter(
          (entry) => entry.attemptKey !== minimal.attemptKey
        )
      : []
    const nextList = [minimal, ...existing].slice(0, 20)
    storage.setItem(buildStorageKey(ref.storeId, scopedUser), JSON.stringify(nextList))
    return true
  } catch {
    return false
  }
}

export function removeStoredExpressAttemptRef(
  storeId: number,
  attemptKey: string,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null | undefined = typeof window !== 'undefined' ? window.localStorage : null,
  userId?: string | null
) {
  if (!storage || !Number.isSafeInteger(storeId) || storeId <= 0 || !UUID_RE.test(attemptKey)) return
  const scopedUser = normalizeUserScope(userId)
  try {
    const key = buildStorageKey(storeId, scopedUser)
    const remaining = typeof storage.getItem === 'function'
      ? readAllStoredExpressAttemptRefs(storeId, storage, scopedUser).filter(
          (entry) => entry.attemptKey !== attemptKey
        )
      : []
    if (remaining.length === 0) {
      storage.removeItem(key)
    } else if (typeof storage.setItem === 'function') {
      storage.setItem(key, JSON.stringify(remaining))
    }
  } catch {
    // ignore storage errors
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
