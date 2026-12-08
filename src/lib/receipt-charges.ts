export function receiptChargesText(operations: Array<{received_amount: number, interest_amount: number, late_fine: number | null, late_interest: number | null, late_discount: number | null}>) {
    if (!operations.length || operations.some(op => op.late_fine == null)) return ''
    const totals = operations.reduce((t, op) => ({
        principal: t.principal + Number(op.received_amount) - Number(op.interest_amount),
        fine: t.fine + Number(op.late_fine), interest: t.interest + Number(op.late_interest),
        discount: t.discount + Number(op.late_discount)
    }), {principal: 0, fine: 0, interest: 0, discount: 0})
    const money = (n: number) => n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
    return `Principal ${money(totals.principal)} · Multa ${money(totals.fine)} · Juros ${money(totals.interest)} · Desconto ${money(totals.discount)}`
}
