// From torre-neosmart: node --require tsx/cjs ../gestao-otica-pro/tests/advanced-quality.cjs
// Synthetic interviews only. No network, SQLite, configuration changes or production data.
const assert=require('node:assert/strict')
const path=require('node:path')
const neo=require('node:module').createRequire(path.resolve(__dirname,'../../torre-neosmart/package.json'))
const {advancedProfile,rankAdvanced}=neo('./src/lib/server/advanced-ranking.ts')
const {classifyConventional}=neo('./src/lib/server/conventional-eligibility.ts')
const {catalog,packages}=neo('./tests/lens-calibration/cases.cjs')
const knowledge=neo('./tests/lens-calibration/installed.cjs')
const {restrictCatalogVersions}=neo('./electron/recommendation-catalog.cjs')
const {blankInterview,emptyPair,filterAnswers,pendingInterview,interviewSchema,interviewWarnings}=require('../src/lib/tower/advanced-interview.ts')
const ids=packages.map(p=>p.edition)
const names=ids.map(id=>catalog.families.find(f=>f.sourceVersionId===id).sourceVersao)
assert.match(names[0],/HOYA Novembro/)
assert.match(names[6],/PRO LIFE/)
const sets={base:[0,1,2,3,4,5],all:[0,1,2,3,4,5,6],pro:[6,1,2,3,4,5],hoya:[0],ess:[1],hay:[2],local:[3,4],reverse:[0,1,2,3,4,5]}
const pair=(lens,rating='Satisfeito',role='Atual',other={})=>({...emptyPair(),lens,rating,roles:[role],...other})
const pref=(item,state='Exigência')=>({item,state})
const good='Conferido sem divergência'
const post={topics:['Postura'],answers:{Q06:'Ergue o queixo',A02:'Escorrega ao ler',relief:'Monitor'}}
const office={goals:['Trabalho específico'],tasks:['Monitor ou bancada']}
const moving={topics:['Balanço e escadas'],answers:{Q03:'Ao andar',M04:'Estrada'}}
const near={tasks:['Monitor ou bancada','Leitura e celular'],topics:['Nitidez'],answers:{Q02:'Celular a 38 cm',position:'De frente',M04:'Monitor',R07_0:'8 horas'}}
const next='Kodak Precise Next'
const profileName='HOYA · Hoyalux iD MySelf Profile · '
const screens=h=>({tasks:['Monitor ou bancada'],answers:{R07_0:h}})
const samples={
 X01:{history:[pair('Essilor · Kodak Precise Next')]},
 X02:{history:[pair(profileName+'Stable')]},
 X03:{history:[pair(profileName+'Modern')]},
 X04:{history:[pair(profileName+'Detail')],...moving},
 X05:{...moving,topics:['Balanço e escadas','Laterais'],answers:{Q03:'Ao andar',side:'Ambos'}},
 X06:{...near,topics:['Nitidez','Troca de foco'],answers:{...near.answers,Q05:'Ambos bem',switch:'Monitor e balcão'}},
 X07:{...moving,topics:['Balanço e escadas','Troca de foco'],answers:{Q03:'Ao andar',Q05:'Ambos bem'}},
 X08:{...post,checks:{Ajuste:good,Altura:good,Montagem:'Divergência encontrada'}},
 X09:{topics:['Balanço e escadas'],answers:{Q03:'Ao andar'}},
 X10:{topics:['Balanço e escadas'],answers:{Q03:'Ao virar a cabeça'}},
 X11:{...moving,history:[pair('Hoyalux Balansis Pro','Insatisfeito','Atual',{issue:'Balanço',repeat:'Não'})]},
 X12:{...moving,history:[pair('Hoyalux Balansis Pro','Insatisfeito')],preferences:[pref('Hoyalux Balansis Pro','Recusa')]},
 X13:{...moving,history:[pair(next)]},
 X14:{answers:{M03:'Não vejo bem o celular',M04:'Monitor'}},
 X15:{answers:{M03:'Celular',M04:'Monitor'}},
 X16:{answers:{M03:'Sem dificuldade no monitor, quero melhorar leitura'}},
 X17:screens('30 minutos'),X18:screens('8 horas'),X19:screens('3 horas'),
 X20:{...screens('8 horas'),answers:{R07_0:'8 horas',coverage0:'Indispensável'}},
 X21:{...office,answers:{distance0:'65 cm até 3 m'},tasks:['Monitor ou bancada','Direção'],goals:['Trabalho específico','Uso geral']},
 X22:{...office,answers:{distance0:'65 cm até 3 m',coverage0:'Outro par'}},
 X23:{...office,answers:{distance0:'65cm a 300cm'}},
 X24:{...office,answers:{distance0:'65 centímetros e três metros'}},
 X25:{...office,answers:{distance0:'65 cm a 3 metros'}},
 X26:{...near,preferences:[pref('Filtro azul','Recusa')]},
 X27:{...moving,preferences:[pref('Haytek','Exigência')]},
 X28:{...moving,history:[pair('Hoyalux Balansis Pro','Insatisfeito','Atual',{issue:'Balanço',repeat:'Não'})],preferences:[pref('Hoyalux Balansis Pro','Recusa')]},
 X29:{...moving,preferences:[pref('Antirreflexo','Recusa')]},
 X30:{...moving,preferences:[pref('Foto','Recusa')],answers:{...moving.answers,P06:'800'}},
 X31:{topics:['Nitidez'],answers:{position:'Nas duas posições',Q02:'Leitura e celular'}},
 X32:{...office,goals:['Trabalho específico','Direção'],answers:{distance0:'65 cm a 3 m'}},
 X33:{...moving,preferences:[pref('Hoyalux Balansis Pro','Prefere evitar')]},
 B00:{}, B01:{reasons:['Primeira multifocal']},
 B02:moving,B03:{topics:['Balanço e escadas'],answers:{Q03:'Também parado'}},
 B04:{topics:['Balanço e escadas'],answers:{Q03:'Em escadas'}},
 B05:{topics:['Laterais'],answers:{side:'Ambos',Q04:'De frente fica bom'}},
 B06:{topics:['Troca de foco'],answers:{Q05:'Ambos bem',switch:'Papel e monitor'}},
 B07:{topics:['Troca de foco'],answers:{Q05:'Primeiro ruim',switch:'Papel e monitor'}},
 B08:near,B09:{answers:{M03:'Monitor',M04:'Leitura'}},
 B10:{...post,checks:{Ajuste:'Divergência encontrada',Altura:'Pendente'}},
 B11:{...post,answers:{Q06:'Ergue o queixo'},checks:{Ajuste:good,Altura:good,Centragem:good,Montagem:good}},
 B12:{topics:['Diferença entre os olhos'],answers:{Q09:'Ainda não avaliado'}},
 B13:{topics:['Não sei explicar']},B14:{topics:['Iluminação'],answers:{Q08:'Faróis'}},
 B15:{topics:['Iluminação'],answers:{Q08:'Distinguir detalhes'}},
 B16:{topics:['Cansaço'],answers:{Q07:'Leitura após 20 minutos'}},
 B17:{tasks:['Alternar distâncias'],answers:{R06:'Papel e tela, demora para trocar'}},
 B18:{topics:['Nitidez'],answers:{position:'De frente',Q02:'Não consigo ler o celular'}},
 B19:{topics:['Nitidez'],answers:{position:'De frente',Q02:'Celular'}},
 H01:{history:[pair(next)]},H02:{history:[pair(next,'Insatisfeito')]},
 H03:{history:[pair('Kodak · '+next)]},H04:{history:[pair('HOYA · Hoyalux iD MySelf Profile')]},
 H05:{history:[pair('Comfort')]},
 H06:{history:[pair(next,'Satisfeito','Melhor experiência',{good:'Monitor'}),pair('Haytek Smart','Insatisfeito','Atual',{issue:'Balanço ao andar'}),pair('Varilux Comfort','Insatisfeito','Última tentativa')]},
 H07:{history:[pair(next,'Satisfeito','Melhor experiência',{good:'Monitor'})]},
 H08:{history:[pair('Haytek Smart','Insatisfeito','Atual',{issue:'Leitura no celular',repeat:'Não'})]},
 H09:{history:[pair('Haytek Smart','Insatisfeito')]},
 H10:{history:[pair(next,'Satisfeito','Atual',{good:'Monitor',repeat:'Sim'})]},
 H11:{history:[pair('Hoyalux iD MySelf Profile','Insatisfeito','Atual',{issue:'Balanço',repeat:'Não'})]},
 T01:{...office,answers:{distance0:'65 cm até 3 m'}},
 T02:{...office,answers:{distance0:'65 cm até 3 m',R03:'Preciso sair e dirigir com este par'}},
 T03:{...office,answers:{distance0:'65 cm até 3 m'},tasks:['Monitor ou bancada','Direção']},
 T04:{...office,answers:{distance0:'65 cm até 3 m',coverage2:'Outro par'},tasks:['Monitor ou bancada','Direção']},
 T05:{...office,answers:{distance0:'65 cm até 20 m'}},
 T06:{...office,answers:{distance0:'65 cm',R01:'Atendo pessoas a 3 m'}},
 T07:{...office,answers:{distance0:'65 cm'}},
 T08:{goals:['Perto']},T09:{goals:['Longe']},T10:{goals:['Direção']},
 T11:{...office,answers:{distance0:'65 cm até 3 m',R03:'Não vou dirigir com este par'}},
 P01:{preferences:[pref('Foto','Recusa')],topics:['Iluminação'],answers:{Q08:'Claridade'}},
 P02:{preferences:[pref('Foto')]},P03:{preferences:[pref('AR Azul'),pref('Foto','Recusa')],answers:{P04:'Cor do reflexo'}},
 P04:{preferences:[pref('Azul')],answers:{P04:'Filtro azul'}},P05:{preferences:[pref('Sem AR')]},
 P06:{preferences:[pref('AR'),pref('Sem AR')]},P07:{answers:{P06:'500'}},
 P08:{answers:{P06:'500 reais pelo par'}},P09:{report:'Preciso de foto. Balanço ao andar.'},
 P10:{preferences:[pref('Foto','Prefere evitar')]},P11:{preferences:[pref('Antirreflexo','Prefere evitar')]},
 P12:{preferences:[pref('Hoyalux iD MySelf Profile','Recusa')]},P13:{preferences:[pref('Transitions','Recusa'),pref('Foto')]},
 P14:{preferences:[pref('AR','Recusa')]},P15:{preferences:[pref('AR azul','Recusa')],answers:{P04:'Cor do reflexo'}},
 V01:{},V02:{answers:{P05:'Leveza e estética'}},V03:{answers:{frame:'Acetato grosso pequeno'}},V04:{answers:{frame:'Metal grande'}},
}
const groups={base:Object.keys(samples),all:['B00','B02','B08','H04','H11'],pro:['B00','B02','B08'],reverse:['B00','B02','B08','H01'],hoya:['B00','B02','B05','B06','B08','B09','B11','B15'],ess:['B00','B02','B05','B06','B08','B09','B11','B15','H01','H02'],hay:['B00','B02','B05','B06','B08','B09','B11','B15','H09'],local:['B00','B02','B05','B06','B08','B09','B11','B15']}
const eyes=(sphere,cylinder,axis)=>({sphere,cylinder,axis})
const prescriptions={
 plus:{od:eyes(3.5,-1.25,90),oe:eyes(3,-1,85),addition:2.5},
 minus:{od:eyes(-6,-1,175),oe:eyes(-5.75,-1.25,5),addition:2.25},
 early:{od:eyes(0.5,-0.5,80),oe:eyes(0.25,0,null),addition:1.25},
 cylinder:{od:eyes(1,-3.25,15),oe:eyes(1.5,-3.5,160),addition:2},
}
for(const group in prescriptions){
 sets[group]=sets.base
 groups[group]=['B02','B05','B06','B08','B09','B11','B15']
}
const results=[]
const subset=process.argv[2]
for(const [group,cases] of Object.entries(groups)){
 const versionIds=sets[group].map(i=>ids[i])
 const c=restrictCatalogVersions(catalog,versionIds)
 if(group==='reverse')for(const [k,rows] of Object.entries(c))if(Array.isArray(rows))c[k]=rows.slice().reverse()
 for(const id of cases){
  if(subset&&!new RegExp(subset).test(group+'-'+id))continue
  const vs=id.startsWith('V')
  const eye={sphere:vs?-3:-2,cylinder:-0.5,axis:90}
  const rx=prescriptions[group]??{od:eye,oe:eye,addition:vs?0:2}
  const interview=filterAnswers(interviewSchema.parse({...blankInterview(),reasons:['Resolver dificuldade'],goals:['Uso geral'],...samples[id]}))
  assert.deepEqual(pendingInterview(interview,rx),[])
  const input={interview,rx,revision:1}
  const {profile,context,required}=advancedProfile(input,c)
  const {recommendations:r,advancedResult:a}=rankAdvanced(input,c,versionIds,knowledge)
  assert.ok(r.length<=3&&r.length===a.details.length)
  const out={group,id,ref:profile.current_lens_reference?.familyId??null,tasks:context.tasks.map(t=>t.dimension+t.effect[0]),purpose:context.purpose,reach:context.reachMeters,notices:a.notices,warnings:interviewWarnings(interview),cards:r.map((o,i)=>({name:o.familyName,lab:o.sourceLaboratorio,key:o.configKey,label:o.offerLabel,treatment:o.treatmentName,category:o.clinicalCategory,price:o.finalPrice,score:o.score,variant:a.details[i].variant,rank:a.details[i].rank,reasons:a.details[i].reasons,checks:a.details[i].checks}))}
  out.input={rx,...samples[id]}
  if((group==='base'&&!id.startsWith('P'))||prescriptions[group]){
    const raw=classifyConventional({versionId:versionIds[0],versionIds,caseInput:profile,catalog:c,knowledge,opticalContext:context,requiredFeatures:required,heatmapMode:'ignore'})
    const candidates=raw.technical.candidates
    const first=candidates[0]
    out.pool=candidates.length
    out.uniqueAtTop=[...new Set(candidates.filter(k=>k.rank===1).map(k=>k.familyName))]
    out.designsAtTop=[...new Set(candidates.filter(k=>k.rank===1).map(k=>k.composition.design).filter(Boolean))]
    out.alternatives=[]
    for(const k of candidates){
      if(k.rank!==1||out.alternatives.length===3)break
      if(!k.composition.design||out.alternatives.some(a=>a.design===k.composition.design))continue
      out.alternatives.push({design:k.composition.design,name:k.familyName,variant:k.variant,score:k.score,
        missing:k.unresolved,checks:k.checks,rank:k.rank,price:k.composition.priceCents/100})
    }
    if(restrictionsPresent(input,c))delete out.alternatives
    out.features=r.map(o=>candidates.find(k=>k.identity===o.configKey)?.composition.resources)
    out.tied=candidates.filter(k=>k.rank===first.rank).length
    const alt=candidates.find(k=>k.familyName!==first.familyName)
    if(alt)out.other=[alt.familyName,alt.rank,alt.score]
    const previous=candidates.find(k=>k.familyId===out.ref)
    if(previous)out.previous=[previous.rank,previous.score,previous.reasons.map(t=>t.text)]
    out.missing=first?.unresolved
    out.improve=raw.profile.improve
  }
  assert.ok(out.cards.every((card,i)=>!i||card.rank>=out.cards[i-1].rank))
  if(group==='base'){
    if(['T02','T03','X32'].includes(id))assert.ok(out.cards.length&&out.cards.every(k=>k.category!=='ocupacional')&&out.purpose!=='office')
    if(['T01','T04','T06','T11','X23','X24','X25'].includes(id)){
      assert.equal(out.reach,3)
      assert.ok(out.cards[0].reasons.some(s=>s.includes('Alcance documentado')))
    }
    if(id==='X22')assert.equal(out.reach,undefined)
    if(id==='X08')assert.ok(!out.tasks.includes('D7i')&&out.notices.some(s=>s.includes('suspenso')))
    if(id==='X02'||id==='X03')assert.equal(out.cards[0].variant,id==='X02'?'Stable':'Modern')
    if(['X14','B18','B19'].includes(id))assert.ok(out.tasks.includes('D3i'))
    if(['X17','X18','X19','X20'].includes(id))assert.equal(out.cards[0].reasons.some(s=>s.includes('azul como opção')),id!=='X17')
    if(id==='X33')assert.ok(out.cards.every(k=>!k.name.includes('Balansis')))
    if(['B02','B05','B06'].includes(id))assert.equal(new Set(out.cards.map(k=>k.name)).size,3)
    if(['P06','P13'].includes(id))assert.equal(out.cards.length,0)
  }
  results.push(out)
 }
}
if(!subset)for(const r of results.filter(r=>r.group==='reverse'))assert.deepEqual(r.cards,results.find(x=>x.group==='base'&&x.id===r.id).cards)
function restrictionsPresent(input,c){
 return advancedProfile(input,c).restrictions.length>0
}
console.log(JSON.stringify({names,results}))
