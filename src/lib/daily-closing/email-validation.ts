export type RecipientEmailValidationResult =
  | { ok: true; email: string }
  | { ok: false; message: string }

const SINGLE_MAILBOX_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i

export function normalizeSingleRecipientEmail(raw: string | null | undefined): RecipientEmailValidationResult {
  const value = typeof raw === 'string' ? raw : ''

  if (/[\r\n\t\0]/.test(value)) {
    return { ok: false, message: 'O e-mail do destinatário contém caracteres de controle inválidos.' }
  }

  const trimmed = value.trim().toLowerCase()
  if (!trimmed) {
    return { ok: false, message: 'Informe um endereço de e-mail válido para o destinatário.' }
  }

  if (trimmed.length > 254) {
    return { ok: false, message: 'O endereço de e-mail excede o limite de 254 caracteres.' }
  }

  if (/[,;<>()\[\]\s\\]/.test(trimmed)) {
    return {
      ok: false,
      message: 'Informe apenas um único endereço de e-mail válido, sem vírgulas, espaços ou múltiplos destinatários.',
    }
  }

  const atCount = trimmed.split('@').length - 1
  if (atCount !== 1 || !SINGLE_MAILBOX_RE.test(trimmed)) {
    return { ok: false, message: 'Informe um único endereço de e-mail válido.' }
  }

  return { ok: true, email: trimmed }
}
