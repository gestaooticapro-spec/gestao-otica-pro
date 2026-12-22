import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_MANUAL_READY_PICKUP_TEMPLATE,
  buildManualWhatsAppMessagesSettings,
  renderManualReadyPickupMessage,
} from '@/lib/whatsapp/manual-messages'

test('default template renders byte-for-byte identical legacy ready pickup message', () => {
  const rendered = renderManualReadyPickupMessage(undefined, {
    patientName: 'Maria',
    customerName: 'João Silva',
  })

  assert.equal(
    rendered,
    'Olá! Tudo bem? Aqui é da Ótica. Os óculos de Maria ficaram prontos! Quando puder, passe aqui para retirar e ajustar.'
  )
})

test('custom template replaces placeholders case-insensitively and separates dependent from holder', () => {
  const template = 'Oi, {NOME}! Os óculos de {Paciente} (responsável: {TITULAR}) estão prontos na loja.'
  const rendered = renderManualReadyPickupMessage(template, {
    patientName: 'Maria Souza',
    customerName: 'João Souza',
  })

  assert.equal(
    rendered,
    'Oi, João! Os óculos de Maria Souza (responsável: João Souza) estão prontos na loja.'
  )
})

test('blank or whitespace-only saved template falls back to default', () => {
  assert.equal(
    buildManualWhatsAppMessagesSettings({ ready_for_pickup: '   ' }).ready_for_pickup,
    DEFAULT_MANUAL_READY_PICKUP_TEMPLATE
  )
  assert.equal(
    renderManualReadyPickupMessage('   ', { patientName: 'Ana' }),
    'Olá! Tudo bem? Aqui é da Ótica. Os óculos de Ana ficaram prontos! Quando puder, passe aqui para retirar e ajustar.'
  )
})

test('custom template without placeholders is returned intact', () => {
  const template = 'Seu pedido está pronto para retirada em horário comercial!'
  assert.equal(
    renderManualReadyPickupMessage(template, {
      patientName: 'Carlos',
      customerName: 'Carlos Lima',
    }),
    template
  )
})

test('missing names fall back cleanly to Consumidor and cliente', () => {
  assert.equal(
    renderManualReadyPickupMessage('Olá, {nome}! Óculos de {paciente} ({titular}) prontos.', {}),
    'Olá, Consumidor! Óculos de Consumidor (Consumidor) prontos.'
  )
})
