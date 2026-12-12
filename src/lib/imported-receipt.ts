// Snapshot from the migration. Never use it to create or reverse a payment.
export type ImportedReceipt = {
    parcela_id: number
    recebido: number
    recebido_em: string
    forma: string | null
    acrescimo: number
    desconto: number
    multa: number
    juros: number
}
