import type { LabOSResult } from './actions/lab.actions'

export type LabStage = 'falta_pedir' | 'lentes_pedidas' | 'lentes_chegaram' | 'montagem_externa' | 'aguardando_retorno' | 'oculos_montado'

export const STAGE_ORDER: LabStage[] = ['falta_pedir', 'lentes_pedidas', 'lentes_chegaram', 'montagem_externa', 'aguardando_retorno', 'oculos_montado']

export const EXTERNAL_STAGES: LabStage[] = ['falta_pedir', 'lentes_pedidas', 'oculos_montado']

export type StageDates = Pick<LabOSResult, 'dt_montado_em' | 'dt_montado_no_lab' | 'dt_recebido_na_loja' | 'dt_lente_chegou' | 'dt_pedido_em'> & { os_enviada_ao_lab: boolean | null }

export function getLabStage(item: StageDates, externalAssembly = false): LabStage {
    if (item.os_enviada_ao_lab ? item.dt_recebido_na_loja : item.dt_montado_em) return 'oculos_montado'
    if (externalAssembly) return item.dt_pedido_em || item.dt_lente_chegou || item.dt_montado_no_lab ? 'lentes_pedidas' : 'falta_pedir'
    if (item.os_enviada_ao_lab && item.dt_montado_no_lab) return 'aguardando_retorno'
    if (item.dt_lente_chegou) return item.os_enviada_ao_lab ? 'montagem_externa' : 'lentes_chegaram'
    return item.dt_pedido_em ? 'lentes_pedidas' : 'falta_pedir'
}

export function getLabDropDestinations(item: StageDates, externalAssembly = false) {
    const current = getLabStage(item, externalAssembly)
    if (externalAssembly) {
        const index = EXTERNAL_STAGES.indexOf(current)
        // O histórico anterior comprova que já houve pedido. Não apague essas etapas ao recuar.
        const locked = current === 'lentes_pedidas' && (item.dt_lente_chegou || item.dt_montado_no_lab)
        return {current, next:EXTERNAL_STAGES[index+1], previous:locked ? undefined : EXTERNAL_STAGES[index-1], arrivalAlias:undefined}
    }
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

export function getAutoAdvanceField(currentStage: LabStage, externalAssembly = false): 'dt_pedido_em' | 'dt_lente_chegou' | 'dt_montado_em' | 'dt_montado_no_lab' | 'dt_recebido_na_loja' | null {
    if (currentStage === 'aguardando_retorno') return 'dt_recebido_na_loja'
    if (currentStage === 'falta_pedir') return 'dt_pedido_em'
    if (currentStage === 'lentes_pedidas') return externalAssembly ? 'dt_recebido_na_loja' : 'dt_lente_chegou'
    if (currentStage === 'montagem_externa') return 'dt_montado_no_lab'
    if (currentStage === 'lentes_chegaram') return 'dt_montado_em'
    return null
}

export function getRegressField(currentStage: LabStage, item?: LabOSResult, externalAssembly = false): 'dt_pedido_em' | 'dt_lente_chegou' | 'dt_montado_em' | 'dt_montado_no_lab' | 'dt_recebido_na_loja' | null {
    if (currentStage === 'lentes_pedidas') return 'dt_pedido_em'
    if (currentStage === 'lentes_chegaram' || currentStage === 'montagem_externa') return 'dt_lente_chegou'
    if (currentStage === 'aguardando_retorno') return 'dt_montado_no_lab'
    if (currentStage === 'oculos_montado' && (externalAssembly || item?.os_enviada_ao_lab)) return 'dt_recebido_na_loja'
    if (currentStage === 'oculos_montado') return 'dt_montado_em'
    return null
}

// As duas datas representam a mesma confirmação no fluxo simplificado.
// Não invente datas para as etapas intermediárias do laboratório.
export function externalTrackingPatch(current: StageDates | null, ordered: string | null, arrived: string | null, delivered: string | null) {
    const previous = current?.dt_lente_chegou || current?.dt_montado_no_lab
    if (!ordered && current?.dt_pedido_em && (arrived || previous))
        throw Error('Mantenha a data do pedido enquanto houver etapas posteriores.')
    if (arrived && !ordered && !previous && !current?.dt_montado_em)
        throw Error('Registre o pedido antes de confirmar a chegada.')
    if (delivered && !arrived) throw Error('Registre a chegada dos óculos antes da entrega.')
    if (arrived && ordered && Date.parse(arrived) < Date.parse(ordered))
        throw Error('A chegada não pode ser anterior ao pedido.')
    if (delivered && arrived && Date.parse(delivered) < Date.parse(arrived))
        throw Error('A entrega não pode ser anterior à chegada.')
    return {dt_pedido_em:ordered,dt_montado_em:arrived,dt_recebido_na_loja:arrived,dt_entregue_em:delivered}
}
