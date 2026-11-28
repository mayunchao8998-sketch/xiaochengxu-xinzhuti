// d1654 · 2026-10-10 隔离审查（审核代定 56）：分公司业务经理导库存台账，逐日导拼不出当天进价
//   c1 分公司业务经理（电商分公司）：单日（入库日）台账「本期入库」吨照印，「在库均价」「本期采购金额」与合计钱格留空
//   c2 科室业务经理同上；c3 公司领导单位业务经理、公司领导、物采钱格照出（不回退），库管整列不出
//   c4 反证：D1654_MUT=1（业务经理钱格又留空）必须红；本脚本自己起子进程验
// 用法：node lab/d1654_ledger_branch_sales_nomoney.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D1654_MUT || '';
const EXD = path.join(__dirname, '../cloudfunctions/export');
const SRC = fs.readFileSync(path.join(EXD, 'index.js'), 'utf8');
const tmp = [];
process.on('exit', () => tmp.forEach(f => { try { fs.unlinkSync(f); } catch (e) {} }));
let newPath = 'cloudfunctions/export/index.js';
if (MUT) {
  // 问736 起业务经理金额全开（含集采、本部：划界只看行不看列，审核 11-07 裁）；反证＝把业务经理钱格又留空，下面 c1／c5 的「钱格照出」必须红
  const a = "const branchSales = false;";
  if (SRC.indexOf(a) < 0) { console.log('锚点没找到'); process.exit(3); }
  const f = path.join(EXD, '_d1654_mut.js'); fs.writeFileSync(f, SRC.replace(a, "const branchSales = _role === 'sales';")); tmp.push(f);
  newPath = 'cloudfunctions/export/_d1654_mut.js';
}
process.env.D1500_REVERT = '';
const C = require('./d1500_common'); const { seed, ok, S, U, as, today } = C;
const L = require('./load');
const XLSX = require('xlsx-js-style');
const files = {};
L.stub.uploadFile = async o => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const ex = L.load(newPath, { drop: [L.FORMAL_OFF] });
async function grid(who, ev) {
  as(U[who]._openid);
  const r = await ex.main(ev);
  if (!r || !r.ok) return { err: (r && r.msg) || '失败' };
  const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' });
  return { g: XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }) };
}
const Y = today.slice(0, 4), A = 'Φ16×9000', D0 = Y + '-03-05';
const inn = (id, d, w, p) => ({ _id: id, code: id, mode: 'in', voided: false, date: d, party: '供应商', createTime: new Date(), totalWeight: w, totalPieces: 1, settleStatus: 'settled', items: [{ spec: A, weight: w, pieces: 1, settled: true, costPrice: p, amount: w * p }] });
function data() { seed(); S.orders = [inn('i1', Y + '-03-01', 10, 3000), inn('i2', D0, 1, 3122)]; }
const EV = { type: 'ledger', start: D0, end: D0 };
const money = g => { const h = g[3]; const iA = h.indexOf('该批进价（元/吨）'), iB = h.indexOf('本期采购金额（元）'); const r = g.find(x => x[1] === A) || []; const t = g.find(x => x[0] === '合计') || []; return { iA, iB, r, t, inIdx: h.indexOf('本期入库（吨）') }; };
(async () => {
  if (!U.e2) U.e2 = Object.assign({}, U.e, { _id: 'e2', _openid: 'o-e2', orgUnit: '综合科室' });
  for (const [w, nm] of [['e', '分公司业务经理'], ['e2', '科室业务经理']]) {
    data(); if (!S.users.find(u => u._id === U[w]._id)) S.users.push(Object.assign({}, U[w]));
    const r = await grid(w, EV);
    if (r.err) { ok('c1', false, nm + '：' + r.err); continue; }
    const m = money(r.g);
    ok('c1', m.iA >= 0 && m.iB >= 0 && m.r[m.iB] === 3122, nm + '单日台账（问736 起业务经理金额全开）：该批进价「' + m.r[m.iA] + '」本期采购金额「' + m.r[m.iB] + '」照出');
    ok('c1', m.r[m.inIdx] === 1, nm + '：本期入库吨照印 ' + m.r[m.inIdx]);
    ok('c1', m.t[m.iB] === 3122, nm + '：合计行钱格照出 ' + m.t[m.iB]);
  }
  for (const [w, nm, has] of [['s', '公司领导单位业务经理', true], ['b', '公司领导', true], ['p', '物采', true], ['k', '库管', false]]) {
    data(); const r = await grid(w, EV);
    if (r.err) { ok('c3', false, nm + '：' + r.err); continue; }
    const m = money(r.g);
    // 问869-16：库管（无金额）本期采购金额、该批进价整列不出（不再是空格）
    ok('c3', has ? (typeof m.r[m.iB] === 'number' && m.r[m.iB] > 0) : (m.iB < 0 && m.iA < 0), nm + '：本期采购金额「' + m.r[m.iB] + '」' + (has ? '照出' : '整列不出'));
  }
  for (const [ui, unit] of ['集采分公司', '物资贸易总部'].entries()) {   // c5 寄存账单位业务经理：钱格、进货日期列照出；行只限本单位账（别家寄存、自营的单不进来＝行越界为反证）
    data(); S.orders.forEach(o => { o.stockOwner = unit; o.items.forEach(it => { it.costAmount = it.amount; }); });
    const other = unit === '集采分公司' ? '物资贸易总部' : '集采分公司';
    S.orders.push(Object.assign(inn('x1', D0, 7, 3999), { stockOwner: other }), Object.assign(inn('x2', D0, 5, 3888), { stockOwner: '' }));
    S.orders.slice(-2).forEach(o => o.items.forEach(it => { it.costAmount = it.amount; }));
    const wk = 'cs' + ui; U[wk] = Object.assign({}, U.e, { _id: wk, _openid: 'o-' + wk, orgUnit: unit }); S.users.push(Object.assign({}, U[wk]));
    const r = await grid(wk, EV);
    if (r.err) { ok('c5', false, unit + '业务经理：' + r.err); continue; }
    const m = money(r.g);
    ok('c5', m.r[m.iB] === 3122, unit + '业务经理：本期采购金额「' + m.r[m.iB] + '」照出');
    ok('c5', r.g[3].indexOf('进货日期') >= 0, unit + '业务经理：进货日期列照出');
    ok('c5', m.r[m.inIdx] === 1, unit + '业务经理：本期入库只算本单位账 ' + m.r[m.inIdx] + '（别家 7、自营 5 不进来）');
  }
  if (!MUT) {
    const q = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D1654_MUT: '1' }), encoding: 'utf8' });
    ok('c4', q.status !== 0 && /❌/.test(q.stdout), '反证 把业务经理钱格又留空：变红（退出码 ' + q.status + '，红 ' + (q.stdout.match(/❌/g) || []).length + ' 处）');
  }
  C.done('d1654' + (MUT ? '（反证，应红）' : ''));
})();
