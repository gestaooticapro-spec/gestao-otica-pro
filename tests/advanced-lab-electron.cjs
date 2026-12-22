// Hidden Chromium surfaces, with the same React loader as the Neosmart intake regression.
const {app,BrowserWindow}=require('electron')
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const rootPath=process.env.LAB_NEO
app.disableHardwareAcceleration()
app.setPath('userData',process.env.LAB_PROFILE)
const {html}=require(rootPath+'/tests/helpers/tablet-menu-runtime.cjs')
const reference=fs.readFileSync(rootPath+'/tests/recommendation-intake-electron.cjs','utf8')
const files=Function('return ('+reference.split('const files = ')[1].split('\nconst modules')[0].trim()+')')()
files.portal=path.resolve('src/components/tower-portal/AdvancedInterview.tsx')
files['@/lib/tower/advanced-interview']=path.resolve('src/lib/tower/advanced-interview.ts')
const modules=Object.fromEntries(Object.entries(files).map(([key,file])=>[key,ts.transpileModule(
  fs.readFileSync(path.resolve(rootPath,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,
    jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText]))
modules['../optical-knowledge/advanced-dimensions.json']='module.exports='+JSON.stringify(require('../src/lib/optical-knowledge/advanced-dimensions.json'))
const loader=reference.slice(reference.indexOf('      const React=require'),reference.indexOf('      const versionId='))
  .replace("if(name==='react'", "if(name==='zod')return require("+JSON.stringify(path.resolve('node_modules/zod'))+");if(name==='react'")
const gaze=fs.readFileSync(rootPath+'/src/components/catalog/GazeHeatmapLab.tsx','utf8')
const tree=ts.createSourceFile('g.tsx',gaze,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
const cards=tree.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='ClientLensRecommendationResults')
const cardCode=ts.transpileModule(cards.getText(tree),{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020}}).outputText
async function lab(){
  const original=window.fetch.bind(window)
  async function call(key,data){
    const response=await original(base+key,{method:'POST',body:JSON.stringify(data)})
    const json=await response.json()
    if(!response.ok)throw Error(json.message)
    return json
  }
  const el=document.createElement('div')
  document.body.append(el)
  const portal=createRoot(el)
  let value,updateForm
  function Form(){
    const [v,set]=React.useState({...load('@/lib/tower/advanced-interview').blankInterview(),report:'SOMENTE_PC'})
    value=v
    updateForm=set
    return React.createElement(React.Fragment,null,React.createElement(load('portal').default,{value:v,onChange:set}),
      React.createElement(load('portal').InterviewSummary,{v,pending:[]}))
  }
  flushSync(()=>portal.render(React.createElement(Form)))
  const adviceTitle='Vale conferir a montagem dos óculos atuais'
  const {fittingAdvice,filterAnswers,emptyPair}=load('@/lib/tower/advanced-interview')
  const previous={...value,history:[{...emptyPair(),roles:['Atual'],lens:'Varilux XR Pro'}]}
  check('Família sozinha não indica problema',!fittingAdvice(previous))
  check('Dificuldade de perto com lente anterior',fittingAdvice({...previous,report:'Não encontra o foco de perto'}).includes('posição de leitura'))
  check('Sem alerta por relato negativo',!fittingAdvice({...previous,report:'Sem dificuldade para ler. A armação não escorrega.'}))
  check('Revisão descarta conferências antigas',!Object.keys(filterAnswers({...previous,checks:{Montagem:'Divergência encontrada'}}).checks).length)
  check('Sem campos de divergência e sem alerta inicial',!el.textContent.includes('Divergência encontrada')&&!el.textContent.includes(adviceTitle))
  const posture=[...el.querySelectorAll('button')].find(b=>b.textContent==='Postura')
  flushSync(()=>posture.click())
  check('Alerta contextual no resumo sem bloquear',el.textContent.includes(adviceTitle)&&el.textContent.includes('Pronto para enviar'))
  flushSync(()=>posture.click())
  check('Alerta retirado ao mudar o relato',!el.textContent.includes(adviceTitle))
  for(const label of ['Uso geral','Troca de grau','Monitor ou bancada']){
    const button=[...el.querySelectorAll('button')].find(b=>b.textContent===label)
    check('Portal '+label,button)
    button.closest('details').open=true
    flushSync(()=>button.click())
    check('seleção '+label,button.getAttribute('aria-pressed')==='true')
  }
  const originalInterview=value
  const {preferenceConflicts,pendingInterview}=load('@/lib/tower/advanced-interview')
  const conflict={...value,preferences:[{item:'AR',state:'Exigência'},{item:'Anti-reflexo',state:'Recusa'}]}
  flushSync(()=>updateForm(conflict))
  check('Conflito visível no PC',el.textContent.includes('Conflito de antirreflexo')&&pendingInterview(value,null).some(t=>t.includes('antirreflexo')))
  for(const [item,state,blocked] of [['Sem AR','Exigência',true],['Sem AR','Recusa',false],['AR','Preferência',false],['Filtro azul','Recusa',false]]){
    check('Interpretação de '+item+' '+state,!!preferenceConflicts({...value,preferences:[conflict.preferences[0],{item,state}]}).length===blocked)
  }
  flushSync(()=>el.querySelector('[aria-label="Remover característica"]').click())
  check('Desbloqueio ao remover conflito',!el.textContent.includes('Conflito de antirreflexo')&&!preferenceConflicts(value).length)
  flushSync(()=>updateForm(originalInterview))
  for(const label of ['Laterais','Troca de foco']){
    const button=[...el.querySelectorAll('button')].find(b=>b.textContent===label)
    check('Queixa '+label,button)
    button.closest('details').open=true
    flushSync(()=>button.click())
  }
  for(const option of ['Imagem flutuando','Ambos bem','Em movimento']){
    const select=[...el.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value===option))
    check('Contexto '+option,select)
    select.value=option
    flushSync(()=>select.dispatchEvent(new Event('change',{bubbles:true})))
  }
  check('Respostas do PC',value.answers.lateralKind==='Imagem flutuando'&&value.answers.focusMotion==='Em movimento')
  const frame=document.createElement('iframe')
  frame.width=1024;frame.height=900
  document.body.append(frame)
  let sequence=0
  const config=await call('configuration')
  window.fetch=(url,options)=>original(base+url.slice(1),options)
  const {safeCustomerFacingCopy,lensRecommendationWhyFallback,showSeparateTreatment}=load('@/lib/recommendation/customer-facing-copy')
  const Cards=new Function('React','useRef','useEffect','safeCustomerFacingCopy','lensRecommendationWhyFallback','showSeparateTreatment',
    cardCode+';return ClientLensRecommendationResults')(React,React.useRef,React.useEffect,safeCustomerFacingCopy,lensRecommendationWhyFallback,showSeparateTreatment)
  const monitor=document.createElement('div')
  document.body.append(monitor)
  const display=createRoot(monitor)
  const broker=require(rootPath+'/electron/recommendation-presentation.cjs').createRecommendationPresentation()
  for(const rev of [1,2,3]){
    if(rev>1)value=originalInterview
    const work={...value,goals:['Trabalho específico'],answers:{...value.answers,reachCm:'300',samePairDriving:'Não'}}
    const id=await call('submit',rev===3?{...value,preferences:[{item:'AR',state:'Exigência'},{item:'AR',state:'Recusa'}]}:rev===2?work:value)
    const ready=new Promise(done=>frame.onload=done)
    const {credential,msg}=await call('connect')
    localStorage.setItem('neosmart-tablet-controller-id',credential.controllerId)
    frame.srcdoc=tablet.replace("credential','test'", "credential','"+credential.deviceCredential+"'")
    await ready
    const tab=frame.contentWindow
    const receive=data=>tab.testSocket.onmessage({data:JSON.stringify(data)})
    receive(msg)
    async function clickMenu(selector,expected){
      const button=tab.document.querySelector(selector)
      check('menu disponível '+selector,button&&!button.disabled)
      button.click()
      const cmd=tab.sent.at(-1)
      check('menu '+expected+' recebido '+cmd?.command,cmd?.command===expected)
      const reply=await call('menu',cmd)
      receive(reply)
      return reply.state
    }
    check('Menu inicial',tab.sent.at(-1)?.command==='getState')
    receive(await call('menu',tab.sent.at(-1)))
    await clickMenu('#menu-resume','listSessions')
    const list=await clickMenu('#menu-pull-queued','pullQueuedSessions')
    check('Sessão única',list.sessions.length===1&&list.sessions[0].id===id)
    check('Identificação no menu',tab.document.querySelector('#menu-sessions').textContent.includes('Avançada'))
    if(rev>1){
      check('Aguardando revisão',list.sessions[0].advanced.pending===rev)
      await clickMenu('[data-accept-revision="'+rev+'"]','pullQueuedSessions')
    }
    const selected=await clickMenu('#menu-sessions [data-menu-session]','selectSession')
    check('Atendimento selecionado',selected.sessionId===id)
    const entry=tab.document.querySelector('[data-menu-experience="evaluation"]')
    check('Indicação independente do mapa',entry&&!entry.disabled)
    entry.click()
    const launch=tab.sent.at(-1)
    check('Abrir indicação',launch.type==='tablet.evaluation.bootstrap')
    for(const reply of await call('launch',launch))receive(reply)
    const ctx=await call('reopen',id)
    if(rev===1){
      const {interview}=await call('advanced',id)
      check('Contexto após reabrir',interview.answers.focusMotion==='Em movimento'&&interview.answers.lateralKind==='Imagem flutuando')
    }
    let listener,last,ack,shown,failed,states=Promise.resolve()
    window.towerDesktop={
      getLocalConfiguration:async()=>config,
      getAdvancedEvaluationInput:id=>call('advanced',id),
      saveLocalEvaluation:data=>call('save',data),
      setTabletDirectEvaluationReceiver:async()=>({success:true}),
      onTabletEvaluationCommand:fn=>{listener=fn;return ()=>{}},
      completeTabletDirectEvaluationCommand:async v=>{ack=v;return {success:true}},
      publishTabletDirectEvaluationState:async v=>{
        states=states.then(async()=>{
          const state=await call('state',v)
          receive(state)
          last=state
        }).catch(e=>{failed=e.message;last=v})
        await states
        return {success:true}
      },
      openCustomerExperience:async()=>({success:true}),closeCustomerExperience:async()=>({success:true}),
      getCompletedLocalHeatmap:async()=>({success:false}),
      publishRecommendationPresentation:async v=>{
        shown=v.active?[]:await call('result')
        const snap=broker.publish(1,{...v,recommendations:shown,salesAssist:null},{sessionId:id})
        flushSync(()=>display.render(v.active?null:React.createElement(Cards,{recommendations:shown,salesAssist:null,geometries:[],heatmap:[],samples:[]})))
        check('Quantidade de cartões',monitor.querySelectorAll('article').length===shown.length)
        check('Privacidade no monitor',!/SOMENTE_PC|Teste Integrado|armação a confirmar|incompatíveis|orçamento/i.test(monitor.textContent))
        for(const [i,node] of [...monitor.querySelectorAll('article')].entries()){
          check('Ordem e preço',node.textContent.includes(shown[i].familyName)&&node.textContent.includes(shown[i].finalPrice.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})))
        }
        broker.acknowledge(snap.operationId,snap.revision)
        return {success:true,data:snap}
      },
      waitRecommendationPresentation:async v=>({success:await broker.wait(1,v.operationId,v.revision)}),cancelRecommendationPresentation:async v=>({success:broker.cancel(1,v.operationId)})
    }
    flushSync(()=>root.render(React.createElement(Intake,{key:rev,storeId:7,towerSessionId:id,directTabletController:true,
      activeCatalogVersionId:config.snapshot.installedVersionIds[0],activeCatalogVersionIds:config.snapshot.installedVersionIds,initialSessionContext:ctx})))
    await until(()=>last&&listener)
    const doc=tab.document,card=()=>doc.querySelector('#evaluation-interview-card')
    check('Estado do tablet '+failed,!failed)
    check('Titular e revisão '+rev,doc.querySelector('#evaluation-customer-card').textContent.includes('Teste Integrado')&&last.advanced.revision===rev)
    check('Grau '+rev,Number(last.recipe.receitaAdicao.replace(',','.'))===(rev===1?2:2.5))
    check('Privacidade',!JSON.stringify(last).includes('SOMENTE_PC'))
    const button=card().querySelector('[data-evaluation-command="generateSuggestions"]')
    check('Botão habilitado '+card().textContent,button&&!button.disabled)
    button.click()
    const cmd=tab.sent.at(-1)
    check('Comando '+JSON.stringify(cmd),cmd?.command==='generateSuggestions')
    listener(await call('command',cmd))
    for(let i=0;i<1200&&!ack;i++)await new Promise(r=>setTimeout(r,20))
    await tick()
    check('Geração '+JSON.stringify(ack)+' '+last.message,ack?.success)
    receive(await call('complete',ack))
    await states
    if(rev===3){
      check('Conflito no tablet',last.suggestions.length===0&&card().textContent.includes('Conflito nas preferências de antirreflexo'))
      check('Monitor sem opções antigas',shown.length===0&&!broker.read()&&!monitor.textContent)
      await call('history')
      continue
    }
    check('Resultado no tablet',last.suggestions.length===3&&last.advanced.result.details.length===3)
    if(rev===1)for(const [i,d] of last.advanced.result.details.entries()){
      check('Argumento no tablet',card().textContent.includes(d.argument))
      check('Explicação no monitor',monitor.textContent.includes(shown[i].publicExplanation))
      check('Atenção privada',d.attention.every(t=>!monitor.textContent.includes(t)))
    }
    check('Justificativa',card().textContent.includes(last.advanced.result.details[0].reasons[0]))
    if(rev===2)check('Alcance confirmado no tablet',card().textContent.includes('Alcance documentado de 3 m'))
    check('Apresentação',shown.length===3&&!/SOMENTE_PC|advancedResult|P06/.test(JSON.stringify(shown)))
    check('Sem erros '+tab.portalErrors.join(),!tab.portalErrors.length)
    await call('history')
    flushSync(()=>root.render(null))
  }
  return checks.length
}
app.whenReady().then(async()=>{
  const w=new BrowserWindow({show:false,webPreferences:{nodeIntegration:true,contextIsolation:false,backgroundThrottling:false}})
  try{
    const stub=`<script>localStorage.setItem('neosmart-tablet-device-credential','test');window.portalErrors=[];window.addEventListener('error',e=>portalErrors.push(e.message));window.sent=[];window.WebSocket=function(){window.testSocket=this;this.readyState=1;this.send=raw=>sent.push(JSON.parse(raw))};</script>`
    const tablet=html.replace('<head>','<head>'+stub)
    await w.loadURL(new URL('/',process.env.LAB_URL).href)
    const init={modules,rootPath,base:process.env.LAB_URL,tablet,cardCode}
    const total=await w.webContents.executeJavaScript('(async()=>{const {modules,rootPath,base,tablet,cardCode}='+JSON.stringify(init)+';'+loader+';return ('+lab.toString()+')()})()')
    console.log('Chromium OK',total)
    // Let Chromium close the renderer and release its Windows handles.
    app.quit()
  }catch(e){console.error(e.stack);app.exit(1)}
})
