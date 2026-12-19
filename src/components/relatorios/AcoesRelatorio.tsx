'use client'

import { useState } from 'react'
import { FileDown, Printer } from 'lucide-react'
import type { jsPDF } from 'jspdf'

type Props = {
  quantidade: number
  total: number
  unidade: 'produtos' | 'vendas'
  arquivo: string
  gerar: () => Promise<jsPDF>
}

export default function AcoesRelatorio({ quantidade, total, unidade, arquivo, gerar }: Props) {
  const [gerando, setGerando] = useState(false)

  async function exportar(imprimir: boolean) {
    const janela = imprimir ? window.open('', '_blank') : null
    if (imprimir && !janela) {
      window.alert('Permita abrir uma nova aba para imprimir ou baixe o PDF.')
      return
    }
    setGerando(true)
    try {
      const pdf = await gerar()
      if (janela) {
        pdf.autoPrint()
        const url = URL.createObjectURL(pdf.output('blob'))
        janela.location.replace(url)
        window.setTimeout(() => URL.revokeObjectURL(url), 120000)
      } else {
        pdf.save(arquivo)
      }
    } catch (error) {
      janela?.close()
      console.error('Falha ao gerar relatório', error)
      window.alert('Não foi possível gerar o relatório. Tente novamente.')
    } finally {
      setGerando(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2 px-3 py-2 border-b border-white/10">
      <span className="mr-auto text-slate-400" role="status">
        {gerando ? 'Gerando relatório…' : `${quantidade} de ${total} ${unidade}`}
      </span>
      <button type="button" disabled={gerando || !quantidade} onClick={() => exportar(true)}
        className="flex items-center gap-1.5 rounded px-3 py-1.5 font-semibold text-slate-200 bg-white/10 hover:bg-white/15 disabled:opacity-50">
        <Printer className="h-4 w-4" /> Imprimir
      </button>
      <button type="button" disabled={gerando || !quantidade} onClick={() => exportar(false)}
        className="flex items-center gap-1.5 rounded px-3 py-1.5 font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50">
        <FileDown className="h-4 w-4" /> Baixar PDF
      </button>
    </div>
  )
}
