// d1113 · 2026-10-09 领导库存核查九项（K 路）：库存页、批次弹层、AI、单位寄存申请页逐项验，每项带「把实现改坏」的子进程反证（必须红）
//   驱动真本：云函数 api（lab/load.js）＋ 页面真本（lab/mpload.js mkPage），AI 直接 require 真本
//   a1 批次弹层：成本只给授权岗位（公司领导有单价、成本层测算金额，库管弹层不出钱、页上 seeMoney 关）；成本层标签在模板里
//   a2 库管 qBoot 服务端裁钱：单据无进价售价金额、指导价表空；公司领导照旧带
//   a3 暂估只数还在库的批（卖光的暂估批不数）；未计价吨单列；rem 缺这个规格时金额、均价写「待核」不写 0
//   a4 AI stockBySpec 出超卖规格和超卖吨
//   a5 AI 压款＝stockRemain 在库成本（不是 吨×均价），附未计价吨
//   a6 分公司/科室领导金额旁标「截至 MM-DD」或「待周结」
//   a7 客户存货读取失败出失败态
//   a8 单位寄存申请超单车 40 吨或 5000 件即时提示「数量不对，请检查」，提交也拦
//   a9 带 ?asOf= 且不是今天，页头标「当前库存」
// 用法：node lab/d1113_inventory_role_money.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D1113_MUT ? JSON.parse(process.env.D1113_MUT) : null;
{ // 反证：读到点名的源文件时现场替换（只改内存里读到的那份，盘上不动）
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    const fp = typeof f === 'string' ? f.replace(/\\/g, '/') : '';
    const hit = fp && MUT ? MUT.list.filter(m => fp.endsWith(m.file)) : [];
    if (!hit.length) return s;
    let t = String(s);
    for (const m of hit) {
      if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file + ' ' + m.from.slice(0, 60)); process.exit(3); }
      t = t.split(m.from).join(m.to);
    }
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const ROOTP = path.join(__dirname, '..');
const R = {}; let bad = 0;
const ok = (id, c, m) => { if (R[id] === undefined) R[id] = true; R[id] = R[id] && !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const E = '贸易分公司';
const U = {
  b: { _id: 'b', _openid: 'o-b', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  bE: { _id: 'bE', _openid: 'o-bE', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  k: { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
  p: { _id: 'p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', orgUnit: '贸易分公司', phoneVerified: true }
};
// 样本：A＝Φ16 先进一批暂估（只有指导价）100 吨、后进一批结算 3200 的 50 吨，出 110 吨 → 暂估批卖光，在库 40 吨全是已结算批
//       B＝Φ18 30 吨，指导价表没有 18 → 完全无价 30 吨；C＝Φ20 进 10 吨 @3000、出 15 吨 → 超卖 5 吨
const A = 'Φ16×9000', B = 'Φ18×9000', C = 'Φ20×9000', D = 'Φ22×9000';   // D＝Φ22 10 吨 @3000 ＋ 10 吨无价（部分无价）
function seed() {
  const T0 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  const base = { voided: false, party: '建龙供应商甲', truck: '晋M12345', createTime: T0 };
  const inn = (id, code, d, spec, w, extra) => Object.assign({ _id: id, code: code, mode: 'in', date: d, totalWeight: w, totalPieces: 1,
    items: [Object.assign({ spec: spec, weight: w, pieces: 1 }, extra || {})] }, base);
  const out = (id, code, d, spec, w) => ({ _id: id, code: code, mode: 'out', wbConfirmed: true, voided: false, date: d, party: '客户甲', customerName: '客户甲', truck: '晋A00001', salesOpenid: 'o-s', orgUnit: '公司领导',
    totalWeight: w, exported: true, payStatus: 'paid', items: [{ spec: spec, weight: w, pieces: 1, salePrice: 4000, saleAmount: w * 4000 }], wenxiBills: [], logs: [], createTime: T0 });
  S.orders = [
    inn('i1', 'RK-0001', sh(-20), A, 100),
    inn('i2', 'RK-0002', sh(-10), A, 50, { settled: true, costPrice: 3200, costAmount: 160000 }),
    out('o1', 'SJTH-1', sh(-5), A, 110),
    inn('i3', 'RK-0003', sh(-8), B, 30),
    inn('i4', 'RK-0004', sh(-8), C, 10, { settled: true, costPrice: 3000, costAmount: 30000 }),
    out('o2', 'SJTH-2', sh(-4), C, 15),
    inn('i5', 'RK-0005', sh(-8), D, 10, { settled: true, costPrice: 3000, costAmount: 30000 }),
    inn('i6', 'RK-0006', sh(-7), D, 10)];
  // 指导价日要是取价认的工作日（周末、节假日不认），在 A 第一批入库日前 1～10 天里挑第一天认的
  const PR = require(path.join(ROOTP, 'cloudfunctions/api/price.js'));
  let pd = '';
  for (let i = 21; i <= 30 && !pd; i++) { const ps = PR.expandPrices([{ date: sh(-i), spread: 0, items: [{ diameter: 16, category: '螺纹钢', mill: 4100, price: 4100 }] }]); if (PR.lineCost({ spec: A, weight: 1 }, sh(-20), ps).priced) pd = sh(-i); }
  S.prices = [{ _id: 'p1', date: pd, spread: 0, items: [{ diameter: 16, category: '螺纹钢', mill: 4100, price: 4100 }], createTime: T0 }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const api = load('cloudfunctions/api/index.js');
const callAs = who => async (a, d) => { as(U[who]._openid); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); return x.data; };
const W = globalThis.wx;
W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }), fields: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }) }), in: function () { return this; } });
W.pageScrollTo = () => {};
W.getDeviceInfo = () => ({ platform: 'ios', benchmarkLevel: 50 });
async function page(who, rel, q, opts) {
  seed();
  W._store = { user_role: U[who].role };
  let pending = 0;
  const c0 = callAs(who), mod = opts && opts.mod;
  const call = async (a, d) => { pending++; try { const x = await c0(a, d); return mod ? mod(a, x) : x; } finally { pending--; } };
  const pg = mkPage(rel, { call: call, alert: () => {}, askNotice: async () => true, me: Object.assign({}, U[who]), fetchMe: async () => Object.assign({}, U[who]) });
  pg.onLoad && pg.onLoad(q || {});
  pg.onShow && pg.onShow();
  const end = Date.now() + 5000; let idle = 0;
  while (idle < 3) { await new Promise(r => setImmediate(r)); idle = pending === 0 ? idle + 1 : 0; if (Date.now() > end) throw Error('页面云调用没排空：' + rel); }
  pg.onHide && pg.onHide();
  return pg;
}
const specOf = (pg, k) => { for (const h of pg.data.houses || []) for (const s of h.specs || []) if (s.spec === k) return s; return null; };
const where = (pg, k) => { const hs = pg.data.houses || []; for (let h = 0; h < hs.length; h++) for (let s = 0; s < hs[h].specs.length; s++) if (hs[h].specs[s].spec === k) return { h, s }; return null; };
const INV = 'pages/inventory/index.js';
const MONEY = ['"costPrice"', '"costAmount"', '"salePrice"', '"saleAmount"'];

async function main() {
  // a1 批次弹层
  {
    const pb = await page('b', INV);
    const at = where(pb, A); pb.openBatch({ currentTarget: { dataset: at } });
    const b0 = (pb.data.batches || [])[0] || {};
    ok('a1', pb.data.seeMoney === true && pb.data.batchOpen && b0.price === '3,200.00' && b0.costRemain === '128,000.00', '公司领导批次弹层有单价 3,200、成本层测算金额 128,000（问343：元两位千分位；实得 ' + b0.price + '／' + b0.costRemain + '）');
    const pk = await page('k', INV);
    const ak = where(pk, A); pk.openBatch({ currentTarget: { dataset: ak } });
    const k0 = (pk.data.batches || [])[0] || {};
    ok('a1', pk.data.seeMoney === false && pk.data.batchOpen && k0.price === '' && k0.costRemain === '' && k0.remain === '40.000', '库管批次弹层只有吨（剩 ' + k0.remain + '），无单价、无成本（seeMoney=' + pk.data.seeMoney + '）');
    const wx = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/inventory/index.wxml'), 'utf8');
    ok('a1', !/btag layer/.test(wx) && /成本层测算金额（元）<\/text><text class="brv">\{\{item\.costRemain\}\}/.test(wx) && !/¥/.test(wx) && /<block wx:if="\{\{seeMoney\}\}">[\s\S]*成本层测算金额（元）[\s\S]*<\/block>\s*<view class="x88lk brow" wx:else>/.test(wx), '批次不再有「成本层」小标（问968）、金额叫「成本层测算金额（元）」，都只给 seeMoney'); // 2026-10-31 问343：只换锚点，判据不变（¥ 前缀改标签带元，并补钉在 seeMoney 块内）
  }
  // a2 服务端裁钱
  {
    seed();
    const kb = await callAs('k')('qBoot', { today: today });
    const ks = JSON.stringify(kb);
    ok('a2', MONEY.every(f => ks.indexOf(f) < 0) && Array.isArray(kb.prices) && kb.prices.length === 0 && (kb.orders || []).length === 8, '库管 qBoot：8 张单都在、无进价售价金额字段、指导价表空');
    const bb = await callAs('b')('qBoot', { today: today });
    ok('a2', JSON.stringify(bb).indexOf('"costPrice"') >= 0 && (bb.prices || []).length === 1, '公司领导 qBoot 照旧带进价、指导价');
  }
  // a3 暂估只数在库批、未计价吨、待核
  {
    const pb = await page('b', INV);
    const a = specOf(pb, A), b = specOf(pb, B);
    ok('a3', a && a.estCount === 0 && a.est === false, Φ('Φ16 暂估批已卖光，暂估 0 批（实得 ' + (a && a.estCount) + '）'));
    ok('a3', b && b.unpricedW === '30.000' && b.unpriced === 1 && pb.data.total.unpricedW === '40.000', 'Φ18 未计价 1 批、30.000 吨，页合计未计价 40.000 吨（含 Φ22 10 吨）（实得 ' + (b && b.unpricedW) + '／' + pb.data.total.unpricedW + '）');
    const pe = await page('bE', INV, {}, { mod: (act, x) => { if (act === 'qBoot' && x && x.unitCostInv && x.unitCostInv.rem && x.unitCostInv.rem.all) { delete x.unitCostInv.rem.all[A]; } if (act === 'qBoot' && x && x.unitCost && x.unitCost.rem && x.unitCost.rem.all) delete x.unitCost.rem.all[A]; return x; } });
    const ae = specOf(pe, A);
    // 问1166 旧：ae.amt === '待核' && ae.avg === '待核'（占位改为「—」，并不得含 待核）
    ok('a3', ae && ae.amt === '—' && ae.avg === '—' && ae.remMiss === true && !/待核|磅差|‰/.test(String(ae.amt) + String(ae.avg)), '取价正本缺这个规格：金额、均价写「—」不写 0、不写待核（实得 ' + (ae && ae.amt) + '／' + (ae && ae.avg) + '）');
  }
  // a4 / a5 AI
  {
    seed();
    const P = require(path.join(ROOTP, 'cloudfunctions/ai/price.js'));
    const core = require(path.join(ROOTP, 'cloudfunctions/ai/core.js'));
    const asst = require(path.join(ROOTP, 'cloudfunctions/ai/assistant.js'));
    const ps = P.expandPrices(S.prices);
    const st = core.stockBySpec(S.orders, ps, today);
    ok('a4', st[C] && st[C].bal === 0 && st[C].over === 5, 'stockBySpec 出超卖规格 Φ20：在库 0、超卖 5 吨（实得 ' + JSON.stringify(st[C] || null) + '）');
    const env = { orders: async () => S.orders, prices: async () => ps, plans: async () => [] };
    const r = await asst.answer(Object.assign({}, U.b), 'holding', {}, today, env);
    // 2026-10-11 用户令②（在库货值、均价全改先进先出）：原值 18.200 万（移动加权：Φ16 (100×4100＋50×3200)÷150＝3800，40×3800＝152,000；＋Φ22 30,000）→ 新值 15.800 万。
    // 手算（剩余入库层）：Φ16 先进 100 吨@4100（指导价）、后进 50 吨@3200，出 110 吨先扣最老层——100 吨全扣光第一层、再从第二层扣 10 吨，剩 40 吨@3200 = 128,000（与 a1 批次弹层「成本层测算金额 128,000」互证）；
    // Φ18 无价 0；Φ20 超卖 0；Φ22 进 10 吨@3000 = 30,000 ＋ 10 吨无价（不摊价）；压款 = 128,000 ＋ 30,000 = 158,000 = 15.800 万；未计价 Φ18 30 吨 ＋ Φ22 10 吨 = 40 吨不变。
    ok('a5', /压款合计 15\.800 万元，另有 40\.000 吨未计价/.test(r.text) && /超卖 Φ20×9000 5\.000 吨/.test(r.text), 'AI 压款＝先进先出剩余层 15.800 万（原移动加权 18.200 万）、另 40 吨未计价、超卖单列（实得 ' + r.text + '）');
    const rs = await asst.answer(Object.assign({}, U.b), 'stock', {}, today, env);
    ok('a4', /超卖 5\.000 吨（1 个规格）/.test(rs.text) && (rs.table || []).some(x => x.规格 === C && x.超卖吨 === '5.000'), 'AI 库存问答出超卖规格、超卖吨列（实得 ' + rs.text + '）');
  }
  // a6 分公司领导封存标签
  {
    const pe = await page('bE', INV);
    ok('a6', pe.data.ucView === true && /^(截至 \d\d-\d\d|待周结)$/.test(pe.data.ucSeal || ''), '分公司领导金额旁标封存周日或「待周结」（实得 ' + pe.data.ucSeal + '）');
    const pb = await page('b', INV);
    ok('a6', pb.data.ucSeal === '', '公司领导不标（实得「' + pb.data.ucSeal + '」）');
  }
  // a7 客户存货读取失败
  {
    const pf = await page('b', INV, {}, { mod: (act, x) => { if (act === 'qCustHeld') throw new Error('读失败'); return x; } });
    ok('a7', pf.data.custHeldErr === true, 'qCustHeld 读失败 → 失败态（custHeldErr=' + pf.data.custHeldErr + '）');
    const pg = await page('b', INV);
    ok('a7', !pg.data.custHeldErr, '读成功不出失败条');
  }
  // a9 带截止日进来
  {
    const p1 = await page('b', INV, { asOf: sh(-3) });
    const p2 = await page('b', INV, { asOf: today });
    ok('a9', p1.data.nowTag === true && !p2.data.nowTag, '?asOf= 不是今天标「当前库存」，是今天不标');
  }

  console.log('RESULT ' + JSON.stringify(R));
  if (MUT) process.exit(0);

  const CASES = [
    { id: 'M1', file: 'cloudfunctions/api/index.js', from: "  if (me.role === 'keeper') {\n    const sd =", to: "  if (false) {\n    const sd =", want: ['a2'],
      // 2026-10-10 M 路 K-5：scrubOrder、qStock、qPrices 也对库管裁了（纵深），撤 qBoot 分支要连这三处一起撤才看得出 qBoot 那道闸在不在
      more: [{ file: 'cloudfunctions/api/proj.js', from: "  if (role === 'keeper') return keeperNoMoney(o);   // M 路 K-5\n", to: '' },
        { file: 'cloudfunctions/api/index.js', from: "saleAgg: me.role === 'keeper' ? [] : (sale.list || []),", to: 'saleAgg: sale.list || [],' },
        { file: 'cloudfunctions/api/index.js', from: "  if (me.role === 'keeper') return done([]);   // M 路 K-5：库管不看指导价（同 qBoot prices:[]）\n", to: '' }] },
    { id: 'M2', file: 'miniprogram/pages/inventory/index.js', from: "seeMoney: ['boss', 'admin', 'purchase', 'sales'].indexOf(r) >= 0,", to: 'seeMoney: true,', want: ['a1'] },
    { id: 'M3', file: 'miniprogram/pages/inventory/index.js', from: 'liveB.filter(b => !b.settled && b.costPrice > 0).length', to: 'g.ins.filter(b => !b.settled).length', want: ['a3'] },
    // 问1166 旧 M4 锚点：amt: remMiss && bal > 0.0005 ? '待核' : money2(amt),
    { id: 'M4', file: 'miniprogram/pages/inventory/index.js', from: "amt: remMiss && bal > 0.0005 ? '—' : money2(amt),", to: 'amt: money2(amt),', want: ['a3'] },
    { id: 'M5', file: 'cloudfunctions/ai/core.js', from: 'if (over) out[k] = {', to: 'if (false) out[k] = {', want: ['a4'] },
    { id: 'M6', file: 'cloudfunctions/ai/assistant.js', from: 'const occOf = function (x) { return Number(x.cost || 0); };', to: 'const occOf = function (x) { return x.bal * x.avg; };', want: ['a5'] },
    { id: 'M7', file: 'miniprogram/pages/inventory/index.js', from: "ucSeal: uc ? (uc.sealTo ? '截至 ' + String(uc.sealTo).slice(5) : '待周结') : '',", to: "ucSeal: '',", want: ['a6'] },
    { id: 'M8', file: 'miniprogram/pages/inventory/index.js', from: "this.setData({ custHeldW: '', occW: '', custHeldErr: true });", to: "this.setData({ custHeldW: '', occW: '' });", want: ['a7'] },
    { id: 'M10', file: 'miniprogram/pages/inventory/index.js', from: "if (a && a !== fmtToday()) this.setData({ nowTag: true });", to: '', want: ['a9'] },
    { id: 'M11', file: 'miniprogram/pages/inventory/index.wxml', from: '<text class="brk">成本层测算金额（元）</text>', to: '<text class="brk">金额（元）</text>', want: ['a1'] },
    { id: 'M11b', file: 'miniprogram/pages/inventory/index.wxml', from: '<text class="bdate">', to: '<text class="btag layer" wx:if="{{seeMoney}}">成本层</text><text class="bdate">', want: ['a1'] }
  ];
  for (const c of CASES) {
    const env = Object.assign({}, process.env, { D1113_MUT: JSON.stringify({ id: c.id, list: [{ file: c.file, from: c.from, to: c.to }].concat(c.more || []) }) });
    const o = cp.spawnSync(process.execPath, [__filename], { env: env, encoding: 'utf8', maxBuffer: 64 << 20 });
    const m = /RESULT (\{.*\})/.exec(o.stdout || '');
    const got = m ? JSON.parse(m[1]) : null;
    const red = got ? Object.keys(got).filter(k => !got[k]) : [];
    ok(c.id, got && c.want.every(k => red.indexOf(k) >= 0), '反证 ' + c.id + '（' + c.file.split('/').slice(-2).join('/') + '）应红 ' + c.want.join('、') + '，实红 ' + (red.join('、') || (got ? '无' : '子进程没跑完：' + String(o.stderr || o.stdout).slice(-300))));
  }
  console.log(bad ? '❌ d1113 ' + bad + ' 项不过' : '✅ d1113 全过（九项＋反证 ' + CASES.length + ' 条）');
  process.exit(bad ? 1 : 0);
}
function Φ(s) { return s; }
main().catch(e => { console.error(e); console.log('RESULT ' + JSON.stringify(Object.assign(R, { crash: false }))); process.exit(1); });
