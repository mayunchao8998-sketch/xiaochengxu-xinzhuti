// d2220 · 2026-10-16 看板修 K1/K2（用户令，只限这两处）：
//   K1 pages/stock/index.js 两处规格归一 normSpec 换 specKey：库里写「Φ12×9米」的货，对账行 rem[k] 取得到成本（原来取不到、成本显示 0）
//   K2 pages/stock/index.wxml 结存行「{{item.pieces}} 件」对盘螺不显示（行数据 coil＝规格含「盘螺」，同 d236 口径：盘螺过磅记吨）；螺纹钢照旧显示件数
//   手算：Φ12×9米 进 20 吨@3000 出 5 吨 → 结存 15.000 吨、成本 4.500 万元；盘螺 Φ8 进 10 吨 → 不显示件数；Φ12 螺纹钢仍显示「1 件」
//   反证（内存替换）：K1 specKey 改回 normSpec → 成本 0 红；K2 去掉 wx:if／coil 恒 false → 盘螺仍显示件数红
// 用法：node lab/d2220_board_speckey_coil.js
// d1192 · 2026-10-10 K 路 K-4（Codex 0003 §一 K-4，P1）：看板「用价对账」既有对账行把有价吨／未计价吨／货值待核如实渲染出来
//   旧：stock/index.js 已产 left（有价吨）、uw（无价吨），但 index.wxml 对账行只有「{{left}} 吨 × {{avg}} ＝ {{amt}} 万元」——
//       全无价 30 吨渲染成「0.000 吨 × 待定价 ＝ 0.000 万元」（假等式），部分无价看起来只剩有价吨
//   改：对账行同一个文字节点换成 {{item.line}}（不加节点、不改布局），整句在 JS 拼。对账行在「用价对账」折叠区里（!bossOnly 且点开才显示），不在看板首屏
//   手算（运维看，真 api＋真页面，wxml 对账行模板取自 index.wxml 原文逐项渲染）：
//     G1 全有价 Φ12：进 20@3000 出 5 →「15.000 吨 × 3,000 ＝ 4.500 万元」（一字不多，不出「有价」「未计价」）
//     G3 部分无价 Φ22：10@3000＋10 无价 →「10.000 有价吨 × 3,000 ＝ 3.000 万元；未计价 10.000 吨，货值待核」
//     G4 全无价 Φ18：30 无价 →「未计价 30.000 吨，货值待核」（不得出现「0.000 吨 × 待定价 ＝ 0.000 万元」）
//     G5 超卖 Φ20：进 10 出 15 →「超卖 5.000 吨」（不出负吨乘式）
//   分公司领导（看板份钱是封存周快照）：qBoot.unitCost 带 sealTo＝上一个完整周的周日；对账行写「实时 X 吨；截至 MM-DD 均价 …、货值 … 万元」，不拼乘式
//     （分公司领导 bossOnly，对账行本来就不显示——这里核数据与模板渲染结果，可见性单列核）
//   反证（子进程内存替换）：wxml 改回旧乘式模板、全无价走乘式、部分无价不写未计价、看板份不带 sealTo，各自必须红
// 用法：node lab/d1192_k4_board_unpriced_line.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2220_MUT ? JSON.parse(process.env.D2220_MUT) : null;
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
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const U = { a: { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' } };
function seed() {
  const T0 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [Object.assign({}, U.a)];
  const base = { voided: false, party: '建龙供应商甲', truck: '晋M12345', createTime: T0, warehouse: '一号库' };
  const inn = (id, d, spec, w, c) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: d, totalWeight: w, totalPieces: 1,
    items: [{ spec: spec, weight: w, pieces: 1, settled: true, costPrice: c, costAmount: c * w }] }, base);
  const out = (id, d, spec, w) => ({ _id: id, code: 'CK-' + id, mode: 'out', wxStatus: 'done', voided: false, date: d, party: '客户甲', customerName: '客户甲', truck: '晋A00001',
    salesOpenid: 'o-a', orgUnit: '公司领导', totalWeight: w, exported: true, payStatus: 'paid',
    items: [{ spec: spec, weight: w, pieces: 1, salePrice: 4000, saleAmount: w * 4000 }], wenxiBills: [], logs: [], createTime: T0 });
  S.orders = [inn('k1i', sh(-30), 'Φ12×9米', 20, 3000), out('k1o', sh(-25), 'Φ12×9米', 5),
    inn('k2i', sh(-30), 'Φ8盘螺', 10, 3000), inn('k3i', sh(-30), 'Φ16×9000', 10, 3000)];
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
async function page() {
  seed();
  W._store = { user_role: 'admin' };
  let pending = 0;
  const call = async (a, d) => { pending++; try { as('o-a'); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); return x.data; } finally { pending--; } };
  const pg = mkPage('pages/stock/index.js', { call: call, alert: () => {}, askNotice: async () => true, me: Object.assign({}, U.a), fetchMe: async () => Object.assign({}, U.a) });
  pg.onLoad && pg.onLoad({}); pg.onShow && pg.onShow();
  const end = Date.now() + 8000; let idle = 0;
  while (idle < 3) { await new Promise(r => setImmediate(r)); idle = pending === 0 ? idle + 1 : 0; if (Date.now() > end) throw Error('页面云调用没排空'); }
  pg.onHide && pg.onHide();
  return pg;
}
const findKey = (o, key, seen) => { if (!o || typeof o !== 'object') return undefined; seen = seen || new Set(); if (seen.has(o)) return undefined; seen.add(o); if (Array.isArray(o[key])) return o[key]; for (const v of Object.values(o)) { const r = findKey(v, key, seen); if (r) return r; } return undefined; };
const WXML = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/stock/index.wxml'), 'utf8');
// 模板里「件」那个节点：有 wx:if 取其表达式按行求值；没有 wx:if 则恒显示
function showPieces(item) {
  const m = /<text class="svp"([^>]*)>\{\{item\.pieces\}\} 件<\/text>/.exec(WXML); if (!m) return null;
  const c = /wx:if="\{\{([^}]+)\}\}"/.exec(m[1]); if (!c) return true;
  return !!Function('item', 'return (' + c[1] + ')')(item);
}
async function main() {
  const pg = await page();
  const rows = findKey(pg.data, 'costRows') || [];
  const r1 = rows.find(x => /×9(米|000)$/.test(x.spec) && /Φ12/.test(x.spec));
  ok('K1.成本', r1 && Number(r1.amt) === 4.5, 'Φ12×9米 对账行成本 ' + (r1 ? r1.amt : '无此行') + ' 万元（手算 4.500，不得是 0.000）');
  const specs = pg.data.specs || [];
  const sp = specs.find(x => /盘螺/.test(x.spec)), sl = specs.find(x => /Φ16/.test(x.spec));
  ok('K2.行数据', sp && sl && sp.coil === true && !sl.coil, '盘螺行 coil=' + (sp && sp.coil) + '、螺纹钢行 coil=' + (sl && sl.coil));
  ok('K2.盘螺不显件', sp && showPieces(sp) === false, '盘螺行是否显示「件」：' + (sp && showPieces(sp)) + '（手算 false）');
  ok('K2.螺纹钢显件', sl && showPieces(sl) === true && sl.pieces === 1, '螺纹钢行显示件数 ' + (sl && sl.pieces) + '（手算 1 件，照旧）');
  console.log(bad ? 'd2220 ❌ ' + bad + ' 项不过' : 'd2220 ✅ 全过');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
