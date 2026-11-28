// d2260 · 2026-10-16 N19 库存页：可卖、库龄分档、库龄排序、物采缺货提示
//   手算（今天为 T）：
//     Φ12×9000 入库 8 吨(T-100)、6 吨(T-70)、6 吨(T-30)，共 20 吨；未来出库 5 吨（业务经理）＋2 吨（公司领导）→ 占用 7.000 可卖 13.000，最老库龄 100 天（>90 红）
//     Φ8盘螺   入库 10 吨(T-90)，今天出库 1 吨（不算未来、不占用）→ 在库 9.000 占用 0.000 最老库龄 90 天（61~90 琥珀）
//     Φ16×9000 入库 4 吨(T-45)；未来出库 6 吨 → 占用 6.000 在库 4.000 缺货 2.000，可卖 −2.000
//     库龄分档（取最新批起累加到结存吨）：30 天内 6.000（T-30 恰为 30 天进此档）、31~60 天 4.000、61~90 天 15.000（盘螺 9 ＋ T-70 的 6）、90 天以上 8.000，合计 33.000
//     货值（均价 3000）：1.800／1.200／4.500／2.400 万元，合计 9.900
//     合计：占用 13.000、可卖 20.000（33.000−13.000）
//   岗位：公司领导（admin）出分档＋货值、行上最老库龄／货值；业务经理（sales）占用／可卖、分档无货值，占用取服务端全库（自己手里只有自己 5 吨）；物采（purchase）缺货提示、缺货行排最前；库管不出
//   反证：D2260_REVERT=1..7 内存替换（1 占用不取服务端、2 占用含今天、3 分档边界 30 天、4 不排库龄、5 缺货不前置、6 业务经理收回货值（问736 前口径）、7 手里没有 futOut 时不自算，8 首卡占用格标签换回无色点旧写法／领导被排除）→ 应红；锚点没找到退出码 3
// 用法：node lab/d2260_n19_inventory_sellable_age.js
const fs = require('fs'), path = require('path');
const REV = process.env.D2260_REVERT ? Number(process.env.D2260_REVERT) : 0;
const UNDO = {
  1: ['miniprogram/pages/inventory/index.js', "if (boot.stock && Array.isArray(boot.stock.futOut)) {", "if (false) {"],
  2: ['cloudfunctions/api/index.js', "date: _.gt(stDay) })\n      .match(SA.ownerQ(_, ''))\n      .unwind('$items')\n      .group({ _id: '$items.spec', w:", "date: _.gte(stDay) })\n      .match(SA.ownerQ(_, ''))\n      .unwind('$items')\n      .group({ _id: '$items.spec', w:"],
  3: ['miniprogram/pages/inventory/index.js', "const ag = daysBetween(b.date), bi = ag <= 30 ? 0", "const ag = daysBetween(b.date), bi = ag < 30 ? 0"],
  4: ['miniprogram/pages/inventory/index.js', "if (age) { const d = Number(b.sp.ageNum)", "if (false) { const d = Number(b.sp.ageNum)"],
  5: ['miniprogram/pages/inventory/index.js', "if (pur) { const d = (b.sp.short", "if (false) { const d = (b.sp.short"],
  // 6 旧原文（问736 后作废）：['miniprogram/pages/inventory/index.js', "v: (n19L && ageV[i] > 0)", "v: (ageV[i] > 0)"],
  6: ['miniprogram/pages/inventory/index.js', "(r19 === 'boss' || r19 === 'admin' || r19 === 'sales')", "(r19 === 'boss' || r19 === 'admin')"],   // 问1000 尾：业务经理收回货值（回到问736 之前）必须被抓
  7: ['miniprogram/pages/inventory/index.js', "          orders.forEach(o => {\n            if (o.mode !== 'out' || o.voided === true", "          [].forEach(o => {\n            if (o.mode !== 'out' || o.voided === true"],
  8: ['miniprogram/pages/inventory/index.wxml', '<text class="hgk cd cd-occ">占用（吨）</text>', '<text class="hgk">占用（吨）</text>'],
};
if (REV) {
  const u = UNDO[REV], orig = fs.readFileSync;
  const doit = (t) => { if (t.indexOf(u[1]) < 0) { console.log('反证锚点没找到：' + REV); process.exit(3); } return t.split(u[1]).join(u[2]); };
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    const fp = typeof f === 'string' ? f.replace(/\\/g, '/') : '';
    if (!fp || !fp.endsWith(u[0])) return s;
    const t = doit(String(s));
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  const M = require('module'), js = M._extensions['.js'];
  M._extensions['.js'] = function (mod, filename) {
    if (!filename.replace(/\\/g, '/').endsWith(u[0])) return js(mod, filename);
    mod._compile(doit(orig.call(fs, filename, 'utf8')), filename);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const ROOTP = path.join(__dirname, '..');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const U = {
  a: { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  s: { _id: 's', _openid: 'o-s', name: '贸易经理', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  p: { _id: 'p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  k: { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '公司领导' }
};
function seed() {
  const T0 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  const base = { voided: false, party: '建龙供应商甲', truck: '晋M12345', createTime: T0, warehouse: '一号库', orgUnit: '公司领导' };
  const inn = (id, d, spec, w, p, c) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: d, totalWeight: w, totalPieces: p,
    items: [{ spec: spec, weight: w, pieces: p, settled: true, costPrice: c, costAmount: c * w }] }, base);
  const out = (id, d, spec, w, p, who, unit) => ({ _id: id, code: 'CK-' + id, mode: 'out', wxStatus: 'done', voided: false, date: d, party: 'FAKE_客户甲', customerName: 'FAKE_客户甲', truck: '晋A00001',
    salesOpenid: who, orgUnit: unit, totalWeight: w, exported: true, payStatus: 'paid', warehouse: '一号库',
    items: [{ spec: spec, weight: w, pieces: p, salePrice: 4000, saleAmount: w * 4000 }], wenxiBills: [], logs: [], createTime: T0 });
  S.orders = [
    inn('i1', sh(-100), 'Φ12×9000', 8, 80, 3000), inn('i2', sh(-70), 'Φ12×9000', 6, 60, 3000), inn('i3', sh(-30), 'Φ12×9000', 6, 60, 3000),
    inn('i4', sh(-90), 'Φ8盘螺', 10, 2, 3000), inn('i5', sh(-45), 'Φ16×9000', 4, 40, 3000),
    out('o1', sh(3), 'Φ12×9000', 5, 50, 'o-s', '贸易分公司'), out('o2', sh(5), 'Φ12×9000', 2, 20, 'o-a', '公司领导'),
    out('o3', sh(2), 'Φ16×9000', 6, 60, 'o-a', '公司领导'), out('o4', today, 'Φ8盘螺', 1, 0, 'o-a', '公司领导')];
  S.prices = [];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'uc_week_snap', 'weekly_reports', 'customer_stock_ledger'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const api = load('cloudfunctions/api/index.js');
const W = globalThis.wx;
W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }), fields: () => ({ exec: cb => { if (typeof cb === 'function') cb([null]); } }) }), in: function () { return this; } });
W.pageScrollTo = () => {};
W.getDeviceInfo = () => ({ platform: 'ios', benchmarkLevel: 50 });
async function page(key, role, opt) {
  seed();
  const openid = U[key]._openid;
  W._store = { user_role: role };
  const me = Object.assign({}, U[key]);
  let pending = 0;
  const call = async (a, d) => { pending++; try { as(openid); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); if (opt && opt.noFut && x.data && x.data.stock) delete x.data.stock.futOut; return x.data; } finally { pending--; } };
  const pg = mkPage('pages/inventory/index.js', { call: call, alert: () => {}, askNotice: async () => true, me: me, fetchMe: async () => me });
  pg.onLoad && pg.onLoad({}); pg.onShow && pg.onShow();
  const end = Date.now() + 8000; let idle = 0;
  while (idle < 4) { await new Promise(r => setTimeout(r, 5)); idle = pending === 0 ? idle + 1 : 0; if (Date.now() > end) throw Error('页面云调用没排空'); }
  return pg;
}
const rows = pg => { const a = []; (pg.data.houses || []).forEach(h => (h.specs || []).forEach(sp => a.push(sp))); return a; };
const rowOf = (pg, re) => rows(pg).filter(sp => re.test(sp.spec))[0];
const order = pg => rows(pg).map(sp => String(sp.spec).match(/\d+/)[0]).join(',');
async function main() {
  // ── 公司领导（admin）
  let pg = await page('a', 'admin');
  const A = rowOf(pg, /12/), B = rowOf(pg, /盘螺/), C = rowOf(pg, /16/);
  ok('N19.a.在库', A && A.bal === '20.000' && B.bal === '9.000' && C.bal === '4.000', '三个规格在库 ' + [A && A.bal, B && B.bal, C && C.bal] + '（手算 20.000／9.000／4.000）');
  ok('N19.a.占用', A.occ === '7.000' && B.occ === '0.000' && C.occ === '6.000', '占用 ' + [A.occ, B.occ, C.occ] + '（手算 7.000／0.000／6.000；今天的出库不占用）');
  ok('N19.a.最老库龄', A.ageNum === 100 && A.ageTone === 'red' && B.ageNum === 90 && B.ageTone === 'amb' && C.ageNum === 45 && C.ageTone === '', '最老库龄 ' + [A.ageNum, B.ageNum, C.ageNum] + ' 染色 ' + [A.ageTone, B.ageTone, C.ageTone] + '（手算 100 红／90 琥珀／45 无）');
  ok('N19.a.分档吨', pg.data.ages.map(x => x.w).join() === '6.000,4.000,15.000,8.000', '库龄分档吨 ' + pg.data.ages.map(x => x.w) + '（手算 6.000,4.000,15.000,8.000）');
  ok('N19.a.分档货值', pg.data.ages.map(x => x.v).join() === '1.800,1.200,4.500,2.400', '分档货值（万元）' + pg.data.ages.map(x => x.v) + '（手算 1.800,1.200,4.500,2.400）');
  ok('N19.a.合计', pg.data.n19.occ === '13.000' && pg.data.n19.worthWan === '9.900' && pg.data.n19L === true, '合计占用 ' + pg.data.n19.occ + '、货值 ' + pg.data.n19.worthWan + ' 万元（手算 13.000／9.900）');
  ok('N19.a.默认序', order(pg) === '12,16,8', '默认行序 ' + order(pg) + '（螺纹按直径、盘螺在后）');
  pg.setSort({ currentTarget: { dataset: { m: 'age' } } });
  ok('N19.a.库龄序', order(pg) === '12,8,16' && pg.data.sortAge === true, '库龄 ↓ 行序 ' + order(pg) + '（手算 100、90、45 天）');
  pg.setSort({ currentTarget: { dataset: { m: 'def' } } });
  ok('N19.a.回默认', order(pg) === '12,16,8', '点回默认 ' + order(pg));
  // 服务端没带 futOut（旧云函数）时按本页手里的单据自算：公司领导手里有全部出库单
  const pgN = await page('a', 'admin', { noFut: true });
  ok('N19.a.自算', rowOf(pgN, /12/).occ === '7.000' && rowOf(pgN, /盘螺/).occ === '0.000' && rowOf(pgN, /16/).occ === '6.000', '旧云函数没带 futOut：页面自算占用 ' + rows(pgN).map(x => x.occ) + '（手算 7.000,6.000,0.000 的各规格）');
  // 搜索后合计跟着筛
  pg.onSearch({ detail: { value: '16' } });
  ok('N19.a.搜索合计', pg.data.n19.occ === '6.000' && pg.data.n19.shortN === 1, '搜「16」后占用合计 ' + pg.data.n19.occ + '（手算 6.000）');
  // ── 业务经理
  pg = await page('s', 'sales');
  const sA = rowOf(pg, /12/), sC = rowOf(pg, /16/);
  ok('N19.s.占用全库', sA && sA.occ === '7.000' && sA.sell === '13.000' && sA.sellNeg === false, '业务经理占用 ' + (sA && sA.occ) + ' 可卖 ' + (sA && sA.sell) + '（手算 7.000／13.000；自己手里只有 5 吨，其余 2 吨来自服务端全库）');
  ok('N19.s.缺货行', sC && sC.short === true && sC.sellNeg === true && sC.sell === '2.000', '16 规格占用>在库：可卖 −' + (sC && sC.sell) + '（手算 −2.000）');
  // 旧判据原文（问736 d15f06c40「所有金额对业务经理开放（只看）」后，业务经理 n19L 为真、分档带货值，旧口径「业务经理不带货值」作废）：
  //   ok('N19.s.合计', pg.data.n19.occ === '13.000' && pg.data.n19.sell === '20.000' && !pg.data.n19L, '合计占用 ' + pg.data.n19.occ + ' 可卖 ' + pg.data.n19.sell + '（手算 13.000／20.000）');
  //   ok('N19.s.无货值', pg.data.ages.length === 4 && pg.data.ages.every(x => x.v === ''), '业务经理分档不带货值：' + JSON.stringify(pg.data.ages.map(x => x.v)));
  // 现行（问1000 尾）：业务经理与领导同样出分档货值与合计货值（只看），占用／可卖不变
  ok('N19.s.合计', pg.data.n19.occ === '13.000' && pg.data.n19.sell === '20.000' && pg.data.n19L === true && pg.data.n19.worthWan === '9.900', '合计占用 ' + pg.data.n19.occ + ' 可卖 ' + pg.data.n19.sell + ' 货值 ' + pg.data.n19.worthWan + '（手算 13.000／20.000／9.900；问736 业务经理看全部金额）');
  ok('N19.s.有货值', pg.data.ages.length === 4 && pg.data.ages.map(x => x.v).join() === '1.800,1.200,4.500,2.400', '业务经理分档带货值（问736）：' + JSON.stringify(pg.data.ages.map(x => x.v)));
  // ── 物采
  pg = await page('p', 'purchase');
  ok('N19.p.缺货块', pg.data.n19P === true && pg.data.shorts.length === 1 && pg.data.shorts[0].gap === '2.000' && pg.data.shorts[0].bal === '4.000' && pg.data.shorts[0].occ === '6.000', '缺货提示 ' + JSON.stringify(pg.data.shorts) + '（手算 在库 4.000 占用 6.000 缺口 2.000）');
  ok('N19.p.缺货前置', order(pg) === '16,12,8', '缺货规格排最前，行序 ' + order(pg) + '（默认序为 12,16,8）');
  ok('N19.p.顶部', pg.data.n19.shortN === 1 && pg.data.n19.shortW === '2.000' && pg.data.ages.length === 0, '顶部缺货规格 ' + pg.data.n19.shortN + ' 个、缺口 ' + pg.data.n19.shortW + ' 吨；物采不出库龄分档');
  // ── 库管：不涉及
  pg = await page('k', 'keeper');
  ok('N19.k.不出', pg.data.n19On === false && pg.data.ages.length === 0 && pg.data.shorts.length === 0, '库管不出可卖、分档、缺货提示');
  // ── 界面：视图结构与 .lite
  const wx = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/inventory/index.wxml'), 'utf8');
  const ss = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/inventory/index.wxss'), 'utf8');
  ok('N19.ui.结构', /库龄分档/.test(wx) && /30 天内|k\}\}/.test(wx) && /缺货提示/.test(wx) && /class="sortrow"/.test(wx) && />库龄 ↓</.test(wx), '库龄分档、缺货提示、默认／库龄 ↓ 排序条都在页面里');
  ok('N19.ui.货值只领导', /n19L && sp\.worthWan/.test(wx) && /n19L && n19\.worthWan/.test(wx), '行上、合计的货值只在 n19L（公司领导、运维）下出');
  // 问108-22：领导也看占用／可卖（hero 数格不再排除 n19L），且占用不重复出现
  ok('N19.ui.领导占用可卖', !/n19On && !n19P && !n19L/.test(wx) && /n19On && !n19P && !total\.overWeight\}\}"><text class="hgk cd cd-occ">占用/.test(wx) && /n19On && !n19P && !total\.overWeight\}\}"><text class="hgk cd cd-stock">可卖/.test(wx) && (wx.match(/<text class="hgk cd cd-occ">占用（吨）<\/text>/g) || []).length === 1 && (wx.match(/<text class="hgk(?: cd cd-occ)?">占用<\/text>/g) || []).length === 0 && !/\{\{n19\.occ\}\} 吨/.test(wx), '库存页首卡：领导（n19L）与业务经理同样出「占用」「可卖」，占用格只一个（问396-A 起标签带类别色点 cd cd-occ／cd-stock，按新类名钉；不带点的旧写法不再认）');
  ok('N19.ui.lite', /\.lite \.n19card[^}]*\}/.test(ss) && /\.lite \.n19card,\.lite \.shortblk[^{]*\{[^}]*backdrop-filter:none/.test(ss) && /\.lite \.r\.tint-red\{ background:#EEECE7/.test(ss), '.lite 帧：分档卡、缺货块、行染色实底无模糊（行为灰底）');
  const ageKeys = ['30 天内', '31~60 天', '61~90 天', '90 天以上'];
  const jsSrc = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/inventory/index.js'), 'utf8');
  ok('N19.ui.档名', ageKeys.every(k => jsSrc.indexOf(k) >= 0), '四档名称与预览一致');
  ok('N19.ui.无圆点串', wx.replace(/<!--[\s\S]*?-->/g, '').split('\n').filter(l => /n19|sortrow|shortblk|agrid/.test(l)).every(l => l.indexOf('·') < 0), '新增数格不用「·」串');
  console.log(bad ? '\n❌ 有 ' + bad + ' 项没过' : '\n✅ d2260 全过');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.log('❌ 崩：' + (e && e.stack || e)); process.exit(1); });
