// From the Neosmart root, run node --require tsx/cjs ../gestao-otica-pro/tests/optical-editorial-replay.cjs
const assert = require('node:assert/strict');
const neo = require('node:module').createRequire(require('node:path').resolve(__dirname, '../../torre-neosmart/package.json'));
assert.ok(require('../src/lib/optical-knowledge/editorial-validator.cjs').validEditorial(neo('./src/lib/recommendation/editorial.json')));
const fixture = neo('./tests/lens-calibration/cases.cjs');
if (process.env.TOWER_AUDIT_EXPANDED === '1') {
    const { expanded } = require('../src/lib/optical-knowledge/editions.ts');
    const revisions = rows => rows.map(p => [p.edition, p.technicalHash]);
    assert.deepEqual(revisions(fixture.packages), revisions(expanded));
    fixture.packages = expanded;
}
const { setup, catalog, packages, select, families } = neo('./tests/lens-calibration/cases.cjs'), knowledge = neo('./tests/lens-calibration/installed.cjs'), { restrictCatalogVersions } = neo('./electron/recommendation-catalog.cjs'), { presentConventional } = neo('./src/lib/server/conventional-eligibility.ts'), { buildRecommendationCaseInput } = neo('./src/lib/recommendation/evaluation-case-input.ts'), ids = packages.map(x => x.edition), log = console.log;
function sim({ s = -2, c = -.5, a = 2, form = {}, labs = [0, 1, 2, 3, 4, 5], filter = () => true, rigid = [], budget = null, profile = 'equilibrado', prev, sat, stars = {}, req = [], strict = false } = {}) {
    let versionIds = labs.map(i => ids[i]), cat = select(restrictCatalogVersions(catalog, versionIds), (n, o) => !(/Track|XR Pro/.test(n) && o.sourceVersionId === ids[1]) && filter(n, o), 'normal'), old = cat.families.find(x => x.nome === prev);
    let intake = { policyVersion: '2', ageYears: a ? '54' : '30', receitaAdicao: a ? String(a) : '', ...Object.fromEntries(['Od', 'Oe'].flatMap(j => [['Esferico', String(s)], ['Cilindrico', String(c)], ['Eixo', '90']].map(([x, b]) => ['receitaLonge' + j + x, b]))), ...form, ...(old ? { currentLensFamilyId: old.id, currentLensVersionId: old.sourceVersionId, marcaAtual: old.nome } : {}) };
    let input = { ...buildRecommendationCaseInput(intake), targetPrice: budget, budget_signal: budget ? 'informado' : 'nao_informado' };
    return presentConventional({ versionIds, versionId: versionIds[0], catalog: cat, knowledge, caseInput: input, aiConfig: { lab_preferences: labs.map(i => ({ versionId: ids[i], laboratorio: packages[i].manufacturer, weight: stars[i] ?? 3 })), rigid_laboratories: rigid, store_profile: { investment_profile: profile, tech_adoption: 'medio', aesthetic_priority: 'medio' }, category_brand_preferences: {} }, opticalContext: sat ? { satisfaction: sat } : undefined, topN: 3, requiredFeatures: req, rigidLaboratories: rigid, commercialPolicy: { budget: strict ? 'absolute' : 'flexible' } });
}
const vs = { a: 0, profile: 'economico' }, pnx = (n, o) => n === 'Hoyalux Daynamic Pro' && o.raw_label.includes('PNX 1.53 INCOLOR'), bs = { form: { prefereBlueUv: 'sim', estiloVidaUsoComputadorHoras: '8' } }, bn = { form: { prefereBlueUv: 'nao', estiloVidaUsoComputadorHoras: '8' } }, hist = { prev: 'Hoyalux iD LifeStyle 4', sat: 'satisfied' }, ad = { prev: 'Varilux XR Design', sat: 'dissatisfied', form: { principalIncomodoAtual: 'intermediario', dificuldadeAdaptacao: 'alta', estiloVidaUsoComputadorHoras: '8' } };
const cases = {
    '01': { ...vs, form: { ageYears: '' } }, '01b': vs, '02': { ...vs, budget: 800 }, '02b': { ...vs, budget: 800, profile: 'premium' },
    '03': { form: { estiloVidaLeituraHoras: '5', estiloVidaUsoComputadorHoras: '6' } },
    '04': { labs: [0], filter: pnx }, '04b': { labs: [0], filter: (n, o) => pnx(n, o) && /No-Risk/.test(o.raw_label) },
    '05': { s: -4, labs: [0], filter: (n, o) => n === 'Hoyalux Daynamic Pro' && o.raw_label.endsWith('INCOLOR Hi-Vision Meiryo') }, '05b': { ...vs, s: -3, c: 0, form: { frameType: 'acetato_grosso', frameSize: 'pequena' } }, '05c': { ...vs, s: -3, c: 0, form: { frameType: 'metal', frameSize: 'grande' } },
    '06': { labs: [0, 1, 2], rigid: ['HOYA', 'Essilor'], budget: 3500 },
    '07': { ...vs, ...bs }, '07b': { ...vs, ...bn }, '07c': { ...bn, labs: [3], filter: n => n === 'Gamavision 4K' }, '07d': { ...bs, labs: [3], req: ['blue_uv'], filter: n => n === 'Gamavision 4K' },
    '08': { form: { queixaSensibilidadeLuz: 'sim', estiloVidaExposicaoSolHoras: '5' } }, '08b': { form: { queixaSensibilidadeLuz: 'sim', estiloVidaExposicaoSolHoras: '5', prefereTransitions: 'nao' } },
    '09': hist, '10': ad, '11': { budget: 1500, rigid: ['HOYA'], stars: { 0: 5 } }, '11b': { budget: 1500, rigid: ['HOYA'], stars: { 0: 5 }, strict: true }, '11c': { budget: 1500 }
};
function runset(cases) { let out = {}; for (let [k, p] of Object.entries(cases)) {
    const d = sim(p), co = d.commercial;
    out[k] = { summary: d.presentation.heading, cards: d.presentation.cards.map(x => { let m = d.technical.candidates.find(y => x.identity === y.identity).composition; return { ...x.public, lab: x.details.lab, difference: x.difference, argument: x.argument, notes: x.notes, reasons: x.details.reasons, raw: catalog.offers.find(y => y.id === m.offerId).raw_label, res: m.resources, id: m.offerId, t: m.treatmentId, rank: x.details.rank }; }), co: [co.reason, co.exception, co.profileInfluence, co.storeApplies, co.strict], n: d.technical.candidates.length, prev: d.caseInput.current_lens_reference, ref: d.caseInput.rejected_features };
} return out; }
const { rankAdvanced } = neo('./src/lib/server/advanced-ranking.ts'), { blankInterview, filterAnswers, interviewSchema, pendingInterview } = require('../src/lib/tower/advanced-interview.ts');
function adv(spec, labs = [0, 1, 2, 3, 4, 5], only = false) {
    let eye = { sphere: -2, cylinder: -0.5, axis: 90 }, rx = { od: eye, oe: eye, addition: 2 }, interview = filterAnswers(interviewSchema.parse({ ...blankInterview(), reasons: ['Resolver dificuldade'], goals: ['Uso geral'], ...spec })), versionIds = labs.map(i => ids[i]), cat = select(restrictCatalogVersions(catalog, versionIds), (n, o) => !(/Track|XR Pro/.test(n) && o.sourceVersionId === ids[1]) && (!only || n === 'Gamavision 4K'));
    const { recommendations: r, advancedResult: a } = rankAdvanced({ interview, rx, revision: 1 }, cat, versionIds, knowledge);
    return { summary: r[0]?.publicSummary, cards: r.map((x, i) => ({ id: x.offerId, t: x.treatmentId, product: x.familyName, raw: x.offerLabel, treatment: x.treatmentName, lab: x.sourceLaboratorio, priceCents: Math.round(x.finalPrice * 100), explanation: x.reasons.join(' '), rank: a.details[i].rank, notes: a.details[i].checks, reasons: a.details[i].reasons, score: x.score, variant: a.details[i].variant })), notices: a.notices, pending: pendingInterview(interview, rx), spec: interview.preferences };
}
let mv = { topics: ['Balan\u00e7o e escadas'], answers: { Q03: 'Ao andar', M04: 'Estrada' } }, of = { goals: ['Trabalho espec\u00edfico'], tasks: ['Monitor ou bancada'], answers: { distance0: '65 cm at\u00e9 3 m', coverage0: 'Outro par' } }, no = { preferences: [{ item: 'Filtro azul', state: 'Recusa' }] }, more = { '12': adv(mv), '12b': adv({ ...mv, answers: { ...mv.answers, P06: '1500' } }), '12c': adv(of), '12d': adv(no, [3], true), '12e': adv(no, [3]), '12f': adv(no) };
let extra = runset({ '06b': { labs: [0, 1, 2], budget: 3500 }, '07e': { ...bn, labs: [3] }, '07f': bn, '07g': { ...bn, rigid: ['Gamalab'], budget: 1500 }, '07h': { ...bn, rigid: ['Gamalab'], budget: 4000 }, '07i': { ...bn, labs: [2] }, '08c': { form: { queixaSensibilidadeLuz: 'sim' } }, '09b': { ...hist, sat: 'dissatisfied' }, '10b': { ...ad, sat: 'satisfied' }, '11d': { budget: 1500, rigid: ['HOYA'] }, '11e': { budget: 1500, stars: { 0: 5 } }, '11f': { budget: 800, rigid: ['HOYA'], strict: true }, '04c': { labs: [0], filter: pnx, form: { prefereBlueUv: 'nao' } }, '04d': { labs: [0], filter: pnx, req: ['blue_uv'] } });
const work = { ...of, answers: { distance0: '65 cm a 3 m', reachCm: '300', samePairDriving: 'N\u00e3o' } }, plus = { '12g': adv(work), '12h': adv({ ...work, answers: { ...work.answers, samePairDriving: 'Sim' } }), '12i': adv({ ...work, answers: { ...work.answers, reachCm: '150' } }), '12j': adv({ topics: ['Troca de foco'], answers: { Q05: 'Ambos bem', switch: 'Papel e monitor' }, tasks: ['Monitor ou bancada', 'Leitura e celular'] }) };
const out = { ...runset(cases), ...extra, ...more, ...plus, ...runset({ '06c': { labs: [0, 1, 2], filter: n => ['Haytek Smart', 'Hoyalux Balansis Pro', 'Varilux XR Design'].includes(n), form: { dificuldadeAdaptacao: 'alta', principalIncomodoAtual: 'adaptacao' } }, '07j': { ...bn, labs: [3], budget: 1500 }, '08d': { form: { prefereTransitions: 'sim' }, req: ['transitions'] }, '04e': { labs: [0], filter: (n, o) => pnx(n, o) && /No-Risk/.test(o.raw_label), form: { prefereBlueUv: 'nao' } }, '04f': { labs: [0], filter: (n, o) => pnx(n, o) && /No-Risk/.test(o.raw_label), req: ['blue_uv'] } }) };
for (let v of Object.values(out))
    for (let x of v.cards) {
        let o = catalog.offers.find(z => z.id === x.id), pair = catalog.compatibilities.find(z => z.offer_id === x.id && z.treatment_id === x.t);
        x.priceOK = !!o && Math.round(100 * (x.t ? pair?.special_price : o.base_price)) === x.priceCents;
    }
assert.equal(Object.keys(out).length, 51);
let refusalCases = 0;
for (const [key, v] of Object.entries(out)) {
    const refusal = v.ref?.includes('blue_uv') || v.spec?.some(p => p.item === 'Filtro azul' && p.state === 'Recusa');
    if (refusal) refusalCases++;
    assert.equal(v.cards.length === 0, key === '12i', key);
    assert.equal(new Set(v.cards.map(c => c.explanation.split('.')[0])).size, v.cards.length, key);
    assert.ok(v.cards.length <= 3, key);
    for (const c of v.cards) {
        assert.ok(c.priceOK, key);
        assert.ok(c.explanation, key);
        assert.doesNotMatch(c.explanation, /categoria superior|orçamento|rígido/i, key);
        if (refusal) {
            assert.notEqual(c.res?.blue, 'yes', key);
            assert.doesNotMatch([c.treatment, c.raw, c.explanation].join(' '), /sigma blue|bluecontrol|blue[ -]?uv|filtro de luz azul|prevencia/i, key);
        }
    }
}
assert.equal(refusalCases, 13);
const cards = k => out[k].cards;
assert.ok(cards('07d').some(c => c.treatment === 'Sigma Blue' && c.res.blue === 'yes'));
assert.match(out['12i'].notices.join(' '), /alcance confirmado/);
assert.equal(cards('04b').length, 1);
assert.match(cards('04b')[0].notes.join(' '), /Mesmo preço.*BlueControl/);
assert.equal(cards('04e')[0].res.blue, 'no');
assert.equal(cards('04f')[0].res.blue, 'yes');
assert.ok(cards('05c').some(c => c.index === 1.6));
assert.ok(cards('05c').some(c => c.index === 1.67));
assert.ok(cards('09b').some(c => c.product.includes('LifeStyle 4i')));
assert.ok(cards('11b').every(c => c.priceCents <= 150000));
assert.ok(cards('11b').some(c => c.lab === 'hoya'));
assert.deepEqual(cards('12').map(c => [c.id, c.t]), cards('12b').map(c => [c.id, c.t]));
assert.ok(cards('12d').every(c => c.notes.some(n => n.includes('Empate técnico'))));
for (const key of ['03', '10', '08']) {
    const expected = key === '10' && process.env.TOWER_AUDIT_EXPANDED !== '1' ? 2 : 3;
    assert.equal(cards(key).length, expected, key);
}
log(JSON.stringify(out));
