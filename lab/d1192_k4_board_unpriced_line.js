// d1192 · 2026-10-10 K 路 K-4（Codex 0003 §一 K-4，P1）：看板「用价对账」既有对账行把有价吨／未计价吨／货值待核如实渲染出来
//   旧：stock/index.js 已产 left（有价吨）、uw（无价吨），但 index.wxml 对账行只有「{{left}} 吨 × {{avg}} ＝ {{amt}} 万元」——
//       全无价 30 吨渲染成「0.000 吨 × 待定价 ＝ 0.000 万元」（假等式），部分无价看起来只剩有价吨
//   改：对账行同一个文字节点换成 {{item.line}}（不加节点、不改布局），整句在 JS 拼。对账行在「用价对账」折叠区里（!bossOnly 且点开才显示），不在看板首屏
//   手算（运维看，真 api＋真页面，wxml 对账行模板取自 index.wxml 原文逐项渲染）：
//     G1 全有价 Φ12：进 20@3000 出 5 →「15.000 吨 × 3,000 ＝ 4.500 万元」（一字不多，不出「有价」「未计价」）
//     G3 部分无价 Φ22：10@3000＋10 无价 →「10.000 有价吨 × 3,000 ＝ 3.000 万元；未计价 10.000 吨，货值待核」
//     G4 全无价 Φ18：30 无价 →「未计价 30.000 吨，货值待核」（不得出现「0.000 吨 × 待定价 ＝ 0.000 万元」）
//     G5 超卖 Φ20：进 10 出 15 →「超卖 5.000 吨」（不出负吨乘式）
//   分公司领导（看板份钱是封存周快照）：qBoot.unitCost 带 sealTo＝上一个完整周的周日；对账行写「实时 X 吨；截至 MM-DD 货值 … 万元」，不拼乘式（2026-11-05 问595②：用户「不要均价」，去「均价 …、」，期望照改、逐字比不放宽）
//     （分公司领导 bossOnly，对账行本来就不显示——这里核数据与模板渲染结果，可见性单列核）
//   反证（子进程内存替换）：wxml 改回旧乘式模板、全无价走乘式、部分无价不写未计价、看板份不带 sealTo，各自必须红
// 用法：node lab/d1192_k4_board_unpriced_line.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D1192_MUT ? JSON.parse(process.env.D1192_MUT) : null;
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
const E = '贸易分公司';   // 问1085-08：在用分公司领导换成贸易分公司（带封存周快照）；已撤的电商分公司只留一格反例（bX）
const U = {
  a: { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  b: { _id: 'b', _openid: 'o-b', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  bX: { _id: 'bX', _openid: 'o-bX', name: '已撤单位领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
  bE: { _id: 'bE', _openid: 'o-bE', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  s: { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' }
};
const K = { G1: 'Φ12×9000', G3: 'Φ22×9000', G4: 'Φ18×9000', G5: 'Φ20×9000' };
const WANT = {
  G1: '15.000 吨 × 3,000 ＝ 4.500 万元',
  // 问1166 旧：G3 '…；未计价 10.000 吨，货值待核'、G4 '未计价 30.000 吨，货值待核'（「待核」撤掉，未计价吨数本身就是真实缺项）
  G3: '10.000 有价吨 × 3,000 ＝ 3.000 万元；未计价 10.000 吨',
  G4: '未计价 30.000 吨',
  G5: '超卖 5.000 吨'
};
function seed() {
  const T0 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  const base = { voided: false, party: '建龙供应商甲', truck: '晋M12345', createTime: T0, warehouse: '一号库' };
  const pr = c => c ? { settled: true, costPrice: c, costAmount: 0 } : {};
  const inn = (id, d, spec, w, c) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: d, totalWeight: w, totalPieces: 1,
    items: [Object.assign({ spec: spec, weight: w, pieces: 1 }, pr(c), c ? { costAmount: c * w } : {})] }, base);
  const out = (id, d, spec, w) => ({ _id: id, code: 'CK-' + id, mode: 'out', wbConfirmed: true, voided: false, date: d, party: '客户甲', customerName: '客户甲', truck: '晋A00001',
    salesOpenid: 'o-s', orgUnit: '公司领导', totalWeight: w, exported: true, payStatus: 'paid',
    items: [{ spec: spec, weight: w, pieces: 1, salePrice: 4000, saleAmount: w * 4000 }], wenxiBills: [], logs: [], createTime: T0 });
  // 全部进出放在上一个完整周以前：封存快照与实时同吨，便于手算
  S.orders = [
    inn('g1i', sh(-30), K.G1, 20, 3000), out('g1o', sh(-25), K.G1, 5),
    inn('g3a', sh(-30), K.G3, 10, 3000), inn('g3b', sh(-29), K.G3, 10),
    inn('g4', sh(-30), K.G4, 30),
    inn('g5i', sh(-30), K.G5, 10, 3000), out('g5o', sh(-25), K.G5, 15)];
  S.prices = [];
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
async function page(who, cfgPatch) {
  seed();
  W._store = { user_role: U[who].role };
  let pending = 0;
  const call = async (a, d) => { pending++; try { as(U[who]._openid); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); if (a === 'qBoot') { boot[who] = x.data; if (cfgPatch) return Object.assign({}, x.data, { config: Object.assign({}, x.data.config, cfgPatch) }); } return x.data; } finally { pending--; } };
  const pg = mkPage('pages/stock/index.js', { call: call, alert: () => {}, askNotice: async () => true, me: Object.assign({}, U[who]), fetchMe: async () => Object.assign({}, U[who]) });
  pg.onLoad && pg.onLoad({});
  pg.onShow && pg.onShow();
  const end = Date.now() + 8000; let idle = 0;
  while (idle < 3) { await new Promise(r => setImmediate(r)); idle = pending === 0 ? idle + 1 : 0; if (Date.now() > end) throw Error('页面云调用没排空'); }
  pg.onHide && pg.onHide();
  return pg;
}
const findKey = (o, key, seen) => { if (!o || typeof o !== 'object') return undefined; seen = seen || new Set(); if (seen.has(o)) return undefined; seen.add(o); if (Array.isArray(o[key])) return o[key]; for (const v of Object.values(o)) { const r = findKey(v, key, seen); if (r) return r; } return undefined; };
// 对账行模板：取 index.wxml 原文里 fund.costRows 那一段，逐行把 {{表达式}} 按 item 渲染（wx:if 不在这段里）
const WXML = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/stock/index.wxml'), 'utf8');
// 问093-6（2026-10-24）：页面上的逐行对账行已由「用价对账」数格取代（fund.rc，见 d3660），不再渲染 fund.costRows；
//   这里的 blk 固定为原对账行模板（沿用旧文字口径核 fund.costRows 的行文字，不放宽），另加 T.无乘式 守页面不再出现乘式行
const blk = '<text class="diagpd">{{item.sshort}}</text><text class="diagps">{{item.line}}</text>';
const render = item => blk.replace(/<[^>]+>/g, '\u0001').split('\u0001').map(s => s.trim()).filter(Boolean)
  .map(s => s.replace(/\{\{([^}]+)\}\}/g, (m, e) => { try { const v = Function('item', 'return (' + e + ')')(item); return v === undefined || v === null ? '' : String(v); } catch (x) { return ''; } }));
async function main() {
  ok('T.模板', blk && /\{\{item\.line\}\}/.test(blk), '对账行模板：' + JSON.stringify(blk.trim()));
  ok('T.无乘式', !/\{\{item\.left\}\} 吨 ×|\{\{item\.amt\}\} 万元/.test(WXML) && /bindtap="\{\{sbTap \? 'openSpecBatch' : 'noop'\}\}" data-spec="\{\{item\.spec\}\}"/.test(WXML), '问093-6：页面不再渲染「X 吨 × 均价 ＝ 金额」乘式行；问805 起规格结存行点开半屏按批次列数（数格在半屏里），规格行绑 openSpecBatch（2026-11-14 问1081-26：item.rc.cells 已不在页面，改钉规格行的点开入口；乘式正则判据不动）');
  // ⓪ 可见性：对账行 wx:if「showCov && !bossOnly」，行数据 fund.costRows 只在 getConfig 下发额度数时才算。
  //   2026-10-11 用户定：运维看和改都放开 → fundSeeOk 含运维，运维 bossOnly=false 且拿得到 fund.costRows，对账行运维看得到（这条原本守的就是「运维是对账行的看客」）；
  //   公司领导 bossOnly=true 对账行仍不显示（只核数据）。原 10-04 版「运维无行」的期望（运维不下发额度）作废
  {
    const pa = await page('a');
    const rowsA = findKey(pa.data, 'costRows') || [];
    ok('V.运维有行', pa.data.bossOnly === false && rowsA.length === 4, '运维 bossOnly=' + pa.data.bossOnly + '、对账行 ' + rowsA.length + ' 条（手算 4 条：Φ12、Φ22、Φ18、Φ20）；2026-10-11 用户定：运维看和改都放开');
    for (const g of Object.keys(K)) {
      const r = rowsA.find(x => x.spec === K[g]);
      const txt = r ? render(r) : [];
      const line = txt[1] || '';
      ok('A.' + g + '.渲染', r && txt[0] === r.sshort && line === WANT[g] && !/待定价 ＝|0\.000 吨 ×/.test(line), '运维 ' + (r ? '「' + txt.join('｜') + '」' : '无此行') + '（手算「' + WANT[g] + '」）');
    }
  }
  // ① 公司领导（真路径：getConfig 下发额度 → fund.costRows 真算；页面 bossOnly 不显示，这里按 index.wxml 原文模板渲染核文字）
  {
    const pg = await page('b');
    const rows = findKey(pg.data, 'costRows') || [];
    ok('V.公司领导', pg.data.bossOnly === true && rows.length === 4, '公司领导 bossOnly=' + pg.data.bossOnly + '、对账行 ' + rows.length + ' 条（手算 4 条：Φ12、Φ22、Φ18、Φ20）');
    for (const g of Object.keys(K)) {
      const r = rows.find(x => x.spec === K[g]);
      const txt = r ? render(r) : [];
      const line = txt[1] || '';
      ok(g + '.渲染', r && txt[0] === r.sshort && line === WANT[g] && !/待定价 ＝|0\.000 吨 ×/.test(line), (r ? '「' + txt.join('｜') + '」' : '无此行') + '（手算「' + WANT[g] + '」）');
    }
    ok('G1.无多字', (() => { const r = rows.find(x => x.spec === K.G1); return r && !/有价|未计价|待核/.test(render(r).join('')); })(), '全有价行不出「有价」「未计价」「待核」');
  }
  // ② 分公司领导：看板份带封存周日；对账行（数据）实时吨与封存钱分开写、标截止日
  {
    const pg = await page('bE', { fundLimit: 1500000 });   // 分公司领导眼下 qBoot.config 不带额度（fund 为空、对账行不算）；这里在页面收到的 config 里假设带上，只为把封存快照分支算出来核文字
    const sun = UCW.lastFullWeek(today)[1], md = sun.slice(5);
    const uc = boot.bE && boot.bE.unitCost;
    ok('U.sealTo', uc && uc.sealTo === sun && boot.bE.unitCostInv && boot.bE.unitCostInv.sealTo === sun, '看板份 unitCost.sealTo=' + (uc && uc.sealTo) + '、库存页份 ' + (boot.bE && boot.bE.unitCostInv && boot.bE.unitCostInv.sealTo) + '（手算 ' + sun + '）');
    const rows = findKey(pg.data, 'costRows') || findKey(pg._pv || {}, 'costRows') || [];
    const W2 = {
      G1: '实时 15.000 吨；截至 ' + md + ' 货值 4.500 万元',
      // 问1166 旧：G3／G4 句尾「，货值待核」
      G3: '实时 20.000 吨；截至 ' + md + ' 货值 3.000 万元；未计价 10.000 吨',
      G4: '实时 30.000 吨；截至 ' + md + ' 未计价 30.000 吨',
      G5: '实时超卖 5.000 吨；截至 ' + md + ' 货值 0.000 万元'
    };
    for (const g of Object.keys(K)) {
      const r = rows.find(x => x.spec === K[g]), l = r ? render(r)[1] : '';
      ok('U.' + g, l === W2[g] && !/×|＝/.test(l), '「' + l + '」（手算「' + W2[g] + '」）');
    }
    // 问1085-08：贸易分公司领导同公司领导待遇、qBoot.config 下发额度（现行实情，新增一格）；原「分公司领导不带额度」判据只对已撤的电商分公司成立，保留为反例（bX）
    ok('U.额度', boot.bE.config && typeof boot.bE.config.fundLimit === 'number', '贸易分公司领导 qBoot.config 带额度 fundLimit=' + (boot.bE.config && boot.bE.config.fundLimit));
    let bXerr = '';
    try { await page('bX'); } catch (e) { bXerr = String(e && e.message || e); }
    ok('U.无额度', !!boot.bX && !bXerr && !(boot.bX.config && typeof boot.bX.config.fundLimit === 'number'), '问1085-12：先核 bX 的 qBoot 取到了（boot.bX ' + (boot.bX ? '在' : '无') + '、page 抛错「' + bXerr + '」），再判反例：已撤的电商分公司领导 qBoot.config 不带额度（对账行无数据）');
    ok('U.不可见', pg.data.bossOnly === true, '分公司领导 bossOnly=' + pg.data.bossOnly + '（对账行本就不显示，只核数据）');
  }
  console.log('RESULT ' + JSON.stringify(R));
  if (MUT) process.exit(0);
  const J = 'miniprogram/pages/stock/index.js', X = 'miniprogram/pages/stock/index.wxml';
  const CASES = [
    { id: 'X1 wxml 回旧乘式', list: [{ file: X, from: '<view class="sname" wx:else>{{item.sshort}}</view>', to: '<view class="sname" wx:else>{{item.sshort}}</view><text>{{item.left}} 吨 × {{item.avg}} ＝ {{item.amt}} 万元</text>' }], want: ['T.无乘式'] },
    { id: 'X2 全无价走乘式', list: [{ file: J, from: "else if (!(pw > 0.0005)) row.line", to: 'else if (false) row.line' }], want: ['G4.渲染'] },
    { id: 'X3 部分无价不写未计价', list: [{ file: J, from: " + (row.uw ? '；未计价 ' + row.uw + ' 吨' : '')", to: '' }], want: ['G3.渲染'] },
    { id: 'X4 看板份不带 sealTo', list: [{ file: 'cloudfunctions/api/index.js', from: '  if (unitCost) unitCost.sealTo = ucSealTo;', to: '' }], want: ['U.sealTo', 'U.G1', 'U.G3', 'U.G4', 'U.G5'] }
    ,{ id: 'X5 快照行实时吨取有价吨', list: [{ file: J, from: "' ' + left.toFixed(3)) + ' 吨；'", to: "' ' + row.left) + ' 吨；'" }], want: ['U.G4'] }
    ,{ id: 'X6 bX 的 qBoot 取不到', list: [{ file: 'cloudfunctions/api/index.js', from: "case 'qBoot':          return await actQBoot(meIn, event);", to: "case 'qBoot':          if (meIn && meIn._id === 'bX') return { ok: false, msg: '失败' }; return await actQBoot(meIn, event);" }], want: ['U.无额度'] }
  ];
  for (const c of CASES) {
    const env = Object.assign({}, process.env, { D1192_MUT: JSON.stringify({ list: c.list }) });
    const o = cp.spawnSync(process.execPath, [__filename], { env, encoding: 'utf8', maxBuffer: 64 << 20 });
    const m = /RESULT (\{.*\})/.exec(o.stdout || ''), got = m ? JSON.parse(m[1]) : null, red = got ? Object.keys(got).filter(k => !got[k]) : [];
    ok(c.id, got && c.want.every(k => red.indexOf(k) >= 0), '反证应红 ' + c.want.join('、') + '，实红 ' + (red.join('、') || (got ? '无' : '子进程没跑完：' + String(o.stdout || o.stderr).slice(-300))));
  }
  console.log(bad ? '❌ d1192 ' + bad + ' 项不过' : '✅ d1192 全过（公司领导四行渲染＋分公司领导快照行＋反证 ' + CASES.length + ' 条）');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); console.log('RESULT ' + JSON.stringify(R)); process.exit(1); });
