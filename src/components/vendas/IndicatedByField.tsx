'use client'

import { UserCheck } from 'lucide-react'
import {
  INDICATED_BY_MAX_LENGTH,
  type IndicatedByInput,
  type IndicatedByStatus,
} from '@/lib/tenant-features'

type IndicatedByFieldProps = {
  enabled: boolean
  value: IndicatedByInput | null
  onChange: (next: IndicatedByInput | null) => void
  disabled?: boolean
  error?: string | null
  compact?: boolean
}

export default function IndicatedByField({
  enabled,
  value,
  onChange,
  disabled = false,
  error = null,
  compact = false,
}: IndicatedByFieldProps) {
  if (!enabled) return null

  const isNoneExplicit = value?.status === 'none_explicit'
  const textValue = isNoneExplicit ? '' : value?.name || ''

  const handleTextChange = (nextText: string) => {
    const trimmedCheck = nextText.trim()
    if (!trimmedCheck) {
      onChange(null)
      return
    }
    onChange({
      status: 'informed' satisfies IndicatedByStatus,
      name: nextText.slice(0, INDICATED_BY_MAX_LENGTH),
    })
  }

  const handleToggleNone = (checked: boolean) => {
    if (checked) {
      onChange({ status: 'none_explicit', name: null })
      return
    }
    onChange(null)
  }

  const labelStyle = compact
    ? 'block text-[10px] font-black text-slate-400 uppercase mb-1 tracking-[0.1em]'
    : 'block text-[10px] font-black text-slate-400 uppercase mb-1.5 tracking-[0.1em]'

  const inputStyle = compact
    ? 'block w-full rounded-xl border border-white/10 bg-white/5 text-white h-10 text-sm pl-10 pr-3 focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50 focus:outline-none font-bold transition-all placeholder:font-normal placeholder:text-slate-500 backdrop-blur-md disabled:opacity-50'
    : 'block w-full rounded-xl border border-white/10 bg-white/5 text-white h-11 text-sm pl-11 pr-4 focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50 focus:outline-none font-bold transition-all placeholder:font-normal placeholder:text-slate-500 backdrop-blur-md disabled:opacity-50'

  return (
    <div className="space-y-2">
      <label className={labelStyle}>Quem indicou? *</label>
      <div className="relative">
        <UserCheck className="absolute left-3.5 top-3 h-5 w-5 text-slate-500 z-10 pointer-events-none" />
        <input
          type="text"
          value={textValue}
          onChange={(e) => handleTextChange(e.target.value)}
          disabled={disabled || isNoneExplicit}
          maxLength={INDICATED_BY_MAX_LENGTH}
          placeholder="Digite o nome de quem indicou"
          className={inputStyle}
        />
      </div>

      <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={isNoneExplicit}
          onChange={(e) => handleToggleNone(e.target.checked)}
          disabled={disabled}
          className="h-4 w-4 rounded border-white/20 bg-slate-900 text-cyan-500 focus:ring-cyan-500 disabled:opacity-50"
        />
        <span>Não houve indicação</span>
      </label>

      {error ? (
        <p className="text-xs font-bold text-rose-300">{error}</p>
      ) : null}
    </div>
  )
}
