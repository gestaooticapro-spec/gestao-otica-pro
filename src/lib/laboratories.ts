export type Laboratory = { id: number; name: string; active: boolean; preference: 'vs' | 'multi' | 'both' | null }
export type LabDirectory = { enabled: boolean; timezone?: string; labs: Laboratory[] }
export type Assignment = { laboratorio_id?: number | null; lab_revision?: number; lab_nome?: string | null }
export type LegacyOrder = { id: number; lab_nome: string | null; lab_revision: number }

export function preferredLab(labs: Laboratory[], addition: string) {
    const type = parseFloat(addition.replace(',', '.')) > 0 ? 'multi' : 'vs'
    return labs.find((lab) => lab.active && (lab.preference === type || lab.preference === 'both'))?.id
}

export function matchLegacy(labs: Laboratory[], name: string | null) {
    const matches = labs.filter(
        (lab) => lab.active && lab.name.trim().toLowerCase() === name?.trim().toLowerCase(),
    )
    return matches.length === 1 ? matches[0] : undefined
}

export function assignmentInput(form: FormData) {
    const raw = form.get('laboratorio_id')
    const id = Number(raw)
    const revision = Number(form.get('lab_revision'))
    if (
        !Number.isSafeInteger(id) ||
        (raw !== '' && id <= 0) ||
        !form.has('lab_revision') ||
        !Number.isSafeInteger(revision) ||
        revision < 0
    )
        return null
    return { id: raw === '' ? null : id, revision }
}
