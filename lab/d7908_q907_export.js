// d7908 · 问907：集采「入库单」「实提出库单」按表2 样式真导出（settle ioExport，tpl:'q907'）
// 拦在哪一层（问1091-07）：服务端导出程序（settle ioExport 的隔离／税额／FIFO／模板）；撤闸＝Q907_UNDO=<k> 逐项重跑，各自必须红（见下「反证」）。
// 桩数据走真云函数入口（settle.main）：造集采＋本部两家的入库、出库、批次 → 导出 → 拆 xlsx 断言，再交 lab/d7907_q907_tplcmp.py 逐格对模板。
// 断言：① 隔离——本部物采、本部当前单位的运维、集采物采点本部的批，都拿不到文件；集采件里没有本部的车牌／吨数
//        ② 税额公式价内拆分（入库 N =L*M/(1+M)、出库 Q =O*P/(1+P)），缓存值对得上；金额、不含税金额公式照模板
//        ③ 出库金额按入库单价 FIFO：一张出库跨两个入库行时拆两行，各取自己那行的入库时间和入库单价
//        ④ 模板字节未改：仓内模板的 sha256 ＝ 用户原件；导出件的样式、主题、共享串三个部件与模板字节一致
//        ⑤ 取不到的留空不编：没回填税率的行税率格空；没有品牌的行品牌格空
//        ⑥ 裁定①：一律表2——不带 tpl、带 tpl:'q600' 等任何值，导出的都是表2 样式（工作簿「入库单,Sheet3」、无重算标记、税额价内拆分），不留老模板入口
//        ⑦ 逐格比对脚本红项数 0
// 反证（各自必须红）：Q907_UNDO=<k> 重跑，撤掉对应一处——
//   iso：批次不再按本单位隔；tax：税额改回 M×L；fifo：出库入库时间不取入库行；tpl：ioExport 改回读老模板渲染（不带 tpl 出老样式）；rate：缺税率时编 13%；
//   s3：丢掉模板里的 Sheet3；price：出库价不取入库行价
// 末行「结果：…」。
'use strict';
const path = require('path'), fs = require('fs'), cp = require('child_process'), crypto = require('crypto');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const ROOT = path.join(__dirname, '..');
const IDX = path.join(ROOT, 'cloudfunctions/settle/index.js');
const B907 = path.join(ROOT, 'cloudfunctions/settle/iobill907.js');
const BAK = { [IDX]: fs.readFileSync(IDX, 'utf8'), [B907]: fs.readFileSync(B907, 'utf8') };
const UNDO = process.env.Q907_UNDO || '';
const MUTS = {
  iso: [[IDX, "const b = list.find(x => String(x._id) === bid && String(x.unit) === scope);", "const b = list.find(x => String(x._id) === bid);"], [IDX, ".where({ unit: scope, kind: _.in(['import', 'legacy']) })", ".where({ kind: _.in(['import', 'legacy']) })"]],
  tax: [B907, "N: { f: 'L' + R + '*M' + R + '/(1+M' + R + ')', v: tx }", "N: { f: 'M' + R + '*L' + R, v: tx }"],
  fifo: [B907, "M: s(r.lot.date), N: p,", "M: s(r.o.date), N: p,"],
  tpl: [[IDX, "require('path').join(__dirname, 'iobill-tpl907.xlsx')", "require('path').join(__dirname, 'iobill-tpl.xlsx')"], [IDX, "require('./iobill907.js').buildBook907(tpl, kind, view, meta)", "IOB.buildBook(tpl, kind, view, meta)"]],
  rate: [B907, "function rate(it) { const r = Number(it && it.taxRate); return isFinite(r) && r > 0 && r < 1 ? r : null; }", "function rate(it) { const r = Number(it && it.taxRate); return isFinite(r) && r > 0 && r < 1 ? r : 0.13; }"],
  s3: [B907, ".concat(['Sheet3']);", ".concat([]);"],
  price: [B907, "p = r ? Number(r.price || 0) : 0, rt = r ? rate(r.lot.it)", "p = r ? Number(r.lot.it.costPrice || 0) + 1 : 0, rt = r ? rate(r.lot.it)"]
};
if (UNDO) {
  const ms = MUTS[UNDO];
  if (!ms) { console.log('未知反证：' + UNDO); process.exit(2); }
  const list = Array.isArray(ms[0]) ? ms : [ms];
  list.forEach(m => {
    const cur = fs.readFileSync(m[0], 'utf8');
    if (cur.indexOf(m[1]) < 0) { console.log('撤修锚点没找到：' + UNDO); process.exit(2); }
    fs.writeFileSync(m[0], cur.replace(m[1], m[2]));
  });
}
process.on('exit', () => { if (UNDO) Object.keys(BAK).forEach(f => fs.writeFileSync(f, BAK[f])); });
let bad = 0, n = 0;
process.on('uncaughtException', e => { console.log('  ❌ 演练出错：' + (e && e.stack || e)); console.log('结果：❌ ' + (bad + 1) + ' 条不过（共 ' + (n + 1) + ' 条，含演练出错 1 条）'); process.exit(1); });

const { load, S, as } = require('./load');
const AdmZip = require('adm-zip');
const settle = load('cloudfunctions/settle/index.js');
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', BB = '物资贸易总部';
const TPL = path.join(ROOT, 'cloudfunctions/settle/iobill-tpl907.xlsx');
const TPL_SHA = '38c16e665a71aea98b9122936dfa0864347f09f585e25e20fc0c8ba058f0c61d';   // 用户给的表2 原件
const OUT = process.env.Q907_OUT || require('./_tmpclean.js').track(path.join(require('os').tmpdir(), 'd7908_q907_' + process.pid));

const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, uid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const it = (spec, heat, w, x) => Object.assign({ spec: spec, grade: 'HRB400E', heat: heat, weight: w, pieces: 0, costPrice: 0, costAmount: 0, settled: false }, x || {});
const SPEC = 'Φ25×12000';
const PRJ = '山西省/运城市/绛县志鼎十四分公司绛县中医医院新建项目';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__addThrowOn = null; S.__missing = []; S.__newGate = 'on'; S.__env = 'cloud-test'; S.__uploads = [];
  S.users = [U('jcp', 'purchase', { orgUnit: JC, name: '集采物采' }), U('bbp', 'purchase', { orgUnit: BB, name: '本部物采' }), U('a', 'admin', { name: '运维甲' })];
  const IN = (id, date, truck, items, x) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: date, truck: truck, party: '建龙', warehouse: '闻喜承岳库', stockOwner: JC, orgUnit: JC, voided: false, items: items, logs: [] }, x || {});
  const OUT_ = (id, date, truck, items, x) => Object.assign({ _id: id, code: 'CK-' + id, mode: 'out', date: date, truck: truck, party: '绛县志鼎十四分公司', projectName: PRJ, warehouse: '闻喜承岳库', stockOwner: JC, orgUnit: JC, voided: false, items: items, wxStatus: 'done', logs: [] }, x || {});
  S.orders = [
    IN('A1', '2026-10-03', '晋L1', [it(SPEC, 'HA', 12, { settled: true, costPrice: 3300, costAmount: 39600, taxRate: 0.13, factory: '建龙', truck: '晋L1' })]),
    IN('A2', '2026-10-10', '晋L2', [it(SPEC, 'HB', 8.5, { settled: true, costPrice: 3310, costAmount: 28135, truck: '晋L2' })]),   // 没回填税率、没品牌
    IN('BIN', '2026-10-04', '晋B0', [it(SPEC, 'HX', 9, { settled: true, costPrice: 2800, costAmount: 25200, taxRate: 0.09, truck: '晋B0' })], { stockOwner: BB, orgUnit: BB }),
    OUT_('O1', '2026-10-22', '晋C1', [it(SPEC, '', 15, { truck: '晋C1' })], { ticketNo: 'SJTH-202610-001' }),
    OUT_('OBB', '2026-10-22', '晋BB', [it(SPEC, '', 3, { truck: '晋BB' })], { stockOwner: BB, orgUnit: BB })
  ];
  const ln = (o, p, w, d) => ({ orderId: o, itemIndex: 0, date: d, w: w, p: p });
  S.settle_batches = [
    { _id: 'iob_j1', unit: JC, kind: 'import', at: new Date('2026-10-20T00:00:00Z'), ymd: '2026-10-20', title: '建龙结算单 10 月', dates: ['2026-10-03', '2026-10-10'], lines: [ln('A1', 3300, 12, '2026-10-03'), ln('A2', 3310, 8.5, '2026-10-10')] },
    { _id: 'iob_b1', unit: BB, kind: 'import', at: new Date('2026-10-20T00:00:00Z'), ymd: '2026-10-20', title: '建龙结算单 10 月上半月', dates: ['2026-10-04', '2026-10-04'], lines: [ln('BIN', 2800, 9, '2026-10-04')] },
    // 别家批次的行指向集采的入库单（造串单）：集采物采用别家批号也必须拿不到，靠批次按本单位隔离，不靠行恰好对不上
    { _id: 'iob_b2', unit: BB, kind: 'import', at: new Date('2026-10-21T00:00:00Z'), ymd: '2026-10-21', title: '本部串单批', dates: ['2026-10-03', '2026-10-03'], lines: [ln('A1', 3300, 12, '2026-10-03')] }
  ];
  S.oplogs = []; S.reqResults = []; S.requests = []; S.reqVerify = []; S.counters = []; S.prices = []; S.plans = [];
}
const call = (oid, ev) => { as(oid); return settle.main(Object.assign({ _fv: 2 }, ev)); };
const ex = async (who, ev) => { const b0 = (S.__uploads || []).length; const r = await call(who, Object.assign({ action: 'ioExport' }, ev)); const up = (S.__uploads || []).slice(b0); return { r: r, buf: up.length ? up[up.length - 1].content : null }; };
const say = r => r ? (r.ok ? 'ok' : '拒「' + (r.msg || '') + '」') : '无返回';

// ── xlsx 拆格：{ 表名: { 参照: { f, v } } } ＋ 原始部件字节 ──
function unpack(buf) {
  const ent = {}; new AdmZip(buf).getEntries().forEach(e => { ent[e.entryName] = e.getData(); });
  const rd = p => ent[p] ? ent[p].toString('utf8') : '';
  const wbx = rd('xl/workbook.xml'), rels = rd('xl/_rels/workbook.xml.rels');
  const ss = (rd('xl/sharedStrings.xml').match(/<si>[\s\S]*?<\/si>/g) || []).map(x => (x.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join(''));
  const sheets = {};
  (wbx.match(/<sheet [^>]*\/>/g) || []).forEach(x => {
    const name = x.match(/name="([^"]+)"/)[1], rid = x.match(/r:id="([^"]+)"/)[1];
    const tgt = rels.match(new RegExp('Id="' + rid + '"[^>]*Target="([^"]+)"'))[1].replace(/^\/?xl\//, '');
    const xml = rd('xl/' + tgt), cells = {};
    (xml.match(/<c r="[A-Z]+\d+"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []).forEach(c => {
      const ref = c.match(/r="([A-Z]+\d+)"/)[1], t = (c.match(/\st="([^"]+)"/) || [])[1];
      const f = (c.match(/<f>([\s\S]*?)<\/f>/) || [])[1], vr = (c.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      let v = null;
      if (t === 's') v = ss[Number(vr)]; else if (t === 'inlineStr') v = (c.match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1] || ''; else if (vr !== undefined) v = Number(vr);
      cells[ref] = { f: f ? f.replace(/&amp;/g, '&') : null, v: v };
    });
    sheets[name] = cells;
  });
  return { sheets: sheets, ent: ent, names: Object.keys(sheets) };
}
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 0.005;

(async () => {
  seed();
  // ── ① 隔离 ──
  const deny = [['o-bbp', { batchId: 'iob_j1', kind: 'in' }, '本部物采要集采的批'], ['o-bbp', { batchId: 'iob_b1', kind: 'in', unit: JC }, '本部物采自报集采'],
    ['o-a', { batchId: 'iob_j1', kind: 'in', unit: BB }, '运维当前单位是本部'], ['o-a', { batchId: 'iob_j1', kind: 'out' }, '运维不带当前单位'],
    ['o-jcp', { batchId: 'iob_b1', kind: 'in' }, '集采物采点本部的批'], ['o-jcp', { batchId: 'iob_b1', kind: 'out' }, '集采物采点本部的批（出库）'],
    ['o-jcp', { batchId: 'iob_b2', kind: 'in' }, '集采物采点本部的串单批（行指向集采入库单）'], ['o-jcp', { batchId: 'iob_b2', kind: 'out' }, '集采物采点本部的串单批（出库）']];
  for (const [who, x, tag] of deny) {
    const e = await ex(who, Object.assign({ tpl: 'q907' }, x));
    ok(e.r && !e.r.ok && !e.r.fileID && !e.buf, tag + '：q907 导出被拒、没生成文件：' + say(e.r));
  }
  ok((S.__uploads || []).length === 0, '被拒的调用一个文件都没生成');
  // ── 真导出 ──
  const eIn = await ex('o-jcp', { batchId: 'iob_j1', kind: 'in', tpl: 'q907', unit: JC });
  const eOut = await ex('o-jcp', { batchId: 'iob_j1', kind: 'out', tpl: 'q907' });
  const eAd = await ex('o-a', { batchId: 'iob_j1', kind: 'in', tpl: 'q907', unit: JC });
  ok(eIn.r && eIn.r.ok && !!eIn.buf && eOut.r && eOut.r.ok && !!eOut.buf, '集采物采导出入库单、实提出库单：' + say(eIn.r) + '／' + say(eOut.r));
  ok(eAd.r && eAd.r.ok && !!eAd.buf, '运维选集采后可导出：' + say(eAd.r));
  if (!eIn.buf || !eOut.buf) { console.log('结果：❌ ' + (bad || 1) + ' 条不过（共 ' + n + ' 条）'); process.exit(1); }
  const IN = unpack(eIn.buf), OUTB = unpack(eOut.buf);
  const I = IN.sheets['入库单'] || {}, O = OUTB.sheets['出库单'] || {};
  const allV = [I, O].reduce((a, sh) => a.concat(Object.keys(sh).map(k => sh[k].v)), []);
  ok(!allV.some(v => /晋B/.test(String(v))) && !allV.some(v => v === 2800) && !(I.I5 && I.I5.v === 9) && !(I.I6 && I.I6.v === 9), '集采件里没有本部的车牌、单价、吨数');
  ok(IN.names.join() === '入库单,Sheet3' && OUTB.names.join() === '出库单,Sheet3', '工作簿只留一张单据页＋模板里的空 Sheet3（' + IN.names.join('、') + '｜' + OUTB.names.join('、') + '）');

  // ── ② 入库单数据与税额公式 ──
  ok(I.A2 && I.A2.v === '存货单位：' + JC && /^编号：JC-RK-202610.*-01$/.test(I.H2 && I.H2.v) && I.A3 && I.A3.v === '仓库名称：闻喜承岳库' && I.H3 && I.H3.v === '保管单位：山晋国际贸易（海南）有限公司',
    '入库单抬头：' + [I.A2 && I.A2.v, I.H2 && I.H2.v, I.A3 && I.A3.v, I.H3 && I.H3.v].join(' ｜ '));
  ok(I.B5 && I.B5.v === '三级抗震螺纹钢' && I.C5.v === 'HRB400E' && I.D5.v === 'Φ25' && I.E5.v === '12m' && I.F5.v === '建龙' && I.G5.v === '过磅' && I.I5.v === 12 && I.J5.v === '2026-10-03' && I.K5.v === 3300 && I.P5.v === '晋L1',
    '入库单第 1 行：' + ['B', 'C', 'D', 'E', 'F', 'G', 'I', 'J', 'K', 'P'].map(c => I[c + '5'] && I[c + '5'].v).join('｜'));
  ok(I.I6 && I.I6.v === 8.5 && I.J6.v === '2026-10-10' && I.K6.v === 3310, '入库单第 2 行：重量、入库时间、单价取回填行');
  ok(I.L5.f === 'I5*K5' && I.N5.f === 'L5*M5/(1+M5)' && I.O5.f === 'L5-N5' && I.N6.f === 'L6*M6/(1+M6)', '入库单税额公式是价内拆分 =L×M÷(1+M)，金额 =I×K、不含税 =L−N：' + [I.L5.f, I.N5.f, I.O5.f].join('｜'));
  ok(!Object.keys(I).some(k => I[k].f && /^M\d+\*L\d+$/.test(I[k].f)), '入库单没有旧式 =M×L 税额公式');
  const tx5 = 12 * 3300 * 0.13 / 1.13;
  ok(near(I.L5.v, 39600) && near(I.N5.v, tx5) && near(I.O5.v, 39600 - tx5), '入库单第 1 行缓存值：金额 ' + I.L5.v + '、税额 ' + I.N5.v + '（应 ' + tx5.toFixed(2) + '）');
  ok(I.M5.v === 0.13 && (!I.M6 || I.M6.v === null || I.M6.v === '') && (!I.F6 || I.F6.v === null || I.F6.v === ''), '取不到的留空不编：第 2 行没回填税率、没品牌，税率格、品牌格空（税率「' + (I.M6 && I.M6.v) + '」品牌「' + (I.F6 && I.F6.v) + '」）');
  ok(near(I.N6.v, 0) && near(I.O6.v, 8.5 * 3310), '没税率的行税额 0、不含税金额＝金额（' + I.N6.v + '／' + I.O6.v + '）');
  ok((!I.B7 || I.B7.v === null || I.B7.v === '') && (!I.I7 || I.I7.v === null), '入库单只两行，第 3 行起全空（模板例子不留）');

  // ── ③ 出库单：FIFO 价、跨入库行拆行、税额公式 ──
  ok(O.A2 && O.A2.v === '货主：' + JC && O.I2.v === '日期：2026-10-22' && O.K2.v === '单据号：SJTH-202610-001' && O.A3.v === '提货单位：绛县志鼎十四分公司' && O.I3.v === '仓库：闻喜承岳库' && O.K3.v === '提货车号：晋C1',
    '出库单抬头：' + ['A2', 'I2', 'K2', 'A3', 'I3', 'K3'].map(c => O[c] && O[c].v).join(' ｜ '));
  ok(O.C5.v === '绛县志鼎十四分公司' && O.D5.v === '绛县中医医院新建项目' && (!O.B5 || !O.B5.v), '项目名称拆分：分公司、项目名称按同一句拆，二级单位拆不出留空');
  ok(O.E5.v === '三级抗震螺纹钢' && O.G5.v === 'Φ25' && O.H5.v === '12m' && O.J5.v === '过磅' && (!O.K5 || O.K5.v === null || O.K5.v === ''), '出库单第 1 行：品名、规格、长度、计量方式；件数留空');
  ok(O.L5.v === 12 && O.M5.v === '2026-10-03' && O.N5.v === 3300 && O.S5.v === '2026-10-22' && O.T5.v === '晋C1', '出库单第 1 行：先进先出取最早入库行 A1——吨数 12、入库时间 10-03、入库单价 3300、出库时间 10-22');
  ok(O.L6.v === 3 && O.M6.v === '2026-10-10' && O.N6.v === 3310, '出库单第 2 行：出库 15 吨跨两个入库行，余 3 吨取下一入库行 A2——入库时间 10-10、入库单价 3310');
  ok(near(O.O5.v, 12 * 3300) && near(O.O6.v, 3 * 3310), '出库金额＝入库单价×实提重量（' + O.O5.v + '、' + O.O6.v + '）');
  ok(O.O5.f === 'N5*L5' && O.Q5.f === 'O5*P5/(1+P5)' && O.R5.f === 'O5-Q5' && O.Q6.f === 'O6*P6/(1+P6)', '出库单税额公式是价内拆分 =O×P÷(1+P)，金额 =N×L、不含税 =O−Q：' + [O.O5.f, O.Q5.f, O.R5.f].join('｜'));
  ok(!Object.keys(O).some(k => O[k].f && /^P\d+\*O\d+$/.test(O[k].f)), '出库单没有旧式 =P×O 税额公式');
  ok(O.P5.v === 0.13 && (!O.P6 || O.P6.v === null || O.P6.v === ''), '出库单税率取入库行回填税率：行 1 13%，行 2 没回填就留空');
  ok(near(O.Q5.v, 12 * 3300 * 0.13 / 1.13), '出库单第 1 行税额缓存值 ' + O.Q5.v);
  ok(O.K15.f === 'SUM(K5:K14)' && O.L15.f === 'SUM(L5:L14)' && O.O15.f === 'SUM(O5:O14)' && near(O.L15.v, 15) && near(O.O15.v, 12 * 3300 + 3 * 3310), '出库单合计行公式照模板，缓存值：重量 ' + O.L15.v + '、金额 ' + O.O15.v);

  // ── ④ 模板字节未改 ──
  const tb = fs.readFileSync(TPL);
  ok(crypto.createHash('sha256').update(tb).digest('hex') === TPL_SHA, '仓内模板 iobill-tpl907.xlsx 与用户给的表2 原件字节一致（sha256）');
  const TP = unpack(tb);
  ok(['xl/styles.xml', 'xl/theme/theme1.xml', 'xl/sharedStrings.xml'].every(p => TP.ent[p] && IN.ent[p] && OUTB.ent[p] && Buffer.compare(TP.ent[p], IN.ent[p]) === 0 && Buffer.compare(TP.ent[p], OUTB.ent[p]) === 0), '导出件的样式表、主题、共享串与模板字节一致（样式一格不动）');

  // ── ⑥ 一律表2：不带 tpl、带别的 tpl 值，出的都是表2 ──
  for (const [tag, x] of [['不带 tpl', {}], ['tpl:q600（老模板标记）', { tpl: 'q600' }], ['tpl 为空串', { tpl: '' }]]) {
    for (const kind of ['in', 'out']) {
      const e = await ex('o-jcp', Object.assign({ batchId: 'iob_j1', kind: kind }, x));
      const P = e.buf ? unpack(e.buf) : null, wbx = P ? P.ent['xl/workbook.xml'].toString('utf8') : '';
      const sh = P && P.sheets[kind === 'in' ? '入库单' : '出库单'];
      const taxOk = !!sh && (kind === 'in' ? sh.N5 && sh.N5.f === 'L5*M5/(1+M5)' : sh.Q5 && sh.Q5.f === 'O5*P5/(1+P5)');
      ok(e.r && e.r.ok && !!P && P.names.join() === (kind === 'in' ? '入库单,Sheet3' : '出库单,Sheet3') && !/fullCalcOnLoad/.test(wbx) && taxOk && Buffer.compare(P.ent['xl/styles.xml'], unpack(fs.readFileSync(TPL)).ent['xl/styles.xml']) === 0,
        '裁定①' + tag + '（' + (kind === 'in' ? '入库单' : '实提出库单') + '）也出表2：工作簿 ' + (P ? P.names.join('、') : say(e.r)) + '、价内拆分税额公式、样式表与表2 模板同');
    }
  }
  { const src = fs.readFileSync(IDX, 'utf8'), seg = src.slice(src.indexOf("  // ioExport\n"), src.indexOf("async function csUnitOfCaller"));
    ok(seg.length > 200 && !/iobill-tpl\.xlsx/.test(seg) && !/IOB\.buildBook\(/.test(seg) && !/event\.tpl/.test(seg), '服务端 ioExport 里没有老模板文件、老渲染调用，也不再读 event.tpl（老模板入口断掉）'); }

  // ── ⑦ 逐格比对脚本 ──
  fs.mkdirSync(OUT, { recursive: true });
  const fi = path.join(OUT, '入库单.xlsx'), fo = path.join(OUT, '实提出库单.xlsx');
  fs.writeFileSync(fi, eIn.buf); fs.writeFileSync(fo, eOut.buf);
  const pr = cp.spawnSync('python3', [path.join(__dirname, 'd7907_q907_tplcmp.py'), fi, fo, TPL], { encoding: 'utf8', timeout: 120000 });
  const out = String(pr.stdout || ''), last = out.trim().split('\n').pop();
  ok(/^红项数 0　黄项数 \d+$/.test(last), '逐格比对脚本 d7907 末行：' + last + (/^红项数 0　/.test(last) ? '' : '\n' + out.split('\n').filter(l => /^红/.test(l)).slice(0, 8).join('\n') + String(pr.stderr || '').slice(0, 300)));
  // 黄项：造数里入库第 2 行（没税率、没品牌）、出库第 2 行（没税率、没品牌）必须被逐行列出，黄项数＝2；红项仍为 0
  const ys = out.split('\n').filter(l => /^黄 /.test(l));
  ok(last === '红项数 0　黄项数 2' && ys.length === 2 && ys.some(l => /入库单\.xlsx\/入库单 第 6 行 缺 税率、品牌/.test(l)) && ys.some(l => /实提出库单\.xlsx\/出库单 第 6 行 缺 税率、品牌/.test(l)), '缺税率／品牌的数据行记成黄项逐行列出（行号＋缺哪项）：' + ys.join('｜'));
  [fi, fo].forEach(f => { try { fs.renameSync(f, path.join(require('os').homedir(), '.Trash', 'd7908_' + process.pid + '_' + path.basename(f))); } catch (e) {} });
  console.log('结果：' + (bad ? '❌ ' + bad + ' 条不过（共 ' + n + ' 条）' : '✅ 全过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})();
