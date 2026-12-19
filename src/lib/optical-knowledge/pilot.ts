import type { OpticalPackage } from './contract'

type Design = OpticalPackage['designs'][number]
function source(reference: string): Design['source'] {
  return { market: 'BR', reviewed: '2026-12-16', evidence: 'reviewed-synthesis', reference }
}

function lifestyle(individual: boolean): Design {
  return {
    key: individual ? 'hoya.lifestyle.4i' : 'hoya.lifestyle.4',
    title: individual ? 'Hoyalux iD LifeStyle 4i' : 'Hoyalux iD LifeStyle 4',
    purpose: 'Multifocal de uso geral com escolha do perfil conforme a rotina.',
    source: source('Hoya Brasil · iD Premium e LifeStyle 4 · CONHECIMENTO_OPTICO.md#hoya'),
    individualFitting: individual ? 'required-for-benefit' : 'unknown',
    binocularNote: 'Harmonização binocular 3D. Informação descritiva.',
    variants: [
      { key: 'indoor', title: 'Indoor', explanation: 'Prioriza perto e intermediário em ambientes internos.', favored: ['D2','D3'] },
      { key: 'urban', title: 'Urban', explanation: 'Perfil equilibrado para alternar distâncias.', favored: [] },
      { key: 'outdoor', title: 'Outdoor', explanation: 'Prioriza atividades que exigem visão de longe.', favored: ['D1'] },
    ],
  }
}

const profiles = ['indoor', 'urban', 'outdoor']
const hoya: OpticalPackage = {
  format: 1, scope: 'pilot', manufacturer: 'HOYA', edition: '0ae39b6b-7d9e-4b34-b1ea-f85f254926fe',
  technicalHash: '8b5107deaa8808ffc410af3cf9b1ef931fdd61bd22636106ca8593e91badb2bf',
  designs: [lifestyle(false), lifestyle(true), {
    key: 'hoya.worksmart.room', title: 'WorkSmart Room',
    purpose: 'Ocupacional para atividades em ambiente interno. Conferir a adição de cada olho.',
    source: source('HOYA Novembro 2026 · WorkSmart Room · rótulos de fabricação 200 e 400'),
    individualFitting: 'unknown',
    variants: [
      { key: '200', title: 'Room 200', explanation: 'Adição de +1,25 a +3,50.', favored: [], addition: [1.25,3.5] },
      { key: '400', title: 'Room 400', explanation: 'Adição de +0,75 a +3,50.', favored: [], addition: [0.75,3.5] },
    ],
  }],
  links: [
    { family: '8f7ff8a4-15d0-45bd-90f0-5c09844d441d', design: 'hoya.lifestyle.4', choices: profiles, exceptions: {} },
    { family: '2385363b-0018-472c-91e2-0f59b74bc735', design: 'hoya.lifestyle.4i', choices: profiles, exceptions: {} },
    { family: 'c0660c5b-75c7-4bce-b03c-f8051a9afdc0', design: 'hoya.worksmart.room', choices: ['200','400'], exceptions: {} },
  ], treatments: [],
}

const essilor: OpticalPackage = {
  format: 1, scope: 'pilot', manufacturer: 'Essilor', edition: '217624df-14ca-4d41-a8f9-0791f9b90f76',
  technicalHash: '39fe3a96dc68c91666b36d46a7048f9b83d7538ab1a7f7575349c8e6d13faa08',
  designs: [{
    key: 'essilor.varilux.xr-design', title: 'Varilux XR Design',
    purpose: 'Multifocal de uso geral. Confirmar a variante e as condições do pedido.',
    source: source('Essilor Setembro 2026 · tabela de um par, p. 21 · CONHECIMENTO_OPTICO.md#essilor'),
    individualFitting: 'optional',
    variants: [
      { key: 'standard', title: 'XR Design', explanation: 'Considerar a visão em movimento. Fit Eyecode é opcional.', favored: ['D4'] },
      { key: 'lite', title: 'XR Design Lite', explanation: 'Variante de coloração padrão ou especial da família XR Design.', favored: [] },
    ],
  }],
  links: [{
    family: '236845d5-2abb-4285-80b4-825503bd19e9', design: 'essilor.varilux.xr-design', choices: ['standard'],
    exceptions: {
      '041816d9-0e56-462d-ae0c-74e8f653fb73': 'lite',
      '96a6fdb0-2bd4-4ff1-a75f-080dff31e8b3': 'lite',
      'dbbae8ca-d112-4eb1-9714-677b99cfbc51': 'lite',
      'e7d881b3-34a6-4eed-a087-b04d344e3f94': 'lite',
    },
  }], treatments: [],
}

const haytek: OpticalPackage = {
  format: 1, scope: 'pilot', manufacturer: 'Haytek', edition: '48c46dda-9ff1-44ca-8e7d-f7849fa16f33',
  technicalHash: 'c90ea5ed8bc4b39241cacdb06ca343ff7eda867f8627adf818985512e0d4f20d',
  designs: [{
    key: 'haytek.easy', title: 'Haytek Easy', individualFitting: 'unknown',
    purpose: 'Visão simples com apoio de perto. Verificar a necessidade de apoio.',
    source: source('Configurador Haytek · Easy Freeform · CONHECIMENTO_OPTICO.md#haytek'),
    variants: [{ key: 'freeform', title: 'Easy Freeform', explanation: 'Tempo de tela isolado não determina o apoio.', favored: [] }],
  },{
    key: 'haytek.light', title: 'Haytek Light', individualFitting: 'unknown',
    purpose: 'Multifocal de uso geral.',
    source: source('Configurador Haytek · Light Freeform · CONHECIMENTO_OPTICO.md#haytek'),
    variants: [{ key: 'freeform', title: 'Light Freeform', explanation: 'Transição suave entre distâncias.', favored: ['D6'] }],
  }],
  links: [
    { family: '64c36ee8-9013-4459-a7cf-fd24f5aa9b85', design: 'haytek.easy', choices: ['freeform'], exceptions: {} },
    { family: '286fb31f-3db0-4278-abc5-77c2990ec319', design: 'haytek.light', choices: ['freeform'], exceptions: {} },
  ],
  treatments: [
    { id: 'c87e3c8a-aba9-488b-a0c6-788eb24975e2', name: 'Antirrisco Tingível', residual: null, ar: false },
    { id: '1624ed1b-3b8d-4efd-8d57-3e00adde45a0', name: 'AR Azul', residual: 'blue', ar: true },
    { id: '74576ca5-adaa-444e-adc6-1a43ba31b9f5', name: 'AR Premium Azul', residual: 'blue', ar: true },
    { id: '15163697-9ace-4b94-9f8b-c6f7d7b962ae', name: 'AR Premium Verde', residual: 'green', ar: true },
    { id: 'bbba7f9f-b091-41aa-8b4c-bdb482bc8fc1', name: 'AR Verde', residual: 'green', ar: true },
  ],
}

export const pilot = [hoya, essilor, haytek]
