// -*- coding: utf-8 -*-
// d3705 · 2026-10-25 问108-13／14／15（Fable 裁定，docs/设计/问108-领导板块经营视角审视-20261025 §2.3）：看板首屏三处条件／副标
//   问108-13：KPI 利润卡副标由「毛利率 X · 销售额 Y 万元」点号串改数格（标签上、数字下，单位进标签），三格不增不减
//   问108-14：预付额度卡 fbcard 条件整句改为 fbReady && fundSee，按服务端 qBoot.fundSee（＝fundSeeOk：运维、不带单位范围的领导）；前端不另造口径
//   问108-15：进货价格格撤 !bossOnly；服务端指导价史对 boss 一直放行，库管服务端不给（prices:[]），业务经理在本格仍不看（10-15 用户令，wxml 注释）
//   前端额度卡条件只认 fundSee：原条件里 !isPur 对运维也是假（role.isPurchase 把 admin 算物采），运维被挡；服务端不给的岗位本来拿不到批次
//   分岗位：运维、公司领导、分公司领导（电商）、贸易分公司领导（认公司领导）、业务经理、库管、物采，真 api＋真页面 data＋真 wxml 的 wx:if 表达式求值
//   反证（子进程内存替换）：撤掉任一修复必红
// 用法：node lab/d3705_q108_fund_see.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3705_MUT ? JSON.parse(process.env.D3705_MUT) : null;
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
const E = '电商分公司';
// 六个岗位 + 贸易分公司领导（认公司领导口径，服务端 unitScope 为空）
const U = {
  a: { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  b: { _id: 'b', _openid: 'o-b', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  bE: { _id: 'bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  bT: { _id: 'bT', _openid: 'o-bT', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  s: { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  k: { _id: 'k', _openid: 'o-k', name: '库管甲', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  p: { _id: 'p', _openid: 'o-p', name: '物采甲', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '公司领导' }
};
const NAME = { a: '运维', b: '公司领导', bE: '分公司领导（电商）', bT: '贸易分公司领导', s: '业务经理（贸易分公司，库存入口已开）', k: '库管', p: '物采' };
// 服务端 fundSeeOk 的口径（api/index.js:17288）：运维、不带单位范围的领导。这里只用来核「服务端自己下发的 fundSee」，前端条件另以 boot.fundSee 为准
const SEE = { a: true, b: true, bE: false, bT: true, s: false, k: false, p: false };
const K0 = 'Φ12×9000';
function seed() {
  const T0 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  const base = { voided: false, party: '建龙供应商甲', truck: '晋M12345', createTime: T0, warehouse: '一号库' };
  S.orders = [Object.assign({ _id: 'i1', code: 'RK-i1', mode: 'in', date: sh(-30), totalWeight: 20, totalPieces: 1,
    items: [{ spec: K0, weight: 20, pieces: 1, settled: true, costPrice: 3000, costAmount: 60000 }] }, base)];
  // 指导价史：同一规格两个日期，页上进货价趋势才有两个点（priceReady）
  S.prices = [{ date: sh(-3), diameter: 12, category: '螺纹钢', price: 3400, createTime: sh(-3) + 'T01:00:00Z' },
              { date: sh(-2), diameter: 12, category: '螺纹钢', price: 3420, createTime: sh(-2) + 'T01:00:00Z' }];
  // 预付额度：一批，公司领导与运维才拿得到
  S.millstock = [{ _id: 'CONFIG', fundBatches: [{ id: 'b1', date: sh(-20), amount: 5000000, note: '', byName: '运维' }] }];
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
const WXSS = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/stock/index.wxss'), 'utf8');
const J = 'miniprogram/pages/stock/index.js', X = 'miniprogram/pages/stock/index.wxml', A = 'cloudfunctions/api/index.js';
// 从真 wxml 里取某个元素的 wx:if 表达式，拿页面真 data 求值（wxml 表达式在这几处都是合法 JS）
const condOf = anchor => { const i = WXML.indexOf(anchor); if (i < 0) return null; const s = WXML.lastIndexOf('<view', i); const m = /wx:if="\{\{([^}]*)\}\}"/.exec(WXML.slice(s, WXML.indexOf('>', i) + 1)); return m ? m[1] : null; };
const evalIf = (expr, d) => { try { return !!new Function('d', 'with(d){return (' + expr + ')}')(d); } catch (e) { return 'ERR ' + e.message; } };
const FB_COND = condOf('class="fbtog"'), PRICE_COND = condOf('bindtap="togglePrice"'), GRID_COND = condOf('class="grid"');
async function main() {
  ok('W.条件取到', !!FB_COND && !!PRICE_COND && !!GRID_COND, '各批余额行（问426 并入预付额度卡）、进货价格格、grid 三处 wx:if 都取到');
  const rows = [];
  for (const who of ['a', 'b', 'bE', 'bT', 's', 'k', 'p']) {
    const pg = await page(who);
    const d = pg.data, bt = boot[who] || {};
    const fbShow = evalIf(FB_COND, d), priceShow = evalIf(PRICE_COND, d) === true && evalIf(GRID_COND, d) === true;
    rows.push({ who: who, fundSee: bt.fundSee, fbShow: fbShow, priceShow: priceShow, nPrices: (bt.prices || []).length, nBatch: ((bt.config || {}).fundBatches || []).length });
    // 问108-14：额度卡显隐＝服务端 fundSee（前端不另造口径）
    ok('A.' + who + ' fundSee下发', (bt.fundSee === true) === SEE[who], NAME[who] + ' 服务端 fundSee=' + bt.fundSee + '，口径应为 ' + SEE[who]);
    ok('A.' + who + ' 页字段', d.fundSee === (bt.fundSee === true), NAME[who] + ' 页 data.fundSee=' + d.fundSee + ' 跟服务端 qBoot.fundSee=' + bt.fundSee);
    ok('B.' + who + ' 额度卡', fbShow === (SEE[who] && d.fbReady === true), NAME[who] + ' 各批余额行显示=' + fbShow + '（fundSee ' + d.fundSee + '，有批次 ' + d.fbReady + '）');
    // 问108-15：进货价格格＝服务端下发了指导价史、且不是库管／业务经理（业务经理在本格 10-15 令仍不看；库管服务端不给）
    const want = (bt.prices || []).length > 0 && who !== 's' && who !== 'k';
    ok('C.' + who + ' 进货价格格', priceShow === want, NAME[who] + ' 进货价格格显示=' + priceShow + '（服务端下发指导价 ' + (bt.prices || []).length + ' 条，应 ' + want + '）');
    // 问1104-15-02 正面断言：电商（撤销单位，问1085）下发指导价 0 条、进货价格格不出现；服务端若给电商出价必红（见 Y11 反证）
    if (who === 'bE') ok('F.bE 电商无价', (bt.prices || []).length === 0 && priceShow === false, NAME[who] + ' 下发指导价 ' + (bt.prices || []).length + ' 条（应 0），进货价格格显示=' + priceShow + '（应 false）');
    // 问108-13：领导看板 KPI 三格结构不变、副标是数格
    if (who === 'a' || who === 'b' || who === 'bE' || who === 'bT') {
      const k0 = WXML.indexOf('class="kpiwrap"'), k1 = WXML.indexOf('KPI 明细浮层');
      const blk = WXML.slice(k0, k1);
      ok('D.' + who + ' KPI已出', d.kpiReady === true && d.canReport === true && d.kpi && d.kpi.rate !== undefined && d.kpi.sale !== undefined, NAME[who] + ' KPI 有数：毛利率 ' + (d.kpi && d.kpi.rate) + '，销售额 ' + (d.kpi && d.kpi.sale));
      void blk;
    }
  }
  console.log('ROWS ' + JSON.stringify(rows));
  // 2026-11-16 问1104-15 重钉两处（判据不变）：①前卡块止于可选「待核（吨）」行之前（来源 767be72aa 问1093-12 新增该行，原三类／1 大数＋6 小格判据照旧）；②Y2 反证 want 去 C.bE：电商已是撤销单位、下发指导价 0 条（问1085 分公司只留三家／问1081-45-22 撤销单位不出数），原 want 在该夹具下本就不可能红，boss／贸易领导两条仍须红
  // 问108-13 静态：三格不增不减、副标无「·」、数格＝标签在上数字在下
  {
    const k0 = WXML.indexOf('class="kpiwrap"'), k1 = WXML.indexOf('KPI 明细浮层'), blk = WXML.slice(k0, k1);
    // 2026-11-01 问361（登记没跟上，只收严）：问335 把看板利润块改成三数格（kb3：利润万元／毛利率%／销售额万元，单位进标签），去掉 kbsub／kmeter 与副标；周转两卡各两格（kb2）。
    //   下面几条锚点跟到现行结构，判据不放宽：三格不增不减、卡里无「·」、每格标签在上数字在下且单位进标签、数格样式列对齐。
    // 问584-①7：问499 丙甲把领导首屏改成 bfront 前卡（大数本月利润＋两行 kg3 数格），kcard／kb3 已不在此块。锚点跟到 bfront／kg3，判据不变且更严：
    //   三类指标（利润／周转次数／周转天数）不增不减＝前卡 data-k 只有这三类、格数钉死 1 大数＋6 小格；无「·」查整块前卡（原只查利润卡）；
    //   数格＝标签在上、数字在下、单位进标签；数格样式查前卡真在用的 .bfg／.kg3／.kg3n（原查的 .kb3 已无人用）。
    const f0 = blk.indexOf('<view class="bfront"'), f1 = (() => { const e = blk.indexOf('</block>', f0), q = blk.indexOf('<view class="bfg" wx:if="{{kpi.noAvg}}"', f0); return q > f0 && q < e ? q : e; })(), pf = f0 >= 0 && f1 > f0 ? blk.slice(f0, f1) : '';
    const ks = Array.from(new Set((pf.match(/data-k="([a-z]+)"/g) || []).map(x => x.slice(8, -1)))).sort().join(',');
    const cellsN = (pf.match(/class="kg3"/g) || []).length, hero = (pf.match(/class="bfc bfp"/g) || []).length;
    const cell = (lab, f, cls) => new RegExp('<text class="kbcl">' + lab.replace(/[()（）%]/g, m => '\\' + m) + '</text><text class="' + cls + '">\\{\\{kpi\\.' + f + '\\}\\}</text>').test(pf);
    ok('E.三格不增不减', !!pf && ks === 'days,profit,turns' && hero === 1 && cellsN === 6, '首屏前卡只有 利润／周转次数／周转天数 三类，1 大数＋6 小格（实得 ' + ks + '，大数 ' + hero + '，小格 ' + cellsN + '）');
    ok('E.副标无点号', !!pf && !/·/.test(pf), '首屏前卡整块没有「·」');
    ok('E.副标是数格', !!pf && !/class="kbsub/.test(pf) && cell('本月利润（万元）', 'gross', 'bfpn') && cell('毛利率（%）', 'rateC', 'kg3n') && cell('销售额（万元）', 'sale', 'kg3n'), '问335／问499：利润三格标签在上（本月利润（万元）、毛利率（%）、销售额（万元））、数字在下，单位进标签');
    ok('E.数格样式', /\n\.bfg\{[^}]*display:\s*flex/.test(WXSS) && /\n\.kg3, \.kg2\{[^}]*flex:\s*1[^}]*flex-direction:\s*column/.test(WXSS) && /\n\.kg3n\{[^}]*margin-top:\s*8rpx/.test(WXSS) && /\n\.bfc\{[^}]*flex-direction:\s*column/.test(WXSS), '数格列对齐：.bfg 横排、.kg3 等宽纵向、.kg3n 距标签 8rpx、大数格纵向');
    ok('E.首屏其余不动', cell('本月出（吨）', 'outW', 'kg3n') && cell('平均在库（吨）', 'avgStock', 'kg3n') && cell('周转次数（次）', 'turns', 'kg3n') && cell('周转天数（天）', 'turnDays', 'kg3n'), '周转四格：本月出（吨）、平均在库（吨）、周转次数（次）、周转天数（天），标签在上数字在下');
  }
  console.log('RESULT ' + JSON.stringify(R));
  if (MUT) process.exit(0);
  const CASES = [
    { id: 'Y1 撤修：额度卡退回 !bossOnly', list: [{ file: X, from: 'fbReady && fundSee', to: 'fbReady && !bossOnly && !isKeeperV && !isSalesV && !isPur' }], want: ['B.a 额度卡', 'B.b 额度卡', 'B.bT 额度卡'] },
    { id: 'Y2 撤修：进货价格格退回 !bossOnly', list: [{ file: X, from: 'wx:if="{{priceReady && !isKeeperV && !isSalesV}}" bindtap="togglePrice"', to: 'wx:if="{{priceReady && !bossOnly && !isKeeperV && !isSalesV && !noMoney}}" bindtap="togglePrice"' }], want: ['C.b 进货价格格', 'C.bT 进货价格格'] },
    { id: 'Y11 电商出价（服务端空单位领导不再清空指导价）', list: [{ file: A, from: 'orders = done([]); prices = done([]); }', to: 'orders = done([]); }' }], want: ['F.bE 电商无价'] },
    { id: 'Y3 撤修：副标退回点号串', list: [{ file: X, from: '<text class="kbcl">销售额（万元）</text>', to: '<text class="kbcl">销售额 · 万元</text>' }], want: ['E.副标无点号'] },
    { id: 'Y4 额度卡不认服务端（页字段恒真）', list: [{ file: J, from: 'this.setData({ fundSee: this._fundSee });', to: 'this.setData({ fundSee: true });' }], want: ['A.bE 页字段', 'A.s 页字段', 'A.k 页字段'] },
    { id: 'Y5 服务端谁都下发 fundSee', list: [{ file: A, from: 'fundBookSee(me) ? { fundSee: true } : {}', to: '{ fundSee: true }' }], want: ['A.bE fundSee下发', 'A.s fundSee下发', 'A.p fundSee下发'] },
    // 问584-①7 反证：前卡多一格、标签退回点号串、数字挪到标签前、小格样式去掉纵排，各自必红
    { id: 'Y7 前卡多加一格', list: [{ file: X, from: '<text class="kg3n">{{kpi.turnDays}}</text></view>\n        </view>', to: '<text class="kg3n">{{kpi.turnDays}}</text></view><view class="kg3" data-k="stock"><text class="kbcl">货值（万元）</text><text class="kg3n">{{kpi.sale}}</text></view>\n        </view>' }], want: ['E.三格不增不减'] },
    { id: 'Y8 大数格标签退回点号串', list: [{ file: X, from: '<text class="kbcl">本月利润（万元）</text>', to: '<text class="kbcl">本月利润 · 万元</text>' }], want: ['E.副标无点号', 'E.副标是数格'] },
    { id: 'Y9 周转格数字挪到标签前', list: [{ file: X, from: '<text class="kbcl">周转次数（次）</text><text class="kg3n">{{kpi.turns}}</text>', to: '<text class="kg3n">{{kpi.turns}}</text><text class="kbcl">周转次数（次）</text>' }], want: ['E.首屏其余不动'] },
    { id: 'Y10 小格去掉纵排', list: [{ file: 'miniprogram/pages/stock/index.wxss', from: '.kg3, .kg2{ flex:1; min-width:0; display:flex; flex-direction:column; }', to: '.kg3, .kg2{ flex:1; min-width:0; display:flex; }' }], want: ['E.数格样式'] },
    { id: 'Y6 进货价格格放宽给库管', list: [{ file: X, from: 'wx:if="{{priceReady && !isKeeperV && !isSalesV}}" bindtap="togglePrice"', to: 'wx:if="{{priceReady}}" bindtap="togglePrice"' }], want: ['C.s 进货价格格'] }
  ];
  for (const c of CASES) {
    const env = Object.assign({}, process.env, { D3705_MUT: JSON.stringify({ list: c.list }) });
    const o = cp.spawnSync(process.execPath, [__filename], { env, encoding: 'utf8', maxBuffer: 64 << 20 });
    const m = /RESULT (\{.*\})/.exec(o.stdout || ''), got = m ? JSON.parse(m[1]) : null, red = got ? Object.keys(got).filter(k => !got[k]) : [];
    ok(c.id, got && c.want.every(k => red.indexOf(k) >= 0), '反证应红 ' + c.want.join('、') + '，实红 ' + (red.join('、') || (got ? '无' : '子进程没跑完：' + String(o.stdout || o.stderr).slice(-300))));
  }
  console.log(bad ? '❌ d3705 ' + bad + ' 项不过' : '✅ d3705 全过（七个岗位 × 额度卡／进货价格格显隐与服务端一致＋KPI 副标数格＋反证 ' + CASES.length + ' 条）');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); console.log('RESULT ' + JSON.stringify(R)); process.exit(1); });
