// 2026-11-08 问770 审核追加：再去「差额」格（按吨加权平均库龄算），展开区只剩货值、库龄两格；断言一律按两格改、凡「差额」断言不再出现，只严不松。
// 2026-11-08 问770（用户：保本价不要显示，不能说加权均价）：规格展开再去「保本价」格，四格改三格（货值、库龄、差额）；断言按三格改，凡「保本价」一律断言不再出现，判据只严不松；原 W.保本价青瓷第3格、S.保本价青瓷 改为断言无保本价格。
// 2026-11-05 问595②（用户：不要均价，还是先进先出）：去「账本均价」格，五格改四格（货值、库龄、保本价、差额），期望照改、判据不放宽；加 Q595 禁「均价」（展开区、recon 格、看板对账行、流水单价讲解）与反证 X18～X21。
// 2026-10-25 问108-16 规格结存点开五格（用户看过预览说开工）：
//   规格结存每行（fundSee 才有）右加向下小箭头，整行可点；点开出五格（货值万元3位、账本均价元/吨、库龄天、保本价元/吨、差额元/吨，标签两行名称/单位在上、数字在下、五列对齐），
//   暂估、未计价 X 吨小签只在展开后出现；可多行同时展开；超卖行五格全「—」；全未计价行除库龄外「待核」带「未计价 X 吨」签；保本价待核时保本价、差额「待核」。
//   数与资金卡展开区同源（服务端 reconBoard）；取不到 recon 的岗位（分公司领导、业务经理、老服务端）无箭头、点了不展开；资金卡展开区已迁走按规格行的块。
//   lite 降级：无模糊、半透明浅底加 1px 线。带内存替换反证（D3768_MUT 子进程）。
// 用法：node lab/d3768_q108_spec_tap.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3768_MUT ? JSON.parse(process.env.D3768_MUT) : null;
{
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    const fp = typeof f === 'string' ? f.replace(/\\/g, '/') : '';
    const hit = fp && MUT ? MUT.list.filter(m => fp.endsWith(m.file)) : [];
    if (!hit.length) return s;
    let t = String(s);
    for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file + ' ' + m.from.slice(0, 60)); process.exit(3); } t = t.split(m.from).join(m.to); }
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  if (MUT) {
    const M = require('module'), js = M._extensions['.js'];
    M._extensions['.js'] = function (mod, filename) {
      const fp = filename.replace(/\\/g, '/'), hit = MUT.list.filter(m => fp.endsWith(m.file));
      if (!hit.length) return js(mod, filename);
      let t = orig.call(fs, filename, 'utf8');
      for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file); process.exit(3); } t = t.split(m.from).join(m.to); }
      mod._compile(t, filename);
    };
  }
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load');
const { load, S, as } = L;
const { mkPage } = require('./mpload');
const ROOTP = path.join(__dirname, '..');
const UCW = require(path.join(ROOTP, 'cloudfunctions/api/ucweek.js'));
const R = {}; let bad = 0;
const ok = (id, c, m) => { if (R[id] === undefined) R[id] = true; R[id] = R[id] && !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
// 10-29 审核：暂估价目日期落到工作日——price.js「非工作日不单独出价」会跳过周末日期的价目（09-20 硬规则），
// 原写死 sh(-12) 碰上周六周日（如 10-29 跑时为 10-17 周六）暂估就取不到价，演练按日子时红时绿。判据不动。
const PD_EST = require(require('path').join(__dirname, '../cloudfunctions/api/holiday.js')).prevWorkday(sh(-12));
if (!(PD_EST <= sh(-10))) throw Error('暂估价目日期须不晚于入库日：' + PD_EST);
const E = '电商分公司';
const U = {
  a: { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  b: { _id: 'b', _openid: 'o-b', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  bE: { _id: 'bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  s: { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' }
};
const K = { G1: 'Φ12×9000', G3: 'Φ22×9000', G4: 'Φ18×9000', G5: 'Φ20×9000' };
const WANT = {
  G1: '15.000 吨 × 3,000 ＝ 4.500 万元',
  G3: '10.000 有价吨 × 3,000 ＝ 3.000 万元；未计价 10.000 吨，货值待核',
  G4: '未计价 30.000 吨，货值待核',
  G5: '超卖 5.000 吨'
};
let VAR = 'main';
function seed() {
  const T0 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  const base = { voided: false, party: '建龙供应商甲', truck: '晋M12345', createTime: T0, warehouse: '一号库' };
  const pr = c => c ? { settled: true, costPrice: c, costAmount: 0 } : {};
  const inn = (id, d, spec, w, c) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: d, totalWeight: w, totalPieces: 1,
    items: [Object.assign({ spec: spec, weight: w, pieces: 1 }, pr(c), c ? { costAmount: c * w } : {})] }, base);
  const out = (id, d, spec, w) => ({ _id: id, code: 'CK-' + id, mode: 'out', wxStatus: 'done', voided: false, date: d, party: '客户甲', customerName: '客户甲', truck: '晋A00001',
    salesOpenid: 'o-s', orgUnit: '公司领导', totalWeight: w, exported: true, payStatus: 'paid',
    items: [{ spec: spec, weight: w, pieces: 1, salePrice: 4000, saleAmount: w * 4000 }], wenxiBills: [], logs: [], createTime: T0 });
  // 全部进出放在上一个完整周以前：封存快照与实时同吨，便于手算
  S.orders = VAR === 'empty' ? [] : VAR === 'est' ? [Object.assign({ _id: 'e1', code: 'RK-e1', mode: 'in', date: sh(-10), totalWeight: 20, totalPieces: 1, items: [{ spec: K.G1, weight: 20, pieces: 1 }] }, base)] : [
    inn('g1i', sh(-30), K.G1, 20, 3000), out('g1o', sh(-25), K.G1, 5),
    inn('g3a', sh(-30), K.G3, 10, 3000), inn('g3b', sh(-29), K.G3, 10),
    inn('g4', sh(-30), K.G4, 30),
    inn('g5i', sh(-30), K.G5, 10, 3000), out('g5o', sh(-25), K.G5, 15)];
  S.prices = VAR === 'est' ? [{ date: PD_EST, spread: 0, createTime: PD_EST + 'T01:00:00Z', items: [{ diameter: 12, category: '螺纹钢', mill: 3025, net: 3400, label: 'Φ12' }] }] : [];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'uc_week_snap', 'weekly_reports'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const api = load('cloudfunctions/api/index.js');
const W = globalThis.wx;
W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }), fields: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }) }), in: function () { return this; } });
W.pageScrollTo = () => {};
W.getDeviceInfo = () => ({ platform: 'ios', benchmarkLevel: 50 });
const boot = {};
async function page(who, cfgPatch, noRecon) {
  seed();
  W._store = { user_role: U[who].role };
  let pending = 0;
  const call = async (a, d) => { pending++; try { if (noRecon && a === 'qBoot') { d = Object.assign({}, d); delete d.recon; } as(U[who]._openid); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); if (a === 'qBoot') { boot[who] = x.data; if (cfgPatch) return Object.assign({}, x.data, { config: Object.assign({}, x.data.config, cfgPatch) }); } return x.data; } finally { pending--; } };
  const pg = mkPage('pages/stock/index.js', { call: call, alert: () => {}, askNotice: async () => true, me: Object.assign({}, U[who]), fetchMe: async () => Object.assign({}, U[who]) });
  pg.onLoad && pg.onLoad({});
  pg.onShow && pg.onShow();
  const end = Date.now() + 8000; let idle = 0;
  while (idle < 3) { await new Promise(r => setImmediate(r)); idle = pending === 0 ? idle + 1 : 0; if (Date.now() > end) throw Error('页面云调用没排空'); }
  pg.onHide && pg.onHide();
  return pg;
}
const findKey = (o, key, seen) => { if (!o || typeof o !== 'object') return undefined; seen = seen || new Set(); if (seen.has(o)) return undefined; seen.add(o); if (Array.isArray(o[key])) return o[key]; for (const v of Object.values(o)) { const r = findKey(v, key, seen); if (r) return r; } return undefined; };

const WXML = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/stock/index.wxml'), 'utf8');
const RJSRC = fs.readFileSync(path.join(ROOTP, 'miniprogram/utils/recon.js'), 'utf8');
const WXSS = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/stock/index.wxss'), 'utf8');
const RC = require(path.join(ROOTP, 'miniprogram/utils/recon.js'));
const secOf = (pg, k) => ((pg.data.fund && pg.data.fund.rc && pg.data.fund.rc.secs) || []).find(x => x.spec === k);
const cell = (arr, lb) => (arr || []).find(x => x.lb === lb);
const J = 'miniprogram/pages/stock/index.js', X = 'miniprogram/pages/stock/index.wxml', Y = 'miniprogram/pages/stock/index.wxss', A = 'cloudfunctions/api/index.js', RJ = 'miniprogram/utils/recon.js', FV = 'miniprogram/pages/list/flowview.js';

const SK = (pg, k) => ({ rc: secOf(pg, k) });   // 问805：行上不再带 rc（就地展开已去），数格仍由 fund.rc.secs 算好，直接断言它
const tap = (pg, k) => pg.openSpecBatch({ currentTarget: { dataset: { spec: k } } });   // 问805：点规格行改弹批次半屏
const vs = r => (r && r.rc ? r.rc.cells.map(c => c.v) : null);
const cs = r => (r && r.rc ? r.rc.cells.map(c => c.c) : null);
const J2 = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const wxssRule = sel => { const i = WXSS.indexOf(sel + '{'); return i < 0 ? '' : WXSS.slice(i, WXSS.indexOf('}', i) + 1); };
async function main() {
  VAR = 'main';
  const pa = await page('a');
  const g1 = SK(pa, K.G1), g3 = SK(pa, K.G3), g4 = SK(pa, K.G4), g5 = SK(pa, K.G5);
  // 五格内容（运维）
  ok('T1.正常行', J2(vs(g1), ['4.500', '30']) && J2(cs(g1), ['', '']) && g1.rc.tags.length === 0, 'Φ12：货值万元3位、库龄天（问770 无保本价、无差额）：' + JSON.stringify(vs(g1)));
  ok('T1.部分未计价', J2(vs(g3), ['3.000', '30']) && J2(g3.rc.tags, ['未计价 10.000 吨']), 'Φ22 有价吨出数、小签「未计价 10.000 吨」：' + JSON.stringify(g3.rc));
  // 问1166 旧：J2(vs(g4), ['待核', '—'])（货值格印「待核」）；现货值、库龄都印「—」，缺项只靠小签「未计价 30.000 吨」说明，整行不得含「待核」
  ok('T1.全未计价', J2(vs(g4), ['—', '—']) && J2(cs(g4), ['chk', 'mut']) && J2(g4.rc.tags, ['未计价 30.000 吨']) && !/待核/.test(JSON.stringify(g4.rc)), 'Φ18 全未计价：货值「—」、库龄「—」、小签、不含待核：' + JSON.stringify(g4.rc));
  ok('T1.超卖', J2(vs(g5), ['—', '—']) && J2(cs(g5), ['mut', 'mut']) && g5.rc.tags.length === 0, 'Φ20 超卖两格全「—」：' + JSON.stringify(g5.rc));
  ok('T1.两格两列', [g1, g3, g4, g5].every(r => r.rc.cells.length === 2), '每行两格，与两列标签对齐');
  // 问805：就地展开已整块去掉，点行改弹半屏（半屏本身见 d6300）
  ok('T2.展开已去', typeof pa.toggleSpec === 'undefined' && !('specOpen' in pa.data) && (pa.data.specsShow || []).every(r => !r.rc), '页面没有 toggleSpec、specOpen，行上不带 rc'); 
  tap(pa, K.G1); ok('T2.点行弹半屏', pa.data.sbOpen === true, '点 Φ12 弹批次半屏'); pa.closeSpecBatch();
  // 权限：没有 recon 的岗位不画箭头、点了不展开
  for (const who of ['bE', 's']) {
    const pw = await page(who);
    const rows = pw.data.specsShow || [];
    const first = rows[0];
    if (first) tap(pw, first.spec);
    ok('P.' + who + '服务端不下发', boot[who] && boot[who].recon === undefined && boot[who].fundSee === undefined, who + ' 的 qBoot 不带 recon、fundSee');
    ok('P.' + who + '无箭头不展开', pw.data.fundSee !== true && rows.every(r => !r.rc) && !('specOpen' in pw.data), who + ' 行 ' + rows.length + '，皆无 rc；页面无 specOpen');
  }
  { const pn = await page('a', null, true); const rows = pn.data.specsShow || []; if (rows[0]) tap(pn, rows[0].spec); ok('P.老服务端无箭头', rows.every(r => !r.rc) && !('specOpen' in pn.data), '不下发 recon：行上无 rc，页面无 specOpen'); }
  { const pb = await page('b'); ok('P.公司领导资金卡对账数照出', (pb.data.specsShow || []).length > 0 && ((pb.data.fund && pb.data.fund.rc && pb.data.fund.rc.secs) || []).length > 0, '贸易分公司领导即公司领导，按 fundSeeOk 同运维：资金卡按规格对账数照出（行上不再带箭头）'); }
  // 暂估
  VAR = 'est';
  { const pe = await page('a'), r = SK(pe, K.G1); ok('E.暂估签', J2(r.rc.tags, ['暂估']) && J2(vs(r), ['6.050', '10']), '暂估行：小签「暂估」，数格 ' + JSON.stringify(vs(r))); }
  // 保本价待核、格式
  {
    const syn = { rows: [{ spec: K.G1, tons: 10, over: false, allunp: false, unp: 0, est: false, bzpend: true, avg: 3000, bz: 3010, diff: 10, age: 22, val: 30000 },
      { spec: K.G3, tons: 1234567.891, over: false, allunp: false, unp: 0, est: false, bzpend: false, avg: 1234567.5, bz: 1235802, diff: 1234.5, age: 3, val: 1234567890 }], tot: { val: 1264567890, fund: 100, unp: 0, estRows: 0 } };
    const r = RC.build(syn, { directAll: '0.000', direct: '0.000', priceCov: [] });
    const c0 = r.secs[0].cells, c1 = r.secs[1].cells;
    ok('B.保本价待核', c0.length === 2 && c0[0].v === '3.000' && c0[1].v === '22' && c0.every(x => x.c === ''), '保本价待核时也只有货值/库龄两格照出：' + JSON.stringify(c0));
    ok('B.格式位数', c1.length === 2 && c1[0].v === '123456.789' && c1[1].v === '3', '万元3位、元2位千分位、库龄整数天：' + JSON.stringify(c1.map(x => x.v)));
  }
  // WXML（问805）：规格行整行点击改弹半屏，就地展开块、箭头、五格、小签全去
  {
    const i0 = WXML.indexOf('class="sblk'), blk = WXML.slice(i0, WXML.indexOf('<emptydraw', i0));
    ok('W.整行弹半屏', /<view class="srow[^"]*"[^>]*bindtap="\{\{sbTap \? 'openSpecBatch' : 'noop'\}\}" data-spec="\{\{item\.spec\}\}">/.test(blk), 'srow 整行按 sbTap 绑 openSpecBatch');
    ok('W.展开块已去', !/toggleSpec|specOpen|schev|class="sxg"|class="stg"|item\.rc/.test(blk), '规格行里没有箭头、展开块、小签、item.rc');
    ok('W.无说明灰字无点号', !/·/.test(blk) && !/(请|点击|提示|说明)/.test(blk), '规格行无说明性文字、不用「·」串数');
    ok('W.资金卡展开区已迁走', !/class="gb"/.test(WXML) && !/class="cols"/.test(WXML) && /class="gc"/.test(WXML) && /class="pjc"/.test(WXML), '按规格行的块已迁走；缺价明细 gc、价目入口 pj 仍在');
  }
  // 问595②：不要均价（用户原话「不要用平均价，还是先进先出」）——展开区、recon 格、看板对账行、流水单价讲解都不许出「均价」；代码注释不算
  {
    const cw = fs.readFileSync(path.join(ROOTP, 'miniprogram/components/specbatch/index.wxml'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    ok('Q595.展开区无均价', cw.length > 0 && !/均价/.test(cw) && !/均价/.test(WXML.replace(/<!--[\s\S]*?-->/g, '')), '批次半屏与看板 wxml 无「均价」');
    const allV = [g1, g3, g4, g5].map(vs);
    ok('Q595.格里无均价数', allV.every(v => v && v.length === 2) && !allV.some(v => v.indexOf('3,000.00') >= 0), '四格里不再有账本均价 3,000.00：' + JSON.stringify(allV));
    const noCm = t => t.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(l => l.replace(/(^|[\s;,(){}])\/\/.*$/, '$1')).join('\n');
    const hits = [J, RJ, X, FV].filter(f => /均价/.test(noCm(fs.readFileSync(path.join(ROOTP, f), 'utf8'))));
    const cmOk = /\/\/[^\n]*均价/.test(fs.readFileSync(path.join(ROOTP, J), 'utf8'));
    ok('Q595.代码无均价字样', !hits.length && cmOk, '看板 js／wxml、recon、流水讲解去注释后无「均价」（正对照：stock/index.js 注释里仍有「均价」不算）：' + (hits.join('、') || '无'));
  }
  // WXSS（问805）：热区保留，展开染色玻璃、箭头、五格规则随展开块一并删
  {
    const rw = wxssRule('.sblk .srow');
    const mh = /min-height:(\d+)rpx/.exec(rw);
    ok('S.热区', mh && +mh[1] >= 88, '整行热区 ' + (mh && mh[1]) + 'rpx ≥ 88rpx');
    ok('S.展开样式已删', !/\.sblk\.sx\.op|\.sxg|\.schev|\.schi|\.stg/.test(WXSS), 'wxss 里没有展开染色、五格、箭头、小签规则');
  }
  console.log('RESULT ' + JSON.stringify(R));
  if (MUT) process.exit(0);
  const CASES = [
    { id: 'X1 差额格回来', list: [{ file: RJ, from: 'cells: [cl(wan(r.val)), cl(ageN)]', to: 'cells: [cl(wan(r.val)), cl(ageN), cl("0.00")]' }], want: ['B.保本价待核', 'T1.正常行'] },
    { id: 'X2 超卖不画破折号', list: [{ file: RJ, from: "cells: [cl(DASH, 'mut'), cl(DASH, 'mut')], tags: [] };", to: "cells: [cl('0.000'), cl(DASH, 'mut')], tags: [] };" }], want: ['T1.超卖'] },
    { id: 'X3 全未计价库龄写待核', list: [{ file: RJ, from: "cl(DASH, 'chk'), cl(DASH, 'mut')]", to: "cl(DASH, 'chk'), cl('待核', 'chk')]" }], want: ['T1.全未计价'] },   // 问1166 旧锚点：cl('待核', 'chk'), cl(DASH, 'mut')]（产品已不再写待核，锚点随之移到 DASH 版，变异仍把库龄写成待核，必须判红）
    { id: 'X4 暂估签丢失', list: [{ file: RJ, from: "(r.est ? ['暂估'] : [])", to: '[]' }], want: ['E.暂估签'] },
    { id: 'X5 万元不保留3位', list: [{ file: RJ, from: "/ 10000).toFixed(3)", to: "/ 10000).toFixed(2)" }], want: ['B.格式位数'] },
    { id: 'X6 行又绑回就地展开', list: [{ file: X, from: "bindtap=\"{{sbTap ? 'openSpecBatch' : 'noop'}}\"", to: 'bindtap="toggleSpec"' }], want: ['W.整行弹半屏', 'W.展开块已去'] },
    { id: 'X7 页面又有 toggleSpec', list: [{ file: J, from: '  openSpecBatch(e) {', to: '  toggleSpec() {},\n  openSpecBatch(e) {' }], want: ['T2.展开已去'] },
    { id: 'X9 展开样式回来', list: [{ file: Y, from: '.sblk .srow{', to: '.sxg{color:red;}\n.sblk .srow{' }], want: ['S.展开样式已删'] },
    { id: 'X18 半屏出现均价', list: [{ file: 'miniprogram/components/specbatch/index.wxml', from: '<text class="sbc sb-d sb-tk">合计</text>', to: '<text class="sbc sb-d sb-tk">均价</text>' }], want: ['Q595.展开区无均价'] },
    { id: 'X8 分公司领导也下发对账', list: [{ file: A, from: 'if (e && e.recon && fundSeeOk(me))', to: 'if (e && e.recon)' }], want: ['P.bE服务端不下发'] },
    { id: 'X11 热区缩到80', list: [{ file: Y, from: '.sblk .srow{margin-bottom:0;min-height:88rpx;}', to: '.sblk .srow{margin-bottom:0;min-height:80rpx;}' }], want: ['S.热区'] },
    { id: 'X19 recon 格回均价', list: [{ file: RJ, from: 'cells: [cl(wan(r.val)), cl(ageN)', to: 'cells: [cl(wan(r.val)), cl(yuan(r.avg)), cl(ageN)' }], want: ['Q595.格里无均价数', 'T1.正常行', 'T1.两格两列'] },
    { id: 'X20 看板对账行回「均价」', list: [{ file: J, from: "const money = (hasM ? ' 货值 ' + row.amt + ' 万元' : '')", to: "const money = (hasM ? ' 均价 ' + row.avg + '、货值 ' + row.amt + ' 万元' : '')" }], want: ['Q595.代码无均价字样'] },
    { id: 'X21 流水单价讲解回加权均价注', list: [{ file: FV, from: " + ' 元/吨';\n", to: " + ' 元/吨' + (rows.length > 1 ? '（多规格为加权均价，各规格单价见下方分规格行）' : '');\n" }], want: ['Q595.代码无均价字样'] },
  ];
  for (const c of CASES) {
    const env = Object.assign({}, process.env, { D3768_MUT: JSON.stringify({ list: c.list }) });
    const o = cp.spawnSync(process.execPath, [__filename], { env, encoding: 'utf8', maxBuffer: 64 << 20 });
    const m = /RESULT (\{.*\})/.exec(o.stdout || ''), got = m ? JSON.parse(m[1]) : null, red = got ? Object.keys(got).filter(k => !got[k]) : [];
    ok(c.id, got && c.want.every(k => red.indexOf(k) >= 0), '反证应红 ' + c.want.join('、') + '，实红 ' + (red.join('、') || (got ? '无' : '子进程没跑完：' + String(o.stdout || o.stderr).slice(-300))));
  }
  console.log(bad ? '❌ d3768 ' + bad + ' 项不过' : '✅ d3768 全过（四格四态＋点开多行＋权限＋暂估＋格式＋WXML/WXSS 钉子＋反证 ' + CASES.length + ' 条）');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); console.log('RESULT ' + JSON.stringify(R)); process.exit(1); });
