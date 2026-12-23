export type TenantFeatureSettings = {
  tenant_id: string
  indicated_by_enabled: boolean
  daily_closing_email_enabled: boolean
  exists: boolean
  updated_at: string | null
  updated_by_user_id: string | null
}

export type IndicatedByStatus = 'informed' | 'none_explicit'

export type IndicatedByInput = {
  status: IndicatedByStatus
  name?: string | null
}

export const DEFAULT_TENANT_FEATURE_FLAGS = {
  indicated_by_enabled: false,
  daily_closing_email_enabled: false,
} as const

export const INDICATED_BY_MAX_LENGTH = 120

export const INDICATED_BY_VALIDATION_MESSAGE =
  'Informe quem indicou ou marque “Não houve indicação” para salvar a venda.'

export function normalizeIndicatedByName(value: string | null | undefined): string | null {
  const normalized = String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
  return normalized ? normalized : null
}

export function parseIndicatedByInlineValue(rawText: string | null | undefined): IndicatedByInput {
  const normalized = normalizeIndicatedByName(rawText)
  if (!normalized) {
    return { status: 'none_explicit', name: null }
  }
  return { status: 'informed', name: normalized }
}

export function validateIndicatedByInput(
  enabled: boolean,
  input: IndicatedByInput | null | undefined
):
  | { ok: true; status: IndicatedByStatus | null; name: string | null }
  | { ok: false; message: string } {
  if (!enabled) {
    if (input != null && (input.status != null || normalizeIndicatedByName(input.name) != null)) {
      return {
        ok: false,
        message: 'O campo "Indicado por" está desativado para esta empresa.',
      }
    }
    return { ok: true, status: null, name: null }
  }

  if (!input || (input.status !== 'informed' && input.status !== 'none_explicit')) {
    return { ok: false, message: INDICATED_BY_VALIDATION_MESSAGE }
  }

  if (input.status === 'none_explicit') {
    return { ok: true, status: 'none_explicit', name: null }
  }

  const normalized = normalizeIndicatedByName(input.name)
  if (!normalized) {
    return { ok: false, message: INDICATED_BY_VALIDATION_MESSAGE }
  }
  if (normalized.length > INDICATED_BY_MAX_LENGTH) {
    return {
      ok: false,
      message: `O nome de quem indicou deve ter no máximo ${INDICATED_BY_MAX_LENGTH} caracteres.`,
    }
  }

  return { ok: true, status: 'informed', name: normalized }
}

export function formatIndicatedByForDisplay(
  status: string | null | undefined,
  name: string | null | undefined,
  context: 'report' | 'detail' = 'detail'
): string {
  if (status === 'informed') {
    const clean = normalizeIndicatedByName(name)
    return clean || (context === 'report' ? 'Não indicado' : 'Sem indicação')
  }
  if (status === 'none_explicit') {
    return 'Não houve indicação'
  }
  return context === 'report' ? 'Não indicado' : 'Não indicado (histórico)'
}
