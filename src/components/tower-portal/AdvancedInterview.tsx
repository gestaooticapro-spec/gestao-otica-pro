'use client'

import {useRef,useState} from 'react'
import {ChevronDown,Plus,Trash2,Sparkles} from 'lucide-react'
import {interviewFamilies} from '@/lib/actions/tower-interview.actions'
import {suggestInterviewAnswers} from '@/lib/actions/tower-interview-ai.actions'
import {
  fittingAdvice,difficultyQuestions,emptyPair,extraQuestions,goals,historyRoles,interviewWarnings,
  preferenceConflicts,preferences,ratings,reasons,routineFor,tasks,topics,unknown,
  type Interview,type Pair,type Suggestion,
} from '@/lib/tower/advanced-interview'

const input='mt-1.5 w-full min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-300 focus:outline-none'
const action='inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/25 px-3 py-2 text-sm font-semibold text-cyan-200 hover:bg-cyan-300/10 disabled:opacity-50'
const card='space-y-4 rounded-xl border border-slate-700/70 bg-slate-950/40 p-4'
const allQuestions=[...extraQuestions,...difficultyQuestions.flat(),...tasks.flatMap((_,i)=>routineFor(i))]
function Block({title,children,start=false}:{title:string;children:React.ReactNode;start?:boolean}){
  return <details open={start} className="group rounded-xl border border-slate-700/70 bg-slate-950/30">
    <summary className="flex cursor-pointer items-center justify-between gap-3 p-4 font-semibold text-slate-100">
      {title}<ChevronDown size={16} className="shrink-0 group-open:rotate-180"/>
    </summary><div className="space-y-4 px-4 pb-4">{children}</div>
  </details>
}
function toggle(items:string[],value:string){
  return items.includes(value)?items.filter(i=>i!==value):[...items,value]
}
function Choices({label,options,value,onChange}:{label:string;options:string[];value:string[];onChange:(next:string[])=>void}){
  return <fieldset><legend className="mb-2 text-sm font-medium text-slate-200">{label}</legend>
    <div className="flex flex-wrap gap-1.5">{options.map(o=><button key={o} type="button" aria-pressed={value.includes(o)}
      className={'rounded-lg border px-2.5 py-2 text-xs font-medium '+(value.includes(o)?'border-cyan-300/70 bg-cyan-300/15 text-cyan-100':'border-slate-700 text-slate-300 hover:border-slate-400')}
      onClick={()=>onChange(toggle(value,o))}>{o}</button>)}</div></fieldset>
}
function Text({label,value,change,hint,list}:{label:string;value:string;change:(s:string)=>void;hint?:string;list?:string}){
  return <label className="block min-w-0 text-sm text-slate-300">{label}<input className={input} value={value} maxLength={240} list={list} placeholder={hint} onChange={e=>change(e.target.value)}/></label>
}
function Select({label,value,options,change}:{label:string;value:string;options:string[];change:(s:string)=>void}){
  return <label className="block min-w-0 text-sm text-slate-300">{label}<select className={input} value={value} onChange={e=>change(e.target.value)}>
    <option value="">Não perguntado</option>{options.map(o=><option key={o}>{o}</option>)}</select></label>
}

function PairEditor({pair,index,set,remove}:{pair:Pair;index:number;set:(p:Pair)=>void;remove:()=>void}){
  const [confirm,ask]=useState(false)
  const field=(key:Exclude<keyof Pair,'roles'|'previousRx'>,label:string,hint?:string)=>
    <Text label={label} hint={hint} list={key==='lens'?'interview-lenses':undefined} value={pair[key]} change={v=>set({...pair,[key]:v})}/>
  return <section className={card}>
    <div className="flex items-center justify-between gap-2"><strong className="text-cyan-200">Par {index+1}</strong>
      <button type="button" className={action} onClick={()=>confirm?remove():ask(true)}><Trash2 size={14}/>{confirm?'Confirmar exclusão':'Remover'}</button>
      {confirm&&<button type="button" onClick={()=>ask(false)}>Voltar</button>}
    </div>
    <Choices label="Qual é a importância deste par?" options={historyRoles} value={pair.roles} onChange={roles=>set({...pair,roles})}/>
    {field('task','Para qual atividade usa ou usava estes óculos?')}
    {field('lens','Fabricante ou família','Pesquise pelo nome ou descreva o que lembra')}
    <div className="grid gap-3 sm:grid-cols-2">{field('generation','Geração ou variante')}{field('material','Material e índice')}{field('treatment','Tratamentos')}
      <Select label="Como foi a experiência?" value={pair.rating} options={ratings} change={rating=>set({...pair,rating})}/></div>
    {field('good','O que funcionava bem?')}
    {field('issue','O que incomodava?')}
    {field('time','Por quanto tempo usou de fato?','Ex. dois meses, duas horas por dia')}
    {field('evolution','Quando começou o incômodo e como evoluiu?')}
    {field('changes','O que mudou entre as tentativas? Melhorou alguma coisa?')}
    {field('repeat','Quer repetir esta lente ou aceita uma alternativa?')}
    <details><summary className="cursor-pointer text-sm text-cyan-200">Receita anterior, se disponível</summary>
      <div className="mt-3 grid grid-cols-3 gap-2">{(['od','oe'] as const).map(eye=>
        (['Sphere','Cylinder','Axis'] as const).map((kind,i)=>{
          const key=`${eye}${kind}` as const
          return <Text key={key} label={eye.toUpperCase()+' '+['esférico','cilindro','eixo'][i]} value={pair.previousRx[key]} change={v=>set({...pair,previousRx:{...pair.previousRx,[key]:v}})}/>
        }))}
        <Text label="Adição" value={pair.previousRx.addition} change={addition=>set({...pair,previousRx:{...pair.previousRx,addition}})}/>
      </div>
    </details>
  </section>
}

export function InterviewSummary({v,pending}:{v:Interview;pending:string[]}){
  const warnings=interviewWarnings(v)
  const advice=fittingAdvice(v)
  const line=(label:string,value:string)=><div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
    <dd className="mt-1 break-words text-sm text-slate-100">{value||'Ainda não informado'}</dd></div>
  return <aside aria-label="Resumo da avaliação" className="min-w-0 space-y-4 rounded-2xl border border-cyan-200/20 bg-slate-900 p-5 lg:sticky lg:top-4 lg:max-h-[90vh] lg:overflow-auto">
    <h3 className="font-bold text-white">Resumo da avaliação</h3>
    <div className={'rounded-lg p-3 text-sm '+(pending.length?'bg-amber-400/10 text-amber-200':'bg-emerald-400/10 text-emerald-200')}>
      {pending.length?'Falta confirmar '+pending.join(', '):'Pronto para enviar'}</div>
    <div aria-live="polite">
      {advice&&<div className="space-y-2 rounded-lg border border-cyan-300/25 bg-cyan-400/5 p-3 text-sm text-cyan-100">
        <strong>Vale conferir a montagem dos óculos atuais</strong>
        <p>{advice}</p>
        <p className="text-xs text-slate-300">Orientação para a loja. Você pode enviar a entrevista normalmente.</p>
      </div>}
    </div>
    <dl className="space-y-4">
      {line('Motivo',[...v.reasons,v.reasonDetail].filter(Boolean).join(' · '))}
      {line('Finalidade',[...v.goals,v.goalDetail].filter(Boolean).join(' · '))}
      {v.goals.includes('Trabalho específico')&&line('Direção e alcance',[v.answers.samePairDriving,v.answers.reachCm&&v.answers.reachCm+' cm'].filter(Boolean).join(' · '))}
      {line('Melhorar',[v.answers.priorityTask,v.answers.M03||v.topics.join(' · ')].filter(Boolean).join(' · '))}
      {line('Preservar',[v.answers.keepTask,v.answers.M04||v.history.map(p=>p.good).filter(Boolean).join(' · ')].filter(Boolean).join(' · '))}
      {line('Rotina',v.tasks.join(' · '))}
      {v.history.map((p,i)=><div key={i}>{line(p.roles.join(' · ')||'Par '+(i+1),[p.lens,p.generation,p.rating].filter(Boolean).join(' · '))}</div>)}
      {line('Preferências e restrições',v.preferences.filter(p=>p.item).map(p=>p.item+' — '+(p.state||'a confirmar')).join(' · '))}
    </dl>
    {warnings.length>0&&<div className="space-y-2 text-sm text-amber-200"><strong>Conferir</strong>{warnings.map(w=><p key={w}>{w}</p>)}</div>}
    <p className="text-xs leading-5 text-slate-400">As lentes serão avaliadas na Torre. A ordem técnica independe de orçamento, estrelas e laboratórios rígidos.</p>
  </aside>
}

export default function AdvancedInterview({value:v,onChange}:{value:Interview;onChange:(v:Interview)=>void}){
  const [families,setFamilies]=useState<string[]>([])
  const [suggestions,setSuggestions]=useState<Suggestion[]>([])
  const [loading,setLoading]=useState(false)
  const [notice,setNotice]=useState('')
  const request=useRef(0)
  function patch(p:Partial<Interview>){onChange({...v,...p})}
  function answer(id:string,text:string,quote?:string){
    const confirmed={...v.confirmed}
    delete confirmed[id]
    if(quote) confirmed[id]=quote
    const difficulty=difficultyQuestions.findIndex(group=>group.some(q=>q.id===id))
    const routine=tasks.findIndex((_,i)=>routineFor(i).some(q=>q.id===id))
    patch({answers:{...v.answers,[id]:text},confirmed,
      topics:difficulty>=0 && !v.topics.includes(topics[difficulty])?[...v.topics,topics[difficulty]]:v.topics,
      tasks:routine>=0 && !v.tasks.includes(tasks[routine])?[...v.tasks,tasks[routine]]:v.tasks})
  }
  function question(id:string){
    const q=allQuestions.find(q=>q.id===id)!
    const value=v.answers[id]||''
    const multiple=['Q03','Q08','R04','R05'].includes(id)
    const status=unknown.includes(value)?value:''
    return <div key={id} className="space-y-1">
      {q.options ? multiple ?
        <Choices label={q.label} options={[...q.options,...unknown]} value={value?value.split(' · '):[]} onChange={a=>{
          const last=a.at(-1)
          answer(id,last&&unknown.includes(last)?last:a.filter(x=>!unknown.includes(x)).join(' · '))
        }}/> :
        <Select label={q.label} options={Array.from(new Set([...q.options,...unknown]))} value={value} change={t=>answer(id,t)}/> :
        <><Text label={q.label} value={value} hint={q.hint} change={t=>answer(id,t)}/>
          <div className="flex flex-wrap gap-3">{unknown.map(s=><button type="button" key={s} className={status===s?'text-xs text-cyan-200':'text-xs text-slate-400 hover:text-white'} onClick={()=>answer(id,s===status?'':s)}>{s}</button>)}</div></>}
      {v.confirmed[id]&&<p className="text-xs text-cyan-200">Confirmado a partir de “{v.confirmed[id]}”</p>}
    </div>
  }
  async function suggest(){
    const ticket=++request.current
    setLoading(true);setNotice('');setSuggestions([])
    const found=await suggestInterviewAnswers(v.report).catch(()=>null)
    if(ticket!==request.current)return
    setLoading(false)
    setSuggestions(found||[])
    setNotice(!found?'IA indisponível. Continue preenchendo os campos manualmente.':found.length?'Revise cada sugestão antes de usar.':'Nenhum trecho identificado com segurança.')
  }
  function discard(index:number){setSuggestions(suggestions.filter((_,i)=>i!==index))}
  function loadFamilies(){
    if(!families.length) void interviewFamilies().then(setFamilies).catch(()=>{})
  }
  return <div className="space-y-3 text-sm text-slate-300">
    <section className={card}>
      <label className="block font-medium text-white">O que trouxe o cliente à loja hoje?
        <textarea className={input} rows={4} maxLength={4000} value={v.report} placeholder="Anote o relato nas palavras do cliente, sem nome, telefone ou outros identificadores." onChange={e=>{
          request.current++;setSuggestions([]);setLoading(false);setNotice('')
          patch({report:e.target.value,confirmed:Object.fromEntries(Object.entries(v.confirmed).filter(([,quote])=>e.target.value.includes(quote)))})
        }}/></label>
      <p className="text-xs text-slate-400">Ao usar a IA, apenas o relato acima será enviado ao provedor. As sugestões só entram na entrevista após sua confirmação.</p>
      <button type="button" className={action} disabled={!v.report.trim()||loading} onClick={suggest}><Sparkles size={14}/>{loading?'Analisando…':'Sugerir respostas com IA'}</button>
      <p role="status">{notice}</p>
      {suggestions.map((s,i)=><div key={i} className={card}>
        <blockquote>“{s.quote}”</blockquote>
        {allQuestions.find(q=>q.id===s.field)?.options
          ? <Select label={allQuestions.find(q=>q.id===s.field)!.label} options={allQuestions.find(q=>q.id===s.field)!.options!}
              value={s.answer} change={answer=>setSuggestions(suggestions.map((p,j)=>i===j?{...p,answer}:p))}/>
          : <Text label={allQuestions.find(q=>q.id===s.field)!.label} value={s.answer} change={answer=>setSuggestions(suggestions.map((p,j)=>i===j?{...p,answer}:p))}/>}
        {v.answers[s.field]&&<p className="text-amber-200">Resposta atual — {v.answers[s.field]}</p>}
        {s.field==='samePairDriving'&&!v.goals.includes('Trabalho específico')&&<p>Esta pergunta se aplica à finalidade Trabalho específico.</p>}
        <button type="button" className={action} disabled={!s.answer.trim()||(s.field==='samePairDriving'&&!v.goals.includes('Trabalho específico'))} onClick={()=>{answer(s.field,s.answer,s.quote);discard(i)}}>{v.answers[s.field]?'Substituir resposta':'Confirmar'}</button>
        <button type="button" className="ml-4" onClick={()=>discard(i)}>Descartar</button>
      </div>)}
    </section>
    <Block title="Motivo e finalidade" start>
      <label className="block">Idade, se conhecida<input className={input+' max-w-24 ml-3'} inputMode="numeric" maxLength={3} value={v.age} onChange={e=>patch({age:e.target.value.replace(/\D/g,'')})}/></label>
      <Choices label="Por que quer outros óculos agora? *" options={reasons} value={v.reasons} onChange={a=>patch({reasons:a,reasonDetail:a.includes('Outro motivo')?v.reasonDetail:''})}/>
      {v.reasons.includes('Outro motivo')&&<Text label="Descreva o motivo" value={v.reasonDetail} change={reasonDetail=>patch({reasonDetail})}/>}
      <Choices label="Em quais situações precisa deste par? *" options={goals} value={v.goals} onChange={a=>patch({goals:a,goalDetail:a.includes('Outra finalidade')?v.goalDetail:''})}/>
      {v.goals.includes('Outra finalidade')&&<Text label="Descreva a finalidade" value={v.goalDetail} change={goalDetail=>patch({goalDetail})}/>}
      {question('M03')}{question('M04')}
    </Block>
    <Block title={'Experiências anteriores · '+v.history.length} start={!!v.history.length||v.reasons.includes('Repetir experiência')}>
      <p>O mesmo par pode ser o atual e o melhor. Se não lembrar o nome, registre apenas o que souber.</p>
      <datalist id="interview-lenses">{families.map(f=><option key={f} value={f}/>)}</datalist>
      <div className="space-y-3" onFocus={loadFamilies}>{v.history.map((p,i)=><PairEditor key={i} index={i} pair={p}
        set={next=>patch({history:v.history.map((item,j)=>i===j?next:item)})}
        remove={()=>patch({history:v.history.filter((_,j)=>i!==j)})}/>)}</div>
      <button type="button" className={action} onClick={()=>{loadFamilies();patch({history:[...v.history,emptyPair()]})}}><Plus size={15}/>Adicionar par anterior</button>
    </Block>
    <Block title="Dificuldades visuais" start={!!v.topics.length||v.reasons.includes('Resolver dificuldade')}>
      <div className="grid gap-3 sm:grid-cols-2">{question('priorityTask')}{question('keepTask')}</div>
      <Choices label="Em que situação os óculos atrapalham?" options={topics} value={v.topics} onChange={topics=>patch({topics})}/>
      {v.topics.map(t=><div className={card} key={t}><strong className="text-cyan-200">{t}</strong>
        {difficultyQuestions[topics.indexOf(t)].map(q=>question(q.id))}</div>)}
    </Block>
    <Block title="Rotina e distâncias" start={!!v.tasks.length||v.goals.includes('Trabalho específico')}>
      {v.goals.includes('Trabalho específico')&&<div className={card}>
        <Select label="Vai dirigir com este mesmo par?" options={['Sim','Não','Não sabe']} value={v.answers.samePairDriving||''} change={s=>answer('samePairDriving',s)}/>
        <label className="block mt-3">Maior distância necessária com este par (cm)
          <input className={input} inputMode="decimal" maxLength={9} placeholder="Ex. 300 para 3 metros" value={v.answers.reachCm||''} onChange={e=>answer('reachCm',e.target.value)}/>
        </label>
        <p className="mt-1 text-xs">Considere também o balcão ou a sala. Deixe em branco se não souber.</p>
      </div>}
      {question('R01')}
      <Choices label="Quais atividades importam para este par?" options={tasks} value={v.tasks} onChange={tasks=>patch({tasks})}/>
      {v.tasks.map(t=><div key={t} className={card}><strong className="text-cyan-200">{t}</strong>
        {routineFor(tasks.indexOf(t)).map(q=>question(q.id))}</div>)}
    </Block>
    <Block title="Preferências e restrições" start={!!v.preferences.length}>
      <p>O que deseja manter ou evitar? Registre recusas explícitas sem tentar revertê-las.</p>
      {preferenceConflicts(v).map(label=><p key={label} role="alert" className="rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100">
        <strong>Conflito de {label}.</strong> A entrevista pede e recusa a mesma característica.
        Confirme a escolha com o cliente e corrija a resposta antes de enviar. Você pode salvar um rascunho.
      </p>)}
      <datalist id="interview-preferences">{['Antirreflexo','Filtro azul','Fotossensível','Polarização','Solar','Bifocal','Lente clara','Material','Espessura','Resistência'].map(p=><option key={p}>{p}</option>)}</datalist>
      {v.preferences.map((p,i)=>{
        const update=(item:string,state:string)=>patch({preferences:v.preferences.map((old,j)=>i===j?{item,state}:old)})
        return <div key={i} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <Text label="Característica" list="interview-preferences" value={p.item} change={item=>update(item,p.state)}/>
          <Select label="Preferência" options={preferences} value={p.state} change={state=>update(p.item,state)}/>
          <button type="button" aria-label="Remover característica" className={action} onClick={()=>patch({preferences:v.preferences.filter((_,j)=>i!==j)})}><Trash2 size={16}/></button>
        </div>
      })}
      <button type="button" className={action} onClick={()=>patch({preferences:[...v.preferences,{item:'',state:''}]})}><Plus size={15}/>Adicionar preferência</button>
      {v.preferences.some(p=>p.state==='Preferência'||p.state==='Prefere evitar')&&question('P02')}
      {['P03','P04','P05','P06'].map(question)}
    </Block>
    <Block title="Armação e medidas" start={v.topics.some(t=>['Postura','Diferença entre os olhos'].includes(t))||v.history.length>1}>
      {question('A01')}{question('frame')}{question('A02')}
      {question('A04')}
    </Block>
    <section className={card}>
      <strong className="text-white">Confirme com o cliente</strong>
      <p>{[v.answers.M03&&'Quer melhorar '+v.answers.M03,v.answers.M04&&'preservar '+v.answers.M04,v.goals.length>0&&'usar este par para '+v.goals.join(', ')].filter(Boolean).join(' · ')||'O que é mais importante nestes óculos?'} — Falta alguma coisa?</p>
      <label className="block">Conferências e ressalvas internas<textarea className={input} rows={2} maxLength={1000} value={v.review} onChange={e=>patch({review:e.target.value})}/></label>
    </section>
  </div>
}
