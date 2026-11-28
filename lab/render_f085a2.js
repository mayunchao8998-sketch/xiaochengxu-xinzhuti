// 问085 甲路对照图用渲染（第二批）：node lab/render_f085a2.js <输出目录>
const fs = require('fs'), path = require('path');
process.env.UNITSTOCK_LEGACY_NEW = '1';
const OUT = process.argv[2]; fs.mkdirSync(OUT, { recursive: true });
const log0 = console.log; console.log = () => {};
const { pageHtml } = require('./e5b_expand'); const { mkPage } = require('./mpload');
console.log = log0;
const me = { _openid: 'o-b', name: '李主管', role: 'boss', status: 'active', orgUnit: '公司领导' };
const mk = (r, extra, m) => mkPage(r + '.js', Object.assign({ me: m || me, call: async () => ({}), modal() {}, alert() {} }, extra || {}));
const wait = ms => new Promise(r => setTimeout(r, ms));
const STRICT = { s08: 1, approve: 1, p128: 1, plan: 1 };
const W = (n, route, data) => fs.writeFileSync(path.join(OUT, n + '.html'), pageHtml(route, data, !STRICT[n]));
const run = async (n, route, data, m, extra) => { try { const p = mk(route, extra, m); await wait(60); Object.assign(p.data, data); W(n, 'pages/' + route.replace(/^pages\//, ''), p.data); } catch (e) { console.error(n, e.message); } };
(async () => {
  await run('e1', 'pages/lookup/index', { error: '服务暂不可用，请稍后再试或联系管理员', aiTip: '' });
  const row = (spec, raw, wt, pcs, pr) => ({ raw, matched: true, spec, specIndex: 1, pieces: String(pcs), salePrice: String(pr), weight: String(wt), heat: '2610-A1', uid: raw });
  const fit = r => Object.assign(r, { wp: 120 + String(r.pieces).length * 20, wsp: 160, ww: 140 });
  await run('e2', 'pages/outimport/index', { step: 'preview', mode: 'out', channel: 'internal', payMode: 'prepay', head: { party: '山西某某建设有限公司', date: '2026-10-03', ticket: 'SFC-1003' }, projectName: '汾河路 3 号楼', address: '晋中市榆次区某某路 18 号', salesManager: '李某某', salesNames: ['李某某'], salesIdx: 0,
    rows: [fit(row('HRB400E Φ25 9m', 'HRB400E Φ25 9m', '3.150', 40, 3150)), Object.assign(fit(row('', 'HRB400E Φ25 12m', '0.980', 60, 3150)), { matched: false })], stat: { total: 2, unmatched: 1, pieces: 100, weight: '0.980', noWeight: 0 }, trucks: [], trucksText: '' });
  await run('e5', 'pages/aistats/index', { allowed: true, loading: false, admin: false, win: '14', kpi: [
    { k: '调用次数', v: '1284', subs: [{ l: '成功', v: '1251' }] }, { k: '识别准确率', v: '94.2%', subs: [{ l: '规则', v: '81.0%' }, { l: '字段', v: '126 个' }] },
    { k: '风险提示次数', v: '7', subs: [{ l: '车牌不符', v: '3' }, { l: '审批', v: '2' }] }, { k: '预判命中率', v: '66.7%', subs: [{ l: '已到期', v: '6' }, { l: '共', v: '9' }] }],
    rows: [{ k: 'AI 助手', n: 612, ok: '98%' }, { k: '车牌核对', n: 340, ok: '100%' }, { k: '智能导表', n: 198, ok: '94%' }] });
  await run('s08', 'pages/salesplan/index', { loading: false, pool: [
    { _id: 'a', code: 'P1', customerName: '晋城某某商贸', t: '10-02 09:14', w: '9.800', rows: [{ spec: 'HRB400E Φ25' }], payModeText: '先款后货', canClaim: true, needQuote: false },
    { _id: 'b', code: 'P2', customerName: '太原某某钢贸', t: '10-02 09:14', w: '15.600', rows: [{ spec: 'Φ18 + Φ20' }], payModeText: '赊销', credit: true, canClaim: true, needQuote: true }], mine: [], mineLive: 0, todayOk: false }, { _openid: 'o-s', name: '业务', role: 'sales', status: 'active' });
  await run('d20', 'pages/unitstock/detail', { state: 'ok', d: { typeText: '入库申请', code: 'US-1003-07', tons: '12.400', truck: '晋A·12345', unit: '山西建龙实业', pieces: 5, stTone: 'ok', stLabel: '等待审批', specs: [{ spec: 'HRB400E Φ25' }], date: '2026-10-03', byName: '张某某', out: false, fixOk: true, nodes: [{ name: '申请', done: true }, { name: '审批', cur: true }] }, ops: [], prog: [] });
  await run('add', 'pages/add/index', { bootLoading: false, items: [{ spec: 'HRB400E Φ25', pieces: '40', weight: '3.150', k: 1 }], totalWeight: '3.150', operator: '李某某', mode: 'in', showForm: true, isSalesView: false, canIn: true });
  await run('plan', 'pages/plan/index', { mode: 'single', carCount: 1, cars: [], carTally: [], floorCards: [], stockErr: '', deliver: '1', region: '太原', freightLabels: ['太原'], fri: 0, loading: false, isStaff: false });
  await run('approve', 'pages/approve/index', { loading: false, boss: true, plans: [{ _id: 'x', schemeCode: 'P20261004-018', customerName: '山西某某建设', w: '9.800', t: '10-04 16:20' }, { _id: 'y', schemeCode: 'P20261004-019', customerName: '晋城某某商贸', w: '6.200', t: '10-04 11:05' }], total: 2, rgItems: [], reqs: [], users: [], history: [], planHistory: [], userHistory: [], actives: [], sug: null });
  await run('p128', 'pages/plan/index', { mode: 'single', carCount: 1, cars: [], carTally: [], floorCards: [], stockErr: '', editMode: 'confirm', editPlanId: 'x', editCode: 'P20261004-018', isStaff: true, isAdmin: true, loading: false, customerName: '吕梁建工集团', salesPeople: [{ _id: 'u1', name: '张建国' }, { _id: 'u2', name: '李晓东' }, { _id: 'u3', name: '王海涛' }], salesUid: 'u3', mruMgr: [{ _id: 'u1', name: '张建国' }, { _id: 'u2', name: '李晓东' }, { _id: 'u3', name: '王海涛' }] }, { _openid: 'o-a', name: '运维', role: 'admin', status: 'active' });
  console.log('ok'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
