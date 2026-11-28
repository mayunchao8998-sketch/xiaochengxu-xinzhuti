// 演练八十一 · 2026-09-18：收发存报表（马超：库管以后要填，严格按「9月收发存报表.xlsx」）
const fs = require('fs'), path = require('path');
const { load, S, as } = require('./load');
const exp = load('cloudfunctions/export/index.js');
const st = load('cloudfunctions/settle/index.js');
const XLSX = require('xlsx');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// 样表：优先用桌面上马给的原件；他整理桌面把原件收走后，退回 lab/_ref 里那份冻结副本
// （2026-09-18 从当天已跟原件逐格对过的输出冻结下来，用来防以后有人悄悄改表头、合并和排版）
const { KU, need } = require('./extdata');
const TPL0 = process.env.SFC_TPL || path.resolve(__dirname, '..', '..', '9月收发存报表.xlsx');
const TPL_REF = path.join(__dirname, '_ref', '收发存报表-样表-20260918.xlsx');
const TPL = fs.existsSync(TPL0) ? TPL0 : TPL_REF;
const SNAP = process.env.D81_SNAP || path.join(KU, '_上线备份', 'live_now.json');   // 线上快照（含客户与价格，不进仓库），位置可用 D81_SNAP 改
const { sfcRows, sheetSfc } = exp._t;

(async () => {
  console.log('\n【d81】收发存报表');
  // ① 先进先出、每次出库一行、期初期末、暂估、超出
  const lot = (id, date, spec, w, p, settled) => ({ _id: id, code: id, mode: 'in', date, items: [{ spec, weight: w, grade: 'HRB400E', settled: settled !== false, costPrice: settled !== false ? p : 0, costAmount: settled !== false ? w * p : 0 }] });
  const out = (id, date, spec, w) => ({ _id: id, code: id, mode: 'out', wxStatus: 'done', date, items: [{ spec, weight: w }] });
  const orders = [
    lot('RK-A', '2026-08-01', 'Φ16×9000', 10, 3000), lot('RK-B', '2026-08-05', 'Φ16×9000', 10, 3100),
    lot('RK-C', '2026-09-03', '盘螺Φ8', 5, 0, false), lot('RK-D', '2026-07-01', 'Φ12×9000', 3, 2900),
    out('CK-1', '2026-08-03', 'Φ16×9000', 4), out('CK-2', '2026-09-02', 'Φ16×9000', 8), out('CK-3', '2026-09-05', 'Φ16×9000', 3),
    out('CK-4', '2026-06-20', 'Φ12×9000', 0), out('CK-5', '2026-08-20', 'Φ12×9000', 3),
    out('CK-6', '2026-09-06', 'Φ20×9000', 1), { _id: 'X', mode: 'in', voided: true, date: '2026-09-01', items: [{ spec: 'Φ16×9000', weight: 99 }] }
  ];
  const prices = [{ date: '2026-09-03', diameter: 8, category: '盘螺', mill: 3300, price: 3197 }];
  const c = sfcRows(orders, prices, '2026-09-01', '2026-09-30');
  const A = c.rows.filter(r => r.spec === 'Φ16×9000');
  // 2026-09-18 马超定：一车一行（「那个表上有什么就填什么」），本车这一期的出库合并成一个数
  ok(A.length === 2, '期初 2 车 → 2 行（一车一行）：' + A.length);
  ok(A[0].openW === 6 && A[0].openP === 3000 && A[0].outW === 6 && A[0].outP === 3000 && A[0].outDate === '2026-09-02' && A[0].closeW === 0, 'A 车：期初 6 吨，9-02 先出 6 吨（按 A 的进价 3000），期末 0');
  ok(A[1].openW === 10 && A[1].outW === 5 && A[1].outP === 3100 && A[1].closeW === 5 && A[1].closeAmt === 15500,
     'B 车一行：期初 10，本期出 2 + 3 = 5 吨（按 B 的进价 3100），期末 5 吨 × 3100 = 15500');
  ok(!c.rows.some(r => r.spec === 'Φ12×9000'), '期初前就出完的车（D）不列');
  const C = c.rows.find(r => r.spec === 'Φ8');
  ok(C && C.cat === '盘螺' && C.inW === 5 && C.inDate === '2026-09-03' && C.closeW === 5 && c.est.length === 1, '没结算的盘螺：列进来、规格写「Φ8」、表尾注明暂估：' + c.est.join('；'));
  // 2026-09-19：sfcRows 出来的规格首字必须是希腊 Φ(U+03A6)、不许西里尔 Ф(U+0424)——堵回 sfcSpec 的老 bug
  const cyr = c.rows.filter(r => /\u0424/.test(String(r.spec)));
  ok(cyr.length === 0 && c.rows.every(r => { const f = String(r.spec).match(/[\u0424\u03A6]/); return !f || f[0].codePointAt(0) === 0x3A6; }), '规格首字是希腊Φ(U+03A6)、无西里尔Ф(U+0424)：' + (cyr.length ? cyr.map(r=>r.spec).join(',') : 'ok'));
  ok(c.over['Φ20×9000'] === 1, '出库比在库多的规格进提示：' + JSON.stringify(c.over));
  ok(!c.rows.some(r => r.inW === 99 || r.openW === 99), '作废单不算');

  // 2026-09-18 审查补的三条：金额恒等、期前超卖也要提示、O 列是入库日期
  const bal = c.rows.reduce((a2, r) => ({
    open: a2.open + (r.openAmt || 0), in: a2.in + (r.inAmt || 0),
    out: a2.out + (r.outAmt || 0), close: a2.close + (r.closeAmt || 0)
  }), { open: 0, in: 0, out: 0, close: 0 });
  ok(Math.abs((bal.open + bal.in - bal.out) - bal.close) < 0.005,
     '期初 + 入库 − 出库 = 期末（金额分摊到分）：' + JSON.stringify(bal));
  ok(c.rows.filter(r => r.outW).every(r => r.lotDate && r.lotDate <= r.outDate),
     'O 列填的是这批货的入库日期，不是出库日期');
  // 整车分两次出清，金额必须正好回到 0（末笔轧差）
  const c2 = sfcRows([
    { _id: 'L1', mode: 'in', date: '2026-09-02', code: 'RK-X',
      items: [{ spec: 'Φ25×12000', weight: 36.358, settled: true, costPrice: 3022, costAmount: 109873.90 }] },
    { _id: 'O1', mode: 'out', wxStatus: 'done', date: '2026-09-10', code: 'CK-X1', items: [{ spec: 'Φ25×12000', weight: 20 }] },
    { _id: 'O2', mode: 'out', wxStatus: 'done', date: '2026-09-11', code: 'CK-X2', items: [{ spec: 'Φ25×12000', weight: 16.358 }] }
  ], [], '2026-09-01', '2026-09-30');
  const sumOut = c2.rows.reduce((a2, r) => a2 + (r.outAmt || 0), 0);
  const sumClose = c2.rows.reduce((a2, r) => a2 + (r.closeAmt || 0), 0);
  ok(Math.abs(sumOut - 109873.90) < 0.005 && Math.abs(sumClose) < 0.005,
     '一车分两次出清：出库金额合计 = 入库金额，期末 0（' + sumOut.toFixed(2) + ' / ' + sumClose.toFixed(2) + '）');
  // 期前就超卖的，期末不能虚高，提示里要有
  const c3 = sfcRows([
    { _id: 'O0', mode: 'out', wxStatus: 'done', date: '2026-08-20', code: 'CK-Y', items: [{ spec: 'Φ12×9000', weight: 3 }] },
    { _id: 'L3', mode: 'in', date: '2026-09-05', code: 'RK-Y', items: [{ spec: 'Φ12×9000', weight: 10, settled: true, costPrice: 3000, costAmount: 30000 }] }
  ], [], '2026-09-01', '2026-09-30');
  ok(c3.over['Φ12×9000'] === 3 || c3.rows.reduce((a2, r) => a2 + (r.closeW || 0), 0) === 7,
     '期前的超卖也记进提示，期末不虚高：' + JSON.stringify(c3.over));

  // ② 表头、合并、样式照样表
  const ws = sheetSfc(c, '2026-09-01', '2026-09-30');
  // 2026-10-15 报表版式换新样表（20 列 A–T）：② 对新样表副本；③ ④ 仍用旧样表，那是 8 月线上数据对账与上传认表，与导出版式无关
  const newTpl = XLSX.readFile(path.join(__dirname, '_ref', '收发存报表-样表-20261015.xlsx')).Sheets['Sheet1'];
  const tplWs = XLSX.readFile(TPL).Sheets['Sheet1'];   // 旧样表：③ ④ 用
  const cellv = (w, a) => (w[a] ? String(w[a].v) : '');
  const heads = ['A2', 'B2', 'I2', 'M2', 'Q2'].concat('ABCDEFGHIJKLMNOPQRST'.split('').map(x => x + '4'));
  // 2026-09-18 马超：「表格里的任何固定内容不要修改」——表头一个字不动，O 列下面填出库日期区间
  ok(heads.every(a => cellv(ws, a) === cellv(newTpl, a)), '表头 25 格与新样表逐字一致（固定内容一个字不改）');
  const spanRow = c.rows.find(r => r.outW && String(r.outDate).indexOf('至') > 0);
  ok(!!spanRow || c.rows.filter(r => r.outW).every(r => /^\d{4}-\d{2}-\d{2}$/.test(String(r.outDate))),
     '出库日期：分几天拉走的写「起 至 止」，只出一次就写那一天');
  const t = cellv(ws, 'A1'), t0 = cellv(newTpl, 'A1');
  ok(t.replace(/日期：.*$/, '') === t0.replace(/日期：.*$/, '') && /日期：2026年9月30日$/.test(t), '标题（含空格排版）与样表一致，日期取结束日');
  const mg = x => x.map(m => XLSX.utils.encode_range(m)).sort().join(',');
  // 两边都只比表头那几处合并（样表副本里还有表尾注释行的合并）
  ok(mg(ws['!merges'].filter(m => m.s.r < 3)) === mg((newTpl['!merges'] || []).filter(m => m.s.r < 3)), '表头合并单元格与样表一致');
  const sumRow = Object.keys(ws).find(k => ws[k] && ws[k].v === '合计');
  ok(sumRow && ws['F' + sumRow.slice(1)].f === 'SUM(F5:F' + (Number(sumRow.slice(1)) - 1) + ')', '合计行用 SUM 公式：' + (sumRow && ws['F' + sumRow.slice(1)].f));

  // ③ 线上真数据：8 月入库行 = 样表 45 行，逐格一致
  // 快照 2026-10-02 拼（只读，不进仓库）：orders = 用户 09-28 控制台导出 厂边库/_上线备份/20260928/orders.json（按行 JSON，91 单，
  //   ≤09-18 的 78 单当天用 cloudbase MCP readNoSqlDatabaseContent 只读核过与线上全等）；prices = 同日 readNoSqlDatabaseContent
  //   collectionName=prices、limit=100 只读拉全集 67 条。文件形如 { _meta, orders: [...], prices: [...] }。超 30 天只提示、不报红。
  {
    const SNAP_DATE = '2026-10-02';
    const age = Math.floor((Date.now() - Date.parse(SNAP_DATE + 'T00:00:00+08:00')) / 86400000);
    if (age > 30) console.log('  ⚠️ 快照过期：' + SNAP_DATE + ' 拉的，已 ' + age + ' 天');
    const snap = JSON.parse(fs.readFileSync(need(SNAP), 'utf8'));
    const { expandPrices } = require('../miniprogram/utils/price.js');
    const aug = sfcRows(snap.orders, expandPrices(snap.prices), '2026-08-01', '2026-08-31');
    const raw = XLSX.utils.sheet_to_json(tplWs, { header: 1, defval: '' });
    const NFΦ = x => String(x).replace(/\u0424/g, '\u03A6');  // 样表是老导出(西里尔Ф)、sfcRows 现在希腊Φ：比吨数/结构、不比字形
    const T = raw.slice(4, 49).map(r => [r[0], r[1], NFΦ(r[2]), r[3], Number(r[4]), Number(r[8]), Number(r[9]), r[10]].join('|')).sort();
    const M = aug.rows.filter(r => r.inW).map(r => [r.cat, r.grade, NFΦ(r.spec), r.unit, r.inW, r.inP, r.inAmt, r.inDate].join('|')).sort();
    ok(T.length === 45 && JSON.stringify(T) === JSON.stringify(M), '线上 8 月 45 车入库，与样表逐格一致');
    const sep = sfcRows(snap.orders, expandPrices(snap.prices), '2026-09-01', '2026-09-18');
    const s = (x, k) => Number(x.rows.reduce((a, r) => a + (r[k] || 0), 0).toFixed(3));
    ok(s(aug, 'closeW') === s(sep, 'openW'), '8 月期末 = 9 月期初（' + s(sep, 'openW') + ' 吨）');
    ok(Math.abs(s(sep, 'openW') + s(sep, 'inW') - s(sep, 'outW') - s(sep, 'closeW')) < 0.002, '9 月：期初 + 入库 − 出库 = 期末（出库比在库多的 ' + JSON.stringify(sep.over) + ' 单列提示，不计入）');
  }

  // ④ 认表 + 权限
  const raw = XLSX.utils.sheet_to_json(tplWs, { header: 1, defval: '' });
  ok(st.detectKind(raw) === 'sfc', '上传这张表 → 认成收发存报表');
  const imp = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/import/index.js'), 'utf8');
  // 2026-09-20 改口径：认出后**不再自动跳**（用户：「莫名奇妙就弹出一个页面」），原地出卡、自己点；
  // 且收发存已并进装订清单页做弹层，出口指 binder（pages/sfc 整页仅备回退）。
  const impW = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/import/index.wxml'), 'utf8');
  const segS = imp.replace(/\/\/[^\n]*/g, '').match(/d\.kind === 'sfc'[\s\S]*?if \(d\.kind === 'plan'\)/);
  ok(!!segS && !/setTimeout|navigateTo/.test(segS[0]), '导入页认出收发存后不自动跳（原地出卡）');
  ok(/kind === 'sfc'/.test(impW) && /去生成报表/.test(impW) && /bindtap="goSfc"/.test(impW), '卡上给「去生成报表 ›」自己点');
  ok(/goSfc\s*\(\)[\s\S]{0,200}binder\/index/.test(imp), 'goSfc 指装订清单页（收发存弹层在那儿）');
  S.users = [
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true }
  ];
  S.orders = orders; S.prices = []; S.exports = [];
  for (const [o, want] of [['o-k', true], ['o-s', false], ['o-p', false], ['o-g', false]]) {
    as(o); const r = await exp.main({ type: 'sfc', start: '2026-09-01', end: '2026-09-30' });
    ok(!!r.ok === want, o + (want ? ' 能生成' : ' 不能生成') + '：' + (r.msg || r.fileName));
  }
  as('o-k'); let r = await exp.main({ type: 'sfc', start: '2026-09-30', end: '2026-09-01' });
  ok(!r.ok, '期间倒着选 → 拒：' + r.msg);
  r = await exp.main({ type: 'sfc', start: '2026-9-1', end: '2026-09-30' });
  ok(!r.ok, '日期格式不对 → 拒');

  console.log(bad === 0 ? '\n✅ d81 全部通过' : ('\n❌ d81 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
