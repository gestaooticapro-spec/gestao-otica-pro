const fields = ['od_esferico', 'od_cilindrico', 'od_eixo', 'oe_esferico', 'oe_cilindrico', 'oe_eixo'] as const
type Field = typeof fields[number]
type Values = Partial<Record<Field, string>>
export type NearState = { manual: Values, preserveBlanks?: boolean }

export function loadedNear(recipe?: Partial<Record<`receita_perto_${Field}`, string | null>> | null): NearState {
    const manual: Values = {}
    for (const field of fields) {
        const value = recipe?.[`receita_perto_${field}`]
        if (value?.trim() && !['+', '-'].includes(value.trim())) manual[field] = value
    }
    return { manual, preserveBlanks: Boolean(recipe) }
}

function hundredths(value: string) {
    const normalized = value.trim().replace(',', '.')
    return /^[+-]?\d+(?:\.\d{1,2})?$/.test(normalized) ? Math.round(Number(normalized) * 100) : null
}

export function nearValues(distance: Required<Values>, addition: string, state: NearState) {
    const result: Values = {}
    const add = hundredths(addition)
    if (!state.preserveBlanks && add !== null && add > 0) {
        for (const eye of ['od', 'oe'] as const) {
            const sphere = hundredths(distance[`${eye}_esferico`])
            if (sphere === null) continue
            const sum = sphere + add
            result[`${eye}_esferico`] = (sum < 0 ? '-' : '+') + (Math.abs(sum) / 100).toFixed(2).replace('.', ',')
            const cylinder = distance[`${eye}_cilindrico`]
            if (hundredths(cylinder) !== null) result[`${eye}_cilindrico`] = cylinder
            result[`${eye}_eixo`] = distance[`${eye}_eixo`]
        }
    }
    return { ...result, ...state.manual }
}
