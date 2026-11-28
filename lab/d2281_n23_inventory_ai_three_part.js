// d2281 · 2026-10-16 N23 库存页 AI 说明三段式：额度快到红线／超卖／对清单批量查（问题 → 依据 ≤3 数格 → 下一步胶囊）
//   手算：在库成本 Φ12 20 吨＋Φ8 9 吨＋Φ16 4 吨＋Φ20/Φ25 各被出光 = 33 吨 × 3000 = 9.900 万元（超卖部分 FIFO 夹 0，不进存货占用）
//     额度 11 万 → 已用 9.900 万、占 90%（≥85% 红线）→ 「预付额度只剩 1.600 万元，快到红线」；额度 9 万 → 超出 0.900 万；额度 50 万 → 不出卡
//     超卖：Φ20 入 3 吨出 6.2 吨多 3.200 吨；Φ25 入 1 吨出 2 吨多 1.000 吨 → 取最大一个 Φ20
//   岗位：运维有额度卡＋超卖卡；业务经理（sales）无额度只有超卖卡；闻喜库、客户一张不出。
//   反证：D2281_MUT 内存替换，逐条撤掉后本演练必须变红。
// 用法：node lab/d2281_n23_inventory_ai_three_part.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2281_MUT ? JSON.parse(process.env.D2281_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync, doit = (f, t) => { MUT.list.forEach(u => { if (f.endsWith(u.file)) { if (t.indexOf(u.from) < 0) { console.log('反证锚点没找到：' + u.file); process.exit(3); } t = t.split(u.from).join(u.to); } }); return t; };
  fs.readFileSync = function (f) { const s = orig.apply(fs, arguments); const fp = typeof f === 'string' ? f.replace(/\\/g, '/') : ''; if (!fp || !MUT.list.some(u => fp.endsWith(u.file))) return s; const t = doit(fp, String(s)); return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t); };
  const M = require('module'), js = M._extensions['.js'];
  M._extensions['.js'] = function (mod, filename) { const fp = filename.replace(/\\/g, '/'); if (!MUT.list.some(u => fp.endsWith(u.file))) return js(mod, filename); mod._compile(doit(fp, orig.call(fs, filename, 'utf8')), filename); };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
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
  const out = (id, d, spec, w, p, who, unit) => ({ _id: id, code: 'CK-' + id, mode: 'out', voided: false, date: d, party: 'FAKE_客户甲', customerName: 'FAKE_客户甲', truck: '晋A00001',
    salesOpenid: who, orgUnit: unit, totalWeight: w, exported: true, payStatus: 'paid', warehouse: '一号库',
    items: [{ spec: spec, weight: w, pieces: p, salePrice: 4000, saleAmount: w * 4000 }], wenxiBills: [], wxStatus: 'done', logs: [], createTime: T0 });   // 问363：出库以闻喜库填的数为准，wxStatus done＝已填，才核减库存
  S.orders = [
    inn('i1', sh(-100), 'Φ12×9000', 8, 80, 3000), inn('i2', sh(-70), 'Φ12×9000', 6, 60, 3000), inn('i3', sh(-30), 'Φ12×9000', 6, 60, 3000),
    inn('i4', sh(-90), 'Φ8盘螺', 10, 2, 3000), inn('i5', sh(-45), 'Φ16×9000', 4, 40, 3000),
    out('o1', sh(3), 'Φ12×9000', 5, 50, 'o-s', '贸易分公司'), out('o2', sh(5), 'Φ12×9000', 2, 20, 'o-a', '公司领导'),
    out('o3', sh(2), 'Φ16×9000', 6, 60, 'o-a', '公司领导'), out('o4', today, 'Φ8盘螺', 1, 0, 'o-a', '公司领导'),
    inn('i6', sh(-60), 'Φ20×9000', 3, 30, 3000), inn('i7', sh(-60), 'Φ25×9000', 1, 10, 3000),
    out('o5', sh(-10), 'Φ20×9000', 6.2, 62, 'o-a', '公司领导'), out('o6', sh(-9), 'Φ25×9000', 2, 20, 'o-a', '公司领导')];
  S.prices = [];
  S.millstock = [{ _id: 'CONFIG', fundLimit: LIMIT }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'uc_week_snap', 'weekly_reports', 'customer_stock_ledger'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
let LIMIT = 1500000;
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
const rd = f => fs.readFileSync(path.join(ROOTP, f), 'utf8');
const N23 = require('../miniprogram/pages/inventory/n23.js');
const ids = pg => (pg.data.n23Cards || []).map(c => c.id).join(',');
async function main() {
  LIMIT = 130000;
  let pg = await page('a', 'admin');
  const cap = (pg.data.n23Cards || []).filter(c => c.id === 'cap')[0], ov = (pg.data.n23Cards || []).filter(c => c.id === 'over')[0];
  ok('N23.额度.标题', cap && cap.title === '预付额度只剩 1.600 万元，快到红线', '额度卡标题（实得 ' + (cap && cap.title) + '）');
  ok('N23.额度.数格', cap && cap.cells.map(c => c.l + ':' + c.n + (c.u || '')).join('|') === '额度:13.000万元|已使用:11.400万元|存货占用:9.900万元', '三个数格：标签只写名字，单位跟在数字后面（实得 ' + (cap && cap.cells.map(c => c.l + ':' + c.n + (c.u || '')).join('|')) + '）');
  ok('N23.额度.胶囊', cap && cap.opts.map(o => o.t + ':' + o.a).join() === '看压得最久的规格:age,看待审采购:approve', '两颗胶囊');
  ok('N23.超卖.标题', ov && ov.title === 'Φ20×9000 出库比入库多 3.200 吨', '超卖卡取最大一个（实得 ' + (ov && ov.title) + '）');
  ok('N23.超卖.数格', ov && ov.cells.map(c => c.n).join('|') === '3.000|6.200|3.200' && ov.opts.length === 1 && ov.opts[0].t === '看这个规格的出入库', '入库／出库／超卖三格＋一颗胶囊（实得 ' + (ov && ov.cells.map(c => c.n).join('|')) + '）');
  ok('N23.顺序', ids(pg) === 'cap,over', '额度卡在前、超卖卡在后：' + ids(pg));
  ok('N23.不标推荐', !/推荐/.test(JSON.stringify(pg.data.n23Cards)), '不标「推荐」');
  // 胶囊动作
  const nav = [];
  globalThis.wx.navigateTo = o => { nav.push(['nav', o.url]); }; globalThis.wx.switchTab = o => { nav.push(['tab', o.url]); };
  const tap = (id, j) => pg.n23Act({ currentTarget: { dataset: { i: String((pg.data.n23Cards || []).map(c => c.id).indexOf(id)), j: String(j) } } });
  tap('cap', 0); ok('N23.胶囊.库龄', pg.data.sortAge === true, '「看压得最久的规格」＝本页按库龄排');
  nav.length = 0; tap('cap', 1); ok('N23.胶囊.审批', JSON.stringify(nav) === '[["nav","/pages/approve/index"]]', '「看待审采购」去审批页（实得 ' + JSON.stringify(nav) + '）');
  nav.length = 0; tap('over', 0);
  { const oc = (pg.data.n23Cards || []).filter(c => c.id === 'over')[0], sp = oc && oc.opts[0].spec;   // 问837：流水二级页（navigateTo，左上返回回本页）＋规格筛选，不再 switchTab 丢上下文
    ok('N23.胶囊.流水', !!sp && JSON.stringify(nav) === JSON.stringify([['nav', '/pages/list-tool/index?spec=' + encodeURIComponent(sp)]]), '「看这个规格的出入库」去流水二级页并带规格 ' + sp + '（实得 ' + JSON.stringify(nav) + '）'); }
  // 搜索时不显示
  const wxml = rd('miniprogram/pages/inventory/index.wxml').replace(/<!--[\s\S]*?-->/g, ''), wxss = rd('miniprogram/pages/inventory/index.wxss'), js = rd('miniprogram/pages/inventory/index.js');
  ok('N23.模板', /<block wx:if="\{\{!kw && n23Cards\.length\}\}">/.test(wxml) && wxml.indexOf('n23Cards') < wxml.search(/class="cap/) , '搜索时收起；卡在额度卡之前');
  // 额度 9 万 → 超额
  LIMIT = 90000; pg = await page('a', 'admin');
  const c2 = (pg.data.n23Cards || [])[0];
  ok('N23.超额', c2 && c2.id === 'cap' && c2.title === '预付额度已超出 2.400 万元', '超额时改说超出（实得 ' + (c2 && c2.title) + '）');
  // 额度 50 万 → 无额度卡
  LIMIT = 500000; pg = await page('a', 'admin');
  ok('N23.充足', ids(pg) === 'over', '额度充足不出额度卡（实得 ' + ids(pg) + '）');
  // 其他岗位
  LIMIT = 130000; pg = await page('s', 'sales');
  ok('N23.业务经理', ids(pg) === 'cap,over', '业务经理（问736 起额度只看）额度卡在前、超卖卡在后（实得 ' + ids(pg) + '）');
  pg = await page('p', 'purchase');
  ok('N23.物采', ids(pg).indexOf('cap') < 0, '物采不出额度卡（实得 ' + ids(pg) + '）');
  pg = await page('a', 'wenxi');
  ok('N23.闻喜库', ids(pg) === '', '闻喜库一张不出（实得 ' + ids(pg) + '）');
  pg = await page('a', 'guest');
  ok('N23.客户', ids(pg) === '', '客户一张不出（实得 ' + ids(pg) + '）');
  // 纯函数
  const lc = N23.lookupCard(12, 9);
  ok('N23.清单.数', lc.title === '清单认出 12 项规格，9 项对上结存' && lc.cells.map(c => c.l + ':' + c.n).join('|') === '认出（项）:12|对上结存（项）:9|没货（项）:3' && lc.cells[2].cls === 'dn', '认出 12／对上 9／没货 3（实得 ' + lc.cells.map(c => c.n).join('|') + '）');
  // 2026-10-17 退回项 4：有没认出的行 -> 「N 行里有 M 行没认出规格」＋「按这个格式再查 ›」
  const lu = N23.lookupCard(12, 9, 3);
  ok('N23.清单.没认出', lu.title === '清单 15 行里有 3 行没认出规格' && lu.cells.map(c => c.l + ':' + c.n).join('|') === '认出（行）:12|对上结存（行）:9|没认出（行）:3' && lu.cells[2].cls === 'dn' && lu.opts.length === 1 && lu.opts[0].t === '按这个格式再查' && lu.opts[0].a === 'again' && lu.src === '清单文件、库存结存', '3 行没认出：标题带总行数、三格、一颗「按这个格式再查」、出处（实得 ' + lu.title + '）');
  ok('N23.清单.全认出无胶囊', N23.lookupCard(12, 9, 0).opts.length === 0 && N23.lookupCard(12, 9).opts.length === 0, '全认出时不出「按这个格式再查」');
  ok('N23.清单.无货不染2', N23.lookupCard(5, 5).cells[2].cls === '' && N23.lookupCard(0, 0) === null, '没货 0 项不染红；一项没认出不出卡');
  const lf = N23.lookupFail();
  ok('N23.清单.失败', lf.title === '清单里没认出规格' && lf.opts.length === 1 && lf.opts[0].t === '按这个格式再查' && lf.opts[0].a === 'again', '没认出规格：一颗「按这个格式再查」');
  // 页面清单流程
  LIMIT = 500000; pg = await page('a', 'admin');
  const W = globalThis.wx; let reply;
  W.cloud = { uploadFile: async () => ({ fileID: 'f1' }), callFunction: async () => ({ result: reply }) };
  W.showLoading = () => {}; W.hideLoading = () => {};
  reply = { ok: true, rows: [], total: 4, hit: 3 }; await pg.lkRun('p.xlsx', 'a.xlsx', false);
  ok('N23.清单.页面', pg.data.lkCard && pg.data.lkCard.title === '清单认出 4 项规格，3 项对上结存', '查完页面挂出清单卡');
  pg.lkReset();
  const fakeRows = ['Φ12×9000', 'Φ14×9000', 'Φ16×9000', 'Φ18×9000', 'Φ20×9000', 'Φ22×9000', 'Φ25×9000', 'Φ28×9000', 'Φ32×9000'].map((l, i) => ({ label: l, has: i < 8, stock: i < 8 ? 10 + i : 0, others: [], hasOther: false }));
  reply = { ok: true, rows: fakeRows, total: 9, hit: 8, unknown: 3 }; await pg.lkRun('p.xlsx', 'a.xlsx', false);
  ok('N23.清单.页面没认出', pg.data.lkCard && pg.data.lkCard.id === 'lk' && pg.data.lkCard.title === '清单 12 行里有 3 行没认出规格' && pg.data.lkCard.opts[0].a === 'again' && pg.data.lkRows.every(r => r.label), '页面带 3 行没认出：挂「按这个格式再查」，且每行都有规格名（实得 ' + (pg.data.lkCard && pg.data.lkCard.title) + '）');
  pg.lkReset();
  // 2026-10-17 退回项 1、2：吨一律 3 位；服务端回 unknown／unknownRows，没认出的行进列表。真云函数桩：3 行没认出的清单
  const lrw = N23.lookupRows([{ label: 'Φ12×9000', has: true, stock: 18.6, others: [{ spec: 'Φ12×12000', weight: 2.5 }], hasOther: false }], [{ row: 4 }]);
  ok('N23.吨三位', lrw[0].stock === '18.600' && lrw[0].others[0].weight === '2.500' && lrw[1].unk === true&& lrw[1].note === '第 4 行　无规格' && lrw[1].label === '(空)', '旧数 18.6 在页面补成 18.600、其他定尺 2.500；没认出行「(空) 第 4 行　无规格」');
  {
    const XLSX = require('xlsx-js-style'), stl = load('cloudfunctions/settle/index.js');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['规格', '吨'], ['Φ12×9000', 1], ['螺纹钢三级', 5], ['Φ16×9000', 2], ['Φ99×9000', 1], ['备注 3 车', 3], ['', '']]), 'S');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    stub.downloadFile = async () => ({ fileContent: buf });
    S.__env = 'cloud-test';
    as('o-s');
    const srv = await stl.main({ action: 'lookupStock', fileID: 'cloud://cloud-test.bucket/lookup/q.xlsx' });
    ok('N23.云函数.unknown', srv && srv.ok === true && srv.unknown === 3 && JSON.stringify(srv.unknownRows) === '[{"row":3},{"row":5},{"row":6}]' && srv.total === 2, '真云函数桩：3 行没认出（表头不算、空行不算）→ unknown:3、行号 3／5／6（实得 ' + JSON.stringify(srv && { ok: srv.ok, unknown: srv.unknown, rows: srv.unknownRows, total: srv.total, msg: srv.msg }) + '）');
    as('o-a'); pg = await page('a', 'admin');
    reply = srv; await pg.lkRun('p.xlsx', 'a.xlsx', false);
    const uk = pg.data.lkRows.filter(r => r.unk);
    ok('N23.云函数.页面', pg.data.lkCard && pg.data.lkCard.title === '清单 5 行里有 3 行没认出规格' && pg.data.lkCard.opts[0].t === '按这个格式再查' && uk.length === 3 && uk[0].note === '第 3 行　无规格' && pg.data.lkRows.filter(r => !r.unk).every(r => /^\d+\.\d{3}$/.test(String(r.stock))), '页面：出「按这个格式再查」胶囊、3 条没认出行、认出行吨数全是 3 位（实得 ' + (pg.data.lkCard && pg.data.lkCard.title) + '）');
    ok('N23.清单行.结存', /item\.has \? '结存 ' \+ item\.stock : '无货'/.test(wxml) && /\.lk \.rspec\{[^}]*font-weight:600/.test(rd('miniprogram/pages/inventory/index.wxss')), '清单行照预览：规格加粗、右边写「结存 X」（吨数三位由 lookupRows 给）；没货写「无货」');
    // 2026-10-17 审核补：清单自带吨数。只对 Excel、只认表头含「吨／重量」的列；同规格多行相加；没有这一列或列名不含吨／重量（如「数量(件)」）不取
    const runX = async aoa => {
      const w2 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(w2, XLSX.utils.aoa_to_sheet(aoa), 'S');
      const b2 = XLSX.write(w2, { type: 'buffer', bookType: 'xlsx' }); stub.downloadFile = async () => ({ fileContent: b2 });
      return stl.main({ action: 'lookupStock', fileID: 'cloud://cloud-test.bucket/lookup/q2.xlsx' });
    };
    as('o-s');
    const sq = await runX([['规格', '净重'], ['Φ12×9000', 10.5], ['Φ16×9000', '3'], ['Φ12×9000', 8.1], ['Φ20×9000', '']]);
    const byL = r => (r && r.rows || []).reduce((m, x) => (m[x.label] = x, m), {});
    ok('N23.清单吨数.取到', sq.ok && byL(sq)['Φ12×9000'].qty === 18.6 && byL(sq)['Φ16×9000'].qty === 3 && !('qty' in byL(sq)['Φ20×9000']), '有「净重」列：同规格两行相加 18.6、字符串 3 按数转、空格不给 qty（实得 ' + JSON.stringify(sq.rows && sq.rows.map(x => [x.label, x.qty])) + '）');
    const sn = await runX([['规格', '备注'], ['Φ12×9000', 10.5], ['Φ16×9000', 3]]);
    ok('N23.清单吨数.无吨列', sn.ok && sn.rows.every(x => !('qty' in x)), '没有吨／重量列：一律不给 qty');
    const sj = await runX([['规格', '数量(件)'], ['Φ12×9000', 120], ['Φ16×9000', 80]]);
    ok('N23.清单吨数.件不误取', sj.ok && sj.rows.every(x => !('qty' in x)), '表头「数量(件)」不含吨也不含重量：不误取');
    const si = await runX([['规格', '吨'], ['Φ12×9000', 1.2346]]);
    ok('N23.清单吨数.三位', si.ok && si.rows[0].qty === 1.235, '吨数保留 3 位（实得 ' + si.rows[0].qty + '）');
    as('o-a'); pg = await page('a', 'admin');
    reply = sq; await pg.lkRun('p.xlsx', 'a.xlsx', false);
    ok('N23.清单吨数.页面', pg.data.lkRows.find(r => r.label === 'Φ12×9000').qty === '18.600' && pg.data.lkRows.find(r => r.label === 'Φ20×9000').qty === '' && /<text class="rnote" wx:elif="\{\{item\.qty\}\}">清单 \{\{item\.qty\}\} 吨<\/text>/.test(wxml), '页面：qty 补成 18.600，规格后面写「清单 18.600 吨」，没 qty 的行不写');
    pg.lkReset();
    ok('N23.云函数.模板', /wx:key="k"/.test(wxml) && /item\.unk \? '没认出'/.test(wxml) && /class="rnote" wx:if="\{\{item\.unk\}\}"/.test(wxml), '模板：没认出行显示备注和「没认出」');
    pg.lkReset();
  }
  ok('N23.清单.重选', pg.data.lkCard === null, '重选后清单卡清掉');
  reply = { ok: false, msg: '没认出钢筋规格，请按格式' }; await pg.lkRun('p.xlsx', 'a.xlsx', false);
  ok('N23.清单.失败页', pg.data.lkCard && pg.data.lkCard.id === 'lkf', '认不出规格挂失败卡');
  pg.n23Act && pg.lkReset(); ok('N23.清单.再查', pg.data.lkCard === null, '「按这个格式再查」＝清掉重选');
  reply = { ok: false, msg: '网络不好' }; await pg.lkRun('p.xlsx', 'a.xlsx', false);
  ok('N23.清单.别的失败', pg.data.lkCard === null, '别的失败不挂卡');
  ok('N23.清单.位置', /lkCard/.test(wxml) && wxml.indexOf('lkCard') < wxml.indexOf('lk-err') + 2000, '清单卡在逐行对照之上');
  const lr = (wxss.match(/\.lite \.n23c[^{]*\{[^}]*\}/) || [''])[0], lp = (wxss.match(/\.lite \.n23p\{[^}]*\}/) || [''])[0];
  ok('N23.lite', /(^|[^-])backdrop-filter:none/.test(lr) && /(^|[^-])backdrop-filter:none/.test(lp) && !/blur\(/.test(lr + lp), '.lite 实底无模糊');
  const nb = N23.build({ limitWan: '13.000', usedWan: '11.400', stockWan: '9.900', leftWan: '1.600', warn: true, over: false }, [], { n19On: false });
  const wx2 = rd('miniprogram/pages/inventory/index.wxml').replace(/<!--[\s\S]*?-->/g, '');
  ok('N23.位置', wx2.indexOf('n23Cards') < wx2.indexOf('class="n19card"') && wx2.indexOf('n23Cards') < wx2.indexOf('class="searchbar"') && wx2.indexOf('class="hero') < wx2.indexOf('n23Cards'), '额度红线卡紧贴在库合计卡之下、库龄分档和搜规格之前');
  ok('N23.卡头', (wx2.match(/<view class="n23t"><text class="n23b">!<\/text><text class="n23g">\{\{[a-zA-Z.]+\}\}<\/text><text class="n23ai">提示<\/text><\/view>/g) || []).length === 3 && wx2.indexOf('n23ai">AI<') < 0, '三处卡头都是「!」小圆标＋标签＋右上角「提示」徽章，规则文案不冒称 AI（问108-P 7）');
  // 问062-站-inventory 预览通过：N23 胶囊改次要白玻璃（V2-17），不再按卡色染；›、.lite 实底不变
  ok('N23.胶囊›', /\.n23p::after\{[^}]*content:''[^}]*-webkit-mask:var\(--zf\)/.test(wxss) && /\.n23p\{[^}]*rgba\(252,252,250,\.92\)[^}]*var\(--in\)|\.n23p\{[^}]*var\(--in\)[^}]*rgba\(252,252,250,\.92\)/.test(wxss) && !/\.lite \.n23ai\{[^}]*#43464A/.test(wxss) && !/出处 › \{\{(c|lkCard)\.src\}\}/.test(require('fs').readFileSync(path.join(__dirname,'..','miniprogram/pages/inventory/index.wxml'),'utf8')) && /\.lite \.n23p\{[^}]*backdrop-filter:none/.test(wxss), '胶囊染卡色玻璃、字后带箭头图标（--zf）；.lite 实底无模糊');
  ok('N23.单位跟数字', /<text class="n23u" wx:if="\{\{x\.u\}\}">\{\{x\.u\}\}<\/text>/.test(wx2) && /\.n23u\{[^}]*font-size:var\(--fs-1\)/.test(wxss), '数格单位小字跟在数字后');
  ok('N23.无库龄功能', nb.length === 1 && nb[0].opts.map(o => o.a).join() === 'approve', '库龄功能没开时额度卡只有「看待审采购」（实得 ' + nb[0].opts.map(o => o.a) + '）');
  ok('N23.无圆点串', wxml.split('\n').filter(l => /n23/.test(l)).every(l => l.indexOf('·') < 0) && !/#fff\b|#FFFFFF/i.test(wxss.slice(wxss.indexOf('.n23c{'))), '新增部分不用「·」串、不用纯白');
  console.log(bad ? '\n❌ d2281 ' + bad + ' 处不对' : '\n✅ d2281 全过');
  process.exitCode = bad ? 1 : 0;
}
const I_ = 'miniprogram/pages/inventory/', N_ = I_ + 'n23.js';
const MUTS = [
  ['红线条件拿掉', N_, "(cap.warn || cap.over)", "true"],
  ['超卖取最小', N_, "b.over - a.over ||", "a.over - b.over ||"],
  ['超出还说快到红线', N_, "cap.over ? '预付额度已超出 '", "false ? '预付额度已超出 '"],
  ['额度卡缺看待审采购', N_, "opts.push({ t: '看待审采购', a: 'approve' });", ""],
  ['库龄胶囊不看开关', N_, "if (o.n19On) opts.push", "if (true) opts.push"],
  ['超卖多一颗', N_, "opts: [{ t: '看这个规格的出入库', a: 'flow', spec: String(ov.spec || '') }] });", "opts: [{ t: '看这个规格的出入库', a: 'flow', spec: String(ov.spec || '') }, { t: '通知库管', a: 'flow' }] });"],
  ['没货等于对上', N_, "const miss = Math.max(0, total - hit);", "const miss = hit;"],
  ['清单失败没胶囊', N_, "opts: [{ t: '按这个格式再查', a: 'again' }] }", "opts: [] }"],
  ['闻喜库也出卡', I_ + 'index.js', "(r19 === 'wenxi' || r19 === 'guest') ? []", "false ? []"],
  ['审批胶囊跳错', I_ + 'index.js', "'/pages/approve/index', { what: '审批页'", "'/pages/mine/index', { what: '审批页'"],
  ['库龄胶囊不排序', I_ + 'index.js', "if (o.a === 'age') this.goAge();", "if (o.a === 'age') void 0;"],
  ['重选不清卡', I_ + 'index.js', "lkTotal: 0, lkHit: 0, lkCard: null });", "lkTotal: 0, lkHit: 0 });"],
  ['查完不挂卡', I_ + 'index.js', "lkCard: N23.lookupCard(d.total, d.hit, d.unknown) });", "});"],
  ['卡没放在额度卡前', I_ + 'index.wxml', '<block wx:if="{{!kw && n23Cards.length}}">', '<block wx:if="{{false}}">'],
  ['.lite 卡带模糊', I_ + 'index.wxss', ".lite .n23c,.lite .n23-cap,.lite .n23-over,.lite .n23-lk,.lite .n23-lkf{ background:#FAF8F4; backdrop-filter:none;", ".lite .n23c,.lite .n23-cap,.lite .n23-over,.lite .n23-lk,.lite .n23-lkf{ background:#FAF8F4; backdrop-filter:blur(9px);"],
  ['不读没认出行数', I_ + 'index.js', "N23.lookupCard(d.total, d.hit, d.unknown)", "N23.lookupCard(d.total, d.hit)"],
  ['没认出不给再查', N_, "src: '清单文件、库存结存', opts: [{ t: '按这个格式再查', a: 'again' }] };", "src: '清单文件、库存结存', opts: [] };"],
  ['单位放回标签', N_, "{ l: '额度', n: cap.limitWan, u: '万元', cd: 'quota' }", "{ l: '额度 万元', n: cap.limitWan, cd: 'quota' }"],
  ['单位不渲染', I_ + 'index.wxml', '<text class="n23u" wx:if="{{x.u}}">{{x.u}}</text>', ''],
  ['清单吨数不认重量列', 'cloudfunctions/settle/index.js', "/吨|重/.test(String(c))", "/吨/.test(String(c))"],
  ['清单吨数认数量列', 'cloudfunctions/settle/index.js', "/吨|重/.test(String(c))", "/吨|重|数量/.test(String(c))"],
  ['清单吨数同规格不相加', 'cloudfunctions/settle/index.js', "(qtyByLabel[rt[0].label] || 0) + Number(qv)", "Number(qv)"],
  ['清单吨数图片也取', 'cloudfunctions/settle/index.js', "if (Object.prototype.hasOwnProperty.call(qtyByLabel, q.label)) out.qty", "if (true) out.qty"],
  ['清单吨数取不到补零', 'cloudfunctions/settle/index.js', "if (Object.prototype.hasOwnProperty.call(qtyByLabel, q.label)) out.qty = Number(qtyByLabel[q.label].toFixed(3));", "out.qty = Number((qtyByLabel[q.label] || 0).toFixed(3));"],
  ['清单吨数不写三位', N_, "qty: (r.qty === undefined || r.qty === null) ? '' : T3(r.qty),", "qty: (r.qty === undefined || r.qty === null) ? '' : r.qty,"],
  ['清单行不显示清单吨数', 'miniprogram/pages/inventory/index.wxml', '<text class="rnote" wx:elif="{{item.qty}}">清单 {{item.qty}} 吨</text>', ''],
  ['清单行不写结存', 'miniprogram/pages/inventory/index.wxml', "(item.has ? '结存 ' + item.stock : '无货')", "(item.has ? item.stock + ' 吨' : '无货')"],
  ['清单规格不加粗', 'miniprogram/pages/inventory/index.wxss', ".lk .rspec{ flex:1; min-width:0; font-size:var(--fs-3); font-weight:600;", ".lk .rspec{ flex:1; min-width:0; font-size:var(--fs-3);"],
  ['吨不补三位', N_, "const T3 = x => { const n = Number(x); return isFinite(n) ? n.toFixed(3) : String(x); };", "const T3 = x => x;"],
  ['没认出行不进列表', I_ + 'index.js', "N23.lookupRows(d.rows, d.unknownRows)", "N23.lookupRows(d.rows, [])"],
  ['服务端不回unknown', 'cloudfunctions/settle/index.js', "unknown: unknownRows.length, unknownRows: unknownRows.slice(0, 200)", "unknownRows: unknownRows.slice(0, 200)"],
  ['服务端不数没认出行', 'cloudfunctions/settle/index.js', "&& !reqSpecTokens(cellsOf).length) unknownRows.push", "&& false) unknownRows.push"],
  ['库龄卡锚点改名（位置断言失效）', I_ + 'index.wxml', '<view class="n19card" wx:if', '<view class="n19card n19x" wx:if'],
  ['卡头没有AI徽章', I_ + 'index.wxml', '<text class="n23ai">提示</text>', ''],
  ['卡头冒称AI（问108-P 7 反证）', I_ + 'index.wxml', '<text class="n23ai">提示</text>', '<text class="n23ai">AI</text>'],
  ['卡头没有小圆标', I_ + 'index.wxml', '<text class="n23b">!</text>', ''],
  ['胶囊没有›', I_ + 'index.wxss', ".n23p::after{ content:'';display:inline-block;", ".n23p::after{ content:'›';display:inline-block;"],
  ['.lite AI徽章不灰（深色胶囊复现即红）', I_ + 'index.wxss', '.lite .n23b{ background:rgba(var(--tc),.28); }', '.lite .n23b{ background:rgba(var(--tc),.28); }\n.lite .n23ai{ background:#43464A; }']
];
main().then(async () => {
  if (MUT) process.exit(bad ? 1 : 0);
  if (bad) process.exit(1);   // 库存页挂着轮询定时器，红了不显式退出会一直挂到限时被杀
  let red = 0;
  for (const [name, file, from, to] of MUTS) {
    const r = cp.spawnSync(process.execPath, [__filename], { timeout: 150000, env: Object.assign({}, process.env, { D2281_MUT: JSON.stringify({ list: [{ file, from, to }] }) }), encoding: 'utf8' });
    const isRed = r.status !== 0 && r.status !== 3;
    if (isRed) red++;
    console.log('  ' + (isRed ? '✅' : '❌') + ' 反证 ' + name + '：撤掉修复后' + (isRed ? '变红' : (r.status === 3 ? '锚点没找到' : '仍然通过')));
  }
  console.log(red === MUTS.length ? '✅ d2281 反证 ' + red + '/' + MUTS.length + ' 全红' : '❌ d2281 反证只红了 ' + red + '/' + MUTS.length);
  if (red !== MUTS.length) process.exitCode = 1;
  process.exit(process.exitCode || 0);   // 库存页挂着轮询定时器，不显式退出进程不结束（会卡住 runall）
}).catch(e => { console.log('❌ 崩：' + (e && e.stack || e)); process.exit(1); });
