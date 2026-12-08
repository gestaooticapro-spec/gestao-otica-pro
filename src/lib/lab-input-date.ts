export function formatLabDate(value: string | null) {
    if (!value) return ''
    const date = new Date(value)
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0,16)
}

export function serializeLabDates(form: FormData) {
    for (const name of ['dt_pedido_em','dt_lente_chegou','dt_montado_no_lab','dt_montado_em','dt_recebido_na_loja','dt_entregue_em']) {
        const value = form.get(name)
        if (typeof value === 'string' && value) form.set(name, new Date(value).toISOString())
    }
    return form
}
