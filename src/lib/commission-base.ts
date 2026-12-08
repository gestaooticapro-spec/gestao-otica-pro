export function collectsOnReceipt(sale: any, employeeId: number) {
    return sale.sale_collection_policies?.some((p: { employee_id: number }) => p.employee_id === employeeId)
}

export function commissionSaleBase(sale: any, employeeId: number): number {
    const total = Number(sale.valor_final || 0)
    if (!collectsOnReceipt(sale, employeeId)) return total
    const direct = (sale.pagamentos || []).reduce((sum: number, p: any) =>
        sum + (p.parcela_id == null ? Number(p.valor_pago || 0) : 0), 0)
    return Math.min(total, direct)
}

