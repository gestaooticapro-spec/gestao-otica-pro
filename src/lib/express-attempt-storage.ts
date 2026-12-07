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

function buildItemStorageKey(storeId: number, attemptKey: string, userId?: string | null) {
  return `${buildStorageKey(storeId, userId)}:item:${attemptKey}`
}

type EnumerableStorage = Pick<Storage, 'getItem' | 'length' | 'key'>

function supportsStorageEnumeration(storage: unknown): storage is EnumerableStorage {
  if (!storage || typeof storage !== 'object') return false
  const candidate = storage as Partial<Storage>
  return typeof candidate.key === 'function' && typeof candidate.length === 'number'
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

function sortAttemptRefsDesc(refs: StoredExpressAttemptRef[]): StoredExpressAttemptRef[] {
  return refs
    .map((ref, idx) => ({
      ref,
      idx,
      ts: Number.isFinite(Date.parse(ref.createdAt)) ? Date.parse(ref.createdAt) : 0,
    }))
    .sort((a, b) => (b.ts !== a.ts ? b.ts - a.ts : a.idx - b.idx))
    .map((entry) => entry.ref)
}

export function readAllStoredExpressAttemptRefs(
  storeId: number,
  storage: Pick<Storage, 'getItem'> | null | undefined = typeof window !== 'undefined' ? window.localStorage : null,
  userId?: string | null
): StoredExpressAttemptRef[] {
  if (!storage || !Number.isSafeInteger(storeId) || storeId <= 0) return []
  const scopedUser = normalizeUserScope(userId)
  const baseKey = buildStorageKey(storeId, scopedUser)
  const itemPrefix = `${baseKey}:item:`
  const seen = new Set<string>()
  const valid: StoredExpressAttemptRef[] = []

  const pushJson = (raw: string | null) => {
    if (!raw) return
    try {
      const parsedJson = JSON.parse(raw) as unknown
      const items = Array.isArray(parsedJson) ? parsedJson : [parsedJson]
      for (const item of items) {
        const normalized = parseStoredEntry(item, storeId, scopedUser)
        if (!normalized || seen.has(normalized.attemptKey)) continue
        seen.add(normalized.attemptKey)
        valid.push(normalized)
      }
    } catch {
      // ignore malformed storage entry
    }
  }

  try {
    if (supportsStorageEnumeration(storage)) {
      const itemKeys: string[] = []
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i)
        if (k && k.startsWith(itemPrefix)) {
          itemKeys.push(k)
        }
      }
      for (const k of itemKeys) {
        pushJson(storage.getItem(k))
      }
    }
    pushJson(storage.getItem(baseKey))
    return sortAttemptRefsDesc(valid)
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
    if (supportsStorageEnumeration(storage)) {
      storage.setItem(buildItemStorageKey(ref.storeId, ref.attemptKey, scopedUser), JSON.stringify(minimal))
      return true
    }
    const existing = typeof storage.getItem === 'function'
      ? readAllStoredExpressAttemptRefs(ref.storeId, storage, scopedUser).filter(
          (entry) => entry.attemptKey !== minimal.attemptKey
        )
      : []
    const nextList = sortAttemptRefsDesc([minimal, ...existing]).slice(0, 20)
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
    if (supportsStorageEnumeration(storage)) {
      storage.removeItem(buildItemStorageKey(storeId, attemptKey, scopedUser))
    }
    const baseKey = buildStorageKey(storeId, scopedUser)
    if (typeof storage.getItem === 'function') {
      const rawLegacy = storage.getItem(baseKey)
      if (!rawLegacy) return
      try {
        const parsedJson = JSON.parse(rawLegacy) as unknown
        const items = Array.isArray(parsedJson) ? parsedJson : [parsedJson]
        const remaining = items
          .map((item) => parseStoredEntry(item, storeId, scopedUser))
          .filter((entry): entry is StoredExpressAttemptRef => entry !== null)
          .filter((entry) => entry.attemptKey !== attemptKey)
        if (remaining.length === 0) {
          storage.removeItem(baseKey)
        } else if (typeof storage.setItem === 'function') {
          storage.setItem(baseKey, JSON.stringify(remaining))
        }
      } catch {
        storage.removeItem(baseKey)
      }
    } else {
      storage.removeItem(baseKey)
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
  const scopedUser = normalizeUserScope(userId)
  const baseKey = buildStorageKey(storeId, scopedUser)
  try {
    if (supportsStorageEnumeration(storage)) {
      const itemPrefix = `${baseKey}:item:`
      const toDelete: string[] = []
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i)
        if (k && k.startsWith(itemPrefix)) {
          toDelete.push(k)
        }
      }
      for (const k of toDelete) {
        storage.removeItem(k)
      }
    }
    storage.removeItem(baseKey)
  } catch {
    // ignore storage errors
  }
}
