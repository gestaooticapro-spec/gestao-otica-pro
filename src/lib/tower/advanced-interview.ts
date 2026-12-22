import { z } from 'zod'
import dimensions from '../optical-knowledge/advanced-dimensions.json'
import type { TowerPrescriptionSnapshot } from './pre-attendance-contract'

export const topics = ['Nitidez', 'Balanço e escadas', 'Laterais', 'Troca de foco', 'Postura', 'Cansaço', 'Iluminação', 'Diferença entre os olhos', 'Peso ou quebra', 'Não sei explicar']
export const tasks = ['Monitor ou bancada', 'Leitura e celular', 'Direção', 'Alternar distâncias', 'Sol', 'Outra atividade']
export const unknown = ['Não sabe', 'Não se aplica', 'Não']
export const goals = ['Uso geral', 'Longe', 'Perto', 'Trabalho específico', 'Direção', 'Solar', 'Outra finalidade']
export const reasons = ['Primeiros óculos', 'Primeira multifocal', 'Troca de grau', 'Desgaste ou quebra', 'Repetir experiência', 'Resolver dificuldade', 'Nova atividade', 'Segundo par', 'Outro motivo']
export const preferences = ['Exigência', 'Preferência', 'Indiferente', 'Prefere evitar', 'Recusa']
export const checks = ['Ajuste', 'Altura', 'Centragem', 'Receita', 'Lentes entregues', 'Montagem']
export const checkStates = ['Conferido sem divergência', 'Divergência encontrada', 'Corrigido com melhora', 'Corrigido sem melhora', 'Pendente', 'Não sabe', 'Não se aplica']
export const historyRoles = ['Atual', 'Melhor experiência', 'Última tentativa', 'Outra tentativa']
export const ratings = ['Satisfeito', 'Parcialmente satisfeito', 'Insatisfeito', 'Não sabe']
const short = z.string().trim().max(240)
const choices = (options:string[]) => z.array(z.string().refine(s=>options.includes(s))).max(options.length)
  .refine(a=>new Set(a).size===a.length)
const optionalChoice = (options:string[]) => short.refine(s=>!s || options.includes(s))
export const historySchema = z.object({
  roles: choices(historyRoles), lens: short, generation: short, material: short, treatment: short,
  rating: optionalChoice(ratings), task: short, good: short, issue: short, time: short,
  evolution: short, changes: short, repeat: short,
  previousRx:z.object({odSphere:short,odCylinder:short,odAxis:short,oeSphere:short,oeCylinder:short,oeAxis:short,addition:short}).strict(),
}).strict()
export type Pair = z.infer<typeof historySchema>
export const emptyPair = ():Pair=>({
  roles:[],lens:'',generation:'',material:'',treatment:'',rating:'',task:'',good:'',issue:'',time:'',evolution:'',changes:'',repeat:'',
  previousRx:{odSphere:'',odCylinder:'',odAxis:'',oeSphere:'',oeCylinder:'',oeAxis:'',addition:''},
})

type Question = {id:string; label:string; options?:string[]; hint?:string}
export const difficultyQuestions: Question[][] = [
  [{id:'Q02',label:'O que fica difícil de enxergar? A que distância?',hint:'Alvo e distância'}, {id:'position',label:'Onde fica difícil?',options:['De frente','Ao lado','Nas duas posições']}],
  [{id:'Q03',label:'Quando percebe o balanço? Marque as situações relatadas.',options:['Ao andar','Ao virar a cabeça','Também parado','Em escadas']},{id:'movement',label:'O que muda quando para ou vira a cabeça?'}],
  [{id:'lateralKind',label:'O que mais incomoda ao olhar para o lado?',options:dimensions.lateral},
    {id:'Q04',label:'O que acontece quando olha de frente para o objeto lateral?'},{id:'side',label:'Em qual lado?',options:['Direito','Esquerdo','Ambos']},{id:'turn',label:'Precisa virar a cabeça para acompanhar uma linha ou tela?'}],
  [{id:'Q05',label:'Como enxerga cada alvo separadamente?',options:['Ambos bem','Primeiro ruim','Segundo ruim','Ambos ruins']},
    {id:'focusMotion',label:'Em que situação é mais difícil trocar o foco?',options:dimensions.focus},
    {id:'switch',label:'Quais são os dois alvos e o que acontece ao alternar?'}],
  [{id:'Q06',label:'Muda a posição da cabeça ou dos óculos?',options:['Ergue os óculos','Ergue o queixo','Abaixa a cabeça','Outra posição']},{id:'relief',label:'Em qual tarefa? O que melhora ou piora?'}],
  [{id:'Q07',label:'Em que atividade começa o cansaço? Depois de quanto tempo?'},{id:'rest',label:'O que alivia? Em qual período do dia costuma acontecer?'}],
  [{id:'Q08',label:'O que atrapalha com a luz?',options:['Reflexo na lente','Faróis','Claridade','Distinguir detalhes','Mudança de ambiente'],hint:'Pode dar um exemplo?'}],
  [{id:'Q09',label:'Isso já foi avaliado? Há orientação do profissional?',hint:'Registre o relato e sinalize conferência profissional. Não faça testes no balcão.'}],
  [{id:'Q10',label:'Onde incomoda? Em que situação ocorreu a quebra ou o desconforto?'}],
  [{id:'Q01',label:'Pode contar a última vez em que isso atrapalhou? O que estava fazendo?'}],
]
export const routineQuestions: Question[][] = [
  [{id:'R02',label:'Como é a bancada? Quantas telas, em que posições e alturas?'},{id:'R03',label:'Precisa atender alguém, enxergar a sala ou sair e dirigir com este par?'}],
  [{id:'R04',label:'O que lê e em qual posição?',options:['Celular','Papel','Página inteira','Consultas rápidas','Leitura prolongada']}],
  [{id:'R05',label:'O que precisa enxergar dentro e fora do carro?',options:['Via','Painel','Espelhos','Navegação','Dia','Noite']}],
  [{id:'R06',label:'Entre quais alvos alterna? Em qual troca sente dificuldade?'}],
  [{id:'sun',label:'Como é a exposição ao sol? Precisa usar também em ambientes internos?'}],
  [{id:'R08',label:'O que precisa acompanhar e como fica posicionado?'}],
]
export function routineFor(index:number):Question[] {
  return [...routineQuestions[index],
    {id:'coverage'+index,label:'Papel desta tarefa',options:['Indispensável','Desejável','Outro par']},
    {id:'distance'+index,label:'Distância habitual e alcance necessário',hint:'Ex. 65 cm até a tela e 3 m até o balcão. Informe se foi medido ou estimado.'},
    {id:'R07_'+index,label:'Quanto tempo por dia e de uma vez só?'}]
}
export const extraQuestions:Question[]=[
  {id:'samePairDriving',label:'Vai dirigir com este mesmo par?',options:['Sim','Não','Não sabe']},
  {id:'reachCm',label:'Maior distância que precisa enxergar com este par, em centímetros',hint:'Ex. 300 para 3 metros'},
  {id:'priorityTask',label:'Qual tarefa precisa melhorar?',options:['Longe','Monitor','Leitura','Movimento','Laterais','Alternância','Postura','Iluminação']},
  {id:'keepTask',label:'Qual tarefa já funciona bem?',options:['Longe','Monitor','Leitura','Movimento','Laterais','Alternância','Postura','Iluminação']},
  {id:'M03',label:'Se pudesse melhorar uma coisa, qual faria mais diferença?'},
  {id:'M04',label:'O que funciona bem e gostaria de manter?'},
  {id:'R01',label:'O que fica mais perto e mais longe que precisa enxergar com este par?'},
  {id:'P02',label:'Aceitaria mudar uma preferência se outra opção resolvesse melhor?',hint:'Somente se houver dúvida. Respeite recusas claras.'},
  {id:'P03',label:'Como gostaria que os óculos se comportassem no sol, no carro e em ambientes internos?'},
  {id:'P04',label:'Quando fala em azul, está pensando em quê?',options:['Cor do reflexo','Filtro azul','Nome de produto']},
  {id:'P05',label:'Entre peso, aparência e resistência, o que mais importa?'},
  {id:'P06',label:'Valor espontaneamente informado, o que inclui e se é limite ou referência',hint:'Reservado ao vendedor. Não altera a ordem técnica.'},
  {id:'A01',label:'Já escolheu armação?',options:['Manter atual','Nova escolhida','Ainda decidindo']},
  {id:'frame',label:'Tipo, tamanho e formato conhecidos'},
  {id:'A02',label:'A armação sai do lugar? Isso muda o que enxerga?'},
  {id:'A04',label:'A loja consegue fornecer as medidas exigidas pelo produto?',options:['Sim','Não','A conferir']},
]
const answerKeys=new Set([...extraQuestions,...difficultyQuestions.flat(),...tasks.flatMap((_,i)=>routineFor(i))].map(q=>q.id))
export const aiFields=['M03','M04','Q01','Q02','Q07','Q10','R01','R02','R03','R06','R08','A02','relief','switch','movement',
  'priorityTask','keepTask','samePairDriving','Q03','Q05','Q06','Q08','position','R04']
const structured=[...extraQuestions,...difficultyQuestions.flat(),...routineQuestions.flat()].filter(q=>q.options&&aiFields.includes(q.id))
const suggestion=z.object({field:z.string(),quote:z.string().trim().min(1).max(400),answer:z.string().trim().min(1).max(240)})
export type Suggestion=z.infer<typeof suggestion>
export function parseSuggestions(input:unknown,report:string):Suggestion[]{
  const parsed=z.object({suggestions:z.array(z.unknown())}).safeParse(input)
  if(!parsed.success) return []
  return parsed.data.suggestions.flatMap(item=>{
    const value=suggestion.safeParse(item)
    if(!value.success || !aiFields.includes(value.data.field) || !report.includes(value.data.quote))return []
    const field=structured.find(q=>q.id===value.data.field)
    if(field&&!field.options?.includes(value.data.answer))return []
    return [value.data]
  }).slice(0,8)
}
export const interviewSchema=z.object({
  version:z.literal(1),mode:z.literal('advanced'),report:z.string().max(4000),
  age:z.string().refine(v=>v===''||(/^\d{1,3}$/.test(v)&&Number(v)>0&&Number(v)<=120)),
  reasons:choices(reasons),goals:choices(goals),topics:choices(topics),tasks:choices(tasks),
  reasonDetail:short,goalDetail:short,
  answers:z.record(z.string().refine(key=>answerKeys.has(key)),z.string().max(600)),
  history:z.array(historySchema),
  preferences:z.array(z.object({item:short,state:optionalChoice(preferences)}).strict()),
  checks:z.record(z.string().refine(k=>checks.includes(k)),optionalChoice(checkStates)),
  confirmed:z.record(z.string().refine(k=>aiFields.includes(k)),z.string().max(400)),
  review:z.string().max(1000),
}).strict().refine(v=>JSON.stringify(v).length<=60000)
export type Interview=z.infer<typeof interviewSchema>
export const blankInterview=():Interview=>({
  version:1,mode:'advanced',report:'',age:'',reasons:[],goals:[],topics:[],tasks:[],
  reasonDetail:'',goalDetail:'',answers:{},history:[],preferences:[],checks:{},confirmed:{},review:'',
})

// Só decisões obrigatórias são incompatíveis. Uma preferência continua negociável.
export function preferenceConflicts(v:Interview){
  const aliases=new Map([
    ['ar','antirreflexo'],['antireflexo','antirreflexo'],['anti reflexo','antirreflexo'],
    ['foto','fotossensível'],['fotossensivel','fotossensível'],['fotocromatica','fotossensível'],
    ['transitions','fotossensível'],['filtro de luz azul','filtro azul'],['lente solar','solar'],
  ])
  const rules=new Map<string,{required:boolean;label:string}>()
  const conflicts=new Set<string>()
  if(v.goals.includes('Solar'))rules.set('solar',{required:true,label:'solar'})
  for(const {item,state} of v.preferences){
    if(state!=='Exigência'&&state!=='Recusa')continue
    const key=item.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
      .replace(/[^a-z0-9]+/g,' ').trim()
    if(!key)continue
    const withoutAR=/^sem (ar|anti reflexo|antirreflexo|antireflexo)$/.test(key)
    const canonical=withoutAR?'antirreflexo':aliases.get(key)??key
    const required=(state==='Exigência')!==withoutAR
    const prior=rules.get(canonical)
    if(prior&&prior.required!==required)conflicts.add(prior.label)
    else rules.set(canonical,{required,label:withoutAR?'antirreflexo':aliases.get(key)??item.trim()})
  }
  return [...conflicts]
}

export function pendingInterview(v:Interview,rx:TowerPrescriptionSnapshot|null){
  const pending:string[]=[]
  for(const label of preferenceConflicts(v))pending.push('exigência ou recusa de '+label)
  if(!rx || [rx.od,rx.oe].some(e=>e.sphere===null || e.cylinder===null || (e.cylinder!==0 && e.axis===null)) || rx.addition===null)
    pending.push('receita dos dois olhos e adição (use zero quando confirmado)')
  if(rx && [rx.od,rx.oe].some(e=>(e.cylinder ?? 0)>0)) pending.push('receita conferida em cilindro negativo')
  if(v.goals.includes('Trabalho específico')){
    const cm=v.answers.reachCm?.trim()
    if(cm&&(!/^\d{1,6}([.,]\d{1,2})?$/.test(cm)||Number(cm.replace(',','.'))<=0))
      pending.push('alcance em centímetros, ou deixe em branco se desconhecido')
    const driving=v.goals.includes('Direção')||(v.tasks.includes('Direção')&&v.answers.coverage2!=='Outro par')
    if((driving&&v.answers.samePairDriving==='Não')||(v.answers.coverage2==='Outro par'&&v.tasks.includes('Direção')&&v.answers.samePairDriving==='Sim'))
      pending.push('direção com este par ou com outro par')
  }
  if(!v.reasons.length || (v.reasons.includes('Outro motivo')&&!v.reasonDetail.trim())) pending.push('motivo da avaliação')
  if(!v.goals.length || (v.goals.includes('Outra finalidade')&&!v.goalDetail.trim())) pending.push('finalidade deste par')
  return pending
}
// Orientação local do Portal. Não integra a entrevista enviada ao motor.
export function fittingAdvice(v:Interview):string|null{
  const a=v.answers
  const current=v.history.filter(p=>p.roles.includes('Atual')||p.roles.includes('Última tentativa'))
  const text=[v.report,a.Q01,a.Q02,a.M03,a.relief,a.switch,a.A02,...current.map(p=>p.issue)]
    .filter(Boolean).join('. ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  const near=/\b(perto|leitura|ler|celular)\b/.test(text)
  const trouble=/\b(nao (?:consigo |consegue )?(?:ach|encontr|enxerg|foc|ler\b|le\b|ver\b|ve\b|se adapt)|dificuldade|desfoc|embac|borrad|sem foco|ruim)/.test(text.replace(/\b(?:sem|nao tem|nao tenho) dificuldades?\b/g,''))
  const shift=/\b(?:ergue|levanta|levanto|subo|subir|suspende) (?:os )?oculos\b|\b(?:escorrega|desliza|sai do lugar)\b/.test(
    text.replace(/\bnao (?:ergue|levanta|levanto|subo|subir|suspende|escorrega|desliza|sai do lugar)\b/g,''))
  if(a.Q06?.includes('Ergue os óculos')||shift)
    return 'O relato sugere que a posição dos óculos pode mudar a nitidez. Confira se a armação se mantém no lugar e verifique a altura de montagem na posição habitual de uso.'
  if(v.reasons.includes('Primeiros óculos')&&!current.length)return null
  if(near&&(trouble||v.topics.includes('Nitidez')||v.topics.includes('Postura')||a.Q05?.includes('ruim')))
    return 'O cliente relata dificuldade de perto. Confira a altura de montagem, a centragem e o ajuste da armação na posição de leitura. Esses fatores podem influenciar o acesso ao campo de perto.'
  if(v.topics.includes('Postura')||a.Q03?.includes('Em escadas'))
    return 'A postura e a posição da armação podem influenciar a região da lente usada pelo cliente. Confira o ajuste, a altura de montagem e a centragem durante a tarefa relatada.'
  if((current.some(p=>p.lens.trim())||v.history.filter(p=>p.issue.trim()).length>1)&&
      (trouble||v.topics.some(t=>['Nitidez','Troca de foco','Balanço e escadas'].includes(t))))
    return 'Antes de atribuir a dificuldade ao desenho da lente, confira a centragem, a altura de montagem e o ajuste da armação. A identificação da lente sozinha não determina a causa.'
  return null
}

export function interviewWarnings(v:Interview){
  const out:string[]=[]
  if(v.goals.includes('Trabalho específico')){
    if(!['Sim','Não'].includes(v.answers.samePairDriving))out.push('Confirme se este par também será usado para dirigir.')
    if(!v.answers.reachCm)out.push('Confira o alcance máximo da tarefa antes do pedido.')
  }
  if(v.topics.includes(topics[7])) out.push('Confira a orientação profissional antes de propor uma troca.')
  if(v.history.some(p=>!p.lens || !(p.generation.trim()||p.lens.split('·')[2]?.trim()))) out.push('Identificação parcial. Não é possível assegurar o mesmo desenho.')
  if(!v.answers.A01 || v.answers.A01==='Ainda decidindo') out.push('Compatibilidade com a armação a confirmar.')
  return out
}
export function filterAnswers(v:Interview){
  const keys=new Set(extraQuestions.map(q=>q.id))
  if(!v.goals.includes('Trabalho específico')){keys.delete('reachCm');keys.delete('samePairDriving')}
  if(!v.preferences.some(p=>p.state==='Preferência'||p.state==='Prefere evitar')) keys.delete('P02')
  v.topics.forEach(t=>difficultyQuestions[topics.indexOf(t)].forEach(q=>keys.add(q.id)))
  v.tasks.forEach(t=>routineFor(tasks.indexOf(t)).forEach(q=>keys.add(q.id)))
  const valid=(k:string)=>keys.has(k) && !!v.answers[k]?.trim()
  return {...v,checks:{},answers:Object.fromEntries(Object.entries(v.answers).filter(([k])=>valid(k))),
    confirmed:Object.fromEntries(Object.entries(v.confirmed).filter(([k,quote])=>valid(k)&&v.report.includes(quote)))}
}
