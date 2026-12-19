export type ModeloRelatorio = {
  titulo: string
  loja: string
  subtitulo: string
  emissao: string
  resumo: string
  rodape: string
  fonte: number
  primeiraNumerica: number
  abreviar: number[]
  larguras: number[]
  colunas: string[]
  linhas: string[][]
}

function texto(valor: string) {
  return String(valor ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

export function paginaImpressao(m: ModeloRelatorio) {
  const largura = m.larguras.reduce((total, mm) => total + mm, 0)
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
  <title>${texto(m.titulo)}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm;
      @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 8pt Arial; color: #444 }
    }
    body { margin:0; color:#111; background:white; font:${m.fonte}pt Arial,sans-serif }
    table { width:100%; table-layout:fixed; border-collapse:collapse }
    thead { display:table-header-group; break-inside:avoid }
    tr { break-inside:avoid }
    th,td { padding:1.2mm 1mm; text-align:left; overflow-wrap:anywhere; border-bottom:0.2mm solid #ccc }
    thead tr:last-child th { background:#eee; border-block:0.3mm solid #555 }
    tr > :nth-child(n+${m.primeiraNumerica + 1}) { text-align:right }
    .resumo { padding:0 0 2mm; border:0; font-size:9pt; line-height:1.6; white-space:pre-wrap }
    .resumo div { display:flex; justify-content:space-between; gap:4mm; align-items:baseline }
    .resumo b { font-size:14pt }
    .resumo span { font-weight:normal }
    .curto { white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
  </style></head><body><table>
  <colgroup>${m.larguras.map(mm => `<col style="width:${100 * mm / largura}%">`).join('')}</colgroup>
  <thead><tr><th class="resumo" colspan="${m.colunas.length}"><div><b>${texto(m.titulo)}</b>${texto(m.loja)}</div><div><span>${texto(m.subtitulo)}</span><span>Emitido em ${texto(m.emissao)}</span></div><div>${texto(m.resumo)}<span>${texto(m.rodape)}</span></div></th></tr>
  <tr>${m.colunas.map(c => `<th>${texto(c)}</th>`).join('')}</tr></thead>
  <tbody>${m.linhas.map(row => `<tr>${row.map((c, i) =>
    `<td${m.abreviar.includes(i) ? ' class="curto"' : ''}>${texto(c)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></body></html>`
}

export function imprimirRelatorio(modelo: ModeloRelatorio) {
  return new Promise<void>((resolve, reject) => {
    const frame = document.createElement('iframe')
    frame.style.cssText = 'position:fixed;left:-200vw;top:0;width:297mm;height:210mm;border:0'
    frame.setAttribute('aria-hidden', 'true')
    frame.onload = () => {
      try {
        const janela = frame.contentWindow
        if (!janela) throw new Error('Impressão indisponível')
        const remover = () => frame.remove()
        janela.addEventListener('afterprint', remover, { once: true })
        janela.print()
        window.setTimeout(remover, 300000)
        resolve()
      } catch (error) {
        frame.remove()
        reject(error)
      }
    }
    frame.srcdoc = paginaImpressao(modelo)
    document.body.appendChild(frame)
  })
}
