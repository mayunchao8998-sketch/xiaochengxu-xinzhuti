// 2026-11-08 问770：规格行不再带账本均价、保本价（加权均价口径不可显示），断言改为这两项必须不存在，差额／货值／吨照旧；X1／X3 反证改成「又把保本价带回来」。
// d3660 · 2026-10-24 问093-6：看板资金卡「用价对账」展开区（F1～F9 定稿预览，docs/设计/问093-用价对账-20261024/）
//   口径：账本均价＝FIFO 剩余层加权均价；保本价＝均价＋0.45 元/吨/天×加权库龄（到分）；差额＝保本价−均价；吨/万元 3 位，元 2 位千分位
//   手算（运维看，真 api＋真页面 fund.rc）：
//     F1 Φ12 进 20@3000（30 天前）出 5：15.000 吨｜3,000.00｜3,013.50（=3000+0.45×30）｜13.50｜4.500 万元｜库龄 30 天
//     F4 Φ22 10@3000＋10 无价：20.000 吨，「未计价 10.000 吨」，均价按有价层，货值 3.000
//     F5 Φ18 全无价 30：四格「待核」
//     F3 Φ20 进 10 出 15：在库「-5.000」红字，其余「—」，库龄「—」
//     块 A：在库货值 7.500、资金成本 0.034（=(15+10)×13.5/10000）、保本货值 7.534、未计价 40.000
//     F8 空态：块 A 四格「—」只留直发两格；F7 缺价：Φ18、Φ22 两行；暂估：未结算入库按指导价 3025，暂估角标＋「暂估 1 行」
//   权限：非 fundSeeOk 不下发 recon；不带 recon:1 不下发；与 ai/core.stockBySpec 同吨同货值交叉比对
//   反证（子进程内存替换）：每条改坏必红
// 用法：node lab/d3660_q093_price_recon.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3660_MUT ? JSON.parse(process.env.D3660_MUT) : null;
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
const J = 'miniprogram/pages/stock/index.js', X = 'miniprogram/pages/stock/index.wxml', Y = 'miniprogram/pages/stock/index.wxss', A = 'cloudfunctions/api/index.js', RJ = 'miniprogram/utils/recon.js';
async function main() {
  // F1/F3/F4/F5/F7 同一份数：运维看
  VAR = 'main';
  const pa = await page('a');
  const rc = pa.data.fund && pa.data.fund.rc;
  ok('S.有数', rc && !rc.empty && rc.secs.length === 4, '运维 fund.rc 4 个规格行');
  const g1 = secOf(pa, K.G1) || {};
  ok('F1.数格', g1.tons === '15.000' && g1.avg === undefined && g1.val === '4.500' && g1.age === '库龄 30 天' && !g1.unp && !g1.estBd && !g1.bzBd, 'F1 ' + JSON.stringify(g1));
  ok('F1.保本价', g1.bz === undefined && g1.avg === undefined && g1.diff === undefined, '问770：规格行没有保本价、均价、差额：' + g1.bz + '／' + g1.avg + '／' + g1.diff);
  ok('F1.块A', (rc.a[0].lb === '在库货值' && rc.a[0].v === '7.500' && rc.a[1].lb === '资金成本' && rc.a[1].v === '0.034' && rc.a[2].lb === '保本货值' && rc.a[2].v === '7.534' && rc.a[3].lb === '未计价（吨）' && rc.a[3].v === '40.000' && rc.a[3].un === ''), '块A 四格 ' + rc.a.map(x => x.lb + x.v + x.un).join('｜'));
  ok('F1.块A单位', rc.a.every(x => x.un === '' && !/万元/.test(x.lb)) && rc.b.every(x => x.un === '' && !/万元/.test(x.lb)), '问146：块A、块B 不重复写万元，例外格单位写进标签');
  ok('F1.块B', rc.b.length === 2 && rc.b[0].lb === '直发' && rc.b[1].lb === '其中未回款' && rc.b[0].v === '0.000' && !cell(rc.b, '暂估（行）'), '块B 直发两格、暂估为 0 不出：' + rc.b.map(x => x.lb + x.v).join('｜'));
  const g4 = secOf(pa, K.G3) || {};
  ok('F4.部分未计价', g4.tons === '20.000' && g4.unp === '未计价 10.000 吨' && g4.avg === undefined && g4.val === '3.000', 'F4 ' + JSON.stringify(g4));
  const g5 = secOf(pa, K.G4) || {};
  ok('F5.全未计价', g5.k === 'chk' && g5.tons === '30.000' && g5.avg === undefined && g5.bz === undefined && g5.diff === undefined && g5.val === '—' && !/待核/.test(JSON.stringify(g5)), 'F5 ' + JSON.stringify(g5));
  // 问1166 旧：g5.val === '待核'（全未计价行数值格印「待核」）；现印「—」，缺项只靠「未计价 N 吨」标签说明，整行不得含「待核」
  const g3 = secOf(pa, K.G5) || {};
  ok('F3.超卖', g3.k0 === 'red' && g3.tons === '-5.000' && g3.avg === undefined && g3.bz === undefined && g3.diff === undefined && g3.val === '—' && g3.age === '库龄 —', 'F3 ' + JSON.stringify(g3));
  const gaps = rc.gaps.map(x => x.sshort).join('、');
  ok('F7.缺价', rc.gaps.length === 2 && gaps === 'Φ18×9米、Φ22×9米' && /缺价 \{\{fund\.noPrice\}\} 行/.test(WXML) && /去补价 ›/.test(WXML) && pa.data.fund.noPrice === 2, '缺价 ' + pa.data.fund.noPrice + ' 行：' + gaps);
  ok('F9.折叠', /用价对账 ▲/.test(WXML) && /用价对账 ▼/.test(WXML) && /wx:if="\{\{fund\.rc\}\}" bindtap="toggleCov"/.test(WXML) && !/wx:if="\{\{!bossOnly\}\}" bindtap="toggleCov"/.test(WXML) && /showCov && fund\.rc/.test(WXML), '折叠态只留「用价对账 ▼」按钮');
  ok('F1.价目', rc.pjN === '0' && rc.pjLast === '—' && /价目 ›/.test(WXML), '价目入口＋期数 ' + rc.pjN + '＋最近一期 ' + rc.pjLast);
  // 排序、顺序：按规格表
  ok('S.顺序', rc.secs.map(x => x.name).join(',') === 'Φ12×9米,Φ18×9米,Φ20×9米,Φ22×9米', '规格行按规格表顺序：' + rc.secs.map(x => x.name).join(','));
  // 与 ai/core.stockBySpec 同一份原语交叉比对
  {
    const core = require(path.join(ROOTP, 'cloudfunctions/ai/core.js')), PRC = require(path.join(ROOTP, 'cloudfunctions/ai/price.js'));
    const st = core.stockBySpec(S.orders.map(o => JSON.parse(JSON.stringify(o))), PRC.expandPrices ? PRC.expandPrices(S.prices) : S.prices, today);
    const rows = boot.a.recon.rows.filter(r => !r.over && !r.allunp);
    const same = rows.length === 2 && rows.every(r => { const s = st[r.spec]; return s && Math.abs(s.bal - r.tons) < 0.0005 && Math.abs(s.cost - r.val) < 0.01; });
    ok('X.同原语', same, '与 ai/core.stockBySpec 吨、货值同数（问770 不再比均价、保本价）：' + rows.map(r => r.spec + ' ' + r.tons + '/' + r.val).join('；'));
    const ov = st[K.G5];
    ok('X.超卖同', ov && ov.over === 5 && boot.a.recon.rows.find(r => r.spec === K.G5).tons === -5, 'ai/core 超卖 ' + (ov && ov.over) + ' 吨＝recon 超卖行 -5');
  }
  // 权限：公司领导（fundSeeOk）有，分公司领导、业务无；不带 recon:1 无
  {
    await page('b'); ok('P.公司领导', !!(boot.b && boot.b.recon), '公司领导 qBoot 带 recon');
    ok('P.fundSee公司领导', boot.b.fundSee === true, '问108-41：公司领导 qBoot 带 fundSee');
    { const pb = await page('b'); ok('P.前端公司领导有对账区', !!(pb.data.fund && pb.data.fund.rc), '问108-41：公司领导页 fund.rc 有（开关由服务端 fundSee 定）'); }
    { const pe = await page('bE'); ok('P.分公司领导无', boot.bE && boot.bE.recon === undefined, '分公司领导 qBoot 不带 recon'); ok('P.fundSee分公司无', boot.bE.fundSee === undefined && !(pe.data.fund && pe.data.fund.rc), '问108-41：分公司领导不带 fundSee、页上不画对账区'); }
    await page('s'); ok('P.业务无', boot.s && boot.s.recon === undefined, '业务 qBoot 不带 recon');
    const pn = await page('a', null, true);
    ok('P.不要不给', boot.a.recon === undefined, '不带 recon:1 不下发');
    ok('P.老服务端按空态', pn.data.fund && pn.data.fund.rc && pn.data.fund.rc.empty === true && pn.data.fund.rc.a.every(x => x.v === '—'), '前端收不到 recon 按空态画');
  }
  // 暂估
  VAR = 'est';
  {
    const pe = await page('a'), rce = pe.data.fund.rc, s = secOf(pe, K.G1) || {};
    ok('E.暂估角标', s.estBd === '暂估' && s.avg === undefined && s.bz === undefined && s.diff === undefined && s.age === '库龄 10 天', 'E ' + JSON.stringify(s));
    const e = cell(rce.b, '暂估（行）');
    ok('E.暂估格', e && e.v === '1' && e.un === '', '块B 出「暂估 1 行」');
  }
  // 空态
  VAR = 'empty';
  {
    const p0 = await page('a'), r0 = p0.data.fund.rc;
    ok('F8.空态', r0.empty && r0.a.length === 4 && r0.a.every(x => x.v === '—' && x.mut) && r0.b.length === 2 && r0.secs.length === 0 && /wx:for="\{\{fund\.rc\.a\}\}"/.test(WXML) && /wx:for="\{\{fund\.rc\.b\}\}"/.test(WXML) && !/wx:if="\{\{!fund\.rc\.empty\}\}"/.test(WXML) && !/item\.rc/.test(WXML), '块A 四格「—」，块B 直发两格，无规格行');
  }
  // 待核角标（F6）与 lite（F2）与排版：直接核 recon.build 与 wxml/wxss
  {
    const syn = { rows: [{ spec: K.G1, tons: 10, over: false, allunp: false, unp: 0, est: false, bzpend: true, avg: 3000, bz: 3010, diff: 10, age: 22, val: 30000 }], tot: { val: 30000, fund: 100, unp: 0, estRows: 0 } };
    const r6 = RC.build(syn, { directAll: '1.000', direct: '0.500', priceCov: [{ date: '2026-10-01' }, { date: '2026-10-08' }] });
    // 问1166 旧：r6.secs[0].bzBd === '待核' && r6.a[2].bd === '待核'（保本价待核角标）；现不再出待核角标，bzBd、bd 为空且整份 build 结果不得含「待核」
    ok('F6.待核角标', r6.secs[0].bzBd === '' && r6.a[2].bd === '' && !/待核/.test(JSON.stringify(r6)) && r6.pjN === '2' && r6.pjLast === '2026-10-08' && r6.b[0].v === '1.000' && r6.b[1].v === '0.500', '保本价待核角标＋保本货值待核＋价目期数/最近一期：' + JSON.stringify(r6.secs[0].bzBd) + r6.a[2].bd);
    ok('F6.WXML', /bindtap="\{\{sbTap \? 'openSpecBatch' : 'noop'\}\}"/.test(WXML) && !/item\.rc/.test(WXML) && /bzBd/.test(RJSRC) && /estBd/.test(RJSRC), '问805 迁移：规格行整行弹半屏、wxml 不再渲染 item.rc 数格，recon.build 仍产出 bzBd、estBd');
    ok('R.元两位千分位', RC.yuan(1234567.5) === '1,234,567.50' && RC.yuan(13.5) === '13.50' && RC.wan(45000) === '4.500' && RC.ton(15) === '15.000', '元 2 位千分位、万元与吨 3 位');
    const liteRule = /\.rc\.lite[^{]*\{[^}]*\}/.exec(WXSS);
    ok('F2.lite', /b4\.lite \? 'lite' : ''/.test(WXML) && /\.rc\.lite\b/.test(WXSS) && /backdrop-filter:\s*none/.test(WXSS.slice(WXSS.indexOf('.rc.lite'))) , 'lite 降级类接入且降级帧无 backdrop-filter');
    ok('F2.非lite有模糊', /\.rc\s[^{]*\{[^}]*backdrop-filter:\s*blur|\.rc\s*\.ga[^{]*\{[^}]*backdrop-filter:\s*blur/.test(WXSS), '正常帧有 backdrop-filter 模糊');
    const hz = /\.rctg\{[^}]*height:\s*(\d+)rpx/.exec(WXSS), pj = /\.rc \.pj\{[^}]*min-height:\s*(\d+)rpx/.exec(WXSS);
    ok('R.热区', hz && +hz[1] >= 88 && pj && +pj[1] >= 88, '折叠按钮高 ' + (hz && hz[1]) + 'rpx、价目入口高 ' + (pj && pj[1]) + 'rpx，热区皆 ≥88rpx（块内细间距按定稿预览取值，不在此断言）');
    ok('R.无说明灰字', !/用价对账[^<]{0,30}说明|提示/.test(WXML.slice(WXML.indexOf('class="rc'), WXML.indexOf('class="rc') + 3000)), '展开区无说明性文字');
  }
  console.log('RESULT ' + JSON.stringify(R));
  if (MUT) process.exit(0);
  const CASES = [
    { id: 'X1 规格行又带出保本价', list: [{ file: RJ, from: "tons: ton(r.tons), val: wan(r.val)", to: "tons: ton(r.tons), bz: yuan(r.val), val: wan(r.val)" }], want: ['F1.保本价'] },
    { id: 'X1b 规格行又带出差额', list: [{ file: RJ, from: "tons: ton(r.tons), val: wan(r.val)", to: "tons: ton(r.tons), diff: '0.00', val: wan(r.val)" }], want: ['F1.保本价'] },
    { id: 'X2 超卖当正数', list: [{ file: RJ, from: "k0: 'red'", to: "k0: ''" }], want: ['F3.超卖'] },
    { id: 'X3 全未计价行又带保本价', list: [{ file: RJ, from: "k: 'chk', tons: ton(r.tons), val: DASH", to: "k: 'chk', tons: ton(r.tons), bz: DASH, val: DASH" }], want: ['F5.全未计价'] },
    { id: 'X4 不带 recon 参数也下发', list: [{ file: A, from: 'if (e && e.recon && (fundSeeOk(me) || (me.role === \'boss\' && !!consignUnitOf(me))))', to: 'if (fundSeeOk(me))' }], want: ['P.不要不给'] },
    { id: 'X5 分公司领导也下发', list: [{ file: A, from: 'if (e && e.recon && (fundSeeOk(me) || (me.role === \'boss\' && !!consignUnitOf(me))))', to: 'if (e && e.recon)' }], want: ['P.分公司领导无', 'P.业务无'] },
    { id: 'X6 暂估角标丢失', list: [{ file: RJ, from: "estBd: r.est ? '暂估' : ''", to: "estBd: ''" }], want: ['E.暂估角标'] },
    { id: 'X7 元不加千分位', list: [{ file: RJ, from: "(v < 0 ? '-' : '') + th(a[0])", to: "(v < 0 ? '-' : '') + a[0]" }], want: ['R.元两位千分位'] },
    { id: 'X8 lite 仍带模糊', list: [{ file: Y, from: '.rc.lite', to: '.rc.litex' }], want: ['F2.lite'] },
    { id: 'X9 空态不画破折号', list: [{ file: RJ, from: "cellA('在库货值', '', DASH, true)", to: "cellA('在库货值', '', '0.000', true)" }], want: ['F8.空态', 'P.老服务端按空态'] },
    { id: 'X11 fundSee 谁都下发', list: [{ file: A, from: 'fundBookSee(me) ? { fundSee: true } : {}', to: '{ fundSee: true }' }], want: ['P.fundSee分公司无'] },
    { id: 'X11 恢复万元单位', list: [{ file: RJ, from: "cellA('资金成本', '', wan(t.fund))", to: "cellA('资金成本', '万元', wan(t.fund))" }], want: ['F1.块A单位'] },
    { id: 'X10 未计价吨清零', list: [{ file: A, from: 'unp: un > 0.0005 ? un : 0', to: 'unp: 0' }], want: ['F4.部分未计价'] }
  ];
  for (const c of CASES) {
    const env = Object.assign({}, process.env, { D3660_MUT: JSON.stringify({ list: c.list }) });
    const o = cp.spawnSync(process.execPath, [__filename], { env, encoding: 'utf8', maxBuffer: 64 << 20 });
    const m = /RESULT (\{.*\})/.exec(o.stdout || ''), got = m ? JSON.parse(m[1]) : null, red = got ? Object.keys(got).filter(k => !got[k]) : [];
    ok(c.id, got && c.want.every(k => red.indexOf(k) >= 0), '反证应红 ' + c.want.join('、') + '，实红 ' + (red.join('、') || (got ? '无' : '子进程没跑完：' + String(o.stdout || o.stderr).slice(-300))));
  }
  console.log(bad ? '❌ d3660 ' + bad + ' 项不过' : '✅ d3660 全过（九帧状态＋权限＋暂估＋空态＋反证 ' + CASES.length + ' 条）');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); console.log('RESULT ' + JSON.stringify(R)); process.exit(1); });
