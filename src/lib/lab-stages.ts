import type { LabOSResult } from './actions/lab.actions'

export type LabStage = 'falta_pedir' | 'lentes_pedidas' | 'lentes_chegaram' | 'montagem_externa' | 'aguardando_retorno' | 'oculos_montado'

export const STAGE_ORDER: LabStage[] = ['falta_pedir', 'lentes_pedidas', 'lentes_chegaram', 'montagem_externa', 'aguardando_retorno', 'oculos_montado']

type StageDates = Pick<LabOSResult, 'dt_montado_em' | 'dt_montado_no_lab' | 'dt_recebido_na_loja' | 'dt_lente_chegou' | 'dt_pedido_em'> & { os_enviada_ao_lab: boolean | null }

export function getLabStage(item: StageDates): LabStage {
    if (item.os_enviada_ao_lab ? item.dt_recebido_na_loja : item.dt_montado_em) return 'oculos_montado'
    if (item.os_enviada_ao_lab && item.dt_montado_no_lab) return 'aguardando_retorno'
    if (item.dt_lente_chegou) return item.os_enviada_ao_lab ? 'montagem_externa' : 'lentes_chegaram'
    return item.dt_pedido_em ? 'lentes_pedidas' : 'falta_pedir'
}

export function getLabDropDestinations(item: StageDates) {
    const current = getLabStage(item)
    const stages = STAGE_ORDER.filter(stage => item.os_enviada_ao_lab
        ? stage !== 'lentes_chegaram'
        : stage !== 'montagem_externa' && stage !== 'aguardando_retorno')
    const index = stages.indexOf(current)
    const next: LabStage | undefined = stages[index + 1]
    const previous: LabStage | undefined = current === 'oculos_montado' && !item.dt_montado_no_lab
        ? stages[2] : stages[index - 1]
    // Both columns can confirm lens arrival when the order has been sent out for assembly.
    const arrivalAlias: LabStage | undefined = next === 'montagem_externa' ? 'lentes_chegaram' : undefined
    return { current, next, previous, arrivalAlias }
}

export function getAutoAdvanceField(currentStage: LabStage): 'dt_pedido_em' | 'dt_lente_chegou' | 'dt_montado_em' | 'dt_montado_no_lab' | 'dt_recebido_na_loja' | null {
    if (currentStage === 'aguardando_retorno') return 'dt_recebido_na_loja'
    if (currentStage === 'falta_pedir') return 'dt_pedido_em'
    if (currentStage === 'lentes_pedidas') return 'dt_lente_chegou'
    if (currentStage === 'montagem_externa') return 'dt_montado_no_lab'
    if (currentStage === 'lentes_chegaram') return 'dt_montado_em'
    return null
}

export function getRegressField(currentStage: LabStage, item?: LabOSResult): 'dt_pedido_em' | 'dt_lente_chegou' | 'dt_montado_em' | 'dt_montado_no_lab' | 'dt_recebido_na_loja' | null {
    if (currentStage === 'lentes_pedidas') return 'dt_pedido_em'
    if (currentStage === 'lentes_chegaram' || currentStage === 'montagem_externa') return 'dt_lente_chegou'
    if (currentStage === 'aguardando_retorno') return 'dt_montado_no_lab'
    if (currentStage === 'oculos_montado' && item?.os_enviada_ao_lab) return 'dt_recebido_na_loja'
    if (currentStage === 'oculos_montado') return 'dt_montado_em'
    return null
}
