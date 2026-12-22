export type PhoneCountry = 'PY' | 'BR'

export function detectPhoneCountry(digits: string): PhoneCountry {
  if (digits.startsWith('595')) return 'PY'
  if (digits.startsWith('09') && digits.length <= 10) return 'PY'
  return 'BR'
}

export function maskPhone(value: string, normalize = false) {
  const hasPlus = value.trimStart().startsWith('+')
  let digits = value.replace(/\D/g, '')
  if (!digits) return hasPlus ? '+' : ''

  if (detectPhoneCountry(digits) === 'PY' && (!hasPlus || digits.startsWith('595'))) {
    if (digits.startsWith('0')) digits = '595' + digits.substring(1)
    return '+' + digits
      .replace(/^(595)(\d)/, '$1 $2')
      .replace(/^(595 \d{3})(\d)/, '$1 $2')
      .replace(/^(595 \d{3} \d{3})(\d)/, '$1 $2')
  }

  // Só remover o DDI com DDD e número completo. O DDD 55 também existe.
  const brazil = /^55[1-9]\d(?:[2-5]\d{7}|9\d{8})$/.test(digits)
  if (brazil) digits = digits.slice(2)
  else if (hasPlus || digits.length > 11) return value

  // Não completar fixos nem deduzir um DDD para cadastros incompletos.
  if (normalize && /^\d{2}[6-9]\d{7}$/.test(digits)) {
    digits = digits.slice(0, 2) + '9' + digits.slice(2)
  }
  if (digits.length <= 2) return digits
  const number = digits.slice(2)
  const split = number.length <= 8 && /^[2-5]/.test(number) ? 4 : 5
  return '(' + digits.slice(0, 2) + ') ' + number.slice(0, split)
    + (number.length > split ? '-' + number.slice(split) : '')
}

// Salvar outros campos não deve reescrever o telefone importado ou o DDI.
export function phoneForSave(value: string, original?: string | null) {
  if (original && value === maskPhone(original)) return original
  const digits = value.replace(/\D/g, '')
  if (!digits) return ''
  return value.trimStart().startsWith('+') ? '+' + digits : digits
}
