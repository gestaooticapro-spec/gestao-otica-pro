'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { LockKeyhole, RefreshCw } from 'lucide-react'
import { StarRating, LevelPicker, InvestmentPicker } from '@/components/config/AiSuggestionConfigPanel'
import { experienceOptions, informationOptions } from '@/components/tower/TowerRemoteConfigPanel'
import type { CatalogOption, SettingsView, TowerSettings } from '@/lib/tower/settings-link'

type Device = {id:string; device_label:string}
type Connection = { token:string; deviceId:string }
type ResponseData = {
  devices: Device[]
  phase: string
  payload: SettingsView & {key:string; message:string}
  catalogs: CatalogOption[]
  expires_at: string
  revision: string
}
const button = 'rounded-xl bg-cyan-300 px-4 py-3 text-sm font-bold text-slate-950 disabled:opacity-50'
const panel = 'rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-4'
const row = 'flex flex-wrap items-center justify-between gap-3 border-t border-white/10 py-3'
const input = 'rounded-xl border border-white/20 bg-slate-950 px-4 py-3 text-white'
const menuGroups = [
  ['experiences','Experiências',[['indicacao','Indicação de Lentes'],...experienceOptions]],
  ['information','Informações úteis',[...informationOptions,['catarata','Catarata']]],
  ['interface','Atalhos',[['mostrarContinuarAtendimento','Continuar atendimento'],['mostrarConfiguracoes','Configurações no tablet']]],
] as const

function newToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), n=>n.toString(16).padStart(2,'0')).join('')
}
async function send(link:Connection, action:string, data:object = {}):Promise<ResponseData> {
  const response = await fetch('/api/tower/portal/settings',{
    method:'POST', headers:{'Content-Type':'application/json','x-tower-link':link.token},
    body:JSON.stringify({action,deviceId:link.deviceId || undefined,...data}),
    cache:'no-store',keepalive:action==='close',signal:AbortSignal.timeout(15000),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.message || 'Não foi possível confirmar a operação. Conecte novamente.')
  return result
}
async function encryptPin(key:string,pin:string) {
  if (!crypto.subtle) throw new Error('Use uma conexão HTTPS para liberar a configuração.')
  const rsa = await crypto.subtle.importKey('spki',Uint8Array.from(atob(key),c=>c.charCodeAt(0)),
    {name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt'])
  const encrypted = await crypto.subtle.encrypt({name:'RSA-OAEP'},rsa,new TextEncoder().encode(pin))
  return btoa(String.fromCharCode(...new Uint8Array(encrypted)))
}

export default function TowerSettingsTab() {
  const [devices,setDevices] = useState<Device[]>([])
  const [deviceId,setDeviceId] = useState('')
  const [phase,setPhase] = useState('loading')
  const [message,setMessage] = useState('')
  const [result,setResult] = useState<ResponseData>()
  const [draft,setDraft] = useState<SettingsView>()
  const link = useRef<Connection | null>(null)
  const close = useCallback(() => {
    const active = link.current
    link.current = null
    if (active) void send(active,'close').catch(()=>{})
  }, [])
  const lock = useCallback((reason='') => {
    close()
    setResult(undefined)
    setDraft(undefined)
    setPhase('locked')
    setMessage(reason)
  }, [close])
  useEffect(()=>{
    let live = true
    send({deviceId:'',token:newToken()},'poll').then(({devices})=>{
      if (!live) return
      setDevices(devices)
      setDeviceId(devices[0]?.id || '')
      setPhase('locked')
      if (!devices.length) setMessage('Nenhuma Torre ativa nesta loja.')
    }).catch(()=>{if(live) setMessage('Não foi possível consultar as Torres desta loja.')})
    const leave = () => lock()
    window.addEventListener('pagehide',leave)
    return ()=>{live=false;close();window.removeEventListener('pagehide',leave)}
  },[close,lock])
  useEffect(()=>{
    if (!result?.expires_at) return
    const timer = setTimeout(()=>lock('Acesso expirado. Conecte novamente.'),Date.parse(result.expires_at)-Date.now())
    return ()=>clearTimeout(timer)
  },[result,lock])
  async function run(action:'connect'|'verify'|'apply',pin='') {
    const active = action==='connect' ? {deviceId,token:newToken()} : link.current
    if (!active) return
    link.current=active
    setPhase(action)
    setMessage('')
    try {
      const settings = draft && {base:draft.base,menu:draft.menu,installedVersionIds:draft.installedVersionIds,ai:draft.ai}
      const body = action==='verify' ? {revision:result!.revision,ciphertext:await encryptPin(result!.payload.key,pin)}
        : action==='apply' ? {revision:result!.revision,settings} : {}
      if(link.current!==active) return
      await send(active,action,body)
      const end = Date.now()+(action==='apply'?180000:60000)
      while(link.current===active && Date.now()<end) {
        await new Promise(resolve=>setTimeout(resolve,1800))
        if(link.current!==active) return
        const state = await send(active,'poll')
        if(link.current!==active) return
        if(state.phase==='failed') throw new Error(state.payload.message)
        if(['key','ready','saved'].includes(state.phase)){
          setResult(state)
          setPhase(state.phase)
          if(state.phase!=='key') setDraft(state.payload)
          if(state.phase==='saved') setMessage('Alterações confirmadas pela Torre.')
          return
        }
      }
      throw new Error(action==='apply' ? 'Sem confirmação. Consulte a Torre antes de reenviar.' :
        'A Torre não respondeu. Confira se está ligada, atualizada e conectada à internet.')
    } catch(error) {
      if(link.current===active) lock(error instanceof Error ? error.message : 'Conexão indisponível.')
    }
  }
  const waiting = ['connect','verify','apply'].includes(phase)
  const changed = draft && JSON.stringify(draft)!==JSON.stringify(result?.payload)
  return <div className="space-y-4 text-sm text-slate-200">
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-lg font-bold text-white"><LockKeyhole size={18}/>{devices.find(d=>d.id===deviceId)?.device_label || 'Acesso à Torre'}</h3>
        {phase!=='locked' && phase!=='loading' && <button type="button" onClick={()=>lock()} className="text-cyan-300">{phase==='apply'?'Sair sem aguardar confirmação':'Bloquear'}</button>}
      </div>
      {phase==='locked' && deviceId && <>
        <p>Conecte a Torre à internet e use o mesmo PIN de seis dígitos das configurações do tablet. O acesso dura dez minutos.</p>
        {devices.length>1 && <select aria-label="Torre" className={input} value={deviceId} onChange={e=>setDeviceId(e.target.value)}>{devices.map(d=><option key={d.id} value={d.id}>{d.device_label}</option>)}</select>}
        <button className={button} onClick={()=>void run('connect')}>Conectar à Torre</button>
      </>}
      {phase==='key' && <form className="flex flex-wrap items-end gap-3" onSubmit={e=>{
        e.preventDefault()
        const field = e.currentTarget.elements.namedItem('pin') as HTMLInputElement
        void run('verify',field.value)
        field.value=''
      }}>
        <label>PIN administrativo do tablet<input autoFocus required type="password" name="pin" pattern="[0-9]{6}" inputMode="numeric" autoComplete="off" maxLength={6} className={input+' mt-2 block tracking-widest'}/></label>
        <button className={button}>Desbloquear</button>
      </form>}
      {waiting && <p role="status" className="flex items-center gap-2 text-cyan-200"><RefreshCw className="animate-spin" size={16}/>{phase==='connect'?'Aguardando a Torre…':phase==='verify'?'Validando o PIN na Torre…':'Aguardando a aplicação das alterações na Torre…'}</p>}
      {message && !changed && <p role="status" className={phase==='saved'?'text-emerald-300':'text-amber-200'}>{message}</p>}
    </section>
    {draft && result && <>
      <fieldset disabled={waiting} className="space-y-4">
        <Editor draft={draft} catalogs={result.catalogs} change={setDraft}/>
      </fieldset>
      <div className="sticky bottom-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950 p-4 shadow-xl">
        <span role="status">{waiting?'Aguardando confirmação da Torre…':changed?'Alterações ainda não enviadas':phase==='saved'?'Aplicado na Torre':'Configuração lida da Torre'}</span>
        <button className={button} disabled={!changed||waiting} onClick={()=>void run('apply')}>Aplicar na Torre</button>
      </div>
    </>}
  </div>
}

function Editor({draft,catalogs,change}:{draft:SettingsView;catalogs:CatalogOption[];change:(v:SettingsView)=>void}) {
  const {menu,ai,installed,installedVersionIds:ids} = draft
  const {store_profile:profile,lab_preferences:labs,rigid_laboratories:rigid} = ai
  const update = (patch:Partial<TowerSettings['ai']>)=>change({...draft,ai:{...ai,...patch}})
  const all = [...catalogs,...installed.filter(c=>!catalogs.some(p=>p.versionId===c.versionId))]
  function toggle(c: CatalogOption) {
    const selected = ids.includes(c.versionId)
    const next = selected ? labs.filter(l=>l.versionId!==c.versionId) :
      [...labs,{versionId:c.versionId,laboratorio:c.laboratorio,weight:labs.find(l=>l.laboratorio===c.laboratorio)?.weight??3}]
    change({...draft,installedVersionIds:next.map(l=>l.versionId),ai:{...ai,lab_preferences:next,
      rigid_laboratories:rigid.filter(name=>next.some(l=>l.laboratorio===name))}})
  }
  return <>
    <section className={panel}>
      <h3 className="text-lg font-bold text-white">Menu do tablet</h3>
      <div className="grid gap-5 lg:grid-cols-3">
        {menuGroups.map(([group,title,items])=><div key={group} className="space-y-3">
          <h4 className="font-bold text-cyan-200">{title}</h4>
          {items.map(([key,label])=><label className="flex items-center gap-2" key={key}>
            <input type="checkbox" className="size-4 accent-cyan-300" checked={menu[group][key]}
              onChange={e=>change({...draft,menu:{...menu,[group]:{...menu[group],[key]:e.target.checked}}})}/>{label}
          </label>)}
        </div>)}
      </div>
      {!menu.interface.mostrarConfiguracoes && <p className="text-amber-200">O atalho de configuração ficará oculto no tablet. Para reativá-lo pelo PC, a Torre precisa estar online.</p>}
    </section>
    <section className={panel}>
      <h3 className="text-lg font-bold text-white">Tabelas de preços</h3>
      <p>Marque as versões que devem ficar instaladas. Para trocar de edição, marque a nova e desmarque a anterior.</p>
      <div>{all.map(c=>{
        const active=installed.some(i=>i.versionId===c.versionId)
        const selected=ids.includes(c.versionId)
        const available=catalogs.some(i=>i.versionId===c.versionId)
        const newer=active && catalogs.some(i=>i.laboratorio===c.laboratorio && (i.publishedAt||'')>(c.publishedAt||''))
        return <label key={c.versionId} className={row}>
          <span className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-cyan-300" checked={selected}
            disabled={selected && ids.length===1} onChange={()=>toggle(c)}/>{c.laboratorio} · {c.versao}</span>
          <span className={selected!==active?'text-amber-200':'text-cyan-200'}>
            {selected!==active ? selected?'Instalar':'Remover' : active ? 'Instalada':'Disponível'}
            {!available?' · retirada de publicação':newer?' · há versão mais recente':''}
          </span>
        </label>
      })}</div>
    </section>
    {rigid.filter(name=>!labs.some(l=>l.laboratorio===name)).map(name=>
      <p key={name} role="status" className="text-amber-200">
        {name} está sem tabela selecionada. Selecione uma tabela ou{' '}
        <button type="button" className="underline" onClick={()=>update({rigid_laboratories:rigid.filter(n=>n!==name)})}>remova do grupo rígido</button>.
      </p>)}
    {labs.length>0 && <section className={panel}>
      <h3 className="text-lg font-bold text-white">Estratégia comercial</h3>
      <p>Escolha até dois laboratórios para um único grupo prioritário, sem ordem de preferência. Na indicação convencional, o grupo pode aparecer como alternativa ou ficar de fora por restrições técnicas, pedidos do cliente ou limites de preço.</p>
      <div>{labs.map(l=><div className={row} key={l.versionId}>
        <span>{all.find(c=>c.versionId===l.versionId)?.versao || l.laboratorio}</span>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2"><input type="checkbox" checked={rigid.includes(l.laboratorio)}
            disabled={rigid.length>=2 && !rigid.includes(l.laboratorio)}
            onChange={e=>update({rigid_laboratories:e.target.checked?[...rigid,l.laboratorio]:rigid.filter(n=>n!==l.laboratorio)})}/>Rígido</label>
          <StarRating value={l.weight} onChange={weight=>update({lab_preferences:labs.map(p=>p===l?{...p,weight}:p)})}/>
        </div>
      </div>)}</div>
      <div className={row}>Perfil de investimento<InvestmentPicker value={profile.investment_profile} disabled={false}
        onChange={investment_profile=>update({store_profile:{...profile,investment_profile}})}/></div>
      {(['tech_adoption','aesthetic_priority'] as const).map(key=><div key={key} className={row}>
        {key==='tech_adoption'?'Interesse em tecnologia':'Prioridade estética'}
        <LevelPicker color="sky" disabled={false} value={profile[key]} onChange={value=>update({store_profile:{...profile,[key]:value}})}/>
      </div>)}
      {draft.brands.length>0 && <h4 className="font-bold text-cyan-200">Preferências por família instalada</h4>}
      {draft.brands.map(({category,categoryLabel,brands})=><details key={category}>
        <summary className="cursor-pointer font-bold">{categoryLabel} ({brands.length})</summary>
        {brands.map(brand=>{
          const weights=ai.category_brand_preferences[category]||[]
          return <div className={row} key={brand}>{brand}<StarRating value={weights.find(w=>w.brand===brand)?.weight??3}
            onChange={weight=>update({category_brand_preferences:{...ai.category_brand_preferences,
              [category]:[...weights.filter(w=>w.brand!==brand),{brand,weight}]}})}/></div>
        })}
      </details>)}
    </section>}
  </>
}
