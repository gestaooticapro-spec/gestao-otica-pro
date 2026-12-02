import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ALLOWED_FILES: Record<string, string> = {
  'index.html': 'text/html; charset=utf-8',
  'tour.css': 'text/css; charset=utf-8',
  'tour.js': 'application/javascript; charset=utf-8',
  'otica.png': 'image/png',
  'detalhes.png': 'image/png',
  'tela-loja-vazia.png': 'image/png',
  'cliente-ilustrativo.png': 'image/png',
  'familia-ilustrativa.png': 'image/png',
  'mensagem-ilustrativa.png': 'image/png',
  'os-envelope-lab.png': 'image/png',
  'os-envelope-montagem.png': 'image/png',
  'os-envelope-pronto.png': 'image/png',
  'institucional-extras.png': 'image/png',
  'menu-atendimento.jpg': 'image/jpeg',
}

const INDEX_ASSET_REWRITES: Array<[string, string]> = [
  ['../../public/favicon.svg', '/favicon.svg'],
  ["url('otica.png')", "url('/apresentacao/otica.png')"],
  ["url('detalhes.png')", "url('/apresentacao/detalhes.png')"],
  ['href="tour.css"', 'href="/apresentacao/tour.css"'],
  ['src="tour.js"', 'src="/apresentacao/tour.js"'],
  ['src="menu-atendimento.jpg"', 'src="/apresentacao/menu-atendimento.jpg"'],
  ['src="tela-loja-vazia.png"', 'src="/apresentacao/tela-loja-vazia.png"'],
  ['src="cliente-ilustrativo.png"', 'src="/apresentacao/cliente-ilustrativo.png"'],
  ['src="familia-ilustrativa.png"', 'src="/apresentacao/familia-ilustrativa.png"'],
  ['src="mensagem-ilustrativa.png"', 'src="/apresentacao/mensagem-ilustrativa.png"'],
]

export async function GET(
  _request: Request,
  context: { params: { slug?: string[] } },
) {
  const slug = context.params?.slug

  if (slug && slug.length > 1) {
    return new NextResponse('Not found', { status: 404 })
  }

  const filename = slug && slug.length === 1 ? slug[0] : 'index.html'
  const contentType = ALLOWED_FILES[filename]
  if (!contentType) {
    return new NextResponse('Not found', { status: 404 })
  }

  try {
    const filePath = path.join(process.cwd(), 'tmp', 'previa-introducao', filename)
    const buffer = await readFile(filePath)
    if (filename === 'index.html') {
      let html = buffer.toString('utf8')
      for (const [from, to] of INDEX_ASSET_REWRITES) {
        html = html.replaceAll(from, to)
      }
      return new NextResponse(html, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'no-store',
        },
      })
    }

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'no-store',
      },
    })
  } catch {
    return new NextResponse('Not found', { status: 404 })
  }
}
