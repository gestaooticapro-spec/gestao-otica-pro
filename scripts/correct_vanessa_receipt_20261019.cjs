require('dotenv').config({ path: '.env.local', quiet: true })
const { Client } = require('pg')

async function main() {
  const commit = process.argv.includes('--commit')
  const client = new Client({ connectionString: process.env.SUPABASE_DB_URL, connectionTimeoutMillis: 15000 })
  await client.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL lock_timeout = '10s'")
    await client.query('SELECT id FROM public.financiamento_loja WHERE id IN (1497,1499) ORDER BY id FOR UPDATE')
    await client.query('SELECT id FROM public.financiamento_parcelas WHERE financiamento_id IN (1497,1499) ORDER BY financiamento_id,numero_parcela FOR UPDATE')
    const check = await client.query(`
      SELECT o.*, e.full_name AS manager_name, e.role AS manager_role, e.is_active AS manager_active,
       (SELECT count(*) FROM public.installment_receipt_operations n WHERE n.financiamento_id=1497 AND n.state='completed' AND n.reversed_at IS NULL AND (n.created_at,n.id)>(o.created_at,o.id)) AS newer,
       (SELECT count(*) FROM public.installment_renegotiations r WHERE r.financiamento_id IN (1497,1499) AND r.created_at>o.created_at) AS renegotiations,
       (SELECT count(*) FROM public.financiamento_parcelas f JOIN jsonb_array_elements(o.installments_after) s ON f.id=(s->>'id')::bigint WHERE f.financiamento_id=1497 AND (f.numero_parcela IS DISTINCT FROM (s->>'numero_parcela')::int OR f.data_vencimento IS DISTINCT FROM (s->>'data_vencimento')::date OR f.valor_parcela IS DISTINCT FROM (s->>'valor_parcela')::numeric OR f.valor_pago IS DISTINCT FROM (s->>'valor_pago')::numeric OR f.status IS DISTINCT FROM s->>'status' OR f.data_pagamento IS DISTINCT FROM nullif(s->>'data_pagamento','')::date OR f.valor_transferido_entrada IS DISTINCT FROM (s->>'valor_transferido_entrada')::numeric OR f.valor_transferido_saida IS DISTINCT FROM (s->>'valor_transferido_saida')::numeric OR f.valor_renegociado_saida IS DISTINCT FROM (s->>'valor_renegociado_saida')::numeric OR f.obs IS DISTINCT FROM s->>'obs')) AS changed
      FROM public.installment_receipt_operations o CROSS JOIN public.employees e WHERE o.id=791 AND e.id=1 AND e.store_id=1 FOR UPDATE OF o`)
    if (check.rowCount !== 1) throw Error('Operacao ou gerente ausente')
    const o = check.rows[0]
    if (o.state !== 'completed' || o.reversed_at || +o.financiamento_id !== 1497 || +o.venda_id !== 13841 || +o.customer_id !== 6247 || +o.store_id !== 1 || +o.received_amount !== 158 || +o.interest_amount !== 0 || o.payment_method !== 'PIX Remoto' || o.manager_name !== 'Jaime' || o.manager_role.toLowerCase() !== 'gerente' || !o.manager_active || +o.newer || +o.renegotiations || +o.changed) throw Error('Operacao divergente; nenhuma mudanca confirmada')
    const before = await client.query(`SELECT id, financiamento_id, numero_parcela, data_vencimento::text, valor_parcela, valor_pago, status, data_pagamento::text FROM public.financiamento_parcelas WHERE financiamento_id IN (1497,1499) ORDER BY id`)
    if (before.rowCount !== 12 || !Array.isArray(o.installments_after) || o.installments_after.length !== 6) throw Error('Quantidade de parcelas divergente')
    const customers = await client.query('SELECT count(*) AS n FROM public.financiamento_parcelas WHERE financiamento_id IN (1497,1499) AND (customer_id IS DISTINCT FROM 6247 OR store_id IS DISTINCT FROM 1)')
    if (+customers.rows[0].n) throw Error('Cliente ou loja divergente')
    const target = before.rows.find(x => +x.id === 4225)
    if (!target || +target.valor_parcela !== 33 || +target.valor_pago !== 0 || target.status !== 'Pendente' || target.data_vencimento !== '2026-11-29') throw Error('Parcela destino divergente')
    const original = await client.query(`SELECT id, parcela_id, venda_id, valor_pago, forma_pagamento, data_pagamento::date::text FROM public.pagamentos WHERE receipt_operation_id=791 ORDER BY id FOR UPDATE`)
    if (original.rowCount !== 2 || +original.rows[0].id !== 2288 || +original.rows[0].valor_pago !== 125 || +original.rows[1].id !== 2289 || +original.rows[1].valor_pago !== 33 || original.rows.some(x => x.forma_pagamento !== 'PIX Remoto' || x.data_pagamento !== '2026-10-19')) throw Error('Pagamentos originais divergentes')
    const refs = await client.query('SELECT count(*) AS n FROM public.accounts_receivable WHERE origin_payment_id IN (2288,2289)')
    if (+refs.rows[0].n) throw Error('Existem recebiveis vinculados; revisar')
    await client.query('SELECT public.reverse_installment_receipt_operation($1,$2,$3,$4)', [791, 1, null, 'Correcao autorizada por Jaime: redistribuicao do Pix de 19/10/2026 entre vendas 13841 e 13870'])
    const newOps = []
    for (const [parcela, venda, valor] of [[4213,13841,125],[4225,13870,33]]) {
      const result = await client.query(`SELECT public.receive_installment_payment($1,$2,1,$3,$4,$5,$6,0,'2026-10-19'::date,'quitacao_total',$7::jsonb) AS result`, [parcela, venda, o.received_by_employee_id, o.created_by_user_id, o.tenant_id, valor, JSON.stringify([{ forma_pagamento: 'PIX Remoto', valor }])])
      newOps.push(result.rows[0].result.operation_id)
    }
    const after = await client.query(`SELECT id, financiamento_id, numero_parcela, data_vencimento::text, valor_parcela, valor_pago, status, data_pagamento::text FROM public.financiamento_parcelas WHERE financiamento_id IN (1497,1499) ORDER BY id`)
    if (before.rowCount !== after.rowCount || before.rows.some((x,i) => x.id !== after.rows[i].id || x.data_vencimento !== after.rows[i].data_vencimento || x.valor_parcela !== after.rows[i].valor_parcela || (![4213,4214,4225].includes(+x.id) && JSON.stringify(x) !== JSON.stringify(after.rows[i])))) throw Error('Mudanca inesperada nas parcelas')
    for (const [id,valor,status,date] of [[4213,125,'Pago','2026-10-19'],[4214,0,'Pendente',null],[4225,33,'Pago','2026-10-19']]) {
      const x = after.rows.find(row => +row.id===id)
      if (!x || +x.valor_pago!==valor || x.status!==status || x.data_pagamento!==date) throw Error('Resultado de parcela inesperado')
    }
    const payments = await client.query(`SELECT venda_id, parcela_id, valor_pago, forma_pagamento, data_pagamento::date::text FROM public.pagamentos WHERE receipt_operation_id = ANY($1::bigint[]) ORDER BY venda_id`, [newOps])
    if (payments.rowCount!==2 || +payments.rows[0].venda_id!==13841 || +payments.rows[0].valor_pago!==125 || +payments.rows[1].venda_id!==13870 || +payments.rows[1].valor_pago!==33 || payments.rows.some(x=>x.forma_pagamento!=='PIX Remoto'||x.data_pagamento!=='2026-10-19')) throw Error('Resultado de caixa inesperado')
    await client.query(commit ? 'COMMIT' : 'ROLLBACK')
    console.log(JSON.stringify({ committed: commit, operations: newOps, payments: payments.rows, installments: after.rows.filter(x=>[4213,4214,4225].includes(+x.id)) }, null, 2))
  } catch (e) { await client.query('ROLLBACK'); throw e } finally { await client.end() }
}
main().catch(e => { console.error(e.message); process.exitCode=1 })
