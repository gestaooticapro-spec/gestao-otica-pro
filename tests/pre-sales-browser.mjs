// Run with PLAYWRIGHT_CORE set to the installed playwright-core module path.
// Uses the real client, server action and SQL. Only external services and session are simulated.
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import ts from 'typescript'
import assert from 'node:assert/strict'

async function bundle() {
    const result = await build({
        stdin:{loader:'tsx',resolveDir:process.cwd(),contents:`
            import { createRoot } from 'react-dom/client'
            import PreSaleWorkspace from './src/components/vendas/PreSaleWorkspace'
            const root=createRoot(document.getElementById('root'))
            window.draw=async()=>{
                const page=await window.loadPage()
                root.render(<PreSaleWorkspace key={page.draft.id} page={page} initialCatalogLens={null}/>)
            }
            window.draw()
        `},
        jsx:'automatic',bundle:true,write:false,define:{'process.env.NODE_ENV':'"production"'},
        alias:{react:'next/dist/compiled/react','react-dom':'next/dist/compiled/react-dom'},
        plugins:[{name:'isolated-services',setup(b){
            b.onResolve({filter:/^(next\/(navigation|link)|sonner|@\/lib\/(actions|contexts|return-navigation|tenant-features)|@\/components\/(modals|ui\/BackgroundToggle|vendas))/},a=>a.path.endsWith('AddItemFormExperimental')?undefined:{path:a.path,namespace:'stub'})
            b.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:`
                export default ()=>null
                export const labDirectory=async()=>({enabled:false,labs:[]}),labHistory=async()=>[]
                export const useExternalAssembly=()=>false
                export const useRouter=()=>({refresh:window.draw,replace:url=>window.target=url,push:url=>window.target=url})
                export const toast={error:console.error,success:console.log}
                export const changePreSale=(...args)=>window.submitDraft(...args.slice(0,-1),Array.from(args.at(-1)))
                export const getLatestManualPrescription=async()=>null
                export const searchProductCatalog=async term=>({success:true,data:[term==='arma'?
                    {id:10,tipo:'Armacao',descricao:'Modelo teste',preco_venda:450}:
                    {id:20,tipo:'Lente',descricao:'Par teste',preco_venda:200}]})
                export const createSaleProduct=()=>{},addVendaItem=()=>{},saveServiceOrder=()=>{},getPixSaleCharge=()=>{},updateVendaExperimentalFields=()=>{},
                    useSearchParams=()=>{},usePathname=()=>{},useBackgroundPreference=()=>{},BackgroundToggle=()=>{},useStoreModules=()=>{},
                    currentPathWithSearch=()=>{},withReturnTo=()=>{},formatIndicatedByForDisplay=()=>{}
            `}))
        }}]
    })
    return result.outputFiles[0].text
}

export async function exercise({db,query,write,tenant,user,stock}) {
    const require=createRequire(import.meta.url)
    const {chromium}=require(process.env.PLAYWRIGHT_CORE)
    const js=await bundle()
    await db.exec("update products set estoque_atual=1 where id=10;update product_variants set estoque_atual=1 where id=30")
    const open=()=>write({action:'save',customer_id:5,items:[],orders:[]})
    let draft=await open()
    async function read() {
        const row=await query('select * from pre_sales where id=$1',[draft.id])
        row.customers={id:5,full_name:'Cliente teste'}
        row.employees={id:1,full_name:'Vendedor teste',is_active:true}
        for(const table of ['pre_sale_items','pre_sale_service_orders','stock_reservations']){
            row[table]=(await db.query('select * from '+table+' where pre_sale_id=$1',[draft.id])).rows
        }
        return JSON.parse(JSON.stringify(row))
    }
    const actor=async(_,pin)=>{
        if(pin!=='1234') throw Error('PIN incorreto')
        return {user:{id:user},actor:{id:1},db:{rpc:async(name,p)=>{
            assert.equal(name,'promote_pre_sale')
            return {data:(await query('select promote_pre_sale($1,$2,$3,$4,$5,$6) result',Object.values(p))).result}
        }}}
    }
    const mocks={
        '@/lib/server/pre-sales':{preSaleActor:actor,readPreSale:read,writePreSale:async(store,key,pin,command)=>{
            await actor(store,pin)
            return write(command,1,key)
        }},
        '@/lib/server/operational-store':{operationalAccess:async()=>({tenantId:tenant,db:{from(){
            return {select(){return this},eq(){return this},single:async()=>({data:{settings:{}}})}
        }}})},
        './stock.actions':{checkLensStock:async()=>({exact:[{match_type:'gold',variant_id:30,product_id:20}]})},
        './vendas.actions':{atualizarRankingCliente:async()=>{}},
        '@/lib/server/commission-calculation':{calcularERegistrarComissao:async()=>{}},
        '@/lib/billing/billing-guard':{getNewSaleBillingGuard:async()=>({blocked:false})},
        'next/cache':{revalidatePath:()=>{}},zod:require('zod')
    }
    const exports={}
    const source=readFileSync(new URL('../src/lib/actions/pre-sales.actions.ts',import.meta.url),'utf8')
    runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,
        {exports,require:id=>mocks[id]||{},console,Error})
    const browser=await chromium.launch({headless:true})
    const page=await browser.newPage()
    page.setDefaultTimeout(4000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',msg=>{if(msg.type()==='error' && msg.text()!=='PIN incorreto') errors.push(msg.text())})
    try {
        await page.exposeFunction('loadPage',async()=>({draft:await read(),settings:{},employees:[],dependents:[],doctors:[]}))
        await page.exposeFunction('submitDraft',async(...args)=>{
            const form=new FormData()
            for(const [key,value] of args.pop()) form.set(key,value)
            const result=await exports.changePreSale(...args,form)
            if(!result.success && result.message!=='PIN incorreto')errors.push(result.message)
            return result
        })
        await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<div id="root"></div>'}))
        await page.goto('http://localhost/')
        await page.addScriptTag({content:js})
        const button=name=>page.getByRole('button',{name,exact:true})
        const field=name=>page.locator('[name="'+name+'"]')
        async function confirm(pin='1234'){
            await field('pin').fill(pin)
            await button('Confirmar').click()
        }
        async function add(term,description){
            await button('Novo').first().click()
            await field('descricao').fill(term)
            await page.getByText(description,{exact:true}).click()
            await page.locator('button[title="Adicionar Item"]').click()
            await confirm()
            await page.locator('main').getByText(description,{exact:true}).waitFor()
        }
        await add('arma','Modelo teste')
        await add('lente','Par teste')
        await button('Novo').last().click()
        await field('lab_nome').fill('Laboratório Índio')
        await field('receita_longe_od_esferico').fill('-200')
        await field('receita_longe_oe_esferico').fill('-200')
        await field('receita_adicao').fill('150')
        for(const eye of ['od','oe'])assert.equal(await field('receita_perto_'+eye+'_esferico').inputValue(),'-0,50')
        for(const select of await page.locator('select:not([name])').all())await select.selectOption({index:1})
        await button('Criar OS').click()
        await confirm('0000')
        await button('Criar OS').click()
        await confirm()
        await page.getByText(/OS 1 ·/).waitFor()
        assert.deepEqual(await stock(),{frames:0,lenses:0})
        await page.getByText(/OS 1 ·/).click()
        assert.equal(await field('lab_nome').inputValue(),'Laboratório Índio')
        await field('lab_nome').fill('Hoya')
        await field('obs_os').fill('Ajuste')
        await button('Salvar OS').click()
        await confirm()
        await button('Voltar sem salvar').waitFor({state:'hidden'})
        assert.equal((await read()).pre_sale_service_orders[0].fields.obs_os,'Ajuste')
        await page.reload()
        await page.addScriptTag({content:js})
        await button('Promover para venda').click()
        await confirm()
        await page.waitForFunction(()=>window.target?.endsWith('/experimental'))
        assert.equal((await read()).status,'converted')
        assert.deepEqual(await stock(),{frames:0,lenses:0})
        assert.equal((await query('select lab_nome from service_orders where venda_id=$1',[draft.id])).lab_nome,'Hoya')
        assert.equal((await query('select receita_perto_od_esferico grau from service_orders where venda_id=$1',[draft.id])).grau,'-0,50')
        draft=await open()
        await page.reload()
        await page.addScriptTag({content:js})
        await add('arma','Modelo teste')
        await button('Cancelar pré-atendimento').click()
        await confirm()
        await page.waitForFunction(()=>window.target?.endsWith('negociacoes'))
        assert.equal((await read()).status,'cancelled')
        assert.deepEqual(errors,[])
    } catch(error) {
        console.error(errors,await page.locator('body').innerText())
        throw error
    } finally {await browser.close()}
}
