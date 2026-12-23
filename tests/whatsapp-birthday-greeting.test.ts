import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BIRTHDAY_GREETING_OPT_OUT_LINE,
  buildBirthdayGreetingContextFromRow,
  buildBirthdayGreetingSettings,
  DEFAULT_BIRTHDAY_GREETING_BASE_MESSAGE,
  DEFAULT_BIRTHDAY_GREETING_TEMPLATE,
  matchesBirthdayMonthDay,
  readBirthdayGreetingContextFromMetadata,
  renderBirthdayGreetingMessage,
} from '../src/lib/whatsapp/birthday-greeting'

test('template padrão contém a mensagem corrigida e a linha PARAR', () => {
  assert.equal(
    DEFAULT_BIRTHDAY_GREETING_BASE_MESSAGE,
    'Olá {cliente}! Hoje é um dia especial para você! Nós não podíamos esquecer. Queremos continuar te ajudando a enxergar o mundo com mais clareza, nitidez e alegria!'
  )
  assert.equal(
    DEFAULT_BIRTHDAY_GREETING_TEMPLATE,
    `${DEFAULT_BIRTHDAY_GREETING_BASE_MESSAGE}\n\n${BIRTHDAY_GREETING_OPT_OUT_LINE}`
  )
})

test('buildBirthdayGreetingSettings começa desligado com template padrão', () => {
  assert.deepEqual(buildBirthdayGreetingSettings(undefined), {
    enabled: false,
    template: DEFAULT_BIRTHDAY_GREETING_TEMPLATE,
  })
  assert.deepEqual(buildBirthdayGreetingSettings({ enabled: true, template: '   ' }), {
    enabled: true,
    template: DEFAULT_BIRTHDAY_GREETING_TEMPLATE,
  })
})

test('renderBirthdayGreetingMessage substitui {cliente}, {nome} e {titular}', () => {
  assert.equal(
    renderBirthdayGreetingMessage('Oi {cliente}, {nome}, {titular}!', {
      customerName: 'Maria Silva Souza',
    }),
    'Oi Maria, Maria, Maria Silva Souza!'
  )
})

test('stripOptOutLine remove a linha PARAR para envios manuais preservando texto customizado', () => {
  const rendered = renderBirthdayGreetingMessage(DEFAULT_BIRTHDAY_GREETING_TEMPLATE, {
    customerName: 'João Pedro',
    stripOptOutLine: true,
  })
  assert.equal(
    rendered,
    'Olá João! Hoje é um dia especial para você! Nós não podíamos esquecer. Queremos continuar te ajudando a enxergar o mundo com mais clareza, nitidez e alegria!'
  )
  assert.doesNotMatch(rendered, /PARAR/i)

  const custom = renderBirthdayGreetingMessage('Parabéns {cliente}!\n\nPara não receber mais mensagens de aniversário por WhatsApp, responda PARAR.', {
    customerName: 'Ana Clara',
    stripOptOutLine: true,
  })
  assert.equal(custom, 'Parabéns Ana!')
})

test('matchesBirthdayMonthDay compara mês e dia corretamente', () => {
  assert.equal(matchesBirthdayMonthDay('1990-12-23', '12-23'), true)
  assert.equal(matchesBirthdayMonthDay('1990-12-23T00:00:00Z', '12-23'), true)
  assert.equal(matchesBirthdayMonthDay('1990-12-22', '12-23'), false)
  assert.equal(matchesBirthdayMonthDay(null, '12-23'), false)
})

test('buildBirthdayGreetingContextFromRow respeita status e janela de 30 dias', () => {
  const nowMs = Date.parse('2026-12-23T12:00:00.000Z')
  const valid = buildBirthdayGreetingContextFromRow(
    {
      id: 42,
      customer_id: 9,
      outbound_message_id: 100,
      birthday_date: '2026-12-23',
      birthday_year: 2026,
      sent_at: '2026-12-20T12:00:00.000Z',
      status: 'sent',
    },
    nowMs
  )
  assert.equal(valid?.greetingId, 42)
  assert.equal(valid?.birthdayYear, 2026)

  assert.equal(
    buildBirthdayGreetingContextFromRow(
      { id: 42, sent_at: '2026-10-01T12:00:00.000Z', status: 'sent' },
      nowMs
    ),
    null
  )
  assert.equal(
    buildBirthdayGreetingContextFromRow(
      { id: 42, sent_at: '2026-12-20T12:00:00.000Z', status: 'failed' },
      nowMs
    ),
    null
  )

  assert.equal(
    readBirthdayGreetingContextFromMetadata(
      { birthdayGreetingContext: { greetingId: 42, expiresAt: '2026-12-22T00:00:00.000Z' } },
      nowMs
    ),
    null
  )
  assert.equal(
    readBirthdayGreetingContextFromMetadata(
      { birthdayGreetingContext: { greetingId: 42, expiresAt: '2026-12-25T00:00:00.000Z' } },
      nowMs
    )?.greetingId,
    42
  )
})
