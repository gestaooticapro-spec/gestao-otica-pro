import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import {
  PUBLIC_USAGE_MAX_QUESTIONS,
  generatePublicUsageAnswer,
  parsePublicUsageRequest,
} from '@/lib/server/public-usage-assistant'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const VISITOR_COOKIE = 'mb_lp_ai_vid'
const WINDOW_MS = 30 * 60 * 1000
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]'])

type Bucket = { count: number; expires: number; pending: boolean }
const buckets = new Map<string, Bucket>()

function parseCookieValue(header: string | null, name: string) {
  if (!header) return null
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    if (part.slice(0, idx).trim() === name) {
      const value = part.slice(idx + 1).trim()
      if (/^[a-f0-9-]{16,64}$/i.test(value)) return value
    }
  }
  return null
}

function getClientIp(request: Request) {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first
  }
  return request.headers.get('x-real-ip')?.trim() || 'local'
}

function cleanExpired(now: number) {
  for (const [key, bucket] of buckets) {
    if (bucket.expires <= now && !bucket.pending) buckets.delete(key)
  }
}

function getOrCreateBucket(key: string, now: number) {
  const existing = buckets.get(key)
  if (existing && existing.expires > now) return existing
  const created: Bucket = { count: 0, expires: now + WINDOW_MS, pending: false }
  buckets.set(key, created)
  return created
}

function buildResponse(body: unknown, status: number, visitorId: string | null, isNewCookie: boolean, secure: boolean) {
  const res = NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
  if (visitorId && isNewCookie) {
    res.cookies.set(VISITOR_COOKIE, visitorId, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: Math.floor(WINDOW_MS / 1000),
      secure,
    })
  }
  return res
}

export async function GET(request: Request) {
  const now = Date.now()
  cleanExpired(now)
  const existingVid = parseCookieValue(request.headers.get('cookie'), VISITOR_COOKIE)
  const vidBucket = existingVid ? buckets.get(`vid:${existingVid}`) : undefined
  const used = vidBucket && vidBucket.expires > now ? vidBucket.count : 0
  const remaining = Math.max(0, PUBLIC_USAGE_MAX_QUESTIONS - used)
  return NextResponse.json(
    { limit: PUBLIC_USAGE_MAX_QUESTIONS, remaining },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  )
}

export async function POST(request: Request) {
  let release: (() => void) | undefined
  const url = new URL(request.url)
  const isSecure = url.protocol === 'https:'
  const isLocalHost = LOCAL_HOSTS.has(url.hostname)

  const existingVid = parseCookieValue(request.headers.get('cookie'), VISITOR_COOKIE)
  const visitorId = existingVid || crypto.randomUUID()
  const isNewCookie = !existingVid

  try {
    const origin = request.headers.get('origin')
    if (origin && origin !== url.origin) {
      return buildResponse({ error: 'Origem não permitida.' }, 403, visitorId, isNewCookie, isSecure)
    }

    if (Number(request.headers.get('content-length')) > 24000) {
      return buildResponse({ error: 'A pergunta está muito longa.' }, 413, visitorId, isNewCookie, isSecure)
    }

    const raw = await request.text()
    if (Buffer.byteLength(raw, 'utf8') > 24000) {
      return buildResponse({ error: 'A pergunta está muito longa.' }, 413, visitorId, isNewCookie, isSecure)
    }

    let body: unknown
    try {
      body = JSON.parse(raw)
    } catch {
      return buildResponse({ error: 'Não foi possível ler a pergunta.' }, 400, visitorId, isNewCookie, isSecure)
    }

    const input = parsePublicUsageRequest(body)
    if (!input) {
      return buildResponse({ error: 'Confira sua pergunta e tente novamente.' }, 400, visitorId, isNewCookie, isSecure)
    }

    const now = Date.now()
    cleanExpired(now)
    const ip = getClientIp(request)
    const vidBucket = getOrCreateBucket(`vid:${visitorId}`, now)
    const ipBucket = getOrCreateBucket(`ip:${ip}`, now)
    const ipCap = isLocalHost ? 12 : PUBLIC_USAGE_MAX_QUESTIONS
    const remainingBefore = Math.max(0, PUBLIC_USAGE_MAX_QUESTIONS - vidBucket.count)

    if (vidBucket.pending || ipBucket.pending) {
      return buildResponse(
        { error: 'Aguarde a resposta atual terminar.', remaining: remainingBefore },
        429,
        visitorId,
        isNewCookie,
        isSecure,
      )
    }

    if (vidBucket.count >= PUBLIC_USAGE_MAX_QUESTIONS || ipBucket.count >= ipCap) {
      return buildResponse(
        { error: 'Você usou as 3 perguntas desta demonstração.', remaining: 0 },
        429,
        visitorId,
        isNewCookie,
        isSecure,
      )
    }

    vidBucket.pending = true
    ipBucket.pending = true
    release = () => {
      vidBucket.pending = false
      ipBucket.pending = false
    }

    const result = await generatePublicUsageAnswer({
      message: input.message,
      history: input.history,
      signal: request.signal,
      logUsage: isLocalHost,
    })

    vidBucket.count += 1
    ipBucket.count += 1
    const remaining = Math.max(0, PUBLIC_USAGE_MAX_QUESTIONS - vidBucket.count)

    return buildResponse(
      { answer: result.answer, screens: result.screens, remaining },
      200,
      visitorId,
      isNewCookie,
      isSecure,
    )
  } catch {
    return buildResponse(
      { error: 'Não consegui consultar a base agora. Tente novamente em alguns instantes.' },
      503,
      visitorId,
      isNewCookie,
      isSecure,
    )
  } finally {
    release?.()
  }
}
