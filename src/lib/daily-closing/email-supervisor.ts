import { randomUUID } from 'node:crypto'
import nodemailer from 'nodemailer'
import {
  renderDailyClosingEmailHtml,
  renderDailyClosingEmailSubject,
} from '@/lib/daily-closing/html-renderer'
import { normalizeSingleRecipientEmail } from '@/lib/daily-closing/email-validation'
import type {
  DailyClosingEmailAttemptDto,
  DailyClosingRevisionDto,
} from '@/lib/daily-closing/types'

export type SerializedDailyClosingDispatchPayload = {
  tenantId: string
  storeId: number
  storeName: string
  closingDate: string
  revisionId: number
  revisionNumber: number
  recipientEmail: string
  recipientRevision: number
}

export type SupervisorJobCreateResult = {
  remoteJobId: string
  remoteExecutionId: string
  dedupExpiresAt: string
  created: boolean
}

export type SupervisorCreationLookupResult = {
  found: boolean
  remoteJobId?: string
  remoteExecutionId?: string
  state?: 'pending' | 'running' | 'terminated_verified' | 'unknown'
  irreversible?: boolean
  dedupExpiresAt?: string
  dedupExhausted?: boolean
  proof?: Record<string, unknown>
}

export type SupervisorExecutionStatusResult = {
  state: 'pending' | 'running' | 'terminated_verified' | 'unknown'
  irreversible: boolean
  proof?: Record<string, unknown>
}

export interface DailyClosingEmailSupervisor {
  readonly isRealProductionSupervisor: boolean
  readonly unavailableReason: string | null
  createOrLookupJob(input: {
    creationIdentity: string
    attemptId: number
    generation: number
    storeId: number
    closingDate: string
    payload: SerializedDailyClosingDispatchPayload
  }): Promise<SupervisorJobCreateResult>
  lookupByCreationIdentity(creationIdentity: string): Promise<SupervisorCreationLookupResult>
  getExecutionStatus(remoteJobId: string, remoteExecutionId: string): Promise<SupervisorExecutionStatusResult>
}

export class UnconfiguredDailyClosingSupervisor implements DailyClosingEmailSupervisor {
  readonly isRealProductionSupervisor = false
  readonly unavailableReason =
    'Envio de e-mail do Fechamento Diário indisponível: nenhum supervisor de jobs isolados homologado com criação idempotente e prova autenticada de término irreversível está configurado nesta infraestrutura.'

  async createOrLookupJob(): Promise<SupervisorJobCreateResult> {
    throw new Error(this.unavailableReason)
  }

  async lookupByCreationIdentity(): Promise<SupervisorCreationLookupResult> {
    throw new Error(this.unavailableReason)
  }

  async getExecutionStatus(): Promise<SupervisorExecutionStatusResult> {
    throw new Error(this.unavailableReason)
  }
}

export function getConfiguredDailyClosingSupervisor(): DailyClosingEmailSupervisor {
  // No real isolated job supervisor exists in authorized infrastructure yet; remain strictly fail-closed.
  return new UnconfiguredDailyClosingSupervisor()
}

export type DailyClosingSmtpConfig = {
  host: string
  port: number
  secure?: boolean
  user?: string
  pass?: string
  fromEmail: string
  fromName: string
  rejectUnauthorized: boolean
}

export function getDailyClosingSmtpConfig(
  override?: Partial<DailyClosingSmtpConfig>
): DailyClosingSmtpConfig {
  const host = (override?.host ?? process.env.SMTP_HOST ?? process.env.EMAIL_HOST ?? '').trim()
  const port = Number(override?.port ?? process.env.SMTP_PORT ?? process.env.EMAIL_PORT ?? 465)
  const user = (override?.user ?? process.env.SMTP_USER ?? process.env.EMAIL_USER ?? '').trim()
  const pass = (override?.pass ?? process.env.SMTP_PASS ?? process.env.EMAIL_PASS ?? '').trim()
  const fromEmail = (override?.fromEmail ?? process.env.SMTP_FROM_EMAIL ?? user).trim()
  const fromName = (override?.fromName ?? process.env.SMTP_FROM_NAME ?? 'MB Optical').trim()
  const rejectUnauthorized =
    override?.rejectUnauthorized ?? process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== 'false'

  if (!host || !Number.isInteger(port) || port <= 0 || !fromEmail) {
    throw new Error('Configuração SMTP incompleta no servidor para envio do Fechamento Diário.')
  }

  return {
    host,
    port,
    secure: override?.secure ?? port === 465,
    user: user || undefined,
    pass: pass || undefined,
    fromEmail,
    fromName,
    rejectUnauthorized,
  }
}

export type EmailAttemptRpcAdapter = {
  reserveAttempt: (input: {
    tenantId: string
    storeId: number
    closingDate: string
    revisionId: number
    recipientEmail: string
    recipientRevision: number
    userId: string
    employeeId: number
    attemptKey: string
    creationIdentity: string
    reservationTtlSeconds?: number
  }) => Promise<{ replayed: boolean; attempt: DailyClosingEmailAttemptDto }>
  bindJob: (input: {
    attemptId: number
    creationIdentity: string
    generation: number
    remoteJobId: string
    remoteExecutionId: string
    remoteDedupExpiresAt?: string | null
  }) => Promise<{ bound: boolean; reason?: string; late_reconciliation?: boolean; idempotent?: boolean; attempt: DailyClosingEmailAttemptDto }>
  beginTransmission: (input: {
    attemptId: number
    creationIdentity: string
    generation: number
    remoteJobId: string
    remoteExecutionId: string
  }) => Promise<{ allowed: boolean; reason?: string; attempt?: DailyClosingEmailAttemptDto }>
  recordOutcome: (input: {
    attemptId: number
    creationIdentity: string
    generation: number
    remoteJobId: string
    remoteExecutionId: string
    outcome: 'accepted' | 'failed_confirmed' | 'uncertain' | 'not_sent'
    smtpResponse?: string | null
    errorMessage?: string | null
    executorTerminated?: boolean
    terminationProof?: Record<string, unknown> | null
  }) => Promise<{ updated: boolean; reason?: string; attempt?: DailyClosingEmailAttemptDto }>
  confirmExecutorTerminated: (input: {
    attemptId: number
    creationIdentity: string
    generation: number
    remoteJobId: string | null
    remoteExecutionId: string | null
    proof: Record<string, unknown>
  }) => Promise<{ released: boolean; reason?: string; attempt?: DailyClosingEmailAttemptDto }>
  expireUnstarted: (input: {
    attemptId: number
    creationIdentity: string
    generation: number
    reason?: string
  }) => Promise<{ expired: boolean; reason?: string; attempt?: DailyClosingEmailAttemptDto }>
  getAttemptById: (attemptId: number) => Promise<DailyClosingEmailAttemptDto | null>
  loadSavedRevision: (revisionId: number) => Promise<{
    storeName: string
    revision: DailyClosingRevisionDto
  } | null>
}

function isSmtpPreAcceptanceFailure(err: unknown): boolean {
  const code = String((err as { code?: unknown })?.code || '').toUpperCase()
  const responseCode = Number((err as { responseCode?: unknown })?.responseCode || 0)
  // 4xx/5xx SMTP rejection before DATA acceptance or explicit connection/auth failure before DATA sent
  if (code === 'EAUTH' || code === 'ECONNECTION' || code === 'ENOTFOUND' || code === 'ECONNREFUSED') {
    return true
  }
  if (responseCode >= 500 && responseCode < 600 && (err as { command?: string })?.command !== 'DATA_END') {
    return true
  }
  return false
}

export async function executeBoundDailyClosingEmailJob(params: {
  rpc: EmailAttemptRpcAdapter
  attemptId: number
  creationIdentity: string
  generation: number
  remoteJobId: string
  remoteExecutionId: string
  recipientEmail: string
  revisionId: number
  smtpOverride?: Partial<DailyClosingSmtpConfig>
  executorProofOnFinish?: () => Promise<Record<string, unknown> | null>
}) {
  const begin = await params.rpc.beginTransmission({
    attemptId: params.attemptId,
    creationIdentity: params.creationIdentity,
    generation: params.generation,
    remoteJobId: params.remoteJobId,
    remoteExecutionId: params.remoteExecutionId,
  })

  if (!begin.allowed || !begin.attempt) {
    return {
      executed: false,
      reason: begin.reason || 'transition_denied',
    }
  }

  let savedData: { storeName: string; revision: DailyClosingRevisionDto } | null = null
  const targetRevisionId = begin.attempt.revision_id
  const targetRecipientEmail = begin.attempt.recipient_email
  try {
    savedData = await params.rpc.loadSavedRevision(targetRevisionId)
    if (!savedData) {
      throw new Error('Revisão salva do fechamento não encontrada para renderizar o e-mail.')
    }

    const emailCheck = normalizeSingleRecipientEmail(targetRecipientEmail)
    if (!emailCheck.ok) {
      throw new Error(emailCheck.message)
    }

    const html = renderDailyClosingEmailHtml({
      storeName: savedData.storeName,
      revision: savedData.revision,
    })
    const subject = renderDailyClosingEmailSubject(
      savedData.storeName,
      savedData.revision.closing_date,
      savedData.revision.revision_number
    )
    const smtp = getDailyClosingSmtpConfig(params.smtpOverride)

    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: Boolean(smtp.secure),
      ...(smtp.user && smtp.pass ? { auth: { user: smtp.user, pass: smtp.pass } } : {}),
      tls: { rejectUnauthorized: smtp.rejectUnauthorized },
    })

    // HTML-only email: NO PDF, NO attachments!
    const info = await transporter.sendMail({
      from: `${smtp.fromName} <${smtp.fromEmail}>`,
      to: emailCheck.email,
      subject,
      html,
    })

    const proof = params.executorProofOnFinish ? await params.executorProofOnFinish() : null
    const terminated = Boolean(
      proof
      && proof.proof_kind === 'supervisor_authenticated_terminal'
      && proof.irreversible === true
      && String(proof.remote_job_id || '') === params.remoteJobId
      && String(proof.remote_execution_id || '') === params.remoteExecutionId
      && Number(proof.generation) === params.generation
    )

    const outcomeRes = await params.rpc.recordOutcome({
      attemptId: params.attemptId,
      creationIdentity: params.creationIdentity,
      generation: params.generation,
      remoteJobId: params.remoteJobId,
      remoteExecutionId: params.remoteExecutionId,
      outcome: 'accepted',
      smtpResponse: info.response || info.messageId || '250 Accepted',
      executorTerminated: terminated,
      terminationProof: proof,
    })

    return {
      executed: true,
      outcome: 'accepted' as const,
      attempt: outcomeRes.attempt || null,
    }
  } catch (err) {
    const preAcceptance = isSmtpPreAcceptanceFailure(err)
    const outcome = preAcceptance ? 'failed_confirmed' : 'uncertain'
    const message = err instanceof Error ? err.message : 'Falha durante a transmissão SMTP do Fechamento Diário.'
    const proof = params.executorProofOnFinish ? await params.executorProofOnFinish() : null
    const terminated = Boolean(
      proof
      && proof.proof_kind === 'supervisor_authenticated_terminal'
      && proof.irreversible === true
      && String(proof.remote_job_id || '') === params.remoteJobId
      && String(proof.remote_execution_id || '') === params.remoteExecutionId
      && Number(proof.generation) === params.generation
    )

    const outcomeRes = await params.rpc.recordOutcome({
      attemptId: params.attemptId,
      creationIdentity: params.creationIdentity,
      generation: params.generation,
      remoteJobId: params.remoteJobId,
      remoteExecutionId: params.remoteExecutionId,
      outcome,
      errorMessage: message,
      executorTerminated: terminated,
      terminationProof: proof,
    })

    return {
      executed: true,
      outcome,
      error: message,
      attempt: outcomeRes.attempt || null,
    }
  }
}

export async function dispatchDailyClosingEmailAttempt(params: {
  supervisor: DailyClosingEmailSupervisor
  rpc: EmailAttemptRpcAdapter
  tenantId: string
  storeId: number
  storeName: string
  closingDate: string
  revisionId: number
  revisionNumber: number
  recipientEmail: string
  recipientRevision: number
  userId: string
  employeeId: number
  attemptKey: string
  reservationTtlSeconds?: number
}): Promise<{
  success: boolean
  unavailable?: boolean
  message: string
  attempt?: DailyClosingEmailAttemptDto
}> {
  if (!params.supervisor.isRealProductionSupervisor) {
    return {
      success: false,
      unavailable: true,
      message:
        params.supervisor.unavailableReason
        || 'Envio indisponível: supervisor isolado não configurado.',
    }
  }

  const emailCheck = normalizeSingleRecipientEmail(params.recipientEmail)
  if (!emailCheck.ok) {
    return { success: false, message: emailCheck.message }
  }

  // Persist creation_identity BEFORE calling the remote supervisor!
  const creationIdentity = randomUUID()
  const reserved = await params.rpc.reserveAttempt({
    tenantId: params.tenantId,
    storeId: params.storeId,
    closingDate: params.closingDate,
    revisionId: params.revisionId,
    recipientEmail: emailCheck.email,
    recipientRevision: params.recipientRevision,
    userId: params.userId,
    employeeId: params.employeeId,
    attemptKey: params.attemptKey,
    creationIdentity,
    reservationTtlSeconds: params.reservationTtlSeconds,
  })

  let attempt = reserved.attempt
  if (reserved.replayed) {
    if (attempt.remote_job_id) {
      return {
        success: true,
        message: 'Tentativa recuperada com a mesma chave idempotente.',
        attempt,
      }
    }
    if (attempt.executor_state !== 'not_created') {
      return {
        success: false,
        message:
          'Já existe tentativa em andamento ou pendente de verificação no executor para esta chave idempotente.',
        attempt,
      }
    }
  }

  try {
    const jobRes = await params.supervisor.createOrLookupJob({
      creationIdentity: attempt.creation_identity,
      attemptId: attempt.id,
      generation: attempt.generation,
      storeId: params.storeId,
      closingDate: params.closingDate,
      payload: {
        tenantId: params.tenantId,
        storeId: params.storeId,
        storeName: params.storeName,
        closingDate: params.closingDate,
        revisionId: params.revisionId,
        revisionNumber: params.revisionNumber,
        recipientEmail: attempt.recipient_email,
        recipientRevision: attempt.recipient_revision,
      },
    })

    const boundRes = await params.rpc.bindJob({
      attemptId: attempt.id,
      creationIdentity: attempt.creation_identity,
      generation: attempt.generation,
      remoteJobId: jobRes.remoteJobId,
      remoteExecutionId: jobRes.remoteExecutionId,
      remoteDedupExpiresAt: jobRes.dedupExpiresAt,
    })

    attempt = boundRes.attempt

    if (!boundRes.bound || boundRes.late_reconciliation || attempt.dispatch_state === 'expired_unstarted') {
      return {
        success: false,
        message: 'A reserva já havia expirado ou sido encerrada antes de concluir o vínculo do executor.',
        attempt,
      }
    }

    return {
      success: true,
      message: 'Envio encaminhado ao executor isolado vinculado.',
      attempt,
    }
  } catch (err) {
    // Creation response may have been lost AFTER creation_identity was persisted: keep blocking and rely on reconciliation!
    const refreshed = (await params.rpc.getAttemptById(attempt.id)) || attempt
    const msg = err instanceof Error ? err.message : 'Falha de comunicação ao criar job isolado.'
    return {
      success: false,
      message: `Não foi possível confirmar o vínculo remoto (${msg}). Consulte/reconcilie pela mesma identidade antes de tentar novo envio.`,
      attempt: refreshed,
    }
  }
}

export type ReconcileEmailAttemptOutcome = 'released' | 'pending' | 'refused' | 'error' | 'unavailable'

export async function reconcileDailyClosingEmailAttempt(params: {
  supervisor: DailyClosingEmailSupervisor
  rpc: EmailAttemptRpcAdapter
  attemptId: number
  now?: Date
}): Promise<{
  success: boolean
  outcome?: ReconcileEmailAttemptOutcome
  unavailable?: boolean
  message: string
  attempt?: DailyClosingEmailAttemptDto
}> {
  if (!params.supervisor.isRealProductionSupervisor) {
    return {
      success: false,
      outcome: 'unavailable',
      unavailable: true,
      message:
        params.supervisor.unavailableReason
        || 'Reconciliação indisponível: supervisor isolado não configurado.',
    }
  }

  try {
    const attempt = await params.rpc.getAttemptById(params.attemptId)
    if (!attempt) {
      return { success: false, outcome: 'error', message: 'Tentativa de envio não encontrada.' }
    }

    const now = params.now || new Date()

    // Case 1: creation response was lost before binding (remote_job_id is null)
    if (!attempt.remote_job_id) {
      const lookup = await params.supervisor.lookupByCreationIdentity(attempt.creation_identity)
      if (lookup.found && lookup.remoteJobId && lookup.remoteExecutionId) {
        const boundRes = await params.rpc.bindJob({
          attemptId: attempt.id,
          creationIdentity: attempt.creation_identity,
          generation: attempt.generation,
          remoteJobId: lookup.remoteJobId,
          remoteExecutionId: lookup.remoteExecutionId,
          remoteDedupExpiresAt: lookup.dedupExpiresAt || null,
        })

        if (!boundRes.bound) {
          return {
            success: false,
            outcome: 'refused',
            message:
              boundRes.reason === 'already_closed'
                ? 'Não foi possível vincular o job remoto recuperado: a tentativa já foi encerrada.'
                : `Não foi possível vincular o job remoto recuperado (${boundRes.reason || 'recusado'}).`,
            attempt: boundRes.attempt || attempt,
          }
        }

        if (lookup.state === 'terminated_verified' && lookup.irreversible && lookup.proof) {
          const term = await params.rpc.confirmExecutorTerminated({
            attemptId: attempt.id,
            creationIdentity: attempt.creation_identity,
            generation: attempt.generation,
            remoteJobId: lookup.remoteJobId,
            remoteExecutionId: lookup.remoteExecutionId,
            proof: lookup.proof,
          })
          const releasedAttempt = term.attempt || boundRes.attempt
          const releasedOk = term.released !== false && releasedAttempt?.blocks_new_send === false
          return {
            success: releasedOk,
            outcome: releasedOk ? 'released' : 'refused',
            message: releasedOk
              ? 'Job localizado pela identidade de criação e encerramento irreversível verificado.'
              : `Job vinculado, mas a liberação para novo envio foi recusada (${term.reason || 'bloqueio mantido'}).`,
            attempt: releasedAttempt,
          }
        }

        return {
          success: false,
          outcome: 'pending',
          message: 'Job remoto recuperado e vinculado pela mesma identidade de criação; aguardando término irreversível para liberar novo envio.',
          attempt: boundRes.attempt,
        }
      }

      // Not found in remote supervisor: check reservation & remote dedup window before releasing unstarted abort
      const dedupStillActive = attempt.remote_dedup_expires_at
        ? new Date(attempt.remote_dedup_expires_at).getTime() > now.getTime()
        : false

      if (dedupStillActive) {
        return {
          success: false,
          outcome: 'pending',
          message: 'Janela de deduplicação remota ainda ativa; mantendo tentativa bloqueada para evitar envio duplicado.',
          attempt,
        }
      }

      if (new Date(attempt.reservation_expires_at).getTime() <= now.getTime() && lookup.dedupExhausted === true) {
        const term = await params.rpc.confirmExecutorTerminated({
          attemptId: attempt.id,
          creationIdentity: attempt.creation_identity,
          generation: attempt.generation,
          remoteJobId: null,
          remoteExecutionId: null,
          proof: {
            proof_kind: 'unstarted_local_abort',
            supervisor_dedup_exhausted: true,
            irreversible: true,
            checked_at: now.toISOString(),
          },
        })
        const releasedAttempt = term.attempt || attempt
        const releasedOk = term.released !== false && releasedAttempt.blocks_new_send === false
        return {
          success: releasedOk,
          outcome: releasedOk ? 'released' : 'refused',
          message: releasedOk
            ? 'Reserva expirada sem job remoto criado; novo envio manual liberado.'
            : `Não foi possível liberar novo envio (${term.reason || 'bloqueio mantido'}).`,
          attempt: releasedAttempt,
        }
      }

      if (new Date(attempt.reservation_expires_at).getTime() <= now.getTime()) {
        return {
          success: false,
          outcome: 'pending',
          message: 'Janela de deduplicação remota não confirmada como encerrada pelo supervisor; mantendo bloqueio preventivo.',
          attempt,
        }
      }

      return {
        success: false,
        outcome: 'pending',
        message: 'Nenhum job remoto criado ainda dentro da reserva atual; tentativa segue bloqueada até expiração e prova do supervisor.',
        attempt,
      }
    }

    // Case 2: remote job is bound — require authenticated irreversible termination proof from supervisor!
    if (!attempt.remote_execution_id) {
      return {
        success: false,
        outcome: 'pending',
        message: 'Tentativa sem identificador de execução remota; impossível validar término.',
        attempt,
      }
    }

    const execStatus = await params.supervisor.getExecutionStatus(
      attempt.remote_job_id,
      attempt.remote_execution_id
    )

    if (execStatus.state === 'terminated_verified' && execStatus.irreversible && execStatus.proof) {
      const term = await params.rpc.confirmExecutorTerminated({
        attemptId: attempt.id,
        creationIdentity: attempt.creation_identity,
        generation: attempt.generation,
        remoteJobId: attempt.remote_job_id,
        remoteExecutionId: attempt.remote_execution_id,
        proof: execStatus.proof,
      })
      const releasedAttempt = term.attempt || attempt
      const releasedOk = term.released !== false && releasedAttempt.blocks_new_send === false
      return {
        success: releasedOk,
        outcome: releasedOk ? 'released' : 'refused',
        message: releasedOk
          ? 'Término irreversível comprovado pelo supervisor; resultado original preservado e novo envio liberado.'
          : `Término remoto reportado, mas a liberação para novo envio foi recusada (${term.reason || 'bloqueio mantido'}).`,
        attempt: releasedAttempt,
      }
    }

    return {
      success: false,
      outcome: 'pending',
      message: 'Executor ainda pode transmitir ou aguarda prova autenticada de término irreversível (timeout/lease expirado não liberam novo envio).',
      attempt,
    }
  } catch (err) {
    return {
      success: false,
      outcome: 'error',
      message: err instanceof Error ? err.message : 'Falha na reconciliação do executor isolado de e-mail.',
    }
  }
}

/**
 * TEST-ONLY IN-MEMORY SIMULATOR.
 * Serves ONLY to verify contract mechanics in automated tests.
 * Does NOT constitute evidence of a real production isolated job supervisor.
 */
export class InMemoryEmailSupervisorSimulator implements DailyClosingEmailSupervisor {
  readonly isRealProductionSupervisor = true
  readonly unavailableReason: string | null = null

  private jobsByIdentity = new Map<
    string,
    {
      creationIdentity: string
      attemptId: number
      generation: number
      remoteJobId: string
      remoteExecutionId: string
      dedupExpiresAt: string
      payload: SerializedDailyClosingDispatchPayload
      state: 'pending' | 'running' | 'terminated_verified' | 'unknown'
      irreversible: boolean
      proof?: Record<string, unknown>
    }
  >()

  public dropResponseOnceForIdentity = new Set<string>()
  public autoExecute = false
  public onAutoExecute?: (job: {
    attemptId: number
    creationIdentity: string
    generation: number
    remoteJobId: string
    remoteExecutionId: string
    payload: SerializedDailyClosingDispatchPayload
  }) => Promise<void>

  async createOrLookupJob(input: {
    creationIdentity: string
    attemptId: number
    generation: number
    storeId: number
    closingDate: string
    payload: SerializedDailyClosingDispatchPayload
  }): Promise<SupervisorJobCreateResult> {
    let record = this.jobsByIdentity.get(input.creationIdentity)
    let created = false
    if (!record) {
      created = true
      record = {
        creationIdentity: input.creationIdentity,
        attemptId: input.attemptId,
        generation: input.generation,
        remoteJobId: `sim-job-${randomUUID().slice(0, 8)}`,
        remoteExecutionId: `sim-exec-${randomUUID().slice(0, 8)}`,
        dedupExpiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        payload: input.payload,
        state: 'pending',
        irreversible: false,
      }
      this.jobsByIdentity.set(input.creationIdentity, record)
    }

    if (this.dropResponseOnceForIdentity.has(input.creationIdentity)) {
      this.dropResponseOnceForIdentity.delete(input.creationIdentity)
      throw new Error('SIMULATED_LOST_RESPONSE: Timeout após criação do job no supervisor.')
    }

    if (this.autoExecute && this.onAutoExecute) {
      await this.onAutoExecute({
        attemptId: record.attemptId,
        creationIdentity: record.creationIdentity,
        generation: record.generation,
        remoteJobId: record.remoteJobId,
        remoteExecutionId: record.remoteExecutionId,
        payload: record.payload,
      })
    }

    return {
      remoteJobId: record.remoteJobId,
      remoteExecutionId: record.remoteExecutionId,
      dedupExpiresAt: record.dedupExpiresAt,
      created,
    }
  }

  async lookupByCreationIdentity(creationIdentity: string): Promise<SupervisorCreationLookupResult> {
    const rec = this.jobsByIdentity.get(creationIdentity)
    if (!rec) return { found: false, dedupExhausted: true }
    if (new Date(rec.dedupExpiresAt).getTime() <= Date.now() && rec.state === 'pending') {
      return { found: false, dedupExhausted: true }
    }
    return {
      found: true,
      remoteJobId: rec.remoteJobId,
      remoteExecutionId: rec.remoteExecutionId,
      state: rec.state,
      irreversible: rec.irreversible,
      dedupExpiresAt: rec.dedupExpiresAt,
      dedupExhausted: false,
      proof: rec.proof,
    }
  }

  async getExecutionStatus(remoteJobId: string, remoteExecutionId: string): Promise<SupervisorExecutionStatusResult> {
    for (const rec of this.jobsByIdentity.values()) {
      if (rec.remoteJobId === remoteJobId && rec.remoteExecutionId === remoteExecutionId) {
        return {
          state: rec.state,
          irreversible: rec.irreversible,
          proof: rec.proof,
        }
      }
    }
    return { state: 'unknown', irreversible: false }
  }

  setJobState(
    creationIdentity: string,
    state: 'pending' | 'running' | 'terminated_verified' | 'unknown',
    options?: { irreversible?: boolean; proofKind?: string; dedupExpiresAt?: string }
  ) {
    const rec = this.jobsByIdentity.get(creationIdentity)
    if (!rec) throw new Error('Simulated job not found')
    rec.state = state
    if (options?.dedupExpiresAt) {
      rec.dedupExpiresAt = options.dedupExpiresAt
    }
    if (state === 'terminated_verified') {
      rec.irreversible = options?.irreversible !== false
      rec.proof = {
        proof_kind: options?.proofKind || 'supervisor_authenticated_terminal',
        irreversible: rec.irreversible,
        generation: rec.generation,
        remote_job_id: rec.remoteJobId,
        remote_execution_id: rec.remoteExecutionId,
        verified_at: new Date().toISOString(),
      }
    } else {
      rec.irreversible = false
      rec.proof = undefined
    }
  }
}
