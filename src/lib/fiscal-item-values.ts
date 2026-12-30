type FiscalLine = {
    quantidade: number
    valor_unitario: number
    valor_total: number
}

type SaleLine = {
    product_id?: number | null
    quantidade: number
    valor_unitario: number
    valor_total_item: number
    detalhes_avulsos?: { linha_origem?: unknown; original_price?: unknown } | null
}

function cents(value: number) {
    return Math.round((value + Number.EPSILON) * 100)
}

function validAmount(value: number) {
    return Number.isFinite(value) && value >= 0 && Number.isSafeInteger(cents(value))
        && Math.abs(value - cents(value) / 100) < 1e-8
}

function invalidItem(index: number): never {
    throw new Error(`Item ${index + 1}: confira a quantidade, o valor unitário e o total. Os valores não conferem.`)
}

// As duas exportações SSÓtica têm o mesmo bloco de preços, deslocado em quatro colunas.
// Só usamos ajustes documentados na linha original, nunca um marcador enviado pelo navegador.
function matchesImport(item: SaleLine) {
    const row = item.detalhes_avulsos?.linha_origem
    if (!Array.isArray(row)) return false
    return [0, 4].some(offset => {
        const read = (column: number) => {
            const value = row[column + offset]
            return typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN
        }
        const adjustment = (column: number) => row[column + offset] == null ? 0 : read(column)
        const extra = adjustment(24)
        const discount = adjustment(25)
        const base = item.quantidade * item.valor_unitario
        return read(19) === item.quantidade && read(22) === item.valor_unitario
            && validAmount(extra) && validAmount(-discount)
            && cents(base + extra + discount) === cents(item.valor_total_item)
            && (read(27) === item.valor_total_item ||
                (row[27 + offset] === null && item.valor_total_item === 0))
    })
}

export function fiscalUnit(item: SaleLine, source: string | null | undefined, index: number) {
    const { quantidade: qty, valor_unitario: unit, valor_total_item: total } = item
    if (!Number.isSafeInteger(qty) || qty <= 0 || !validAmount(unit) || !validAmount(total)) invalidItem(index)
    if (qty * cents(unit) === cents(total)) return unit

    // O rateio do desconto guarda o total em centavos e o unitário em numeric(10,2).
    const rounded = qty > 1 && item.detalhes_avulsos?.original_price != null
        && Math.floor((2 * cents(total) + qty) / (2 * qty)) === cents(unit)
    if (!rounded && !(source === 'ssotica' && matchesImport(item))) invalidItem(index)
    return Number((total / qty).toFixed(10))
}

export function validateFiscalLines(lines: FiscalLine[], documentTotal?: number) {
    if (!lines?.length) throw new Error('Adicione ao menos um item para emitir a nota.')
    let sum = 0
    lines.forEach(({ quantidade, valor_unitario, valor_total }, index) => {
        if (!Number.isFinite(quantidade) || quantidade <= 0 || Number(quantidade.toFixed(4)) !== quantidade ||
            !Number.isFinite(valor_unitario) || valor_unitario < 0 || Number(valor_unitario.toFixed(10)) !== valor_unitario ||
            !validAmount(valor_total) || cents(quantidade * valor_unitario) !== cents(valor_total)) invalidItem(index)
        sum += cents(valor_total)
    })
    if (documentTotal !== undefined && (!validAmount(documentTotal) || cents(documentTotal) !== sum)) {
        throw new Error('A soma dos itens não confere com o total da nota. Revise a venda antes de emitir.')
    }
}

// A tela pode reordenar os itens. Consuma cada linha da venda uma única vez.
export function prepareSaleLines<T extends FiscalLine & { codigo: string }>(
    lines: T[], sale: { import_source_system?: string | null; valor_final: number; venda_itens: SaleLine[] },
    total: number,
): T[] {
    if (!Array.isArray(sale.venda_itens) || sale.venda_itens.length !== lines.length ||
        !validAmount(sale.valor_final) || cents(total) !== cents(sale.valor_final)) {
        throw new Error('Os itens ou o total não conferem com a venda. Atualize a tela antes de emitir.')
    }
    const remaining = sale.venda_itens.map((item, index) => ({
        item, unit: fiscalUnit(item, sale.import_source_system, index),
    }))
    return lines.map((line, index) => {
        const match = remaining.findIndex(({ item, unit }) =>
            (item.product_id == null ? ['GEN', '0'].includes(line.codigo) : String(item.product_id) === line.codigo) &&
            item.quantidade === line.quantidade && (item.valor_unitario === line.valor_unitario || unit === line.valor_unitario) &&
            item.valor_total_item === line.valor_total)
        if (match < 0) invalidItem(index)
        const [{ unit }] = remaining.splice(match, 1)
        return { ...line, valor_unitario: unit }
    })
}
