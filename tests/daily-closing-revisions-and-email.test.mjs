import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import net from 'node:net'
import test from 'node:test'
import { PGlite } from '../.test-tools/wallet-validation/node_modules/@electric-sql/pglite/dist/index.js'
import {
  dispatchDailyClosingEmailAttempt,
  executeBoundDailyClosingEmailJob,
  getConfiguredDailyClosingSupervisor,
  InMemoryEmailSupervisorSimulator,
  reconcileDailyClosingEmailAttempt,
} from '../src/lib/daily-closing/email-supervisor'
import { stableStringify } from '../src/lib/daily-closing/calculator'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

const TENANT_A = '10000000-0000-4000-8000-000000000001'
const USER_1 = '00000000-0000-4000-8000-000000000011'
const PREVIEW_1 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'
const PREVIEW_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2'

async function setupDailyClosingDb() {
  const db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table tenants (id uuid primary key, name text);
    create table stores (id bigint primary key, tenant_id uuid references tenants(id), name text);
    create table profiles (id uuid primary key, tenant_id uuid, store_id bigint, role text);
    create table employees (id bigint primary key, store_id bigint, tenant_id uuid, full_name text, is_active boolean default true);
    insert into tenants values ('${TENANT_A}', 'Otica Teste');
    insert into stores values (1, '${TENANT_A}', 'Loja Centro');
    insert into profiles values ('${USER_1}', '${TENANT_A}', 1, 'store_operator');
    insert into employees values (1, 1, '${TENANT_A}', 'Operador Pin', true);
  `)
  await db.exec(read('supabase/migrations/20261207130000_daily_closing_tables_and_revisions.sql'))
  await db.exec(read('supabase/migrations/20261207140000_daily_closing_email_attempts.sql'))
  return db
}

function makeDummySummary() {
  const zero = { state: 'zero_no_ops', amountCents: 0, count: 0, coverage: 'complete', reason: null }
  return {
    closingDate: '2026-12-07',
    timezone: 'America/Sao_Paulo',
    calculatedAt: '2026-12-07T22:00:00Z',
    salesOfDay: {
      openedCount: 1,
      closedGrossAmount: { state: 'value', amountCents: 50000, count: 1, coverage: 'complete', reason: null },
      closedNetAmount: { state: 'value', amountCents: 50000, count: 1, coverage: 'complete', reason: null },
      reopenedCount: 0,
      reopenedAmountCents: 0,
      reclosedCount: 0,
      reclosedAmountCents: 0,
      cashSales: { state: 'value', amountCents: 50000, count: 1, coverage: 'complete', reason: null },
      installmentPlanSales: { ...zero, downPaymentsCents: 0, financedCents: 0 },
      cancelledSales: zero,
      returnedSales: zero,
      provisionalPixDiscardedCount: 0,
      averageTicket: { state: 'value', amountCents: 50000, count: 1, coverage: 'complete', reason: null },
      indicatedBy: { informedCount: 1, noneExplicitCount: 0, historicalAbsentCount: 0, topNames: [{ name: 'Joao', count: 1, netAmountCents: 50000 }] },
    },
    receiptsOfDay: {
      appliedPaymentsTotal: { state: 'value', amountCents: 50000, count: 1, coverage: 'complete', reason: null },
      monetaryCashInTotal: { state: 'value', amountCents: 50000, count: 1, coverage: 'complete', reason: null },
      storeCreditApplied: zero,
      byMethod: {
        cash: { state: 'value', amountCents: 50000, count: 1, coverage: 'complete', reason: null },
        pixVerified: zero,
        pixUnverifiedSettlement: zero,
        debit: zero,
        creditCard: zero,
        other: zero,
      },
      installmentReceipts: { totalReceived: zero, principalCents: 0, interestCents: 0, operationsCount: 0 },
      pixPendingReconciliation: { count: 0, amountCents: 0, charges: [], note: null },
      reversalsAndRefunds: zero,
    },
    comparatives: [],
    coverage: [],
    overallCoverageStatus: 'complete',
    warnings: [],
    sourceFingerprint: 'fp-1',
  }
}

function makePgRpcAdapter(db) {
  return {
    async reserveAttempt(input) {
      return (await db.query(
        `select reserve_daily_closing_email_attempt($1, $2, $3::date, $4, $5, $6, $7, $8, $9, $10, $11) r`,
        [
          input.tenantId, input.storeId, input.closingDate, input.revisionId,
          input.recipientEmail, input.recipientRevision, input.userId, input.employeeId,
          input.attemptKey, input.creationIdentity, input.reservationTtlSeconds ?? 300,
        ]
      )).rows[0].r
    },
    async bindJob(input) {
      return (await db.query(
        `select bind_daily_closing_email_job($1, $2, $3, $4, $5, $6) r`,
        [input.attemptId, input.creationIdentity, input.generation, input.remoteJobId, input.remoteExecutionId, input.remoteDedupExpiresAt || null]
      )).rows[0].r
    },
    async beginTransmission(input) {
      return (await db.query(
        `select begin_daily_closing_email_transmission($1, $2, $3, $4, $5) r`,
        [input.attemptId, input.creationIdentity, input.generation, input.remoteJobId, input.remoteExecutionId]
      )).rows[0].r
    },
    async recordOutcome(input) {
      return (await db.query(
        `select record_daily_closing_email_outcome($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb) r`,
        [
          input.attemptId, input.creationIdentity, input.generation, input.remoteJobId,
          input.remoteExecutionId, input.outcome, input.smtpResponse || null,
          input.errorMessage || null, Boolean(input.executorTerminated),
          input.terminationProof ? JSON.stringify(input.terminationProof) : null,
        ]
      )).rows[0].r
    },
    async confirmExecutorTerminated(input) {
      return (await db.query(
        `select confirm_daily_closing_executor_terminated($1, $2, $3, $4, $5, $6::jsonb) r`,
        [input.attemptId, input.creationIdentity, input.generation, input.remoteJobId, input.remoteExecutionId, JSON.stringify(input.proof)]
      )).rows[0].r
    },
    async expireUnstarted(input) {
      return (await db.query(
        `select expire_unstarted_daily_closing_attempt($1, $2, $3, $4) r`,
        [input.attemptId, input.creationIdentity, input.generation, input.reason || 'expired']
      )).rows[0].r
    },
    async getAttemptById(attemptId) {
      const r = await db.query(`select * from daily_closing_email_attempts where id = $1`, [attemptId])
      return r.rows[0] || null
    },
    async loadSavedRevision(revisionId) {
      const rev = (await db.query(`select * from daily_closing_revisions where id = $1`, [revisionId])).rows[0]
      if (!rev) return null
      return {
        storeName: 'Loja Centro',
        revision: {
          id: Number(rev.id),
          daily_closing_id: Number(rev.daily_closing_id),
          store_id: Number(rev.store_id),
          closing_date: '2026-12-07',
          revision_number: Number(rev.revision_number),
          base_revision_number: Number(rev.base_revision_number),
          preview_id: rev.preview_id,
          preview_hash: rev.preview_hash,
          manualFields: {
            withdrawalsCents: null, withdrawalsNotes: '', smallExpensesCents: null, smallExpensesNotes: '',
            cashDepositCents: null, checkDepositCents: null, depositResponsible: '', cashRemainingCents: null,
            lunchResponsible: '', warrantyRequests: '', relevantNotes: '', lostSales: [],
          },
          systemSummary: rev.system_summary_snapshot,
          coverage: rev.coverage_snapshot,
          cashboxComparison: rev.cashbox_comparison_snapshot,
          created_by_user_id: rev.created_by_user_id,
          created_by_employee_id: Number(rev.created_by_employee_id),
          created_by_employee_name: rev.created_by_employee_name,
          created_at: rev.created_at,
        },
      }
    },
  }
}

async function startLocalMockSmtpServer(options = { dropAfterDataEnd: false }) {
  const receivedMessages = []
  const server = net.createServer((socket) => {
    let inData = false
    let dataBuffer = ''
    let lineBuffer = ''
    socket.write('220 localhost ESMTP Mock\r\n')
    socket.on('data', (chunk) => {
      const text = chunk.toString('utf8')
      if (inData) {
        dataBuffer += text
        if (dataBuffer.includes('\r\n.\r\n')) {
          const payload = dataBuffer.split('\r\n.\r\n')[0]
          receivedMessages.push(payload)
          if (options.dropAfterDataEnd) {
            socket.destroy()
            return
          }
          inData = false
          dataBuffer = ''
          socket.write('250 2.0.0 Ok: queued\r\n')
        }
        return
      }
      lineBuffer += text
      const lines = lineBuffer.split('\r\n')
      lineBuffer = lines.pop() || ''
      for (const line of lines) {
        const upper = line.toUpperCase()
        if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
          socket.write('250-localhost\r\n250 OK\r\n')
        } else if (upper.startsWith('MAIL FROM:') || upper.startsWith('RCPT TO:')) {
          socket.write('250 2.1.0 Ok\r\n')
        } else if (upper === 'DATA') {
          inData = true
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n')
        } else if (upper === 'QUIT') {
          socket.write('221 Bye\r\n')
          socket.end()
        } else {
          socket.write('250 Ok\r\n')
        }
      }
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  return { server, port: address.port, receivedMessages }
}

test('Daily closing revisions, conflict control, recipient history, fail-closed supervisor & full email lifecycle', async () => {
  const db = await setupDailyClosingDb()
  const mockSmtp = await startLocalMockSmtpServer()
  try {
    // 1. Fail-closed production default supervisor
    const prodSup = getConfiguredDailyClosingSupervisor()
    assert.equal(prodSup.isRealProductionSupervisor, false)
    const rpc = makePgRpcAdapter(db)

    // Recipient registration + optimistic revision conflict + history
    const rec1 = (await db.query(`select save_daily_closing_recipient($1, 1, $2, 1, 'Dono@Otica.com.br', 0) r`, [TENANT_A, USER_1])).rows[0].r
    assert.equal(rec1.recipient_email, 'dono@otica.com.br')
    assert.equal(rec1.revision, 1)
    await assert.rejects(
      db.query(`select save_daily_closing_recipient($1, 1, $2, 1, 'outro@otica.com.br', 0)`, [TENANT_A, USER_1]),
      /CONFLICT_RECIPIENT_REVISION/
    )

    // Save Preview -> Save Revision #1 -> Conflict on stale base revision 0 -> Re-preview -> Save Revision #2
    const srcHash = (await db.query(`select compute_daily_closing_source_state_hash($1, 1, '2026-12-07'::date) h`, [TENANT_A])).rows[0].h
    await db.query(
      `insert into daily_closing_previews (preview_id, tenant_id, store_id, closing_date, base_revision_number, preview_hash, source_state_hash, payload, created_by_user_id, expires_at)
       values ($1, $2, 1, '2026-12-07', 0, 'hash-1', $5, '{}'::jsonb, $3, now() + interval '15 minutes'),
              ($4, $2, 1, '2026-12-07', 1, 'hash-2', $5, '{}'::jsonb, $3, now() + interval '15 minutes')`,
      [PREVIEW_1, TENANT_A, USER_1, PREVIEW_2, srcHash]
    )

    const cashboxSnap = {
      buckets: [],
      unlinkedCashboxEntries: [],
      drawerCashComparison: {
        manualAmountCents: null,
        cashboxClosedCountCents: null,
        cashboxCountSource: 'no_closed_cashbox',
        countedAt: null,
        countedByUserId: null,
        countedByEmployeeId: null,
        countedByEmployeeName: null,
        differenceCents: null,
        comparable: false,
        isDivergent: false,
        note: 'Sem comparacao.',
      },
      hasAnyDivergence: false,
      queryError: null,
    }
    const summary = makeDummySummary()
    const rev1 = (await db.query(
      `select save_daily_closing_revision($1, 1, '2026-12-07'::date, $2, 1, 0, $3, 'hash-1', '{}'::jsonb, $4::jsonb, '[]'::jsonb, $5::jsonb, '[{"description":"Armacao fora de estoque"}]'::jsonb, '[]'::jsonb) r`,
      [TENANT_A, USER_1, PREVIEW_1, JSON.stringify(summary), JSON.stringify(cashboxSnap)]
    )).rows[0].r
    assert.equal(rev1.revision_number, 1)

    await assert.rejects(
      db.query(
        `select save_daily_closing_revision($1, 1, '2026-12-07'::date, $2, 1, 0, $3, 'hash-2', '{}'::jsonb, $4::jsonb, '[]'::jsonb, '{}'::jsonb, '[]'::jsonb, '[]'::jsonb)`,
        [TENANT_A, USER_1, PREVIEW_2, JSON.stringify(summary)]
      ),
      /CONFLICT_REVISION/
    )

    // Unconfigured supervisor refuses dispatch without opening any attempt
    const denied = await dispatchDailyClosingEmailAttempt({
      supervisor: prodSup,
      rpc,
      tenantId: TENANT_A,
      storeId: 1,
      storeName: 'Loja Centro',
      closingDate: '2026-12-07',
      revisionId: rev1.revision_id,
      revisionNumber: 1,
      recipientEmail: rec1.recipient_email,
      recipientRevision: rec1.revision,
      userId: USER_1,
      employeeId: 1,
      attemptKey: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
    })
    assert.equal(denied.unavailable, true)
    assert.equal(Number((await db.query('select count(*) from daily_closing_email_attempts')).rows[0].count), 0)

    // 2. Contract test with Simulator + Local Mock SMTP (HTML only, NO PDF)
    const sim = new InMemoryEmailSupervisorSimulator()
    const disp1 = await dispatchDailyClosingEmailAttempt({
      supervisor: sim,
      rpc,
      tenantId: TENANT_A,
      storeId: 1,
      storeName: 'Loja Centro',
      closingDate: '2026-12-07',
      revisionId: rev1.revision_id,
      revisionNumber: 1,
      recipientEmail: rec1.recipient_email,
      recipientRevision: rec1.revision,
      userId: USER_1,
      employeeId: 1,
      attemptKey: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
    })
    assert.equal(disp1.success, true)
    const attempt1 = disp1.attempt

    // Recipient update AFTER dispatch does NOT alter attempt1 recipient
    await db.query(`select save_daily_closing_recipient($1, 1, $2, 1, 'novo@otica.com.br', 1)`, [TENANT_A, USER_1])

    // Concurrent send blocked while attempt1 is active!
    await assert.rejects(
      dispatchDailyClosingEmailAttempt({
        supervisor: sim,
        rpc,
        tenantId: TENANT_A,
        storeId: 1,
        storeName: 'Loja Centro',
        closingDate: '2026-12-07',
        revisionId: rev1.revision_id,
        revisionNumber: 1,
        recipientEmail: 'novo@otica.com.br',
        recipientRevision: 2,
        userId: USER_1,
        employeeId: 1,
        attemptKey: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
      }),
      /SEND_IN_PROGRESS/
    )

    // Pre-binding execution attempt denied!
    const preBindDeny = await rpc.beginTransmission({
      attemptId: attempt1.id,
      creationIdentity: attempt1.creation_identity,
      generation: 1,
      remoteJobId: 'wrong-job',
      remoteExecutionId: 'wrong-exec',
    })
    assert.equal(preBindDeny.allowed, false)

    // Bound execution sends HTML to mock SMTP, preserving recipient from dispatch time
    const exec1 = await executeBoundDailyClosingEmailJob({
      rpc,
      attemptId: attempt1.id,
      creationIdentity: attempt1.creation_identity,
      generation: 1,
      remoteJobId: attempt1.remote_job_id,
      remoteExecutionId: attempt1.remote_execution_id,
      recipientEmail: attempt1.recipient_email,
      revisionId: rev1.revision_id,
      smtpOverride: {
        host: '127.0.0.1',
        port: mockSmtp.port,
        secure: false,
        fromEmail: 'sistema@otica.local',
        fromName: 'MB Optical',
        rejectUnauthorized: false,
      },
      executorProofOnFinish: async () => ({
        proof_kind: 'supervisor_authenticated_terminal',
        irreversible: true,
        generation: 1,
        remote_job_id: attempt1.remote_job_id,
        remote_execution_id: attempt1.remote_execution_id,
      }),
    })
    assert.equal(exec1.outcome, 'accepted', `Unexpected outcome (${exec1.outcome}): ${exec1.error || ''}`)
    assert.equal(mockSmtp.receivedMessages.length, 1)
    assert.ok(mockSmtp.receivedMessages[0].includes('To: dono@otica.com.br'))
    assert.equal(/application\/pdf/i.test(mockSmtp.receivedMessages[0]), false)

    // 3. Crash after transmission_started -> outcome stays 'uncertain', timeout/cancel insufficient -> released ONLY with irreversible proof -> generation 2 isolated from late gen 1 notifications
    const keyUncertain = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3'
    const dispUnc = await dispatchDailyClosingEmailAttempt({
      supervisor: sim,
      rpc,
      tenantId: TENANT_A,
      storeId: 1,
      storeName: 'Loja Centro',
      closingDate: '2026-12-07',
      revisionId: rev1.revision_id,
      revisionNumber: 1,
      recipientEmail: 'novo@otica.com.br',
      recipientRevision: 2,
      userId: USER_1,
      employeeId: 1,
      attemptKey: keyUncertain,
    })
    const att2 = dispUnc.attempt
    assert.equal(att2.generation, 2)

    await rpc.beginTransmission({
      attemptId: att2.id,
      creationIdentity: att2.creation_identity,
      generation: 2,
      remoteJobId: att2.remote_job_id,
      remoteExecutionId: att2.remote_execution_id,
    })

    // Insufficient proof (timeout / lease_expired / cancel_requested) rejected
    await assert.rejects(
      rpc.confirmExecutorTerminated({
        attemptId: att2.id,
        creationIdentity: att2.creation_identity,
        generation: 2,
        remoteJobId: att2.remote_job_id,
        remoteExecutionId: att2.remote_execution_id,
        proof: { proof_kind: 'timeout', irreversible: false },
      }),
      /PROOF_INSUFFICIENT/
    )
    await assert.rejects(
      rpc.confirmExecutorTerminated({
        attemptId: att2.id,
        creationIdentity: att2.creation_identity,
        generation: 2,
        remoteJobId: att2.remote_job_id,
        remoteExecutionId: att2.remote_execution_id,
        proof: { proof_kind: 'unstarted_local_abort', irreversible: true },
      }),
      /PROOF_INSUFFICIENT/
    )

    // Supervisor verifies irreversible termination -> att2 released AND keeps delivery_outcome = 'uncertain'!
    sim.setJobState(att2.creation_identity, 'terminated_verified', { irreversible: true })
    const recRes = await reconcileDailyClosingEmailAttempt({ supervisor: sim, rpc, attemptId: att2.id })
    assert.equal(recRes.attempt.blocks_new_send, false)
    assert.equal(recRes.attempt.delivery_outcome, 'uncertain')

    // Manual resend generation 3 allowed now; late generation-2 callback rejected
    const disp3 = await dispatchDailyClosingEmailAttempt({
      supervisor: sim,
      rpc,
      tenantId: TENANT_A,
      storeId: 1,
      storeName: 'Loja Centro',
      closingDate: '2026-12-07',
      revisionId: rev1.revision_id,
      revisionNumber: 1,
      recipientEmail: 'novo@otica.com.br',
      recipientRevision: 2,
      userId: USER_1,
      employeeId: 1,
      attemptKey: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc4',
    })
    assert.equal(disp3.attempt.generation, 3)

    const lateCallback = await rpc.recordOutcome({
      attemptId: disp3.attempt.id,
      creationIdentity: att2.creation_identity,
      generation: 2,
      remoteJobId: att2.remote_job_id,
      remoteExecutionId: att2.remote_execution_id,
      outcome: 'accepted',
    })
    assert.equal(lateCallback.updated, false)
    assert.equal(lateCallback.reason, 'identity_or_generation_mismatch')

    // 4. Lost creation response reconciled by persisted creation_identity & expired unstarted blocking late executor
    await rpc.recordOutcome({
      attemptId: disp3.attempt.id,
      creationIdentity: disp3.attempt.creation_identity,
      generation: 3,
      remoteJobId: disp3.attempt.remote_job_id,
      remoteExecutionId: disp3.attempt.remote_execution_id,
      outcome: 'accepted',
      executorTerminated: true,
      terminationProof: {
        proof_kind: 'supervisor_authenticated_terminal',
        irreversible: true,
        generation: 3,
        remote_job_id: disp3.attempt.remote_job_id,
        remote_execution_id: disp3.attempt.remote_execution_id,
      },
    })

    sim.onAutoExecute = async () => {}
    // Trigger lost response during createOrLookupJob: simulator receives & creates job, throws before returning
    const keyLost = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc5'
    // Intercept by wrapping createOrLookupJob once
    const origCreate = sim.createOrLookupJob.bind(sim)
    sim.createOrLookupJob = async (inp) => {
      await origCreate(inp)
      throw new Error('NETWORK_TIMEOUT_AFTER_REMOTE_CREATE')
    }
    const lostDisp = await dispatchDailyClosingEmailAttempt({
      supervisor: sim,
      rpc,
      tenantId: TENANT_A,
      storeId: 1,
      storeName: 'Loja Centro',
      closingDate: '2026-12-07',
      revisionId: rev1.revision_id,
      revisionNumber: 1,
      recipientEmail: 'novo@otica.com.br',
      recipientRevision: 2,
      userId: USER_1,
      employeeId: 1,
      attemptKey: keyLost,
    })
    assert.equal(lostDisp.success, false)
    assert.equal(lostDisp.attempt.blocks_new_send, true)
    assert.equal(lostDisp.attempt.remote_job_id, null)

    // Reconcile recovers remoteJobId + remoteExecutionId by creation_identity without creating a duplicate job!
    // Recovered job without verified termination keeps blocks_new_send = true, so reconcile returns success: false (pending)
    const recovered = await reconcileDailyClosingEmailAttempt({
      supervisor: sim,
      rpc,
      attemptId: lostDisp.attempt.id,
    })
    assert.equal(recovered.success, false)
    assert.equal(recovered.outcome, 'pending')
    assert.equal(recovered.attempt.blocks_new_send, true)
    assert.ok(recovered.attempt.remote_job_id)

    // Expire before transmission starts -> late executor attempt to beginTransmission is rejected!
    await rpc.expireUnstarted({
      attemptId: recovered.attempt.id,
      creationIdentity: recovered.attempt.creation_identity,
      generation: recovered.attempt.generation,
      reason: 'Expirado manualmente antes de iniciar SMTP.',
    })
    const lateStart = await rpc.beginTransmission({
      attemptId: recovered.attempt.id,
      creationIdentity: recovered.attempt.creation_identity,
      generation: recovered.attempt.generation,
      remoteJobId: recovered.attempt.remote_job_id,
      remoteExecutionId: recovered.attempt.remote_execution_id,
    })
    assert.equal(lateStart.allowed, false)

    // ACL hardening (Achado #15): anon / authenticated / public cannot execute privileged helper functions
    const acl = (await db.query(`
      select
        has_function_privilege('anon', 'assert_daily_closing_actor(uuid, bigint, uuid, bigint)', 'EXECUTE') as anon_actor,
        has_function_privilege('authenticated', 'compute_daily_closing_source_state_hash(uuid, bigint, date)', 'EXECUTE') as auth_hash,
        has_function_privilege('service_role', 'compute_daily_closing_source_state_hash(uuid, bigint, date)', 'EXECUTE') as svc_hash
    `)).rows[0]
    assert.equal(acl.anon_actor, false)
    assert.equal(acl.auth_hash, false)
    assert.equal(acl.svc_hash, true)
  } finally {
    mockSmtp.server.close()
    await db.close()
  }
})

test('Achados #5 e #10: hash detecta mudanca de forma/data com mesmo valor e supervisor/SQL protegem executor_state = creating', async () => {
  const db = await setupDailyClosingDb()
  try {
    await db.exec(`
      create table pagamentos (
        id bigint primary key,
        tenant_id uuid not null,
        store_id bigint not null,
        venda_id bigint,
        parcela_id bigint,
        receipt_operation_id bigint,
        valor_pago numeric(14,2),
        forma_pagamento text,
        data_pagamento date,
        created_at timestamptz default now()
      );
      insert into pagamentos (id, tenant_id, store_id, venda_id, valor_pago, forma_pagamento, data_pagamento)
      values (101, '${TENANT_A}', 1, 10, 150.00, 'Dinheiro', '2026-12-07');
    `)

    const h1 = (await db.query(`select compute_daily_closing_source_state_hash($1, 1, '2026-12-07'::date) h`, [TENANT_A])).rows[0].h
    await db.query(`update pagamentos set forma_pagamento = 'Cartao Credito', data_pagamento = '2026-12-08' where id = 101`)
    const h2 = (await db.query(`select compute_daily_closing_source_state_hash($1, 1, '2026-12-07'::date) h`, [TENANT_A])).rows[0].h
    assert.notEqual(h1, h2)

    // Achado #10: expiring while executor_state = 'creating' preserves blocks_new_send = true & marks termination_unverified
    const rpc = makePgRpcAdapter(db)
    const srcHash = (await db.query(`select compute_daily_closing_source_state_hash($1, 1, '2026-12-07'::date) h`, [TENANT_A])).rows[0].h
    await db.query(
      `insert into daily_closing_previews (preview_id, tenant_id, store_id, closing_date, base_revision_number, preview_hash, source_state_hash, payload, created_by_user_id, expires_at)
       values ($1, $2, 1, '2026-12-07', 0, 'hash-a', $4, '{}'::jsonb, $3, now() + interval '15 minutes')`,
      [PREVIEW_1, TENANT_A, USER_1, srcHash]
    )
    const rev1 = (await db.query(
      `select save_daily_closing_revision($1, 1, '2026-12-07'::date, $2, 1, 0, $3, 'hash-a', '{}'::jsonb, $4::jsonb, '[]'::jsonb, '{}'::jsonb, '[]'::jsonb, '[]'::jsonb) r`,
      [TENANT_A, USER_1, PREVIEW_1, JSON.stringify(makeDummySummary())]
    )).rows[0].r
    await db.query(`select save_daily_closing_recipient($1, 1, $2, 1, 'dono@otica.com.br', 0)`, [TENANT_A, USER_1])

    const resCreating = await rpc.reserveAttempt({
      tenantId: TENANT_A,
      storeId: 1,
      closingDate: '2026-12-07',
      revisionId: rev1.revision_id,
      recipientEmail: 'dono@otica.com.br',
      recipientRevision: 1,
      userId: USER_1,
      employeeId: 1,
      attemptKey: 'cccccccc-cccc-4ccc-8ccc-cccccccccc10',
      creationIdentity: 'dddddddd-dddd-4ddd-8ddd-dddddddddd10',
      reservationTtlSeconds: 300,
    })
    assert.equal(resCreating.attempt.executor_state, 'creating')

    await rpc.expireUnstarted({
      attemptId: resCreating.attempt.id,
      creationIdentity: resCreating.attempt.creation_identity,
      generation: resCreating.attempt.generation,
      reason: 'Tentativa expirada durante creating.',
    })
    const afterExp = await rpc.getAttemptById(resCreating.attempt.id)
    assert.equal(afterExp.blocks_new_send, true)
    assert.equal(afterExp.executor_state, 'termination_unverified')

    // executeBoundDailyClosingEmailJob requires begin.attempt (no fallback to params)
    const execNoAttempt = await executeBoundDailyClosingEmailJob({
      rpc: {
        beginTransmission: async () => ({ allowed: true, attempt: null }),
        loadSavedRevision: async () => { throw new Error('should not load') },
        recordOutcome: async () => ({}),
      },
      attemptId: 999,
      creationIdentity: 'x',
      generation: 1,
      remoteJobId: 'job-1',
      remoteExecutionId: 'exec-1',
      recipientEmail: 'fallback@otica.com.br',
      revisionId: 1,
    })
    assert.equal(execNoAttempt.executed, false)

    // dispatchDailyClosingEmailAttempt blocks re-dispatch on unlinked replay with executor_state = 'creating'
    let createJobCalled = false
    const blockedReplay = await dispatchDailyClosingEmailAttempt({
      supervisor: {
        isRealProductionSupervisor: false,
        mode: 'in_memory_simulator',
        async createOrLookupJob() {
          createJobCalled = true
          return { remoteJobId: 'j', remoteExecutionId: 'e' }
        },
      },
      rpc: {
        ...rpc,
        reserveAttempt: async () => ({
          created: false,
          replayed: true,
          attempt: {
            ...resCreating.attempt,
            remote_job_id: null,
            executor_state: 'creating',
          },
        }),
      },
      tenantId: TENANT_A,
      storeId: 1,
      storeName: 'Loja Centro',
      closingDate: '2026-12-07',
      revisionId: rev1.revision_id,
      revisionNumber: 1,
      recipientEmail: 'dono@otica.com.br',
      recipientRevision: 1,
      userId: USER_1,
      employeeId: 1,
      attemptKey: 'cccccccc-cccc-4ccc-8ccc-cccccccccc11',
    })
    assert.equal(blockedReplay.success, false)
    assert.equal(createJobCalled, false)

    // #5 (re-audit): source hash detects changes to venda_itens.descricao, financiamento_loja.quantidade_parcelas, and caixa_diario author
    await db.exec(`
      create table venda_itens (
        id bigint primary key,
        tenant_id uuid not null,
        store_id bigint not null,
        venda_id bigint not null,
        item_tipo text,
        descricao text,
        quantidade integer,
        valor_unitario numeric(14,2),
        valor_total_item numeric(14,2)
      );
      create table financiamento_loja (
        id bigint primary key,
        tenant_id uuid not null,
        store_id bigint not null,
        venda_id bigint not null,
        quantidade_parcelas integer,
        valor_total_financiado numeric(14,2)
      );
      create table caixa_diario (
        id bigint primary key,
        tenant_id uuid not null,
        store_id bigint not null,
        status text,
        data_abertura timestamptz,
        saldo_final numeric(14,2),
        closing_count_source text,
        closing_counted_at timestamptz,
        closing_counted_by_user_id uuid,
        closing_counted_by_employee_id bigint,
        data_fechamento timestamptz
      );
      insert into venda_itens values (1, '${TENANT_A}', 1, 10, 'armacao', 'Armacao A', 1, 250, 250);
      insert into financiamento_loja values (1, '${TENANT_A}', 1, 10, 4, 200);
      insert into caixa_diario values (1, '${TENANT_A}', 1, 'Fechado', '2026-12-07T11:00:00Z', 300, 'manual_count', '2026-12-07T21:00:00Z', '${USER_1}', 1, '2026-12-07T21:00:00Z');
    `)
    const hItems1 = (await db.query(`select compute_daily_closing_source_state_hash($1, 1, '2026-12-07'::date) h`, [TENANT_A])).rows[0].h
    await db.query(`update venda_itens set descricao = 'Armacao B' where id = 1`)
    const hItems2 = (await db.query(`select compute_daily_closing_source_state_hash($1, 1, '2026-12-07'::date) h`, [TENANT_A])).rows[0].h
    assert.notEqual(hItems1, hItems2)

    await db.query(`update financiamento_loja set quantidade_parcelas = 6 where id = 1`)
    const hFin = (await db.query(`select compute_daily_closing_source_state_hash($1, 1, '2026-12-07'::date) h`, [TENANT_A])).rows[0].h
    assert.notEqual(hItems2, hFin)

    await db.query(`update caixa_diario set closing_counted_by_employee_id = 2 where id = 1`)
    const hCaixa = (await db.query(`select compute_daily_closing_source_state_hash($1, 1, '2026-12-07'::date) h`, [TENANT_A])).rows[0].h
    assert.notEqual(hFin, hCaixa)

    await db.query(`update caixa_diario set data_abertura = '2026-12-06T11:00:00Z' where id = 1`)
    const hCaixaOpen = (await db.query(`select compute_daily_closing_source_state_hash($1, 1, '2026-12-07'::date) h`, [TENANT_A])).rows[0].h
    assert.notEqual(hCaixa, hCaixaOpen)

    // #10 (re-audit): late reconciliation succeeds cleanly for expired_unstarted + termination_unverified and blocks stale beginTransmission
    const lateSup = {
      isRealProductionSupervisor: true,
      mode: 'http_isolated_supervisor',
      async lookupByCreationIdentity() {
        return {
          found: true,
          remoteJobId: 'job-late-10',
          remoteExecutionId: 'exec-late-10',
          state: 'terminated_verified',
          irreversible: true,
          proof: {
            proof_kind: 'supervisor_authenticated_terminal',
            irreversible: true,
            generation: 1,
            remote_job_id: 'job-late-10',
            remote_execution_id: 'exec-late-10',
          },
        }
      },
    }
    const lateRecRes = await reconcileDailyClosingEmailAttempt({
      supervisor: lateSup,
      rpc,
      attemptId: resCreating.attempt.id,
    })
    assert.equal(lateRecRes.success, true)
    const afterLate = await rpc.getAttemptById(resCreating.attempt.id)
    assert.equal(afterLate.remote_job_id, 'job-late-10')
    assert.equal(afterLate.dispatch_state, 'expired_unstarted')
    assert.equal(afterLate.blocks_new_send, false)

    const lateBeginDeny = await rpc.beginTransmission({
      attemptId: afterLate.id,
      creationIdentity: afterLate.creation_identity,
      generation: afterLate.generation,
      remoteJobId: afterLate.remote_job_id,
      remoteExecutionId: afterLate.remote_execution_id,
    })
    assert.equal(lateBeginDeny.allowed, false)

    // reconcile returns success: false if bindJob rejects (e.g. finished attempt)
    const refusedBind = await reconcileDailyClosingEmailAttempt({
      supervisor: lateSup,
      rpc: {
        ...rpc,
        getAttemptById: async () => ({ ...afterLate, remote_job_id: null }),
        bindJob: async () => ({ bound: false, reason: 'already_closed', attempt: afterLate }),
      },
      attemptId: afterLate.id,
    })
    assert.equal(refusedBind.success, false)

    // #10 (re-audit Case 2): bound job reconciliation returns success: false if confirmExecutorTerminated denies release
    const refusedCase2 = await reconcileDailyClosingEmailAttempt({
      supervisor: {
        isRealProductionSupervisor: true,
        mode: 'http_isolated_supervisor',
        async getExecutionStatus() {
          return {
            state: 'terminated_verified',
            irreversible: true,
            proof: { proof_kind: 'supervisor_authenticated_terminal', irreversible: true, generation: 1, remote_job_id: 'job-bound', remote_execution_id: 'exec-bound' },
          }
        },
      },
      rpc: {
        ...rpc,
        getAttemptById: async () => ({
          ...afterLate,
          remote_job_id: 'job-bound',
          remote_execution_id: 'exec-bound',
          blocks_new_send: true,
        }),
        confirmExecutorTerminated: async () => ({
          released: false,
          reason: 'identity_or_generation_mismatch',
          attempt: { ...afterLate, remote_job_id: 'job-bound', blocks_new_send: true },
        }),
      },
      attemptId: afterLate.id,
    })
    assert.equal(refusedCase2.success, false)
    assert.equal(refusedCase2.attempt.blocks_new_send, true)
    assert.equal(/novo envio liberado/i.test(refusedCase2.message), false)
  } finally {
    await db.close()
  }
})

test('Achados #5 e #10 (rodada final): hash canonico 16 tabelas/sem colisao de delimitador e reconcile fail-closed em todos os ramos bloqueados', async () => {
  const db = await setupDailyClosingDb()
  try {
    await db.exec(`
      create table customers (
        id bigint primary key,
        tenant_id uuid not null,
        store_id bigint not null,
        full_name text
      );
      create table pix_sale_charges (
        id bigint primary key,
        tenant_id uuid not null,
        store_id bigint not null,
        venda_id bigint,
        settlement_pagamento_id bigint,
        txid text,
        amount numeric(14,2),
        status text,
        settlement_status text,
        paid_at timestamptz,
        provider_settled_at timestamptz,
        provider_end_to_end_id text,
        provider_settlement_amount numeric(14,2),
        settlement_date_origin text,
        created_at timestamptz
      );
      create table caixa_movimentacoes (
        id bigint primary key,
        tenant_id uuid not null,
        store_id bigint not null,
        caixa_id bigint,
        tipo text,
        forma_pagamento text,
        valor numeric(14,2),
        descricao text,
        categoria text,
        created_at timestamptz
      );
      insert into customers values (1, '${TENANT_A}', 1, 'Cliente Original');
      insert into pix_sale_charges values (1, '${TENANT_A}', 1, 10, null, 'tx-1', 150.00, 'PAID', 'PENDING', '2026-12-07T15:00:00Z', null, null, null, null, '2026-12-07T14:59:00Z');
      insert into caixa_movimentacoes values (1, '${TENANT_A}', 1, 1, 'Saida', 'Dinheiro', 50.00, 'A:B', 'C', '2026-12-07T16:00:00Z');
    `)

    const hashBase = (await db.query(`select compute_daily_closing_source_state_hash($1, 1, '2026-12-07'::date) h`, [TENANT_A])).rows[0].h

    // Delimiter boundary ambiguity check: ('A:B', 'C') !== ('A', 'B:C')
    await db.query(`update caixa_movimentacoes set descricao = 'A', categoria = 'B:C' where id = 1`)
    const hashDelimiter = (await db.query(`select compute_daily_closing_source_state_hash($1, 1, '2026-12-07'::date) h`, [TENANT_A])).rows[0].h
    assert.notEqual(hashBase, hashDelimiter)

    // Joined name mutation check (customers & employees)
    await db.query(`update customers set full_name = 'Cliente Alterado' where id = 1`)
    const hashCust = (await db.query(`select compute_daily_closing_source_state_hash($1, 1, '2026-12-07'::date) h`, [TENANT_A])).rows[0].h
    assert.notEqual(hashDelimiter, hashCust)

    await db.query(`update employees set full_name = 'Operador Alterado' where id = 1`)
    const hashEmp = (await db.query(`select compute_daily_closing_source_state_hash($1, 1, '2026-12-07'::date) h`, [TENANT_A])).rows[0].h
    assert.notEqual(hashCust, hashEmp)

    // Preview captured at hashEmp, then pix_sale_charges.created_at changes -> save_daily_closing_revision MUST reject!
    await db.query(
      `insert into daily_closing_previews (preview_id, tenant_id, store_id, closing_date, base_revision_number, preview_hash, source_state_hash, payload, created_by_user_id, expires_at)
       values ($1, $2, 1, '2026-12-07', 0, 'hash-pix-1', $4, '{}'::jsonb, $3, now() + interval '15 minutes')`,
      [PREVIEW_1, TENANT_A, USER_1, hashEmp]
    )
    await db.query(`update pix_sale_charges set created_at = '2026-12-06T14:59:00Z' where id = 1`)
    const hashPixMoved = (await db.query(`select compute_daily_closing_source_state_hash($1, 1, '2026-12-07'::date) h`, [TENANT_A])).rows[0].h
    assert.notEqual(hashEmp, hashPixMoved)

    await assert.rejects(
      db.query(
        `select save_daily_closing_revision($1, 1, '2026-12-07'::date, $2, 1, 0, $3, 'hash-pix-1', '{}'::jsonb, $4::jsonb, '[]'::jsonb, '{}'::jsonb, '[]'::jsonb, '[]'::jsonb)`,
        [TENANT_A, USER_1, PREVIEW_1, JSON.stringify(makeDummySummary())]
      )
    )

    // Save with fresh preview hash
    await db.query(
      `insert into daily_closing_previews (preview_id, tenant_id, store_id, closing_date, base_revision_number, preview_hash, source_state_hash, payload, created_by_user_id, expires_at)
       values ($1, $2, 1, '2026-12-07', 0, 'hash-pix-2', $4, '{}'::jsonb, $3, now() + interval '15 minutes')`,
      [PREVIEW_2, TENANT_A, USER_1, hashPixMoved]
    )
    const rev1 = (await db.query(
      `select save_daily_closing_revision($1, 1, '2026-12-07'::date, $2, 1, 0, $3, 'hash-pix-2', '{}'::jsonb, $4::jsonb, '[]'::jsonb, '{}'::jsonb, '[]'::jsonb, '[]'::jsonb) r`,
      [TENANT_A, USER_1, PREVIEW_2, JSON.stringify(makeDummySummary())]
    )).rows[0].r
    await db.query(`select save_daily_closing_recipient($1, 1, $2, 1, 'dono@otica.com.br', 0)`, [TENANT_A, USER_1])

    // #10: Late bind idempotency / conflict + dispatchDailyClosingEmailAttempt blocking late_reconciliation
    const rpc = makePgRpcAdapter(db)
    const resExp = await rpc.reserveAttempt({
      tenantId: TENANT_A,
      storeId: 1,
      closingDate: '2026-12-07',
      revisionId: rev1.revision_id,
      recipientEmail: 'dono@otica.com.br',
      recipientRevision: 1,
      userId: USER_1,
      employeeId: 1,
      attemptKey: 'cccccccc-cccc-4ccc-8ccc-cccccccccc20',
      creationIdentity: 'dddddddd-dddd-4ddd-8ddd-dddddddddd20',
      reservationTtlSeconds: 300,
    })
    await rpc.expireUnstarted({
      attemptId: resExp.attempt.id,
      creationIdentity: resExp.attempt.creation_identity,
      generation: resExp.attempt.generation,
      reason: 'Expirado antes do bind.',
    })

    // First late bind sets remote_job_id; second identical late bind is idempotent; conflicting job raises BIND_CONFLICT
    const lateBind1 = await rpc.bindJob({
      attemptId: resExp.attempt.id,
      creationIdentity: resExp.attempt.creation_identity,
      generation: resExp.attempt.generation,
      remoteJobId: 'job-20',
      remoteExecutionId: 'exec-20',
    })
    assert.equal(lateBind1.bound, true)
    assert.equal(lateBind1.late_reconciliation, true)

    const lateBindIdem = await rpc.bindJob({
      attemptId: resExp.attempt.id,
      creationIdentity: resExp.attempt.creation_identity,
      generation: resExp.attempt.generation,
      remoteJobId: 'job-20',
      remoteExecutionId: 'exec-20',
    })
    assert.equal(lateBindIdem.bound, true)
    assert.equal(lateBindIdem.idempotent, true)

    await assert.rejects(
      rpc.bindJob({
        attemptId: resExp.attempt.id,
        creationIdentity: resExp.attempt.creation_identity,
        generation: resExp.attempt.generation,
        remoteJobId: 'job-OTHER',
        remoteExecutionId: 'exec-20',
      }),
      /BIND_CONFLICT/
    )

    // dispatchDailyClosingEmailAttempt must return success: false if bindJob reports late_reconciliation
    const lateDispatch = await dispatchDailyClosingEmailAttempt({
      supervisor: {
        isRealProductionSupervisor: true,
        mode: 'http_isolated_supervisor',
        async createOrLookupJob() {
          return { remoteJobId: 'job-late-disp', remoteExecutionId: 'exec-late-disp' }
        },
      },
      rpc: {
        ...rpc,
        reserveAttempt: async () => ({ replayed: false, attempt: resExp.attempt }),
        bindJob: async () => ({ bound: true, late_reconciliation: true, attempt: lateBind1.attempt }),
      },
      tenantId: TENANT_A,
      storeId: 1,
      storeName: 'Loja Centro',
      closingDate: '2026-12-07',
      revisionId: rev1.revision_id,
      revisionNumber: 1,
      recipientEmail: 'dono@otica.com.br',
      recipientRevision: 1,
      userId: USER_1,
      employeeId: 1,
      attemptKey: 'cccccccc-cccc-4ccc-8ccc-cccccccccc21',
    })
    assert.equal(lateDispatch.success, false)

    // Release resExp via verified proof before reserving the next attempt for the same closingDate
    const relResExp = await rpc.confirmExecutorTerminated({
      attemptId: lateBind1.attempt.id,
      creationIdentity: lateBind1.attempt.creation_identity,
      generation: lateBind1.attempt.generation,
      remoteJobId: lateBind1.attempt.remote_job_id,
      remoteExecutionId: lateBind1.attempt.remote_execution_id,
      proof: {
        proof_kind: 'supervisor_authenticated_terminal',
        generation: lateBind1.attempt.generation,
        remote_job_id: lateBind1.attempt.remote_job_id,
        remote_execution_id: lateBind1.attempt.remote_execution_id,
        irreversible: true,
      },
    })
    assert.equal(relResExp.released, true)

    // confirmExecutorTerminated with supervisor_authenticated_terminal rejects when row has null job IDs
    const resNullJob = await rpc.reserveAttempt({
      tenantId: TENANT_A,
      storeId: 1,
      closingDate: '2026-12-07',
      revisionId: rev1.revision_id,
      recipientEmail: 'dono@otica.com.br',
      recipientRevision: 1,
      userId: USER_1,
      employeeId: 1,
      attemptKey: 'cccccccc-cccc-4ccc-8ccc-cccccccccc22',
      creationIdentity: 'dddddddd-dddd-4ddd-8ddd-dddddddddd22',
      reservationTtlSeconds: 300,
    })
    await assert.rejects(
      rpc.confirmExecutorTerminated({
        attemptId: resNullJob.attempt.id,
        creationIdentity: resNullJob.attempt.creation_identity,
        generation: resNullJob.attempt.generation,
        remoteJobId: null,
        remoteExecutionId: null,
        proof: { proof_kind: 'supervisor_authenticated_terminal', generation: resNullJob.attempt.generation, irreversible: true },
      }),
      /PROOF_INSUFFICIENT/
    )

    // Every pending/error branch of reconcileDailyClosingEmailAttempt must return success: false
    const pendingRes1 = await reconcileDailyClosingEmailAttempt({
      supervisor: {
        isRealProductionSupervisor: true,
        mode: 'http_isolated_supervisor',
        async lookupByCreationIdentity() { return { found: false, dedupExhausted: false } },
      },
      rpc: {
        ...rpc,
        getAttemptById: async () => ({
          ...resNullJob.attempt,
          remote_job_id: null,
          remote_dedup_expires_at: new Date(Date.now() + 60000).toISOString(),
          blocks_new_send: true,
        }),
      },
      attemptId: resNullJob.attempt.id,
    })
    assert.equal(pendingRes1.success, false)
    assert.equal(pendingRes1.outcome, 'pending')

    const pendingRes2 = await reconcileDailyClosingEmailAttempt({
      supervisor: {
        isRealProductionSupervisor: true,
        mode: 'http_isolated_supervisor',
        async getExecutionStatus() { return { state: 'executing', irreversible: false } },
      },
      rpc: {
        ...rpc,
        getAttemptById: async () => ({ ...lateBind1.attempt, blocks_new_send: true }),
      },
      attemptId: lateBind1.attempt.id,
    })
    assert.equal(pendingRes2.success, false)
    assert.equal(pendingRes2.outcome, 'pending')

    const errRes = await reconcileDailyClosingEmailAttempt({
      supervisor: {
        isRealProductionSupervisor: true,
        mode: 'http_isolated_supervisor',
        async getExecutionStatus() { throw new Error('SUPERVISOR_DOWN') },
      },
      rpc: {
        ...rpc,
        getAttemptById: async () => ({ ...lateBind1.attempt, blocks_new_send: true }),
      },
      attemptId: lateBind1.attempt.id,
    })
    assert.equal(errRes.success, false)
    assert.equal(errRes.outcome, 'error')

    // #5: JSONB round-trip reorders object keys (short-before-long) — stableStringify stays invariant while JSON.stringify drifts
    const indicatedJs = {
      informedCount: 2,
      noneExplicitCount: 1,
      historicalAbsentCount: 0,
      topNames: [{ name: 'Maria', count: 2, netAmountCents: 30000 }],
      coverage: 'complete',
      error: null,
    }
    const indicatedPg = (await db.query(`select $1::jsonb j`, [JSON.stringify(indicatedJs)])).rows[0].j
    assert.notEqual(JSON.stringify(indicatedJs), JSON.stringify(indicatedPg))
    assert.equal(stableStringify(indicatedJs), stableStringify(indicatedPg))

    const pixPendingJs = {
      count: 1,
      amountCents: 15000,
      note: 'Cobrança pendente',
      charges: [{ id: 10, vendaId: 50, amountCents: 15000, paidAt: '2026-12-07T15:00:00Z', dateUncertain: false }],
    }
    const pixPendingPg = (await db.query(`select $1::jsonb j`, [JSON.stringify(pixPendingJs)])).rows[0].j
    assert.notEqual(JSON.stringify(pixPendingJs), JSON.stringify(pixPendingPg))
    assert.equal(stableStringify(pixPendingJs), stableStringify(pixPendingPg))
  } finally {
    await db.close()
  }
})
