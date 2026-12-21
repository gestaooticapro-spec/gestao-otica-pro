import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { test } from 'node:test'
import assert from 'node:assert/strict'

// Same isolated Chromium setup as pre-sales-browser.mjs. SQL is tested in pre-sales.test.mjs.
test(
    'Quadro por laboratório, seleção e transferência em Chromium',
    { skip: !process.env.PLAYWRIGHT_CORE },
    async () => {
        const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE)
        const js = await build({
            stdin: {
                loader: 'tsx',
                resolveDir: process.cwd(),
                contents: `
            import {createRoot} from 'react-dom/client'
            import LabBoard from './src/components/laboratorio/LabBoard'
            import LabField from './src/components/laboratorio/LabField'
            import {STAGE_ORDER} from './src/lib/lab-stages'
            const root=createRoot(document.getElementById('root'))
            const stages=Object.fromEntries(STAGE_ORDER.map(s=>[s,{title:s}]))
            window.draw=()=>root.render(<>
              <LabField storeId={1} addition={window.addition}/>
              <LabField storeId={2}><input name="lab_nome"/></LabField>
              <LabBoard storeId={1} items={[window.os]} visible={[window.os]} labs={window.labs}
                external={false} stages={stages} open={()=>{}} reload={window.draw}/>
            </>)
            window.draw()
        `,
            },
            jsx: 'automatic',
            bundle: true,
            write: false,
            define: { 'process.env.NODE_ENV': '"production"' },
            plugins: [
                {
                    name: 'test-services',
                    setup(b) {
                        b.onResolve({ filter: /^@\/lib\/actions\// }, (a) => ({ path: a.path, namespace: 'mock' }))
                        b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({
                            contents: `
                export const labDirectory=async id=>({enabled:id===1,labs:window.labs})
                export const labHistory=async()=>[]
                export const advanceLabStage=async(id,store,field)=>{window.os[field]='2026-12-21';return {success:true}}
                export const regressLabStage=async(id,store,field)=>{window.os[field]=null;return {success:true}}
                export const moveLab=async(store,id,rev,target)=>{
                    window.moves.push([store,id,rev,target])
                    window.os={...window.os,laboratorio_id:target,lab_revision:rev+1}
                    return ''
                }
            `,
                        }))
                    },
                },
            ],
        })
        const browser = await chromium.launch({ headless: true })
        try {
            const page = await browser.newPage()
            page.setDefaultTimeout(4500)
            const errors = []
            page.on('pageerror', (err) => errors.push(err.message))
            await page.setContent('<div id="root"></div>')
            await page.evaluate(() => {
                window.labs = [
                    { id: 1, name: 'Índio', active: true, preference: 'multi' },
                    { id: 2, name: 'Hoya', active: true, preference: 'vs' },
                    { id: 3, name: 'Inativo', active: false },
                ]
                window.os = { id: 1523, customer_name: 'Maria', laboratorio_id: 1, lab_revision: 0 }
                window.addition = '+2,00'
                window.moves = []
            })
            await page.addScriptTag({ content: js.outputFiles[0].text })
            const field = page.locator('select[name=laboratorio_id]')
            assert.equal(await field.inputValue(), '1')
            await field.selectOption('')
            assert.equal(await field.inputValue(), '')
            assert.equal(await field.evaluate(el => el.checkValidity()), true)
            await field.selectOption('2')
            await page.evaluate(() => {
                window.addition = '+1,25'
                window.draw()
            })
            assert.equal(await field.inputValue(), '2')
            assert.equal(await page.locator('input[name=lab_nome]').count(), 1)
            const column = (name) =>
                page.locator('section').filter({ has: page.getByRole('heading', { name, exact: true }) })
            assert.equal(await column('Inativo').count(), 0)
            await page.getByRole('button', { name: 'lentes_pedidas', exact: true }).click()
            const card = page.locator('article')
            await card.dragTo(column('Hoya').locator('header'))
            await column('Hoya').locator('article').waitFor()
            assert.deepEqual(await page.evaluate(() => window.moves), [[1, 1523, 0, 2]])
            assert.match(await card.innerText(), /lentes_pedidas/)
            await page.getByRole('button', { name: 'lentes_chegaram', exact: true }).click()
            await card.dragTo(column('Pronto').locator('header'))
            await column('Pronto').locator('article').waitFor()
            assert.equal(await page.evaluate(() => window.os.dt_entregue_em), undefined)
            await page.getByText('Voltar', { exact: true }).click()
            await column('Hoya').locator('article').waitFor()
            await page.evaluate(() => {
                window.labs = window.labs.map((l) => (l.id === 2 ? { ...l, active: false } : l))
                window.draw()
            })
            await column('Hoya').getByText('Desativado').waitFor()
            await card.dragTo(column('Índio').locator('header'))
            await column('Hoya').waitFor({ state: 'detached' })
            await column('Índio').locator('article').waitFor()
            assert.deepEqual(errors, [])
        } finally {
            await browser.close()
        }
    },
)

test(
    'Cadastros mantém laboratórios e Recursos escolhe os padrões',
    { skip: !process.env.PLAYWRIGHT_CORE },
    async () => {
        const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE)
        const js = await build({
            stdin: {
                loader: 'tsx',
                resolveDir: process.cwd(),
                contents: `
            import {createRoot} from 'react-dom/client'
            import {useState} from 'react'
            import Catalog from './src/app/dashboard/loja/[storeId]/cadastros/page'
            import Settings from './src/components/laboratorio/LabSettings'
            const root=createRoot(document.getElementById('root'))
            function Resources(){
                const [defaults,save]=useState({})
                const [enabled,toggle]=useState(false)
                return <Settings storeId={1} saving={false} enabled={enabled} toggle={toggle}
                    defaults={defaults} change={(k,v)=>save({...defaults,[k]:v})}/>
            }
            window.labs=[]
            window.resources=()=>root.render(<Resources/>)
            root.render(<Catalog/>)
        `,
            },
            jsx: 'automatic',
            bundle: true,
            write: false,
            define: { 'process.env.NODE_ENV': '"production"' },
            plugins: [
                {
                    name: 'catalog-dependencies',
                    setup(b) {
                        b.onResolve(
                            {
                                filter: /^(next|sonner|@\/lib\/(actions|contexts)|@\/components\/(cadastros|ui|modals))/,
                            },
                            (a) => ({ path: a.path, namespace: 'mock' }),
                        )
                        b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({
                            contents: `
                export default ()=>null
                export const useParams=()=>({storeId:'1'}),useStoreModules=()=>({}),useBackgroundPreference=()=>({}),BackgroundToggle=()=>null
                export const toast={error:console.error},fetchCatalogItems=async()=>[],fetchCategoriasProdutos=async()=>[]
                export const labDirectory=async()=>({enabled:false,labs:window.labs})
                export const saveLaboratory=async(_,lab)=>{window.labs=[{...lab,id:1}];return ''}
                export const saveLente=()=>{},saveArmacao=()=>{},saveTratamento=()=>{},saveOftalmo=()=>{},saveProdutoGeral=()=>{},saveSupplier=()=>{},deleteCatalogItem=()=>{},changeProductType=()=>{},legacyOrders=()=>{},linkLegacyOrders=()=>{}
            `,
                        }))
                    },
                },
            ],
        })
        const browser = await chromium.launch({ headless: true })
        try {
            const p = await browser.newPage()
            p.setDefaultTimeout(6000)
            await p.setContent('<div id="root"></div>')
            await p.addScriptTag({ content: js.outputFiles[0].text })
            const click = (name) => p.getByRole('button', { name, exact: true }).click()
            await click('Laboratórios')
            await click('Novo')
            await p.getByLabel('Nome do laboratório').fill('Índio')
            await click('SALVAR')
            await p.getByText('Índio', { exact: true }).click()
            assert.equal(await p.getByLabel('Nome do laboratório').inputValue(), 'Índio')
            assert.equal(await p.getByRole('combobox').count(), 0)
            await p.evaluate(() => window.resources())
            await p.getByLabel('Kanban por laboratório').check()
            assert.equal(await p.getByRole('textbox').count(), 0)
            for (const type of ['VS', 'multifocal']) {
                await p.getByLabel('Laboratório padrão para ' + type).selectOption('1')
            }
            assert.deepEqual(await p.locator('select').evaluateAll((nodes) => nodes.map((n) => n.value)), [
                '1',
                '1',
            ])
        } finally {
            await browser.close()
        }
    },
)

test(
    'A loja habilitada abre Por laboratório e mantém a escolha manual até sair',
    { skip: !process.env.PLAYWRIGHT_CORE },
    async () => {
        const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE)
        const js = await build({
            stdin: {
                loader: 'tsx',
                resolveDir: process.cwd(),
                contents: `
            import {createRoot} from 'react-dom/client'
            import Page from './src/app/dashboard/loja/[storeId]/laboratorio/page'
            const root=createRoot(document.getElementById('root'))
            window.openBoard=enabled=>{window.enabled=enabled;root.render(<Page key={String(enabled)}/>)}
            window.openBoard(true)
        `,
            },
            jsx: 'automatic',
            bundle: true,
            write: false,
            define: { 'process.env.NODE_ENV': '"production"' },
            plugins: [
                {
                    name: 'board-dependencies',
                    setup(b) {
                        b.onResolve(
                            {
                                filter: /^(next|sonner|@\/lib\/(actions|contexts|return-navigation|whatsapp)|@\/components\/(ui|modals))/,
                            },
                            (a) => ({ path: a.path, namespace: 'mock' }),
                        )
                        b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({
                            contents: `
                export default ()=>null
                export const useParams=()=>({storeId:'1'}),useExternalAssembly=()=>false,useBackgroundPreference=()=>({}),BackgroundToggle=()=>null
                export const useRouter=()=>({}),useSearchParams=()=>new URLSearchParams(),usePathname=()=>'',currentPathWithSearch=()=>'',withReturnTo=()=>'',sendManualWhatsAppFromClient=()=>{}
                export const toast={error:console.error},getEmployees=async()=>[],getNfcTagsForLab=async()=>[],getOpenLabOS=async()=>[]
                export const labDirectory=async()=>{window.loads=(window.loads||0)+1;return {enabled:window.enabled,labs:[{id:1,name:'Índio',active:true}]}}
                export const moveLab=()=>{},labHistory=()=>[],advanceLabStage=()=>{},regressLabStage=()=>{},updateLabTracking=()=>{}
            `,
                        }))
                    },
                },
            ],
        })
        const browser = await chromium.launch({ headless: true })
        try {
            const p = await browser.newPage()
            p.setDefaultTimeout(6000)
            await p.setContent('<div id="root"></div>')
            await p.addScriptTag({ content: js.outputFiles[0].text })
            const tabs = p.locator('nav[aria-label="Visualização do laboratório"] button')
            await p.getByRole('heading', { name: 'Índio' }).waitFor()
            assert.deepEqual(await tabs.allTextContents(), ['Por laboratório', 'Produção'])
            assert.equal(await tabs.first().getAttribute('aria-pressed'), 'true')
            await tabs.last().click()
            await p.evaluate(() => window.dispatchEvent(new Event('focus')))
            await p.waitForFunction(() => window.loads > 1)
            assert.equal(await tabs.last().getAttribute('aria-pressed'), 'true')
            await p.evaluate(() => window.openBoard(false))
            await tabs.first().waitFor({ state: 'detached' })
            await p.getByText(/Nenhuma OS aberta/).waitFor()
            await p.evaluate(() => window.openBoard(true))
            await p.getByRole('heading', { name: 'Índio' }).waitFor()
            assert.equal(await tabs.first().getAttribute('aria-pressed'), 'true')
        } finally {
            await browser.close()
        }
    },
)
