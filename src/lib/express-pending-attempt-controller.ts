import { type StoredExpressAttemptRef } from '@/lib/express-attempt-storage'
import {
  type closeExpressSaleAttemptAction,
  type ExpressAttemptStatusView,
  type getExpressSaleAttemptStatus,
} from '@/lib/actions/express-attempt.actions'

export type ExpressAttemptStatusResult = Awaited<ReturnType<typeof getExpressSaleAttemptStatus>>
export type ExpressAttemptCloseResult = Awaited<ReturnType<typeof closeExpressSaleAttemptAction>>

export type ExpressPendingAttemptSnapshot = {
  pendingAttemptRef: StoredExpressAttemptRef | null
  pendingAttemptsCount: number
  pendingAttemptState: {
    attemptKey: string
    view: ExpressAttemptStatusView
  } | null
  attemptFeedback: string | null
  isCheckingAttempt: boolean
}

export type ExpressPendingAttemptControllerDeps = {
  storeId: number
  getUserId: () => string | null
  readAllRefs: (storeId: number, userId: string | null) => StoredExpressAttemptRef[]
  removeRef: (storeId: number, attemptKey: string, userId: string | null) => void
  getAttemptStatus: (storeId: number, attemptKey: string) => Promise<ExpressAttemptStatusResult>
  closeAttempt: (input: {
    storeId: number
    attemptKey: string
    closeExistingReservation: boolean
  }) => Promise<ExpressAttemptCloseResult>
  onStateChange: (snapshot: ExpressPendingAttemptSnapshot) => void
  onAttemptCleared?: () => void
}

/**
 * Coordinates Express pending-attempt status checks and closures per attemptKey so
 * concurrent multi-tab or multi-key operations cannot overwrite unrelated keys or
 * strand the UI in a permanently locked loading state.
 */
export function createExpressPendingAttemptController(deps: ExpressPendingAttemptControllerDeps) {
  let pendingAttemptRef: StoredExpressAttemptRef | null = null
  let pendingAttemptsCount = 0
  let pendingAttemptState: { attemptKey: string; view: ExpressAttemptStatusView } | null = null
  let attemptFeedback: string | null = null
  let activeHeadKey: string | null = null

  const keySeqMap = new Map<string, number>()
  const closingKeys = new Set<string>()
  const checkingSeqByKey = new Map<string, number>()
  const committedViewByKey = new Map<string, ExpressAttemptStatusView>()

  const nextSeq = (attemptKey: string): number => {
    const next = (keySeqMap.get(attemptKey) ?? 0) + 1
    keySeqMap.set(attemptKey, next)
    return next
  }

  const isLatest = (attemptKey: string, seq: number): boolean =>
    keySeqMap.get(attemptKey) === seq

  const computeIsBusy = (): boolean =>
    Boolean(activeHeadKey && (closingKeys.has(activeHeadKey) || checkingSeqByKey.has(activeHeadKey)))

  const emit = () => {
    deps.onStateChange({
      pendingAttemptRef,
      pendingAttemptsCount,
      pendingAttemptState,
      attemptFeedback,
      isCheckingAttempt: computeIsBusy(),
    })
  }

  const getSnapshot = (): ExpressPendingAttemptSnapshot => ({
    pendingAttemptRef,
    pendingAttemptsCount,
    pendingAttemptState,
    attemptFeedback,
    isCheckingAttempt: computeIsBusy(),
  })

  const checkPendingAttempt = async (ref: StoredExpressAttemptRef): Promise<void> => {
    const targetKey = ref.attemptKey
    if (closingKeys.has(targetKey)) {
      emit()
      return
    }

    const seq = nextSeq(targetKey)
    checkingSeqByKey.set(targetKey, seq)
    if (!activeHeadKey || activeHeadKey === targetKey) {
      activeHeadKey = targetKey
      pendingAttemptRef = ref
      attemptFeedback = null
    }
    emit()

    try {
      const res = await deps.getAttemptStatus(deps.storeId, targetKey)
      if (closingKeys.has(targetKey)) {
        return
      }

      if (
        res.success &&
        (res.attempt.status === 'closed_no_sale' ||
          res.attempt.status === 'expired' ||
          res.attempt.status === 'failed_before_sale')
      ) {
        deps.removeRef(deps.storeId, targetKey, deps.getUserId())
        committedViewByKey.delete(targetKey)
        const remaining = deps.readAllRefs(deps.storeId, deps.getUserId())
        pendingAttemptsCount = remaining.length

        if (activeHeadKey === targetKey) {
          const nextRef = remaining[0] ?? null
          activeHeadKey = nextRef?.attemptKey ?? null
          pendingAttemptRef = nextRef
          pendingAttemptState =
            nextRef && committedViewByKey.has(nextRef.attemptKey)
              ? { attemptKey: nextRef.attemptKey, view: committedViewByKey.get(nextRef.attemptKey)! }
              : null
          deps.onAttemptCleared?.()
          if (checkingSeqByKey.get(targetKey) === seq) {
            checkingSeqByKey.delete(targetKey)
          }
          emit()
          if (nextRef && !closingKeys.has(nextRef.attemptKey) && !checkingSeqByKey.has(nextRef.attemptKey)) {
            void checkPendingAttempt(nextRef)
          }
        } else {
          emit()
        }
        return
      }

      if (res.success && res.attempt.status === 'committed') {
        committedViewByKey.set(targetKey, res.attempt)
      }

      if (!isLatest(targetKey, seq) || activeHeadKey !== targetKey) {
        return
      }

      if (!res.success) {
        const committed = committedViewByKey.get(targetKey)
        pendingAttemptState = committed ? { attemptKey: targetKey, view: committed } : null
        attemptFeedback = res.message
        emit()
        return
      }

      const committed = committedViewByKey.get(targetKey)
      const resolvedView =
        committed && res.attempt.status !== 'committed' ? committed : res.attempt
      pendingAttemptState = { attemptKey: targetKey, view: resolvedView }
      emit()
    } catch {
      if (isLatest(targetKey, seq) && activeHeadKey === targetKey && !closingKeys.has(targetKey)) {
        const committed = committedViewByKey.get(targetKey)
        pendingAttemptState = committed ? { attemptKey: targetKey, view: committed } : null
        attemptFeedback =
          'Não foi possível confirmar o estado da tentativa anterior. Tente consultar novamente.'
        emit()
      }
    } finally {
      if (checkingSeqByKey.get(targetKey) === seq) {
        checkingSeqByKey.delete(targetKey)
      }
      emit()
    }
  }

  const refreshStoredAttempts = (): void => {
    const allRefs = deps.readAllRefs(deps.storeId, deps.getUserId())
    pendingAttemptsCount = allRefs.length
    const head = allRefs[0] ?? null
    activeHeadKey = head?.attemptKey ?? null
    pendingAttemptRef = head

    if (!head) {
      pendingAttemptState = null
      emit()
      return
    }

    if (pendingAttemptState?.attemptKey !== head.attemptKey) {
      const committed = committedViewByKey.get(head.attemptKey)
      pendingAttemptState = committed ? { attemptKey: head.attemptKey, view: committed } : null
    }

    if (closingKeys.has(head.attemptKey) || checkingSeqByKey.has(head.attemptKey)) {
      emit()
      return
    }

    emit()
    void checkPendingAttempt(head)
  }

  const handleClosePendingAttempt = async (closeExistingReservation = false): Promise<void> => {
    const currentHead = pendingAttemptRef
    if (!currentHead || closingKeys.has(currentHead.attemptKey)) {
      return
    }

    const targetKey = currentHead.attemptKey
    const seq = nextSeq(targetKey)
    closingKeys.add(targetKey)
    attemptFeedback = null
    emit()

    try {
      const res = await deps.closeAttempt({
        storeId: deps.storeId,
        attemptKey: targetKey,
        closeExistingReservation,
      })

      closingKeys.delete(targetKey)

      if (res.success && res.canStartNew) {
        deps.removeRef(deps.storeId, targetKey, deps.getUserId())
        committedViewByKey.delete(targetKey)
        nextSeq(targetKey)
        const remaining = deps.readAllRefs(deps.storeId, deps.getUserId())
        pendingAttemptsCount = remaining.length

        if (activeHeadKey === targetKey) {
          const nextRef = remaining[0] ?? null
          activeHeadKey = nextRef?.attemptKey ?? null
          pendingAttemptRef = nextRef
          pendingAttemptState =
            nextRef && committedViewByKey.has(nextRef.attemptKey)
              ? { attemptKey: nextRef.attemptKey, view: committedViewByKey.get(nextRef.attemptKey)! }
              : null
          deps.onAttemptCleared?.()

          if (nextRef) {
            if (closingKeys.has(nextRef.attemptKey)) {
              attemptFeedback =
                'Tentativa encerrada. O encerramento da outra tentativa pendente já está em andamento.'
              emit()
            } else if (checkingSeqByKey.has(nextRef.attemptKey)) {
              attemptFeedback = 'Tentativa encerrada. Ainda há outra tentativa pendente em outra aba.'
              emit()
            } else {
              attemptFeedback = 'Tentativa encerrada. Ainda há outra tentativa pendente em outra aba.'
              emit()
              void checkPendingAttempt(nextRef)
            }
          } else {
            attemptFeedback = 'Tentativa encerrada sem venda gravada. Você já pode iniciar uma nova tentativa.'
            emit()
          }
        } else {
          emit()
        }
        return
      }

      if (res.success && res.outcome === 'already_committed') {
        committedViewByKey.set(targetKey, res.attempt)
        nextSeq(targetKey)
        if (activeHeadKey === targetKey) {
          pendingAttemptState = { attemptKey: targetKey, view: res.attempt }
          attemptFeedback = 'A venda original já foi confirmada para esta chave.'
        }
        emit()
        return
      }

      if (!isLatest(targetKey, seq) || activeHeadKey !== targetKey) {
        return
      }

      if (!res.success) {
        attemptFeedback = res.message
        emit()
        return
      }

      if (res.outcome === 'reservation_found') {
        const committed = committedViewByKey.get(targetKey)
        pendingAttemptState = {
          attemptKey: targetKey,
          view: committed || res.attempt,
        }
        attemptFeedback = committed
          ? 'A venda original já foi confirmada para esta chave.'
          : 'Reserva localizada no servidor. Retome a venda ou confirme o encerramento.'
        emit()
      }
    } catch {
      closingKeys.delete(targetKey)
      if (isLatest(targetKey, seq) && activeHeadKey === targetKey) {
        attemptFeedback =
          'A resposta do encerramento se perdeu. Consulte novamente pela mesma chave antes de tentar outra venda.'
        emit()
      }
    } finally {
      closingKeys.delete(targetKey)
      emit()
    }
  }

  const resetAttempt = (keyToRemove: string | null, explicitAttemptKey: string | null): void => {
    if (keyToRemove) {
      const currentView =
        pendingAttemptRef && pendingAttemptState?.attemptKey === pendingAttemptRef.attemptKey
          ? pendingAttemptState.view
          : null
      const isLockedOpenPix =
        Boolean(explicitAttemptKey) &&
        pendingAttemptRef?.attemptKey === explicitAttemptKey &&
        pendingAttemptRef.modality === 'pix' &&
        (!currentView ||
          currentView.status !== 'committed' ||
          currentView.saleStatus === 'Em Aberto' ||
          currentView.pixChargeStatus === 'PENDING' ||
          currentView.saleStatus === null)
      if (!isLockedOpenPix) {
        deps.removeRef(deps.storeId, keyToRemove, deps.getUserId())
        committedViewByKey.delete(keyToRemove)
        nextSeq(keyToRemove)
      }
    }
    refreshStoredAttempts()
  }

  return {
    checkPendingAttempt,
    refreshStoredAttempts,
    handleClosePendingAttempt,
    resetAttempt,
    getSnapshot,
    isClosingKey: (attemptKey: string) => closingKeys.has(attemptKey),
    isCheckingKey: (attemptKey: string) => checkingSeqByKey.has(attemptKey),
  }
}
