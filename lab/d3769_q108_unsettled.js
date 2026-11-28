// 2026-10-25 问108-18 未结算数格（用户看过预览说开工）：
//   公司领导、运维把「未结算 N」胶囊换成一排四格玻璃条：未结算（万元3位）、张数、加权压了（天）、最长压了（天），右侧箭头，点击 goList settle；
//   有未定价单时金额不含这些单、未结算格带「待核」；物采、库管等原胶囊完全不变。
//   服务端 qBoot 的 pendStat 同处新算（未结算金额合计元、按金额加权平均压款天数、最长天数、未定价张数），天数按北京日自然日（bjDayNo），只给 fundSeeOk 的人，别的岗位回包不带这个键。
//   带内存替换反证（D3769_MUT 子进程）。
// 用法：node lab/d3769_q108_unsettled.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3769_MUT ? JSON.parse(process.env.D3769_MUT) : null;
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
  const out = (id, d, spec, w) => ({ _id: id, code: 'CK-' + id, mode: 'out', voided: false, date: d, party: '客户甲', customerName: '客户甲', truck: '晋A00001',
    salesOpenid: 'o-s', orgUnit: '公司领导', totalWeight: w, exported: true, payStatus: 'paid',
    items: [{ spec: spec, weight: w, pieces: 1, salePrice: 4000, saleAmount: w * 4000 }], wenxiBills: [], logs: [], createTime: T0 });
  // 全部进出放在上一个完整周以前：封存快照与实时同吨，便于手算
  S.orders = VAR === 'empty' ? [] : VAR === 'est' ? [Object.assign({ _id: 'e1', code: 'RK-e1', mode: 'in', date: sh(-10), totalWeight: 20, totalPieces: 1, items: [{ spec: K.G1, weight: 20, pieces: 1 }] }, base)] : [
    inn('g1i', sh(-30), K.G1, 20, 3000), out('g1o', sh(-25), K.G1, 5),
    inn('g3a', sh(-30), K.G3, 10, 3000), inn('g3b', sh(-29), K.G3, 10),
    inn('g4', sh(-30), K.G4, 30),
    inn('g5i', sh(-30), K.G5, 10, 3000), out('g5o', sh(-25), K.G5, 15)];
  S.prices = VAR === 'est' ? [{ date: sh(-12), spread: 0, createTime: sh(-12) + 'T01:00:00Z', items: [{ diameter: 12, category: '螺纹钢', mill: 3025, net: 3400, label: 'Φ12' }] }] : [];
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



// 价目生效日取 60 天前的工作日（周末报价不认），三张未结算入库单落在其后
const wk = (() => { for (let n = 60; n < 70; n++) { const d = new Date(Date.parse(today + 'T00:00:00Z') - n * 86400000); if (d.getUTCDay() > 0 && d.getUTCDay() < 6) return d.toISOString().slice(0, 10); } })();
function seed() {
  const T0 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  U.p = U.p || null;
  const base = { voided: false, party: '建龙供应商甲', truck: '晋M12345', createTime: T0, warehouse: '一号库', mode: 'in', settleStatus: 'none', totalPieces: 1 };
  const inn = (id, d, spec, w, extra) => Object.assign({ _id: id, code: 'RK-' + id, date: d, totalWeight: w, items: [{ spec: spec, weight: w, pieces: 1 }] }, base, extra || {});
  // A：10 天前 10 吨 Φ12，3,100 → 31,000.00；B：4 天前 20 吨 → 62,000.00；E：未来 2 天 5 吨 → 15,500.00（天数记 0）
  // C：20 天前两行（Φ12 5 吨有价、Φ18 5 吨无价）→ 整张未定价，有价那行也不进金额与加权；D：已结算，不算；F：作废，不算
  S.orders = [inn('uA', sh(-10), K.G1, 10), inn('uB', sh(-4), K.G1, 20), inn('uE', sh(2), K.G1, 5)]
    .concat(VAR === 'unp' ? [inn('uC', sh(-20), K.G4, 5, { totalWeight: 10, items: [{ spec: K.G4, weight: 5, pieces: 1 }, { spec: K.G1, weight: 5, pieces: 1 }] })] : [])
    .concat([inn('uD', sh(-30), K.G1, 50, { settleStatus: 'settled' }), inn('uF', sh(-40), K.G1, 50, { voided: true })]);
  S.prices = [{ date: wk, spread: 0, createTime: wk + 'T01:00:00Z', items: [{ diameter: 12, category: '螺纹钢', mill: 3100, net: 3400, label: 'Φ12' }] }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'uc_week_snap', 'weekly_reports'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const ST = pg => pg.data.pendStat;
const J2 = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const wxssRule = sel => { const i = WXSS.indexOf(sel + '{'); return i < 0 ? '' : WXSS.slice(i, WXSS.indexOf('}', i) + 1); };
async function main() {
  VAR = 'ok';
  const pa = await page('a');
  const bs = boot.a.stock && boot.a.stock.pendStat;
  ok('S.服务端数', bs && bs.n === 3 && bs.amt === 108500 && bs.wDays === 5.1 && bs.maxDays === 10 && bs.unpricedN === 0, '未结算 3 张（已结算、作废不算）：金额 108,500.00 元，加权 (31000×10＋62000×4＋15500×0)÷108500＝5.1 天，最长 10 天：' + JSON.stringify(bs));
  // 2026-10-25 d2575 修复：qBoot 带共享读走内存筛，单独调 qStock 仍走库查询；两条路径必须同数
  { as(U.a._openid); const sx = await api.main({ action: 'qStock' }); ok('S.单读同数', sx && sx.ok && J2(sx.data.pendStat, bs), '直接调 qStock（无共享读，走库查询）与 qBoot（共享读）的 pendStat 逐字相同'); }
  ok('S.前端四格', J2(ST(pa), { amt: '10.850', n: '3', w: '5', mx: '10', chk: 0 }), '万元3位 10.850、张数 3、加权 5 天、最长 10 天、无待核：' + JSON.stringify(ST(pa)));
  // 谁带谁不带
  { const pb = await page('b'); ok('P.公司领导', boot.b.stock && boot.b.stock.pendStat && J2(ST(pb), ST(pa)), '贸易分公司领导即公司领导，与运维同数'); }
  for (const who of ['bE', 's']) {
    const pw = await page(who);
    ok('P.' + who + '不带', boot[who].stock && !('pendStat' in boot[who].stock) && !('pendStat' in boot[who]) && ST(pw) === null, who + ' 回包没有 pendStat 键，前端 pendStat 为空');
  }
  // 未定价
  VAR = 'unp';
  { const pu = await page('a'), us = boot.a.stock && boot.a.stock.pendStat;
    ok('U.未定价不计金额', us && us.n === 4 && us.amt === 108500 && us.unpricedN === 1 && us.maxDays === 20 && us.wDays === 5.1, '无价的 20 天前那张不进金额与加权，计入未定价 1 张、最长 20 天：' + JSON.stringify(us));
    ok('U.待核', J2(ST(pu), { amt: '10.850', n: '4', w: '5', mx: '20', chk: 1 }), '未结算格带待核（带笔数 1）：' + JSON.stringify(ST(pu))); }
  // 边界：没有未结算单不下发，全是未定价
  RC_edge: {
    const e0 = RC.pendView(null, 3), e1 = RC.pendView({ amt: 0, wDays: 0, maxDays: 0, unpricedN: 2 }, 2), e2 = RC.pendView({ amt: 12345678.9, wDays: 0.4, maxDays: 365, unpricedN: 0 }, 1);
    ok('B.无数据', e0 === null, 'pendStat 缺失：不画四格');
    ok('B.全未定价', J2(e1, { amt: '0.000', n: '2', w: '0', mx: '0', chk: 2 }), '全未定价（待核 2 笔）：金额 0.000 带待核：' + JSON.stringify(e1));
    ok('B.格式位数', e2.amt === '1234.568' && e2.w === '0' && e2.mx === '365', '万元 3 位、天数取整：' + JSON.stringify(e2));
  }
  // 北京日自然日：跨零点边界（UTC 16:00 前后）
  {
    const ps = [{ date: '2026-10-20', mill: 3100 }];
    const api2 = require(path.join(ROOTP, 'cloudfunctions/api/bjday.js'));
    ok('D.自然日', api2.bjDayNo('2026-10-25') - api2.bjDayNo('2026-10-24') === 1 && api2.bjDayNo('2026-10-25T16:30:00Z') === api2.bjDayNo('2026-10-26'), '天数走 bjDayNo：UTC 16:30 已是北京次日');
  }
  // WXML / WXSS
  {
    const i = WXML.indexOf('class="ust'), blk = WXML.slice(i - 10, WXML.indexOf('</view>\n', WXML.indexOf('class="uar"', i)) + 8);
    const ucs = blk.split('<view class="uc">').slice(1);
    const lbs = ucs.map(u => (u.match(/<view class="lb">[^<]*<\/view>/g) || []).map(x => x.replace(/<[^>]+>/g, '')));
    ok('W.四格标签', J2(lbs, [['未结算（万元）'], ['张数（张）'], ['平均压（天）'], ['最长压（天）']]) && lbs.every(a => a.length === 1), '问108-18 排版返修：每格恰好一个 .lb、单位写进全角括号，不再拆成两行：' + JSON.stringify(lbs));
    // 问431/432：四列按内容宽（max-content）、列距一致、竖线落在列距正中；标签不折行、不再写死列宽
    {
      const ust = wxssRule('.ust'), ucr = wxssRule('.ust .uc'), div = wxssRule('.ust .uc+.uc::after'), lb = wxssRule('.ust .lb'), nm = wxssRule('.ust .nm'), bd = wxssRule('.ust .bd');
      const padV = /padding:(\d+)rpx 0[;}]/.exec(ust), arR = +((/right:(\d+)rpx/.exec(wxssRule('.ust .uar')) || [])[1]);
      const gap = +((/column-gap:(\d+)rpx/.exec(ust) || [])[1]), dl = +((/left:-(\d+)rpx/.exec(div) || [])[1]);
      ok('W.列宽', /grid-template-columns:repeat\(4,max-content\)/.test(ust) && gap > 0 && gap % 8 === 0 && dl * 2 === gap && padV && +padV[1] % 8 === 0 && (686 - 528 - gap * 3) / 2 >= arR + 14 && /align-content:center/.test(ust) && /top:50%/.test(wxssRule('.ust .uar')) && !/padding-(top|bottom|left|right)/.test(ust) && /font-size:22rpx/.test(lb) && /justify-content:center/.test(ust) && /text-align:center/.test(ucr) && /padding:0[;}]/.test(ucr) && /white-space:nowrap/.test(lb) && /flex-direction:column/.test(nm) && /margin:8rpx 0 0/.test(bd) && !/margin-left/.test(bd),
        '四列按内容宽、列距 ' + gap + 'rpx 一致、竖线 left:-' + dl + 'rpx 落列距正中、标签不折行、每列居中；待核签另起一行');
    }
    ok('W.四格四列', (blk.match(/class="uc"/g) || []).length === 4, '一排四格');
    ok('W.点击去处', /class="ust[\s\S]*?bindtap="goList" data-flt="settle"/.test(blk) && /class="uar"/.test(blk), '点击 goList settle，右侧箭头');
    ok('W.仅领导可见', /wx:if="\{\{!isSalesV && !noMoney && pendStat && pendCount > 0 && !scopeTag\}\}"/.test(blk), '只在有 pendStat 时出');
    ok('W.待核签', /<text class="bd" wx:if="\{\{pendStat\.chk\}\}">待核 \{\{pendStat\.chk\}\}<\/text>/.test(blk), '未结算格带待核签且写笔数「待核 N」');
    ok('W.数字字号', /font-size:36rpx/.test(wxssRule('.ust .nm')) && /font-weight:600/.test(wxssRule('.ust .nm')), '四格数字照定稿 36rpx／600');
    const pl = WXML.slice(WXML.indexOf('class="pills"'), WXML.indexOf('class="pills"') + 1400);
    ok('W.原胶囊只让给领导', /pendCount > 0 && !scopeTag && !pendStat/.test(pl) && !/unbilledCount/.test(pl) && /wx:if="\{\{!isSalesV && !noMoney && \(pendCount > 0 && !scopeTag && !pendStat\)\}\}"/.test(WXML), '没有 pendStat（物采、库管等）仍是原「未结算 N」胶囊，未核发票胶囊已删（问821）');
    const ust = wxssRule('.ust'), lt = wxssRule('.ust.lite'), mh = /min-height:(\d+)rpx/.exec(ust), cols = /grid-template-columns:([^;]+);/.exec(ust);
    ok('S.热区', mh && +mh[1] >= 88, '热区 ' + (mh && mh[1]) + 'rpx ≥ 88');
    ok('S.四列', cols && /^repeat\(4,max-content\)$/.test(cols[1].trim()), '四列网格：' + (cols && cols[1]));
    const ARROW = wxssRule('.ust .uar'), NEU = t => !/--kgf|--kink|31,90,92|48,120,124|24,88,92|92,170,172|66,146,150/.test(t);
    ok('S.中性玻璃', /backdrop-filter:blur\(30px\) saturate\(1\.5\)/.test(ust) && /rgba\(255,255,255,\.42\)/.test(ust) && !/background:#/.test(ust) && NEU(ust) && NEU(lt) && NEU(wxssRule('.ust .uc+.uc::after')) && NEU(wxssRule('.ust.lite .uc+.uc::after')) && /var\(--gray\)/.test(ARROW) && !/--kink/.test(ARROW) && /color:var\(--numink\)/.test(wxssRule('.ust .nm')) && /color:var\(--gray\)/.test(wxssRule('.ust .lb')), '问431：中性白玻璃（同吸顶账本条材质）、无青色、数字主文本、标签与箭头灰');
    ok('S.lite降级', /backdrop-filter:none/.test(lt) && /2rpx/.test(lt), 'lite 无模糊、半透明浅底加线');
    ok('S.数字等宽', /tabular-nums/.test(wxssRule('.ust .nm')), '数字等宽');
    ok('S.无说明灰字', !/说明|提示|请/.test(blk), '四格内无说明性文字');
  }
  console.log('RESULT ' + JSON.stringify(R));
  if (MUT) process.exit(0);
  const CASES = [
    { id: 'X1 金额含未定价单', list: [{ file: A, from: 'if (un) { unp++; return; }', to: 'if (un) { unp++; }' }], want: ['U.未定价不计金额'] },
    { id: 'X2 未定价不记张数', list: [{ file: A, from: 'if (un) { unp++; return; }', to: 'if (un) { return; }' }], want: ['U.未定价不计金额', 'U.待核'] },
    { id: 'X3 天数按金额不加权', list: [{ file: A, from: 'const wDays = ws > 0 ? wd / ws : (nD ? sumD / nD : 0);', to: 'const wDays = nD ? sumD / nD : 0;' }], want: ['S.服务端数'] },
    { id: 'X4 最长压了取最短', list: [{ file: A, from: 'mx = Math.max(mx, d);', to: 'mx = mx ? Math.min(mx, d) : d;' }], want: ['S.服务端数'] },
    { id: 'X5 未来单记负天', list: [{ file: A, from: 'Math.max(0, t - d0)', to: '(t - d0)' }], want: ['S.服务端数'] },
    { id: 'X6 已结算单也算', list: [{ file: A, from: "mode: _.neq('out'), settleStatus: _.neq('settled') }, SA.ownerQ(_, '')]), 'date', 'asc')", to: "mode: _.neq('out') }, SA.ownerQ(_, '')]), 'date', 'asc')" }], want: ['S.单读同数'] },
    { id: 'X6b 共享读路径已结算单也算', list: [{ file: A, from: " || o.settleStatus === 'settled') return false;", to: ") return false;" }], want: ['S.服务端数'] },
    { id: 'X7 分公司领导也下发', list: [{ file: A, from: 'if (!csuS && fundSeeOk(me) && pend.total > 0) {', to: 'if (!csuS && pend.total > 0) {' }], want: ['P.bE不带', 'P.s不带'] },
    { id: 'X8 前端把空当成有', list: [{ file: RJ, from: "if (!ps || typeof ps !== 'object') return null;", to: 'if (!ps) ps = {};' }], want: ['B.无数据'] },
    { id: 'X9 待核不标', list: [{ file: RJ, from: 'chk: Math.max(0, Math.round(Number(ps.unpricedN) || 0))', to: 'chk: 0' }], want: ['U.待核', 'B.全未定价'] },
    { id: 'X10 万元不足三位', list: [{ file: RJ, from: 'amt: wan(ps.amt)', to: 'amt: String(Math.round(ps.amt / 1000) / 10)' }], want: ['S.前端四格', 'B.格式位数'] },
    { id: 'X11 原胶囊对领导仍出', list: [{ file: X, from: 'pendCount > 0 && !scopeTag && !pendStat', to: 'pendCount > 0 && !scopeTag' }], want: ['W.原胶囊只让给领导'] },
    { id: 'X12a 恢复旧的两行标签', list: [{ file: X, from: '<view class="lb">未结算（万元）</view>', to: '<view class="lb">未结算</view><view class="lb">万元</view>' }], want: ['W.四格标签'] },
    { id: 'X12b 恢复旧的加权压了两行', list: [{ file: X, from: '<view class="lb">平均压（天）</view>', to: '<view class="lb">加权压了</view><view class="lb">天</view>' }], want: ['W.四格标签'] },
    { id: 'X12c 恢复旧列宽', list: [{ file: Y, from: 'grid-template-columns:repeat(4,max-content);', to: 'grid-template-columns:1.45fr .8fr 1.05fr 1.15fr;' }], want: ['W.列宽'] },
    { id: 'X12d 箭头右移挤到第4格文字', list: [{ file: Y, from: '.ust .uar{position:absolute;right:8rpx;', to: '.ust .uar{position:absolute;right:48rpx;' }], want: ['W.列宽'] },
    { id: 'X12e 竖线偏离列距正中', list: [{ file: Y, from: 'left:-16rpx;top:0;bottom:0;width:2rpx', to: 'left:-8rpx;top:0;bottom:0;width:2rpx' }], want: ['W.列宽'] },
    { id: 'X12f 待核签回到数字同行', list: [{ file: Y, from: 'display:flex;flex-direction:column;align-items:center;margin-top:8rpx;', to: 'margin-top:8rpx;' }], want: ['W.列宽'] },
    { id: 'X12 标签单位颠倒', list: [{ file: X, from: '<view class="lb">张数（张）</view>', to: '<view class="lb">张</view><view class="lb">张数</view>' }], want: ['W.四格标签'] },
    { id: 'X13 去掉待核签', list: [{ file: X, from: '<text class="bd" wx:if="{{pendStat.chk}}">待核 {{pendStat.chk}}</text>', to: '' }], want: ['W.待核签'] },
    { id: 'X13b 待核不带笔数', list: [{ file: X, from: '>待核 {{pendStat.chk}}</text>', to: '>待核</text>' }], want: ['W.待核签'] },
    { id: 'X13c 待核退回真假值', list: [{ file: RJ, from: 'chk: Math.max(0, Math.round(Number(ps.unpricedN) || 0))', to: 'chk: Number(ps.unpricedN) > 0' }], want: ['U.待核', 'B.全未定价'] },
    { id: 'X13d 数字字号回 30', list: [{ file: Y, from: '.ust .nm{position:relative;display:flex;flex-direction:column;align-items:center;margin-top:8rpx;font-size:36rpx;line-height:48rpx;', to: '.ust .nm{position:relative;display:flex;flex-direction:column;align-items:center;margin-top:8rpx;font-size:30rpx;line-height:44rpx;' }], want: ['W.数字字号'] },
    { id: 'X14 点击改去别处', list: [{ file: X, from: 'bindtap="goList" data-flt="settle">\n    <view class="uc">', to: 'bindtap="goList" data-flt="all">\n    <view class="uc">' }], want: ['W.点击去处'] },
    { id: 'X15 lite 仍模糊', list: [{ file: Y, from: '.ust.lite{background:rgba(250,248,244,.92);backdrop-filter:none;-webkit-backdrop-filter:none;', to: '.ust.lite{background:rgba(250,248,244,.92);' }], want: ['S.lite降级'] },
    { id: 'X20 内容靠上（上下不居中）', list: [{ file: Y, from: 'justify-content:center;align-content:center;', to: 'justify-content:center;align-content:start;' }], want: ['W.列宽'] },
    { id: 'X21 左右内距不对称', list: [{ file: Y, from: 'padding:24rpx 0;border-radius:44rpx;margin-bottom:32rpx;min-height:96rpx;', to: 'padding:24rpx 0 24rpx 32rpx;border-radius:44rpx;margin-bottom:32rpx;min-height:96rpx;' }], want: ['W.列宽'] },
    { id: 'X22 箭头不居中', list: [{ file: Y, from: '.ust .uar{position:absolute;right:8rpx;top:50%;', to: '.ust .uar{position:absolute;right:8rpx;top:20%;' }], want: ['W.列宽'] },
    { id: 'X17 青瓷玻璃回来', list: [{ file: Y, from: 'min-height:96rpx;background:linear-gradient(180deg,rgba(255,255,255,.42),rgba(255,255,255,.24));', to: 'min-height:96rpx;background:var(--kgf);' }], want: ['S.中性玻璃'] },
    { id: 'X18 箭头回青色', list: [{ file: Y, from: 'border-right:3rpx solid var(--gray);border-top:3rpx solid var(--gray);', to: 'border-right:3rpx solid var(--kink);border-top:3rpx solid var(--kink);' }], want: ['S.中性玻璃'] },
    { id: 'X19 lite 回青色线', list: [{ file: Y, from: 'box-shadow:inset 0 0 0 2rpx rgba(60,50,40,.14);}', to: 'box-shadow:inset 0 0 0 2rpx rgba(24,88,92,.28);}' }], want: ['S.中性玻璃'] },
    { id: 'X16 热区缩小', list: [{ file: Y, from: 'min-height:96rpx;', to: 'min-height:80rpx;' }], want: ['S.热区'] }
  ];
  for (const c of CASES) {
    const env = Object.assign({}, process.env, { D3769_MUT: JSON.stringify({ list: c.list }) });
    const o = cp.spawnSync(process.execPath, [__filename], { env, encoding: 'utf8', maxBuffer: 64 << 20 });
    const m = /RESULT (\{.*\})/.exec(o.stdout || ''), got = m ? JSON.parse(m[1]) : null, red = got ? Object.keys(got).filter(k => !got[k]) : [];
    ok(c.id, got && c.want.every(k => red.indexOf(k) >= 0), '反证应红 ' + c.want.join('、') + '，实红 ' + (red.join('、') || (got ? '无' : '子进程没跑完：' + String(o.stdout || o.stderr).slice(-300))));
  }
  console.log(bad ? '❌ d3769 ' + bad + ' 项不过' : '✅ d3769 全过（服务端数＋四格＋权限＋未定价待核＋边界＋WXML/WXSS 钉子＋反证 ' + CASES.length + ' 条）');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); console.log('RESULT ' + JSON.stringify(R)); process.exit(1); });
