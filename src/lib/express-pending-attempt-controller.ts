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
 * concurrent multi-tab or multi-key operations cannot overwrite newer results, resurrect
 * stale cached views after failures/reopens, or leave loading buttons stuck.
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

  const nextSeq = (attemptKey: string): number => {
    const next = (keySeqMap.get(attemptKey) ?? 0) + 1
    keySeqMap.set(attemptKey, next)
    return next
  }

  const isLatest = (attemptKey: string, seq: number): boolean =>
    keySeqMap.get(attemptKey) === seq

  const hasActiveCheck = (attemptKey: string): boolean => {
    const checkSeq = checkingSeqByKey.get(attemptKey)
    return checkSeq !== undefined && isLatest(attemptKey, checkSeq)
  }

  const computeIsBusy = (): boolean =>
    Boolean(activeHeadKey && (closingKeys.has(activeHeadKey) || hasActiveCheck(activeHeadKey)))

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

  const checkPendingAttempt = async (ref: StoredExpressAttemptRef): Promise<number | undefined> => {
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
        if (!isLatest(targetKey, seq)) {
          return
        }
        deps.removeRef(deps.storeId, targetKey, deps.getUserId())
        nextSeq(targetKey)
        checkingSeqByKey.delete(targetKey)
        const remaining = deps.readAllRefs(deps.storeId, deps.getUserId())
        pendingAttemptsCount = remaining.length

        if (activeHeadKey === targetKey) {
          const nextRef = remaining[0] ?? null
          activeHeadKey = nextRef?.attemptKey ?? null
          pendingAttemptRef = nextRef
          pendingAttemptState = null
          deps.onAttemptCleared?.()
          emit()
          if (nextRef && !closingKeys.has(nextRef.attemptKey) && !hasActiveCheck(nextRef.attemptKey)) {
            void checkPendingAttempt(nextRef)
          }
        } else {
          emit()
        }
        return
      }

      if (!isLatest(targetKey, seq) || activeHeadKey !== targetKey) {
        return
      }

      if (!res.success) {
        pendingAttemptState = null
        attemptFeedback = res.message
        emit()
        return
      }

      pendingAttemptState = { attemptKey: targetKey, view: res.attempt }
      emit()
      return seq
    } catch {
      if (isLatest(targetKey, seq) && activeHeadKey === targetKey && !closingKeys.has(targetKey)) {
        pendingAttemptState = null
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

  const refreshStoredAttempts = (restartActiveCheck = false): void => {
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
      pendingAttemptState = null
    }

    if (closingKeys.has(head.attemptKey) || (!restartActiveCheck && hasActiveCheck(head.attemptKey))) {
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
    checkingSeqByKey.delete(targetKey)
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
        nextSeq(targetKey)
        checkingSeqByKey.delete(targetKey)
        const remaining = deps.readAllRefs(deps.storeId, deps.getUserId())
        pendingAttemptsCount = remaining.length

        if (activeHeadKey === targetKey) {
          const nextRef = remaining[0] ?? null
          activeHeadKey = nextRef?.attemptKey ?? null
          pendingAttemptRef = nextRef
          pendingAttemptState = null
          deps.onAttemptCleared?.()

          if (nextRef) {
            if (closingKeys.has(nextRef.attemptKey)) {
              attemptFeedback =
                'Tentativa encerrada. O encerramento da outra tentativa pendente já está em andamento.'
              emit()
            } else if (hasActiveCheck(nextRef.attemptKey)) {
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
        nextSeq(targetKey)
        checkingSeqByKey.delete(targetKey)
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
        pendingAttemptState = null
        attemptFeedback = res.message
        emit()
        return
      }

      if (res.outcome === 'reservation_found') {
        pendingAttemptState = {
          attemptKey: targetKey,
          view: res.attempt,
        }
        attemptFeedback = 'Reserva localizada no servidor. Retome a venda ou confirme o encerramento.'
        emit()
      }
    } catch {
      closingKeys.delete(targetKey)
      if (isLatest(targetKey, seq) && activeHeadKey === targetKey) {
        pendingAttemptState = null
        attemptFeedback =
          'A resposta do encerramento se perdeu. Consulte novamente pela mesma chave antes de tentar outra venda.'
        emit()
      }
    } finally {
      closingKeys.delete(targetKey)
      emit()
    }
  }

  const resetAttempt = async (attemptKey: string): Promise<boolean> => {
    if (pendingAttemptRef?.attemptKey !== attemptKey || computeIsBusy()) return false

    const view = pendingAttemptState?.attemptKey === attemptKey ? pendingAttemptState.view : null
    if (!view?.saleId || view.status !== 'committed') {
      refreshStoredAttempts()
      return false
    }

    if (pendingAttemptRef.modality === 'pix') {
      const userId = deps.getUserId()
      const seq = await checkPendingAttempt(pendingAttemptRef)
      const current = pendingAttemptState?.view
      if (seq === undefined || !isLatest(attemptKey, seq) || activeHeadKey !== attemptKey ||
          deps.getUserId() !== userId || current?.status !== 'committed' ||
          current.saleId !== view.saleId || !current.saleStatus || current.saleStatus === 'Em Aberto' ||
          current.pixChargeStatus === 'PENDING') return false
    }

    deps.removeRef(deps.storeId, attemptKey, deps.getUserId())
    nextSeq(attemptKey)
    refreshStoredAttempts()
    return true
  }

  return {
    checkPendingAttempt,
    refreshStoredAttempts,
    handleClosePendingAttempt,
    resetAttempt,
    getSnapshot,
    isClosingKey: (attemptKey: string) => closingKeys.has(attemptKey),
    isCheckingKey: (attemptKey: string) => hasActiveCheck(attemptKey),
  }
}
