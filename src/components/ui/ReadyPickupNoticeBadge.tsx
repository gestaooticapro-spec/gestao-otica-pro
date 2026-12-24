'use client'

import { CheckCheck } from 'lucide-react'
import { formatReadyPickupNotice } from '@/lib/whatsapp/ready-pickup-notice'

type Props = {
  notifiedAt?: string | null
  count?: number | null
  tone?: 'dark' | 'light'
  size?: 'sm' | 'md'
  className?: string
}

export function ReadyPickupNoticeBadge({
  notifiedAt,
  count,
  tone = 'dark',
  size = 'md',
  className = '',
}: Props) {
  const formatted = formatReadyPickupNotice(notifiedAt, count)
  if (!formatted) return null

  const toneClass =
    tone === 'light'
      ? 'border-sky-300 bg-sky-50 text-sky-800'
      : 'border-sky-400/35 bg-sky-500/15 text-sky-200'

  const sizeClass =
    size === 'sm'
      ? 'px-2 py-0.5 text-[10px] gap-1'
      : 'px-2.5 py-1 text-[11px] gap-1.5'

  const iconClass = size === 'sm' ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'

  return (
    <span
      title={formatted.title}
      className={`inline-flex items-center rounded-full border font-bold tracking-tight whitespace-nowrap ${toneClass} ${sizeClass} ${className}`.trim()}
    >
      <CheckCheck className={iconClass} />
      <span>{formatted.label}</span>
    </span>
  )
}
