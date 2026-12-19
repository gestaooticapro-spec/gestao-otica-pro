import rawLinks from './edition-links.json'
import { opticalSchema, type OpticalPackage } from './contract'
import { pilot } from './pilot'

type Design = OpticalPackage['designs'][number]
type Variant = Design['variants'][number]
type Use = NonNullable<Design['use']>
type Options = Partial<Pick<Design,'individualFitting'|'requirements'|'sequence'|'relation'|'binocularNote'>> & {
  variants?: Variant[], choices?: string[], favored?: Variant['favored']
}
type Entry = { design: Design, choices: string[] }
type Edition = Record<string, Entry>

const sequence = (group: string, level: number) => ({ group, level })
function variant(key: string, title: string, explanation: string, extra: Partial<Variant> = {}): Variant {
  return { key, title, explanation, favored: [], ...extra }
}
const range = (meters: number, title = String(meters).replace('.', ',') + ' m') =>
  variant('reach-' + meters, title, 'Alcance de até ' + String(meters).replace('.', ',') + ' m.', { reachMeters: meters })
const support = (power: number, title = '+' + power.toFixed(2).replace('.', ',') + ' D') =>
  variant('support-' + power, title, 'Confirmar a potência de apoio com o profissional.', { supportDiopters: power, confirm: true })

// Names below identify reviewed records in the pinned edition only. At runtime only IDs are matched.
function editor(prefix: string, reference: string) {
  const records: Edition = {}
  function add(name: string, key: string, use: Use, purpose: string, options: Options = {}) {
    if (records[name]) throw Error('Família duplicada ' + name)
    const { variants = [variant('base', name, purpose, { favored: options.favored ?? [] })],
      choices = variants.map(v => v.key), favored, ...facts } = options
    if (favored && options.variants) throw Error('Definir dimensões por variante em ' + name)
    records[name] = { choices, design: {
      key: prefix + '.' + key, title: name, use, purpose, variants,
      source: { market: 'BR', reference, reviewed: '2026-12-16', evidence: 'reviewed-synthesis' },
      individualFitting: 'unknown', ...facts,
    } }
  }
  return { records, add }
}

function hoya() {
  const { records, add } = editor('hoya','HOYA Novembro 2026 · pp. 8–41 · CONHECIMENTO_OPTICO.md#hoya')
  const level = (n: number) => sequence('hoya.general',n)
  add('Amplus HD','amplus-hd','progressive','Multifocal de entrada com Quick Focus.',{sequence:level(1)})
  add('Argos HD','argos-hd','progressive','Acrescenta Quick Scan ao Quick Focus.',{sequence:level(2)})
  add('Hoyalux Daynamic Pro','daynamic-pro','progressive','Expansão de campo para uso geral.',{sequence:level(3)})
  add('Hoyalux Balansis Pro','balansis-pro','progressive','Stable View e Auto Adjust para estabilidade em movimento.',{sequence:level(4),favored:['D4']})
  for (const d of pilot[0].designs) {
    const office = d.key === 'hoya.worksmart.room'
    records[d.title] = { design: { ...d, use: office ? 'office' : 'progressive',
      sequence: office ? undefined : level(d.key.endsWith('4i') ? 6 : 5) }, choices:d.variants.map(v => v.key) }
  }
  add('Hoyalux iD MyStyle V+','mystyle-v-plus','progressive','Conferir acesso ao iDentifier e os dados individuais antes de oferecer a personalização.',{sequence:level(7),favored:['D2','D3'],individualFitting:'required-for-benefit'})
  add('Hoyalux iD MySelf','myself','progressive','AdaptEase. Confirmar o processo iDentifier e as medidas usadas.',{
    sequence:level(8),favored:['D2','D3'],individualFitting:'required-for-benefit',binocularNote:'Visão binocular 3D.'})
  add('Hoyalux iD MySelf Profile','myself-profile','progressive','AdaptEase com escolha de perfil conforme a necessidade.',{
    sequence:level(8),binocularNote:'Visão binocular 3D.',variants:[
      variant('modern','Modern','Alternância entre distâncias.',{favored:['D6']}),
      variant('adventure','Adventure','Prioridade para longe.',{favored:['D1']}),
      variant('stable','Stable','Equilíbrio entre as distâncias.'),
      variant('detail','Detail','Ênfase em perto e intermediário.',{favored:['D2','D3']}),
      variant('expert','Expert','Perto e longe para usuários experientes.',{favored:['D1','D3']}),
    ]})
  add('WorkStyle 3','workstyle-3','office','Escolher o alcance pela distância real da tarefa.',{variants:[range(1,'Close'),range(2,'Screen'),range(6,'Space')]})
  add('VisuPro SYNC III','sync-iii','support','Apoio de perto separado da adição prescrita. Conferir versão na p. 38.',{variants:[support(0.57,'5'),support(0.95,'9'),support(1.32,'13')]})
  add('EnRoute Progressiva','enroute-progressive','driving','Progressiva específica para direção.',{favored:['D1']})
  add('EnRoute Visao Simples','enroute-single','driving','Visão simples para direção.')
  add('Hoyalux Sportive Progressiva','sportive-progressive','sport','Progressiva esportiva para alta curvatura.')
  add('Sportive Visao Simples','sportive-single','sport','Visão simples esportiva para alta curvatura.')
  add('MiYOSMART','miyosmart','myopia','Controle de miopia sob orientação profissional.')
  add('MiYOSMART iQ','miyosmart-iq','myopia','Versão iQ para controle de miopia. Confirmar indicação específica.')
  add('HILUX Esfericas Surfacadas','hilux-rx','single','Visão simples esférica surfaçada.')
  add('HILUX Prontas Esfericas','hilux-stock','single','Visão simples esférica pronta conforme grade.')
  add('NULUX Prontas Asfericas','nulux-stock','single','Visão simples asférica pronta conforme grade.')
  add('NULUX TrueForm','nulux-trueform','single','Visão simples TrueForm. Conferir material e fabricação.')
  add('NULUX iDENTITY V+','nulux-identity','single','Visão simples individualizada conforme parâmetros fornecidos.',{individualFitting:'required-for-benefit'})
  add('Pentax','pentax','single','Visão simples. Conferir índice e disponibilidade por oferta.')
  return records
}

function essilor() {
  const { records, add } = editor('essilor','Essilor Setembro 2026 · um par · pp. 4–30 · CONHECIMENTO_OPTICO.md#essilor')
  const level = (n: number) => sequence('varilux.general',n)
  const track = ['visioffice-2-plus','fit-eyecode','cvp']
  const short = ' Short até ADD +3,00. Conferir material e excluir solares nessa versão.'
  add('Varilux Liberty','liberty','progressive','Progressiva tradicional de entrada.',{sequence:level(1)})
  add('Varilux Liberty 3.0','liberty-3','progressive','Progressiva digital com área de leitura ampliada.'+short,{sequence:level(2),favored:['D3']})
  add('Varilux Comfort','comfort','progressive','Desenho tradicional de uso geral.',{sequence:level(3)})
  add('Varilux Comfort Max','comfort-max','progressive','Flexibilidade postural e área de leitura ampliada.'+short,{sequence:level(4),favored:['D7','D3']})
  add('Varilux Physio Extensee','physio','progressive','Campos de perto e intermediário ampliados, contraste em iluminação variável. Fit Eyecode opcional.',{sequence:level(5),favored:['D8','D2','D3'],individualFitting:'optional'})
  add('Varilux Physio Extensee Track','physio-track','progressive','Campos de perto e intermediário ampliados, contraste em iluminação variável e individualização do perto.',{sequence:level(6),favored:['D8','D2','D3'],requirements:track,individualFitting:'required-for-benefit'})
  const xr = pilot[1].designs[0]
  records[xr.title] = { choices:['standard'],design:{...xr,use:'progressive', sequence:level(7),
    variants:xr.variants.map(v=>v.key==='standard'?{...v,favored:['D4','D6']}:v)} }
  for (const [name,key,n,requirements] of [
    ['Varilux XR Track Lite','xr-track-lite',8,['eyeruler','cvp']],
    ['Varilux XR Track','xr-track',9,track],
    ['Varilux XR Pro','xr-pro',10,[...track,'dominant-eye-4d']],
  ] as const) add(name,key,'progressive','Visão em movimento e alternância entre distâncias. Confirmar processo de pedido e credenciamento por oferta.',{
    sequence:level(n),favored:['D4','D6'],requirements:[...requirements],individualFitting:'required-for-benefit'})
  const kodak = (n:number) => sequence('kodak.general',n)
  add('Kodak Precise','kodak-precise','progressive','Desenho tradicional.',{sequence:kodak(1)})
  add('Kodak Precise Next','kodak-precise-next','progressive','Digital com otimização do perto e transição. Teto de +3,00 somente em Short.',{sequence:kodak(2),favored:['D3','D6']})
  add('Kodak Network UHD','kodak-network','progressive','Progressão variável e zona próxima.',{sequence:kodak(3),favored:['D3']})
  add('Kodak Unique UHD','kodak-unique','progressive','Leitura ampliada e menor distorção periférica.',{sequence:kodak(4),favored:['D3','D5']})
  add('Kodak Unique Infinite','kodak-infinite','progressive','Ênfase em periferia, intermediário e área de leitura.',{sequence:kodak(5),favored:['D2','D5','D3']})
  add('Varilux Immersia Mid','immersia-mid','office','Perto e intermediário, sem longe.',{variants:[range(1.5)]})
  add('Varilux Immersia Room','immersia-room','office','Perto e intermediário, sem longe.',{variants:[range(3)]})
  add('Interview','interview','office','Os valores da versão representam degressão. Conferir a adição dos dois olhos.',{variants:[
    variant('low','0,80','Para ADD de +1,00 a +1,75.',{addition:[1,1.75]}),
    variant('high','1,30','Para ADD de +2,00 a +3,50.',{addition:[2,3.5]})]})
  add('Kodak Softwear','kodak-softwear','office','Uso interno de perto e intermediário. Alcance em metros a confirmar.')
  add('Varilux Roadpilot','roadpilot','driving','Via e painel sem campo de leitura. Distinguir Day & Night de solar.',{variants:[
    variant('075','0,75','Para ADD até +2,00.',{addition:[1,2]}),variant('125','1,25','Para ADD a partir de +2,25.',{addition:[2.25,3.5]})]})
  add('Varilux Sport','sport','sport','Longe amplo e perto reduzido. Confirmar Wrap para alta curvatura e face do AR nas solares.',{favored:['D1']})
  add('Eyezen Start','eyezen-start','single','Visão simples otimizada sem potência de apoio presumida.')
  add('Eyezen Boost','eyezen-boost','support','Confirmar apoio de perto com o profissional.',{variants:[support(.4),support(.6),support(.85)]})
  add('Eyezen Kids','eyezen-kids','child','Visão simples infantil. Não confundir com controle de miopia.')
  add('Stellest','stellest','myopia','Controle de miopia conforme orientação profissional.',{variants:[
    variant('clear1','Stellest','Versão incolor.'),variant('clear2','Stellest 2.0','Geração 2.0.'),
    variant('sun1','Stellest Sun','Versão solar.'),variant('sun2','Stellest Sun 2.0','Versão solar 2.0.')]})
  add('Kodak Easy Sun','kodak-easy-sun','solar','Multifocal solar. Conferir adição.')
  add('Kodak Single Sun','kodak-single-sun','solar','Visão simples solar com grau.')
  add('Kodak Acabadas','kodak-stock','single','Acabadas Intro, Blue e City. Conferir variante no produto.')
  add('Kodak Single','kodak-single','single','Visão simples digital.')
  add('Lentes Essilor Prontas','stock','single','Visão simples pronta. Conferir acabamento da composição.')
  add('VS Essilor Surfaçada','rx','single','Visão simples surfaçada. Conferir material e tratamento.')
  return records
}

function haytek() {
  const { records, add } = editor('haytek','Haytek PVO Novembro 2026 · configurador · CONHECIMENTO_OPTICO.md#haytek')
  const level = (n:number) => sequence('haytek.general',n)
  add('Haytek Go!','go','progressive','Entrada com equilíbrio entre longe e perto.',{sequence:level(1)})
  add('Haytek Light','light','progressive','Transição suave entre distâncias.',{sequence:level(2),favored:['D6']})
  add('Haytek Smart','smart','progressive','Estabilidade e periferia. Conferir montagem em queixas de flutuação.',{sequence:level(3),favored:['D4','D5']})
  add('Haytek Top','top','progressive','Alternância de foco e contraste.',{sequence:level(4),favored:['D6','D8']})
  add('Haytek Pro ID','pro-id','progressive','Transição e individualização. Distinguir valores automáticos das medidas reais.',{sequence:level(5),favored:['D6'],individualFitting:'optional'})
  add('Haytek Drive','drive','driving','Via e painel. Não assumir cobertura de perto para leitura.')
  add('Haytek Office','office','office','Perto e intermediário. Escolher o menor alcance suficiente para a tarefa.',{
    variants:[range(1.3),range(2),range(4),variant('confirm','Alcance a confirmar','Conferir no portal as opções de 1,3, 2 e 4 m para esta oferta.',{confirm:true})],
    choices:['reach-1.3','reach-2','reach-4']})
  add('Haytek Easy','easy','support','Visão simples com apoio de perto separado da receita.',{variants:[support(.5),support(.75),support(1),support(1.25)]})
  add('Haytek Progressivas Acabadas','progressive-stock','progressive','Pronta 1,56. Preservar cilindro zero na grade conservadora.')
  add('Haytek Visao Simples','single','single','Otimização digital sem potência de apoio presumida.')
  add('Haytek Visao Simples ID','single-id','single','Visão simples individualizada. Confirmar parâmetros usados.',{individualFitting:'optional'})
  add('Haytek Visao Simples Acabadas','single-stock','mixed','Conferir categoria e acabamento por oferta.',{
    variants:[variant('single','Acabada','Visão simples com grau.',{purpose:'single'}),variant('plano','Solar plana','Solar sem grau.',{purpose:'solar'})],
    choices:['single']})
  return records
}

function gamalab() {
  const { records, add } = editor('gamalab','Gamalab Março 2026 · pp. 15–24 e matriz do portal · CONHECIMENTO_OPTICO.md#gamalab')
  const level = (n:number) => sequence('gamalab.general',n)
  add('Gama HD','hd','progressive','Multifocal de entrada surfaçada.',{sequence:level(1)})
  add('Gama HD Acabadas','hd-stock','progressive','Multifocal acabada de pronta entrega conforme grade.')
  add('Life','life','progressive','Campos ilustrados maiores que os da Gama HD. Confirmar ganho na rotina.',{sequence:level(2)})
  add('Dynamic Pro','dynamic-pro','progressive','Uso misto com alternância de distâncias.',{sequence:level(3)})
  add('Gamavision Freeform','freeform','progressive','Uso misto com expansão de campo ilustrada.',{sequence:level(4)})
  add('Dynamic Premium','dynamic-premium','progressive','Campos mais amplos na representação do fabricante.',{sequence:level(5)})
  add('Gamavision Pro Individual','pro-individual','progressive','Confirmar os parâmetros efetivamente aceitos para individualização.',{sequence:level(6)})
  add('Gamavision 4K','4k','progressive','Equilíbrio binocular em movimento. Desenho próprio Gamavision.',{sequence:level(7),favored:['D4']})
  add('Quantum A.I.','quantum','progressive','Equilíbrio em movimento. Diferença intermediária apenas ilustrativa.',{sequence:level(8),favored:['D4']})
  add('Dynamic Work','work','office','Perto e intermediário. O diagrama de 50 cm a 4 m não confirma variantes de pedido.')
  add('Dynamic Relax','relax','support','Potências de apoio a confirmar com o laboratório.',{
    variants:[.5,.75,1,1.25].map(p=>({...support(p),explanation:'Opção a confirmar antes de oferecer.'}))})
  add('Dynamic Single','single','single','Visão simples digital sem apoio de perto presumido.')
  add('Visão Simples Surfaçadas Digital','single-rx','single','Visão simples surfaçada digital.')
  add('MioKids','miokids','child','Uso infantil especializado. Confirmar indicação e grade.')
  add('Interview','interview','office','Uso ocupacional. Confirmar degressão disponível nesta edição.')
  add('Bifocais Digital Freeform','bifocal-digital','bifocal','Bifocal digital para necessidade específica.')
  add('Bifocais Tradicionais','bifocal','bifocal','Bifocal convencional. Conferir segmento.')
  for (const [key,name] of Object.entries({argos:'Argos',easy:'Easy M',espace:'Espace',plus:'Espace Plus',short:'Espace Short',
    amplus:'Hoyalux Amplus',precise:'Kodak Precise',solamax:'Solamax Digital',comfort:'Varilux Comfort',liberty:'Varilux Liberty'})) {
    add(name,key,'progressive','Multifocal de revenda. Confirmar geração e versão de '+name+' antes de comparar desenhos.')
  }
  for (const [key,name] of Object.entries({crizal:'Crizal Acabadas',gama:'Gama Acabadas',hoya:'Hoya Acabadas',kodak:'Kodak Acabadas',lumina:'Lentes Prontas Lumina'})) {
    add(name,key+'-stock','single','Lente pronta. Conferir grau, cilindro e acabamento da oferta.')
  }
  for (const [key,name] of Object.entries({mirror:'Solar Espelhado Polarizado Curva 6',poly6:'Solares 1.59 Curva 6',poly8:'Solares 1.59 Curva 8',
    cr39:'Solares CR39 Curva 8',curve6:'Solares Curva 6',polarized:'Solares Polarizado Curva 6'})) {
    add(name,key,'solar','Uso solar. Conferir curvatura e acabamento específicos antes do pedido.')
  }
  return records
}

function optilab(origin:Edition) {
  const ref = 'Optilab Abril 2026 · pp. 8–41 · CONHECIMENTO_OPTICO.md#optilab'
  const { records, add } = editor('optilab',ref)
  // Reuse only the reviewed design facts. The supplier's order policy is edition-specific.
  for (const [name,original] of Object.entries({
    'Varilux Comfort':'Varilux Comfort','Varilux Liberty':'Varilux Liberty','Kodak Precise':'Kodak Precise',
    'Kodak Network UHD':'Kodak Network UHD','Kodak Unique Infinite':'Kodak Unique Infinite','Kodak Unique UHD':'Kodak Unique UHD',
    'Kodak Acabadas':'Kodak Acabadas','Kodak Single':'Kodak Single','Kodak Easy Sun':'Kodak Easy Sun','Kodak Single Sun':'Kodak Single Sun',
    'Kodak Softwear':'Kodak Softwear','Lentes Essilor Prontas':'Lentes Essilor Prontas','VS Essilor Surfaçada':'VS Essilor Surfaçada',
    'LENTES EYEZEN BOOST®':'Eyezen Boost','LENTES EYEZEN START®':'Eyezen Start',
    'EYEZEN® START STOCK | LENTES PRONTAS CRIZAL®':'Eyezen Start',
  })) {
    const {design,choices} = origin[original]
    records[name] = {choices, design:{...design,source:{...design.source,reference:ref+' · '+design.source.reference}}}
  }
  add('Varilux Comfort Max','comfort-max','progressive','Flexibilidade postural e área de leitura ampliada. Confirmar versão nesta edição.',{favored:['D7','D3']})
  add('Varilux Liberty 3.0','liberty-3','progressive','Progressiva digital com área de leitura ampliada. Confirmar condições da versão Short.',{favored:['D3']})
  add('Varilux Activities Coloração','liberty-color','progressive','Varilux Liberty Coloração na página 20.',{
    variants:[variant('color','Liberty Coloração','Conferir coloração padrão ou especial.')]})
  add('Varilux Physio Extensee','physio','progressive','Campos de perto e intermediário ampliados, contraste em iluminação variável. Conferir variante e instrumento.',{choices:['regular'],variants:[
    variant('regular','Physio Extensee','Fit Eyecode opcional.',{favored:['D8','D2','D3']}),
    variant('track','Physio Extensee Track','Fit Eyecode e CVP obrigatórios.',{favored:['D8','D2','D3'],requirements:['fit-eyecode','cvp']})]})
  add('Varilux XR Design','xr-design','progressive','Personalização opcional nesta edição.',{individualFitting:'optional',favored:['D4','D6']})
  for(const [name,key,req] of [
    ['Varilux XR Pro','xr-pro',['varilux-especialista','fit-eyecode','cvp','dominant-eye-4d']],
    ['Varilux XR Track','xr-track',['fit-eyecode','cvp']],
    ['Varilux XR Track Lite','xr-track-lite',['eyeruler','cvp']],
  ] as const) add(name,key,'progressive','Movimento e transição. Confirmar instrumento aceito nesta edição.',{
    favored:['D4','D6'],requirements:[...req],individualFitting:'required-for-benefit'})
  add('Varilux Roadpilot','roadpilot','driving','Direção sem demanda de perto. Conferir selo Especialista.')
  add('Varilux Sport','sport','sport','Uso esportivo com prioridade para longe e perto reduzido. Conferir curvatura e selo Especialista.',{favored:['D1']})
  add('Varilux Digitime.mid','digitime-mid','office','Ênfase intermediária. Confirmar alcance.')
  add('Varilux Digitime.near','digitime-near','office','Ênfase em perto. Confirmar alcance.')
  add('Interview','interview','office','Perto e intermediário. Conferir degressão na edição.')
  add('Espace','espace','progressive','Progressiva Espace. Conferir material.')
  add('Espace Plus','espace-plus','progressive','Separar versões da página 37.',{choices:['traditional'],variants:[
    variant('traditional','Espace Plus Tradicional','Versão tradicional.',{digital:false}),
    variant('digital','Espace Plus Digital','Versão digital.',{digital:true})]})
  add('Kodak Precise UHD','precise-uhd','progressive','Geração UHD sem equivalência confirmada com Precise Next.')
  add('LENTES VS SOLARES PLANAS ACABADAS','sun-stock','solar','Solares acabadas sem grau.')
  add('LENTES BIFOCAIS','bifocal','bifocal','Bifocal conforme segmento solicitado.')
  add('Airwear Kids','airwear-kids','child','Produto infantil em Airwear.')
  add('Stellest','stellest','myopia','Controle de miopia conforme orientação profissional.',{
    variants:origin.Stellest.design.variants.filter(v=>v.key!=='sun2')})
  add('iTop','itop','mixed','Separar desenho e adicional. Em iTop Digital, além de −14,00, conferir Ultra Light uma vez por par e exceção do laboratório.',{
    variants:[
      variant('stock','iTop acabada','Visão simples pronta.',{purpose:'single'}),
      variant('single','iTop Single','Visão simples tradicional.',{purpose:'single',digital:false}),
      variant('digital','iTop Single Digital','Visão simples digital.',{purpose:'single',digital:true}),
      variant('multi','iTop Progressiva Digital','Multifocal de uso geral.',{purpose:'progressive',digital:true}),
      variant('summer-vs','Summer Single','Solar espelhada de visão simples.',{purpose:'single'}),
      variant('summer-multi','Summer Progressiva','Multifocal solar espelhada.',{purpose:'progressive'}),
      variant('ultra','Ultra Light','Adicional por par, sem venda avulsa.',{purpose:'accessory'})]})
  return records
}

function ownBrands() {
  const { records, add } = editor('omegalux','Grupo Globo · orientações do proprietário · CONHECIMENTO_OPTICO.md#decisoes-proprias')
  add('OMEGALUX IN','in','progressive','Entrada da marca. Confirmar grade própria.',{sequence:sequence('omegalux.general',1)})
  add('OMEGALUX DIGITAL','digital','progressive','Nível intermediário interno. Confirmar grade própria.',{sequence:sequence('omegalux.general',2)})
  add('OMEGALUX 4K','4k','progressive','Topo interno com referência direta PRO LIFE VI. Confirmar grade herdada.',{
    sequence:sequence('omegalux.general',3),relation:{kind:'direct',target:'prolife.vi'}})
  const pro = editor('prolife','Proprietário da marca · 15/12/2026 · CONHECIMENTO_OPTICO.md#decisoes-proprias')
  pro.add('PRO LIFE VI','vi','progressive','LifeStyle 4 é referência comercial sujeita a revisão. Sem perfis Hoya confirmados.',{
    relation:{kind:'commercial',target:'hoya.lifestyle.4'}})
  return { omega:records, pro:pro.records }
}

const h = hoya()
const e = essilor()
const y = haytek()
const g = gamalab()
const o = optilab(e)
const {omega, pro} = ownBrands()
const reviewed = [h,e,y,g,o,omega,{...h,...pro}]
type Pins = Omit<OpticalPackage,'designs'|'links'|'format'|'scope'|'treatments'> & {
  families:Record<string,string>, exceptions:Record<string, Record<string,string>>, treatments:unknown[]
}
export const expanded = (rawLinks as unknown as Pins[]).map((pin,i) => {
  const {families,exceptions,...metadata} = pin
  const records = reviewed[i]
  if (!records || Object.keys(records).length !== Object.keys(families).length) throw Error('Cobertura divergente '+pin.edition)
  const designs:Design[] = []
  const links = Object.entries(families).map(([name,family])=>{
    const record = records[name]
    if (!record) throw Error('Revisar vínculo '+name)
    const existing = designs.find(d => d.key === record.design.key)
    if (!existing) designs.push(record.design)
    else if (JSON.stringify(existing) !== JSON.stringify(record.design)) throw Error('Desenho conflitante '+name)
    return { family, design:record.design.key, choices:record.choices, exceptions:exceptions[name] ?? {} }
  })
  return opticalSchema.parse({ ...metadata, format:2, scope:'pilot', designs, links })
})
