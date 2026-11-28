// d5999 · 问600：集采结算页按批导出「入库单」「实提出库单」两张 xlsx（settle 云函数 ioBatches / ioExport）
// 只看行为：造数 → 走真回填（apply，新前端带编号）→ 调 ioBatches / ioExport → 拆生成的 xlsx 逐格对样表原件（格式、公式、算出值）。桩照 d337 / d5906，不连线上。
// 审核（Fable）七条裁定逐条有断言：① 批名半月、编号 JC-RK-年月A/B、同半月第二批起加序 ② 运维放开但当前单位必须是集采 ③ 六列留空
//   ④ 直发单不进 ⑤ 上线前已回填的行补建批次（对上回填日志的一批、对不上的按半月一批） ⑥ settle_batches 只云函数读写 ⑦「查看全部」钮暂不响应
// 反证（各自必须红）：Q600_UNDO=<k> 重跑，撤掉对应一处修复——
//   gate：运维不看当前单位；pool：单据池不过 docInScope（寄存他家的单混进来）；wx：出库单不要求闻喜库填完；
//   heat：炉批号不先对（一律先进先出）；fifo：炉批号对不上不走先进先出；uniq：同半月不加序；bf：不补建旧批次；in3：入库单实收数量列不留空
//   （问658）app：漏网行不追加新批；shift：新追加批排到已有批之前使编号后移
//   （问600 人工结算行）man：人工结算行（settleBy==='manual'）混进建龙结算单批；manp：人工批去掉 iobm_ 前缀区分
//   （第二批四条裁定）snap：红冲重结后旧批不取快照、不写备注；bf1：补建对上多次回填的全归最晚一次；pcs：实提数量不看闻喜库填没填；rr：补建做过一次就不再重跑补漏；cov：补建不排除已进批的行
// 末行「结果：…」。
'use strict';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const ROOT = path.join(__dirname, '..');
const IDX = path.join(ROOT, 'cloudfunctions/settle/index.js');
const IOBF = path.join(ROOT, 'cloudfunctions/settle/iobill.js');
const B907 = path.join(ROOT, 'cloudfunctions/settle/iobill907.js');
const BAK = { [IDX]: fs.readFileSync(IDX, 'utf8'), [IOBF]: fs.readFileSync(IOBF, 'utf8'), [B907]: fs.readFileSync(B907, 'utf8') };
const UNDO = process.env.Q600_UNDO || '';
const MUTS = {
  gate: [IDX, "if (me.role === 'admin') scope = (typeof event.unit === 'string' && event.unit === CSU) ? CSU : '';", "if (me.role === 'admin') scope = CSU;"],
  pool: [IDX, "      if (!docInScope(o, scope)) return;\n      if (o.mode === 'in') ins.push(o);", "      if (o.mode === 'in') ins.push(o);"],
  wx: [IDX, "else if (o.mode === 'out' && (['kconfirm', 'done'].indexOf(String(o.wxStatus || '')) >= 0 || o.wbConfirmed === true)) outs.push(o);", "else if (o.mode === 'out') outs.push(o);"],
  heat: [IOBF, "    if (x.heat) {\n      const same", "    if (false) {\n      const same"],
  fifo: [IOBF, "      if (lot) { put(lot, x, x.m, 'heat'); lot.left -= x.m; return; }\n    }", "      if (lot) { put(lot, x, x.m, 'heat'); lot.left -= x.m; return; }\n      none.push({ o: x.o, it: x.it, idx: x.idx, m: x.m }); return;\n    }"],
  uniq: [IDX, "groups[base].forEach((id, k) => { map[id] = k ? base + (k + 1) : base; })", "groups[base].forEach((id, k) => { map[id] = base; })"],
  bf: [IDX, "  if (await ioBackfill(scope, pool, list)) list = await ioBatchList(scope);", "  if (false) list = await ioBatchList(scope);"],
  in3: [B907, "G: '过磅', H: '', I: w,", "G: '过磅', H: Number(r.it.pieces || 0), I: w,"],
  snap: [IOBF, "    const nx = ctx && ctx.next ? s(ctx.next[s(batch && batch._id) + '|' + k]) : '';", "    const nx = '';"],
  bf1: [IDX, "    const op = hit.length === 1 ? hit[0] : null;", "    const op = hit.slice().sort((a, b) => iobMs(b.t) - iobMs(a.t))[0] || null;"],
  rr: [IDX, "  if (marked && !todo.length) return false;", "  if (marked) return false;"],
  cov: [IDX, "      if (it.settleBy !== 'manual') return;\n", "      return;\n"],
  idem: [IDX, "if (String(last.b._id).indexOf('iobm_') === 0 && sameSnap) return;", "if (false) return;"],
  app: [IDX, "const nid = root + '_' + n; have[nid] = 1;", "const nid = root; have[nid] = 1;"],
  shift: [IDX, "at = new Date(nowMs + (jobK++));", "at = hist;"],
  rst: [IDX, "const keepManual = it.settleBy === 'manual' && !x._restate;", "const keepManual = it.settleBy === 'manual';"],
  ato: [IDX, "kind: 'import', at: new Date(), ymd: beijingYMD()", "kind: 'import', at: new Date(0), ymd: beijingYMD()"],
  rec: [IDX, "title: String(b.title || IOB.batchTitle(b.dates || []))", "title: String(IOB.batchTitle(iobDates((b.lines || []).map(l => ({ date: ((pool.ins.find(o => String(o._id) === String(l.orderId))) || {}).date })))))"],
  dlg: [IDX, "if (!keepManual) dl.push(", "if (true) dl.push("],
  man: [IDX, "if (x.o.items[x.i].settleBy === 'manual') {", "if (false) {"],
  manp: [IDX, "const mid = 'iobm_' + iobUnitKey(scope)", "const mid = 'iobh_' + iobUnitKey(scope)"],
  pcs: [B907, "I: s(r.lot.it.factory), J: '过磅', K: '', L: w,", "I: s(r.lot.it.factory), J: '过磅', K: Number(r.it.pieces || 0), L: w,"]
};
if (UNDO) {
  const m = MUTS[UNDO];
  if (!m) { console.log('未知反证：' + UNDO); process.exit(2); }
  if (BAK[m[0]].indexOf(m[1]) < 0) { console.log('撤修锚点没找到：' + UNDO); process.exit(2); }
  fs.writeFileSync(m[0], BAK[m[0]].replace(m[1], m[2]));
}
process.on('exit', () => { if (UNDO) Object.keys(BAK).forEach(f => fs.writeFileSync(f, BAK[f])); });
process.on('uncaughtException', e => { console.log('  ❌ 演练出错：' + (e && e.stack || e)); let b0 = 0, n0 = 0; try { b0 = bad; n0 = n; } catch (x) {}   // 反证把后续步骤弄崩时，前面已有断言红则按「条不过」收尾（含本条出错），不再只写演练出错
  console.log('结果：❌ ' + (b0 + 1) + ' 条不过（共 ' + (n0 + 1) + ' 条，含演练出错 1 条）'); process.exit(1); });

const { load, S, as, stub } = require('./load');
const AdmZip = require('adm-zip');
const XLSX = require('xlsx');
const settle = load('cloudfunctions/settle/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rid = () => 'r' + require('crypto').randomBytes(12).toString('hex');
const say = r => r ? (r.ok ? 'ok' : '拒「' + (r.msg || '') + '」') : '无返回';
const JC = '集采分公司', BB = '物资贸易总部';
const NOPE = '出入库单只给集采分公司', MISS = '没有这一批，或无权查看';
const SAMPLE = process.env.Q600_SAMPLE || '/Volumes/尿袋/草稿/问600-样表/样表.xlsx';   // 用户给的样表原件（只读比对）
const TPL = path.join(ROOT, 'cloudfunctions/settle/iobill-tpl.xlsx');
const TPL907 = path.join(ROOT, 'cloudfunctions/settle/iobill-tpl907.xlsx');
// 数据层探针：钩住 buildBook907，抓「传给模板前」的 view（入库行、出库片）和 meta（制单人等）。表2 版面不加列，「已红冲，重结见 X 批」备注和制单人不在表2 上，改在这一层断言
const CAP = [];
{ const m907 = require(B907), orig = m907.buildBook907; m907.buildBook907 = function (tpl, kind, view, meta) { CAP.push({ kind: kind, view: view, meta: meta }); return orig.apply(this, arguments); }; }
const OUTDIR = process.env.Q600_OUT || '';

// ── 云存储（照 d337）──
const FILES = {};
stub.downloadFile = async ({ fileID }) => { if (!FILES[fileID]) throw new Error('lab 云存储里没有 ' + fileID); return { fileContent: FILES[fileID] }; };
function settleBook(rows) {
  const aoa = [['建龙结算单（演练造）'], ['发货日期', '车牌', '产品名称', '材质', '规格', '数量', '含税单价', '不含税单价', '含税金额', '不含税金额']];
  rows.forEach(r => aoa.push([r.date, r.truck, r.product, 'HRB400E', r.spec, r.qty, r.price, Math.round(r.price / 1.13 * 100) / 100, Math.round(r.qty * r.price * 100) / 100, Math.round(r.qty * r.price / 1.13 * 100) / 100]));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), '山晋国际');
  const id = 'cloud://lab/settle-' + Object.keys(FILES).length + '.xlsx';
  FILES[id] = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  return id;
}

// ── 造数 ──
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, uid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const it = (spec, heat, w, x) => Object.assign({ spec: spec, grade: 'HRB400E', heat: heat, weight: w, pieces: 0, costPrice: 0, costAmount: 0, settled: false }, x || {});
const IN = (id, date, truck, items, x) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: date, truck: truck, party: '建龙', warehouse: '闻喜承岳库', stockOwner: JC, orgUnit: JC, voided: false, items: items, logs: [] }, x || {});
const OUT = (id, date, truck, items, x) => Object.assign({ _id: id, code: 'CK-' + id, showCode: 'XS-' + id, mode: 'out', date: date, truck: truck, party: '乙建设', warehouse: '闻喜承岳库', stockOwner: JC, orgUnit: JC, voided: false, items: items, logs: [] }, x || {});
const SPEC = 'Φ25×12000', COIL = '盘螺Φ8';
function base() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__addThrowOn = null; S.__missing = []; S.__newGate = 'on'; S.__env = 'cloud-test'; S.__uploads = [];
  S.users = [U('jcp', 'purchase', { orgUnit: JC, name: '集采物采' }), U('bbp', 'purchase', { orgUnit: BB, name: '本部物采' }), U('sp', 'purchase', { name: '山晋物采' }),
    U('a', 'admin', { name: '运维甲' }), U('jcs', 'sales', { orgUnit: JC }), U('jck', 'keeper', { orgUnit: JC }), U('jcb', 'boss', { orgUnit: JC })];
  S.oplogs = [{ _id: 'op-old1', t: new Date('2026-10-10T09:00:00+08:00'), act: '回填建龙结算单', reqId: 'rOLD1', objs: [] },
    { _id: 'op-old2', t: new Date('2026-10-14T09:00:00+08:00'), act: '回填建龙结算单', reqId: 'rOLD2', objs: [] }];
  S.orders = [
    // 上线前已回填（没进任何批）：L1 对得上回填日志 rOLD1；L2 编号对不上日志 → 10 月上半月一批；L3 没编号 → 10 月下半月一批
    IN('L1', '2026-10-03', '晋L1', [it(SPEC, 'HL1', 12, { settled: true, costPrice: 3300, costAmount: 39600 })], { reqTrail: ['rX', 'rOLD1'] }),
    IN('L2', '2026-10-05', '晋L2', [it(SPEC, 'HL2', 8.5, { settled: true, costPrice: 3310, costAmount: 28135 })], { reqTrail: ['rNOPE'], logs: [{ act: '结算回填', t: new Date('2026-10-12T10:00:00+08:00') }] }),
    IN('L3', '2026-10-20', '晋L3', [it(SPEC, 'HL3', 5, { settled: true, costPrice: 3320, costAmount: 16600 })]),
    // 第二批裁 4：L4 编号对上两次回填（rOLD1、rOLD2），分不出是哪次 → 按半月进「10 月上半月」那批，不许归最晚的 rOLD2（规格另取，不影响出库落位）
    IN('L4', '2026-10-08', '晋L4', [it('Φ16×9000', 'HL4', 6, { settled: true, costPrice: 3330, costAmount: 19980 })], { reqTrail: ['rOLD1', 'rOLD2'] }),
    // 这次走真回填的两张（10 月下半月）
    IN('I1', '2026-10-17', '晋A1', [it(SPEC, 'H25A', 30.123, { pieces: 60, truck: '晋A1' })]),
    IN('I2', '2026-10-18', '晋A2', [it(COIL, 'H8A', 20.5, { truck: '晋A2' })]),
    // 未结算的入库单：不进任何批
    IN('I9', '2026-10-19', '晋A9', [it(SPEC, 'H9', 6)]),
    // 他家：本部自己的、寄存在集采名下但对接单位是本部的（stockHost）、直发单
    IN('BIN', '2026-10-04', '晋B0', [it(SPEC, 'HB', 9, { settled: true, costPrice: 2800 })], { stockOwner: BB, orgUnit: BB }),
    IN('HIN', '2026-10-06', '晋H0', [it(SPEC, 'HH', 7, { settled: true, costPrice: 2900 })], { stockHost: BB }),
    Object.assign(IN('DIR', '2026-10-07', '晋D0', [it(SPEC, 'HD', 11, { settled: true, costPrice: 3000 })]), { mode: 'direct', code: 'ZF-DIR' }),
    // 出库：O1 炉批号对上 I1；O2 炉批号对不上 → 先进先出（先扣 L1 的 12，再扣 I1 的 13）；O4 闻喜库已确认、没炉批号 → 先进先出落 I2
    OUT('O1', '2026-10-22', '晋B1', [it(SPEC, 'H25A', 10, { pieces: 20, truck: '晋B1' })], { wxStatus: 'done', ticketNo: 'SJTH-202610-001' }),
    OUT('O2', '2026-10-23', '晋B2', [it(SPEC, 'ZZZ', 25)], { wxStatus: 'kconfirm' }),
    OUT('O4', '2026-10-24', '晋B4', [it(COIL, '', 4.5)], { wxStatus: '', wbConfirmed: true }),
    // 不该进的出库：闻喜库没填完、本部的、对接单位寄存（stockHost）、作废、直发
    OUT('O3', '2026-10-24', '晋B3', [it(COIL, 'H8A', 5)], { wxStatus: 'pending' }),
    OUT('OBB', '2026-10-22', '晋BB', [it(SPEC, 'H25A', 3)], { wxStatus: 'done', stockOwner: BB, orgUnit: BB }),
    OUT('OH', '2026-10-22', '晋BH', [it(SPEC, 'H25A', 7)], { wxStatus: 'done', stockHost: BB }),
    OUT('OV', '2026-10-22', '晋BV', [it(SPEC, 'H25A', 2)], { wxStatus: 'done', voided: true }),
    Object.assign(OUT('OD', '2026-10-22', '晋BD', [it(SPEC, 'H25A', 4)], { wxStatus: 'done' }), { mode: 'direct' })
  ];
  // 他单位的批（构造批号来调要拒）
  S.settle_batches = [{ _id: 'iob_bbx', unit: BB, kind: 'import', at: new Date('2026-10-20T00:00:00Z'), ymd: '2026-10-20', title: '建龙结算单 10 月上半月', dates: ['2026-10-04', '2026-10-04'], lines: [{ orderId: 'BIN', itemIndex: 0, date: '2026-10-04' }] }];
  S.reqResults = []; S.requests = []; S.reqVerify = []; S.counters = []; S.prices = []; S.plans = [];
}
const call = (oid, ev) => { as(oid); return settle.main(Object.assign({ _fv: 2 }, ev)); };
const ord = id => S.orders.find(o => o._id === id);

// ── xlsx 拆格 ──
function book(buf) {
  const ent = {}; new AdmZip(buf).getEntries().forEach(e => { ent[e.entryName] = e; });   // lab 的 adm-zip 是只读替身，只用 getEntries / getData
  const rd = p => ent[p] ? ent[p].getData().toString('utf8') : '';
  const styles = rd('xl/styles.xml');
  const ss = (rd('xl/sharedStrings.xml').match(/<si>[\s\S]*?<\/si>/g) || []).map(x => (x.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join(''));
  const xfs = styles.match(/<cellXfs count="\d+">([\s\S]*?)<\/cellXfs>/)[1].match(/<xf [^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g);
  const fonts = styles.match(/<fonts count="\d+"[^>]*>([\s\S]*?)<\/fonts>/)[1].match(/<font>[\s\S]*?<\/font>|<font\/>/g);
  const fills = styles.match(/<fills count="\d+"[^>]*>([\s\S]*?)<\/fills>/)[1].match(/<fill>[\s\S]*?<\/fill>|<fill\/>/g);
  const borders = styles.match(/<borders count="\d+"[^>]*>([\s\S]*?)<\/borders>/)[1].match(/<border[ >][\s\S]*?<\/border>|<border\/>/g);
  const nf = {}; (styles.match(/<numFmt [^>]*\/>/g) || []).forEach(x => { nf[x.match(/numFmtId="(\d+)"/)[1]] = x.match(/formatCode="([^"]*)"/)[1].replace(/&quot;/g, '"'); });
  const wbx = rd('xl/workbook.xml'), rels = rd('xl/_rels/workbook.xml.rels');
  const names = (wbx.match(/<sheet [^>]*\/>/g) || []).map(x => ({ name: x.match(/name="([^"]+)"/)[1], rid: x.match(/r:id="([^"]+)"/)[1] }));
  const sheets = names.map(s0 => {
    const tgt = rels.match(new RegExp('Id="' + s0.rid + '"[^>]*Target="([^"]+)"'))[1].replace(/^\/?xl\//, '');
    const xml = rd('xl/' + tgt);
    const cells = {};
    (xml.match(/<c r="[A-Z]+\d+"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []).forEach(c => {
      const ref = c.match(/r="([A-Z]+\d+)"/)[1], sI = Number((c.match(/\ss="(\d+)"/) || [0, 0])[1]), t = (c.match(/\st="([^"]+)"/) || [])[1];
      const f = (c.match(/<f>([\s\S]*?)<\/f>/) || [])[1];
      const vRaw = (c.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      let v = null;
      if (t === 's') v = ss[Number(vRaw)];
      else if (t === 'inlineStr') v = (c.match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1] || '';
      else if (vRaw !== undefined) v = Number(vRaw);
      const xf = xfs[sI] || '';
      const g = k => Number((xf.match(new RegExp(k + '="(\\d+)"')) || [0, 0])[1]);
      const font = fonts[g('fontId')] || '';
      const fid = g('numFmtId');
      cells[ref] = { s: sI, f: f ? f.replace(/&amp;/g, '&') : null, v: v, fmt: nf[fid] !== undefined ? nf[fid] : ('内置' + fid), fill: fills[g('fillId')] || '', border: borders[g('borderId')] || '',
        align: (xf.match(/<alignment[^>]*\/>/) || [''])[0], font: font.replace(/<color [^>]*\/>/, ''), red: /<color rgb="FFFF0000"\/>/.test(font), black: /<color rgb="FF000000"\/>|<color theme="1"\/>/.test(font) || !/<color /.test(font) };
    });
    const outside = xml.replace(/<sheetData>[\s\S]*<\/sheetData>|<sheetData\/>/, '').replace(/\stabSelected="1"/, '').replace(/<selection [^>]*\/>/g, '').replace(/<dimension [^>]*\/>/, '');
    const rows = {}; (xml.match(/<row [^>]*>/g) || []).forEach(r => { rows[r.match(/r="(\d+)"/)[1]] = (r.match(/\sht="([^"]+)"/) || [])[1] || ''; });
    return { name: s0.name, cells: cells, outside: outside, rows: rows };
  });
  return { sheets: sheets, calc: (wbx.match(/<calcPr [^>]*\/>/) || [''])[0] };
}
const yellow = c => /FFFFFF00|rgb="FFFF00"|indexed="13"/.test(c.fill);
const CI = r => r.replace(/\d+/, ''), RI = r => Number(r.replace(/[A-Z]+/, ''));
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 0.005;

// 一张生成的表逐格对表2 模板原件（问907）：版式（列宽、合并、行高、页面设置）一字不差；每格填充、边框、对齐、字体、数字格式与模板一致（表2 样式一格不动，红字随模板）；
// 非数据格的字样照抄；每个数据行金额／税额／不含税金额公式与算出值对得上，没填的行全空；出库单合计行 SUM 与算出值对得上。
// （改写自问600 的 compareSheet：老模板「红字改黑」「重量 0.000」是老模板口径，表2 用户定稿样式不动，改成断言与模板同，严度不低于原条）
function compareSheet907(tag, kind, tplS, outS, expect) {
  const T = tplS.cells, O = outS.cells;
  ok(tplS.outside === outS.outside, tag + '：列宽、合并单元格、页面设置与表2 模板一字不差');
  ok(Object.keys(tplS.rows).every(r => tplS.rows[r] === outS.rows[r]), tag + '：各行行高与模板一致');
  const body = [5, 14];
  const heads = kind === 'in' ? ['A2', 'H2', 'A3', 'H3'] : ['A2', 'I2', 'K2', 'A3', 'I3', 'K3'];
  const inBody = ref => RI(ref) >= body[0] && RI(ref) <= body[1];
  let styleBad = [], fmtBad = [], textBad = [];
  Object.keys(T).forEach(ref => {
    const t = T[ref], o = O[ref];
    if (!o) { styleBad.push(ref + '缺格'); return; }
    if (t.fill !== o.fill || t.border !== o.border || t.align !== o.align || t.font !== o.font) styleBad.push(ref);
    if (o.fmt !== t.fmt) fmtBad.push(ref + ':' + o.fmt + '≠' + t.fmt);
    if (!inBody(ref) && heads.indexOf(ref) < 0 && !(kind === 'out' && ['K15', 'L15', 'O15'].indexOf(ref) >= 0) && t.v !== o.v) textBad.push(ref + '「' + o.v + '」≠「' + t.v + '」');
  });
  ok(!styleBad.length, tag + '：每格填充、边框、对齐、字体与模板一致' + (styleBad.length ? '（不一致：' + styleBad.slice(0, 8).join('、') + '）' : '（' + Object.keys(T).length + ' 格）'));
  ok(!fmtBad.length, tag + '：每格数字格式与模板一致（表2 格式不动）' + (fmtBad.length ? '（' + fmtBad.slice(0, 6).join('、') + '）' : ''));
  ok(!textBad.length, tag + '：标题、表头、标签、合计字样、制单人／仓库签章等非数据格照抄模板' + (textBad.length ? '（' + textBad.join('、') + '）' : ''));
  const redOf = C => Object.keys(C).filter(r => C[r].red).join();
  ok(redOf(T) === redOf(O), tag + '：红字格与模板同（样式不自改色）：' + (redOf(O) || '无'));
  const yT = Object.keys(T).filter(r => yellow(T[r])), yO = Object.keys(O).filter(r => yellow(O[r]));
  ok(yT.join() === yO.join(), tag + '：黄底与模板一致（' + yT.length + ' 格' + (yT.length ? '：' + yT.slice(0, 6).join('、') + (yT.length > 6 ? '…' : '') : '') + '）');
  // 公式与算出值：入库 L=I×K、N=L×M÷(1+M)、O=L−N；出库 O=N×L、Q=O×P÷(1+P)、R=O−Q
  const W = kind === 'in' ? 'I' : 'L', PR = kind === 'in' ? 'K' : 'N', AM = kind === 'in' ? 'L' : 'O', RT = kind === 'in' ? 'M' : 'P', TX = kind === 'in' ? 'N' : 'Q', NT = kind === 'in' ? 'O' : 'R';
  const val = c => (c && c.v !== null && c.v !== undefined && c.v !== '') ? Number(c.v) : null;
  let fBad = [], sumW = 0, sumA = 0;
  for (let r = body[0]; r <= body[1]; r++) {
    const w = val(O[W + r]);
    if (w === null) { [AM, TX, NT].forEach(c => { const x = O[c + r]; if (x && (x.f || (x.v !== null && x.v !== ''))) fBad.push(c + r + '空行有值'); }); continue; }
    const amt = w * val(O[PR + r]), rt = val(O[RT + r]) || 0, tx = amt * rt / (1 + rt);
    const fAmt = kind === 'in' ? 'I' + r + '*K' + r : 'N' + r + '*L' + r;
    if (O[AM + r].f !== fAmt || !near(O[AM + r].v, amt)) fBad.push(AM + r + '金额');
    if (O[TX + r].f !== AM + r + '*' + RT + r + '/(1+' + RT + r + ')') fBad.push(TX + r + '公式' + O[TX + r].f);
    if (!near(O[TX + r].v, tx)) fBad.push(TX + r + '税额值');
    if (O[NT + r].f !== AM + r + '-' + TX + r || !near(O[NT + r].v, amt - tx)) fBad.push(NT + r + '不含税');
    sumW += w; sumA += amt;
  }
  ok(!fBad.length, tag + '：每个数据行金额、税额（价内拆分）、不含税金额公式照模板同列行式，算出值对得上，没填的行全空' + (fBad.length ? '（' + fBad.join('、') + '）' : ''));
  if (kind === 'in') {
    const row15 = Object.keys(O).filter(r => RI(r) === 15 && CI(r) !== 'A' && (O[r].f || (O[r].v !== null && O[r].v !== '')));
    ok(O.A15.v === '合计' && !row15.length, tag + '：合计行只有模板的「合计」字样，实收数量、金额都不写' + (row15.length ? '（有值：' + row15.join('、') + '）' : ''));
  } else {
    ok(O.K15.f === 'SUM(K5:K14)' && O.L15.f === 'SUM(L5:L14)' && O.O15.f === 'SUM(O5:O14)' && near(O.L15.v, sumW) && near(O.O15.v, sumA), tag + '：合计行公式照模板，缓存值 重量 ' + O.L15.v + '＝本页重量和 ' + sumW + '、金额 ' + O.O15.v + '＝本页金额和 ' + sumA);
  }
  if (expect) expect(O);
}
// 留空：表2 取不到的不编；件数一律不写（盘螺不设件数），品牌取不到留空，出库单二级单位拆不出留空
function blanks907(tag, kind, O) {
  const cols = kind === 'in' ? ['F', 'H'] : ['B', 'I', 'K'], rr = [5, 14], filled = [];
  for (let r = rr[0]; r <= rr[1]; r++) cols.forEach(c => { const x = O[c + r]; if (x && x.v !== null && x.v !== '') filled.push(c + r); });
  ok(!filled.length, tag + '：留空列 ' + (kind === 'in' ? '品牌 F（造数没填 factory）、实收数量 H' : '二级单位 B、品牌 I（造数没填 factory）、实提数量 K') + ' 全空' + (filled.length ? '（有值：' + filled.join('、') + '）' : ''));
  const jl = kind === 'in' ? 'G' : 'J';
  ok(O[jl + '5'].v === '过磅', tag + '：计量方式写「过磅」常量（' + O[jl + '5'].v + '）');
}

(async () => {
  console.log('\n【d5999】问600 集采出入库单' + (UNDO ? '（反证 ' + UNDO + '）' : ''));
  // 0. 模板＝样表原件
  const sampleOk = fs.existsSync(SAMPLE);
  ok(sampleOk, '样表原件在：' + SAMPLE);
  if (sampleOk) ok(Buffer.compare(fs.readFileSync(SAMPLE), fs.readFileSync(TPL)) === 0, '云函数里的模板 iobill-tpl.xlsx 与样表原件逐字节相同');
  const TB = book(fs.readFileSync(TPL));
  const tIn = TB.sheets.find(s => s.name === '入库单'), tOut = TB.sheets.find(s => s.name === '出库单');
  ok(tIn && tOut, '样表两张表都在（入库单、出库单）');
  const TB7 = book(fs.readFileSync(TPL907));
  const t7In = TB7.sheets.find(s => s.name === '入库单'), t7Out = TB7.sheets.find(s => s.name === '出库单');
  ok(t7In && t7Out, '表2 模板 iobill-tpl907.xlsx 两张表都在（入库单、出库单）');

  base();
  // 1. 真回填（集采物采，新前端带编号）：I1、I2 回填成本价，这一批记进 settle_batches，_id＝iob_＋请求编号
  const SID = settleBook([{ date: '2026-10-17', truck: '晋A1', product: '螺纹钢', spec: SPEC, qty: 30.123, price: 3456.78 }, { date: '2026-10-18', truck: '晋A2', product: '盘螺', spec: COIL, qty: 20.5, price: 3567.89 }]);
  const R1 = rid();
  const ap = await call('o-jcp', { action: 'apply', fileID: SID, reqId: R1 });
  ok(ap && ap.ok && !ap.ioMiss, '集采物采回填建龙结算单成功、批次记上：' + say(ap));
  ok(ap && !('lines' in ap), '回填回包不带行清单（lines 不回前端）');
  const p1 = Number((ord('I1').items[0] || {}).costPrice), p2 = Number((ord('I2').items[0] || {}).costPrice);
  ok(p1 > 0 && p2 > 0, '回填后 I1、I2 有入库单价：' + p1 + '、' + p2);
  const B1 = (S.settle_batches || []).find(b => b._id === 'iob_' + R1);
  ok(!!B1 && B1.unit === JC && B1.kind === 'import' && B1.lines.map(l => l.orderId + '#' + l.itemIndex).sort().join() === 'I1#0,I2#0', '批次记进 settle_batches：_id＝iob_＋请求编号、单位集采、两行 I1#0／I2#0');
  ok(!!B1 && B1.title === '建龙结算单 10 月下半月' && B1.dates.join() === '2026-10-17,2026-10-18', '批名按半月：' + (B1 && B1.title));
  ok(!!B1 && !/^o-/.test(String(B1.byOpenid || '')), '批次上的 openid 打码存');
  const snapOf = id => ((B1 && B1.lines) || []).find(l => l.orderId === id) || {};
  ok(near(snapOf('I1').w, 30.123) && near(snapOf('I1').p, p1) && near(snapOf('I2').w, 20.5) && near(snapOf('I2').p, p2), '批次行存回填当时的重量、单价快照（I1 ' + snapOf('I1').w + '／' + snapOf('I1').p + '）');
  // 同编号重放不重记
  const nBat = S.settle_batches.length;
  await call('o-jcp', { action: 'apply', fileID: SID, reqId: R1 });
  ok(S.settle_batches.length === nBat, '同一编号重放：批次不重记（仍 ' + nBat + ' 条）');
  // 本部物采回填：问1299-06 起记在本部名下
  // 第二批：同是 10 月下半月的另一次导入（直接造 import 批，测编号唯一）
  ord('L3').items[0].settled = true;
  const I3 = IN('I3', '2026-10-25', '晋A3', [it(SPEC, 'H3', 2, { settled: true, costPrice: 3400, costAmount: 6800 })]);
  S.orders.push(I3);
  S.settle_batches.push({ _id: 'iob_rSECOND', unit: JC, kind: 'import', at: new Date('2026-10-28T09:00:00+08:00'), ymd: '2026-10-28', title: '建龙结算单 10 月下半月', dates: ['2026-10-25', '2026-10-25'], lines: [{ orderId: 'I3', itemIndex: 0, date: '2026-10-25' }], by: '集采物采', reqId: 'rSECOND' });

  // 2. 谁能调：只集采物采，运维当前单位必须是集采
  // 问1299-06：出入库单三本账都开（自营／集采／本部各记各的），所以这里只拒「点名别账」「不点名的运维」和别的岗位
  const deny = [['o-bbp', { unit: JC }, '本部物采自报集采'], ['o-sp', { unit: JC }, '山晋物采自报集采'],
    ['o-a', {}, '运维不带当前单位'], ['o-a', { unit: '' }, '运维当前单位为空'], ['o-a', { unit: [JC] }, '运维单位传数组'],
    ['o-jcs', {}, '集采业务经理'], ['o-jck', {}, '集采库管'], ['o-jcb', {}, '集采领导']];
  for (const [who, x, tag] of deny) {
    for (const act of ['ioBatches', 'ioExport']) {
      const r = await call(who, Object.assign({ action: act, batchId: 'iob_' + R1, kind: 'in' }, x));
      ok(r && !r.ok && !r.fileID && !r.batches, tag + ' 调 ' + act + ' 被拒：' + say(r));
    }
  }
  const upN0 = (S.__uploads || []).length;
  ok(upN0 === 0, '被拒的调用一个文件都没生成');
  // 问1299-06：自营物采、本部物采、运维选本部各自只看到自己那本账的批（集采那几批一条都不出现）
  for (const [who, x, tag] of [['o-sp', {}, '山晋国贸物采'], ['o-bbp', {}, '本部物采'], ['o-a', { unit: BB }, '运维选本部']]) {
    const r = await call(who, Object.assign({ action: 'ioBatches' }, x));
    ok(r && r.ok && Array.isArray(r.batches) && !r.batches.some(b => /iob_rSECOND|iob_/.test(String(b.id)) && S.settle_batches.some(sb => String(sb._id) === String(b.id) && sb.unit === JC)), tag + ' 调 ioBatches 只拿自己这本账：' + say(r));
  }

  // 3. 列批（集采物采）：触发补建旧批次
  const T_START = Date.now() - 1; // 问698-5：补建的批 at 必须 ≥ 此刻
  const lb = await call('o-jcp', { action: 'ioBatches' });
  ok(lb && lb.ok, '集采物采列批：' + say(lb));
  const bs = (lb && lb.batches) || [];
  const byId = {}; bs.forEach(b => { byId[b.id] = b; });
  const legacy = (S.settle_batches || []).filter(b => b.unit === JC && b.kind === 'legacy');
  const hA = legacy.find(b => /^iobh_[0-9a-f]{8}_202610A$/.test(b._id)), hB = legacy.find(b => /^iobh_[0-9a-f]{8}_202610B$/.test(b._id)), lOld = legacy.find(b => b._id === 'iob_rOLD1');
  ok(!!lOld && lOld.lines.map(l => l.orderId).join() === 'L1' && new Date(lOld.at).getTime() >= T_START && new Date(lOld.at).getTime() < new Date('2026-12-31').getTime() && lOld.ymd === '2026-10-10', '补建：L1 的编号对上回填日志 rOLD1 → 一批 iob_rOLD1，业务日取那次回填（问698-5：建批时间＝补建当下，不倒挂已发编号）');
  ok(!!hA && hA.lines.map(l => l.orderId).join() === 'L2,L4' && hA.title === '建龙结算单 10 月上半月' && new Date(hA.at).getTime() >= T_START && hA.ymd === '2026-10-12', '补建：L2 对不上日志、L4 对上两次回填分不出 → 同按半月成「10 月上半月」一批，业务日取单上回填日志、建批时间＝补建当下（' + (hA && hA.lines.map(l => l.orderId).join('+')) + '）');
  ok(!(S.settle_batches || []).some(b => b._id === 'iob_rOLD2') && !(lOld && lOld.lines.some(l => l.orderId === 'L4')), '补建：L4 不归最晚一次 rOLD2，也不归 rOLD1');
  ok(!!hA && near((hA.lines.find(l => l.orderId === 'L4') || {}).p, 3330) && near((hA.lines.find(l => l.orderId === 'L4') || {}).w, 6), '补建批的行也存重量、单价快照');
  ok(!!hB && hB.lines.map(l => l.orderId).join() === 'L3' && hB.title === '建龙结算单 10 月下半月', '补建：L3 没编号 → 按半月成「10 月下半月」一批');
  ok(legacy.length === 3, '补建只补三批，本部、对接单位寄存、直发、未结算、已在批里的行都不补（共 ' + legacy.length + ' 批：' + legacy.map(b => b._id + '=' + b.lines.map(l => l.orderId).join('+')).join('，') + '）');
  ok((S.settle_batches || []).some(b => /^iobf_/.test(b._id) && b.kind === 'mark' && b.unit === JC), '补建只做一次：记了标记');
  ok(!(S.settle_batches || []).some(b => b.kind === 'legacy' && /^iob_h/.test(b._id)), '补建半月批号用独立前缀 iobh_，回填请求编号占不掉');
  const nAfter = S.settle_batches.length;
  await call('o-jcp', { action: 'ioBatches' });
  ok(S.settle_batches.length === nAfter, '再列一次不再补建（仍 ' + nAfter + ' 条）');
  // 补漏可重跑（问658）：批次没记上的漏网行只进「新追加的批」，按导入序追加编号；已有批的批号、批名、日期区间、行、编号一字不动
  { const snapAll = JSON.parse(JSON.stringify(S.settle_batches));
    const lb0 = await call('o-jcp', { action: 'ioBatches' });
    const key = r => (r.batches || []).map(b => [b.id, b.no, b.title, b.ymd].join('|')).sort().join(';');
    S.orders.push(IN('L5', '2026-10-06', '晋L5', [it(SPEC, 'HL5', 4, { settled: true, costPrice: 3340, costAmount: 13360 })]));
    const lb2 = await call('o-jcp', { action: 'ioBatches' });
    const nw = S.settle_batches.filter(b => !snapAll.some(x => x._id === b._id));
    ok(nw.length === 1 && /^iobh_[0-9a-f]{8}_202610A_2$/.test(nw[0]._id) && nw[0].lines.map(l => l.orderId).join() === 'L5' && S.settle_batches.length === nAfter + 1, '补漏重跑：漏网行 L5 只进新追加的批 iobh_…_202610A_2，批数加一（' + nw.map(b => b._id + '=' + b.lines.map(l => l.orderId).join('+')).join('，') + '）');
    ok(snapAll.every(x => JSON.stringify(S.settle_batches.find(b => b._id === x._id)) === JSON.stringify(x)), '补漏重跑：已有批整条原样（批号、批名、日期区间、行、时间都不变，含 hA 仍是 L2,L4）');
    const old2 = (lb2.batches || []).filter(b => (lb0.batches || []).some(x => x.id === b.id));
    ok(key({ batches: old2 }) === key(lb0), '补漏重跑：已有各批的编号（A、A2、B、B2、B3）和批名不后移不重算');
    const n5 = (lb2.batches || []).find(b => b.id === (nw[0] && nw[0]._id));
    ok(!!n5 && /^JC-RK-202610A\d+$/.test(n5.no) && !lb0.batches.some(x => x.no === n5.no), '补漏重跑：新追加批按导入序追加编号，与已有编号不撞（' + (n5 && n5.no) + '）');
    S.orders.pop(); S.settle_batches.length = 0; snapAll.forEach(x => S.settle_batches.push(x)); }
  // 人工结算行（settleBy==='manual'，物采在入库页「采购人工结算」）不是建龙结算单回填：不进「建龙结算单 N 月」批，单独成「采购人工结算 N 月」批（前缀 iobm_，编号 JC-RK-年月R）；判据只看 settleBy，不看日志文字
  { const snapM = JSON.parse(JSON.stringify(S.settle_batches));
    const man = () => IN('M1', '2026-10-21', '晋M1', [it(SPEC, 'HM1', 4, { settled: true, costPrice: 3400, costAmount: 13600, settleQty: 4, settleBy: 'manual', costPriceTax: 3400 })], { logs: [{ act: '采购人工结算', t: new Date('2026-10-25T10:00:00+08:00') }] });
    const jl = b => (b.lines || []).map(l => l.orderId).join();
    const jlBatches = () => S.settle_batches.filter(b => b.unit === JC && b.kind === 'legacy' && (b.lines || []).some(l => l.orderId === 'M1'));
    const lb0M = await call('o-jcp', { action: 'ioBatches' });
    // ① 补建标记已在、已有批：人工结算行重跑补建只进新的人工批；老批整条原样，批合计不变
    S.orders.push(man());
    const lbM = await call('o-jcp', { action: 'ioBatches' });
    const mb = jlBatches();
    ok(mb.length === 1 && /^iobm_[0-9a-f]{8}_202610$/.test(mb[0]._id) && jl(mb[0]) === 'M1' && mb[0].title === '采购人工结算 10 月', '人工结算行重跑补建：进「采购人工结算 10 月」批数 1、批号前缀 iobm_（得 ' + mb.map(b => b._id + '=' + b.title).join('、') + '）');
    ok(!S.settle_batches.some(b => /^(iob_|iobh_)/.test(b._id) && (b.lines || []).some(l => l.orderId === 'M1')), '人工结算行不进任何建龙结算单批（iob_／iobh_）');
    ok(snapM.every(x => JSON.stringify(S.settle_batches.find(b => b._id === x._id)) === JSON.stringify(x)) && S.settle_batches.length === snapM.length + 1, '人工结算行重跑补建：老批整条原样（行、批名、日期都不变），只多一批');
    const same = (lbM.batches || []).filter(b => (lb0M.batches || []).some(x => x.id === b.id));
    ok(same.length === (lb0M.batches || []).length && same.every(b => { const o = lb0M.batches.find(x => x.id === b.id); return o.inT === b.inT && o.outT === b.outT && o.amountWan === b.amountWan && o.no === b.no && o.title === b.title; }), '人工结算行重跑补建：老批吨数、金额合计、编号、批名都不变');
    const nm = (lbM.batches || []).find(b => b.id === (mb[0] && mb[0]._id));
    ok(lbM && lbM.total === 6 && !!nm && nm.no === 'JC-RK-202610R' && near(nm.inT, 4) && near(nm.amountWan, 1.36), '人工批：列表多一批，编号 JC-RK-202610R、入库 4 吨、金额 1.360 万元（得 ' + (nm && nm.no) + '／' + (nm && nm.inT) + '／' + (nm && nm.amountWan) + '）');
    const nB = S.settle_batches.length; await call('o-jcp', { action: 'ioBatches' });
    ok(S.settle_batches.length === nB, '人工批再列一次不再重复补建');
    // ② 上线当天首次补建（没有标记、没有 JC 批）：人工行进人工批一批，回填行照常进建龙批，建龙批合计不被人工行改
    S.settle_batches.length = 0; snapM.filter(b => b.unit !== JC).forEach(x => S.settle_batches.push(JSON.parse(JSON.stringify(x))));
    const lbF = await call('o-jcp', { action: 'ioBatches' });
    const mf = jlBatches();
    ok(mf.length === 1 && /^iobm_/.test(mf[0]._id), '人工结算行首次补建：进人工批数 1（得 ' + mf.length + '）');
    ok(!S.settle_batches.some(b => /^(iob_|iobh_)/.test(b._id) && (b.lines || []).some(l => l.orderId === 'M1')), '首次补建：人工结算行不进任何建龙结算单批');
    const hBf = S.settle_batches.find(b => /^iobh_[0-9a-f]{8}_202610B$/.test(b._id));
    ok(!!hBf && jl(hBf) === 'I3,L3' && hBf.title === '建龙结算单 10 月下半月', '首次补建：回填行 L3（及同半月已回填的 I3）照常进建龙批、批里只有回填行（得 ' + (hBf && jl(hBf)) + '）');
    const bfB = (lbF.batches || []).find(b => hBf && b.id === hBf._id);
    ok(!!bfB && near(bfB.inT, 7) && near(bfB.amountWan, 2.34), '首次补建：建龙批合计 7 吨、2.340 万元（L3＋I3）不被人工结算行改（得 ' + (bfB && bfB.inT) + '／' + (bfB && bfB.amountWan) + '）');
    S.orders.pop(); S.settle_batches.length = 0; snapM.forEach(x => S.settle_batches.push(x)); }
  // 问698-3：已进过批的行，撤销结算后改人工结算 → 进新的人工批；旧批整条不改、金额照快照不变；再列一次不重复
  { const snapR = JSON.parse(JSON.stringify(S.settle_batches));
    const before = await call('o-jcp', { action: 'ioBatches' });
    const hAid = hA && hA._id, bA0 = (before.batches || []).find(b => b.id === hAid);
    const o2 = S.orders.find(o => String(o._id) === 'L2'), it2 = o2 && o2.items[0], saveIt = JSON.parse(JSON.stringify(it2));
    Object.assign(it2, { costPrice: 3400, costAmount: Math.round(Number(it2.weight) * 3400 * 100) / 100, settleBy: 'manual', settleQty: it2.weight });
    const after = await call('o-jcp', { action: 'ioBatches' });
    const mNew = S.settle_batches.filter(b => b.unit === JC && /^iobm_/.test(b._id) && (b.lines || []).some(l => l.orderId === 'L2'));
    ok(mNew.length === 1 && Math.round(Number(mNew[0].lines.find(l => l.orderId === 'L2').p)) === 3400, '撤销结算后改人工结算：L2 进新的人工批 iobm_（得 ' + mNew.map(b => b._id).join('、') + '）');
    ok(JSON.stringify(S.settle_batches.find(b => b._id === hAid)) === JSON.stringify(snapR.find(b => b._id === hAid)), '旧批 ' + hAid + ' 记录一字不改（行、快照、时间都在）');
    const bA1 = (after.batches || []).find(b => b.id === hAid);
    ok(!!bA0 && !!bA1 && bA0.amountWan === bA1.amountWan && bA0.inT === bA1.inT && bA0.no === bA1.no, '旧批重导金额、吨数、编号不变（照快照，不跟人工价走）：' + (bA0 && bA0.amountWan) + '→' + (bA1 && bA1.amountWan));
    const nB2 = S.settle_batches.length; await call('o-jcp', { action: 'ioBatches' });
    ok(S.settle_batches.length === nB2, '再列一次不重复进批（批数仍 ' + nB2 + '）');
    Object.keys(it2).forEach(k => { delete it2[k]; }); Object.assign(it2, saveIt); S.settle_batches.length = 0; snapR.forEach(x => S.settle_batches.push(x)); }
  ok(lb && lb.total === 5 && bs.length === 5, '列出本单位五批（回填一批、造的一批、补建三批），他单位的批不在：' + bs.map(b => b.id).join('、'));
  ok(!byId.iob_bbx, '本部的批不在集采列表里');
  // 编号唯一：同为 10 月下半月的三批（补建 L3、回填 I1/I2、造的 I3）按导入先后 B、B2、B3
  const nos = bs.map(b => b.no);
  ok(new Set(nos).size === nos.length, '五批编号互不相同：' + nos.join('、'));
  const noOf = id => (byId[id] || {}).no;
  ok(noOf(lOld && lOld._id) === 'JC-RK-202610A' && noOf(hA && hA._id) === 'JC-RK-202610A2', '10 月上半月两批：先回填的 A、后回填的 A2（' + noOf('iob_rOLD1') + '、' + noOf(hA && hA._id) + '）');
  // 补建 L3 没回填时间 → 按业务日 10-20；造的 rSECOND 10-28；这次真回填＝现在
  ok(noOf('iob_rSECOND') === 'JC-RK-202610B' && noOf('iob_' + R1) === 'JC-RK-202610B2' && noOf(hB && hB._id) === 'JC-RK-202610B3', '10 月下半月三批按建批先后 B（10-28 导入）、B2（这次回填）、B3（后补建的 L3，不倒挂前两批已发编号，问698-5）（' + [noOf(hB && hB._id), noOf('iob_rSECOND'), noOf('iob_' + R1)].join('、') + '）');
  // 回包金额字段没被外层剥
  const b1 = byId['iob_' + R1] || {};
  const amt = Math.round((30.123 * p1 + 20.5 * p2) / 10) / 1000;
  ok(b1.title === '建龙结算单 10 月下半月' && /^\d{4}-\d{2}-\d{2}$/.test(b1.ymd), '批名、导入日：' + b1.title + ' ' + b1.ymd);
  ok(near(b1.inT, 50.623) && near(b1.outT, 10 + 4.5 + 4.5) && Math.abs(b1.amountWan - amt) < 0.0015 && amt > 0, '回填批：入库 50.623 吨、出库 19 吨（O1 炉批号 10＋O2 先进先出扣完 L1、L2 后余 4.5＋O4 4.5）、金额 ' + b1.amountWan + ' 万元（外层没剥，应为 ' + amt + '）');
  ok(b1.inN === 2 && b1.outN === 3, '回填批：入库 2 行、出库 3 片');
  ok(near((byId.iob_rOLD1 || {}).outT, 12) && near((byId[hA && hA._id] || {}).outT, 8.5), 'O2 先进先出拆三段：L1 批出库 12 吨、L2 批 8.5 吨（I1 4.5 吨在回填批）');

  // 4. 导出（集采物采）
  const ex = async (who, bid, kind, x) => { const before = (S.__uploads || []).length; const r = await call(who, Object.assign({ action: 'ioExport', batchId: bid, kind: kind }, x || {})); const up = (S.__uploads || []).slice(before); return { r: r, buf: up.length ? up[up.length - 1].content : null }; };
  const eIn = await ex('o-jcp', 'iob_' + R1, 'in');
  ok(eIn.r && eIn.r.ok && !!eIn.buf, '导出入库单：' + say(eIn.r) + ' ' + (eIn.r && eIn.r.fileName));
  ok(eIn.r && eIn.r.fileName === '入库单-建龙结算单10月下半月-JC-RK-202610B2.xlsx', '入库单文件名：' + (eIn.r && eIn.r.fileName));
  ok(eIn.r && /^cloud:\/\/.+\/exports\//.test(String(eIn.r.fileID || '')), '文件放 exports/');
  const eOut = await ex('o-jcp', 'iob_' + R1, 'out');
  ok(eOut.r && eOut.r.ok && !!eOut.buf, '导出实提出库单：' + say(eOut.r) + ' ' + (eOut.r && eOut.r.fileName));
  if (OUTDIR) { fs.mkdirSync(OUTDIR, { recursive: true }); if (eIn.buf) fs.writeFileSync(path.join(OUTDIR, eIn.r.fileName), eIn.buf); if (eOut.buf) fs.writeFileSync(path.join(OUTDIR, eOut.r.fileName), eOut.buf); }
  ok((S.oplogs || []).some(x => x.act === '导出入库单') && (S.oplogs || []).some(x => x.act === '导出实提出库单'), '两次导出各记一条操作日志');

  // 数据层（传给模板前的 view／meta）：表2 没有炉批号、供应商、制单人列，原先断言在导出 xlsx 里的这些，改断言在 buildBook907 收到的数据对象上，严度同原条
  { const cIn = CAP.filter(x => x.kind === 'in').pop(), cOut = CAP.filter(x => x.kind === 'out').pop();
    ok(!!cIn && cIn.view.inRows.length === 2 && cIn.view.inRows.map(r => r.o._id + '|' + r.o.party + '|' + r.it.heat + '|' + r.date + '|' + r.it.truck + '|' + r.w + '|' + r.p).join(';') === ['I1|建龙|H25A|2026-10-17|晋A1|30123|' + p1, 'I2|建龙|H8A|2026-10-18|晋A2|20500|' + p2].join(';'),
      '数据层入库行（原入库单第 1、2 行的供应商、炉批号、日期、车牌、重量、单价）：' + (cIn ? cIn.view.inRows.map(r => [r.o.party, r.it.heat, r.date, r.it.truck, r.w, r.p].join('／')).join('｜') : '没抓到'));
    ok(!!cIn && cIn.meta.maker === '集采物采' && cIn.meta.owner === JC && cIn.meta.noBase === 'JC-RK-202610B2', '数据层制单人：集采物采导出，传给模板的 meta.maker＝集采物采（原断言 A17「制单人：集采物采」）、存货单位 ' + (cIn && cIn.meta.owner) + '、编号底 ' + (cIn && cIn.meta.noBase));
    const heatOf = (c, oid) => ((c && c.view.outs) || []).filter(q => q.o._id === oid).map(q => String(q.it.heat || (q.lot && q.lot.it && q.lot.it.heat) || ''));
    ok(heatOf(cOut, 'O1').join() === 'H25A', '数据层出库片：O1 炉批号 H25A（原断言出库单 C5＝H25A），得 ' + heatOf(cOut, 'O1').join());
    ok(heatOf(cOut, 'O2').length > 0 && heatOf(cOut, 'O2').every(h => h === 'ZZZ'), '数据层出库片：O2 炉批号对不上仍记 ZZZ（原断言出库单 C5＝ZZZ），得 ' + heatOf(cOut, 'O2').join('、'));
    ok(heatOf(cOut, 'O4').join() === 'H8A', '数据层出库片：O4 没炉批号 → 先进先出落 I2，炉批号取入库行 H8A（原断言出库单 C5＝H8A），得 ' + heatOf(cOut, 'O4').join()); }
  // 问907 裁定①：导出一律表2 样式（iobill907.js）；版式、公式、样式逐格由 d7908＋d7907_q907_tplcmp.py 管，这里只核数据落格
  const blank = c => !c || c.v === null || c.v === '';
  if (eIn.buf) {
    const BI = book(eIn.buf);
    ok(BI.sheets.map(s => s.name).join() === '入库单,Sheet3' && !/fullCalcOnLoad/.test(BI.calc), '入库单是表2 样式：工作簿「入库单」＋模板里的空 Sheet3、无老模板的重算标记（' + BI.sheets.map(s => s.name).join('、') + '）');
    const O2 = BI.sheets[0].cells;
    ok(O2.A2.v === '存货单位：' + JC && O2.H2.v === '编号：JC-RK-202610B2-01' && O2.A3.v === '仓库名称：闻喜承岳库' && /^保管单位：./.test(O2.H3.v), '入库单抬头：' + [O2.A2.v, O2.H2.v, O2.A3.v, O2.H3.v].join(' ｜ '));
    const r5 = ['A', 'B', 'C', 'D', 'E', 'I', 'J', 'K', 'P'].map(c => O2[c + '5'].v), r6 = ['A', 'B', 'D', 'I', 'J', 'K', 'P'].map(c => O2[c + '6'].v);
    ok(r5.join('|') === [1, '三级抗震螺纹钢', 'HRB400E', 'Φ25', '12m', 30.123, '2026-10-17', p1, '晋A1'].join('|'), '入库单第 1 行：' + r5.join('｜'));
    ok(r6.join('|') === [2, '三级抗震盘螺', 'Φ8', 20.5, '2026-10-18', p2, '晋A2'].join('|'), '入库单第 2 行：' + r6.join('｜'));
    ok(O2.L5.f === 'I5*K5' && near(O2.L5.v, 30.123 * p1) && near(O2.L6.v, 20.5 * p2), '入库单金额 =I×K，算出值＝重量×单价');
    ok(blank(O2.H5) && blank(O2.H6), '入库单件数列（H）一律留空，I1 有 60 件也不写（盘螺不设件数，10-25 用户定）');
    ok(blank(O2.I7) && blank(O2.K7) && blank(O2.B7), '入库单只两行，第 3 行起空');
    ok(O2.H3.v === '保管单位：山晋国际贸易（海南）有限公司', '入库单保管单位写本公司全称常量（' + O2.H3.v + '）');
    compareSheet907('入库单', 'in', t7In, BI.sheets[0], null);
    blanks907('入库单', 'in', O2);
    // 制单人不在表2 上：模板 A17「制单人：」原样，不写人名（制单人落在传给模板前的数据层 meta.maker，下面断言）
    ok(O2.A17.v === '制单人：' && O2.I17.v === '仓库签章：', '表2 入库单 A17 只有模板的「制单人：」标签，不写人名（' + O2.A17.v + '）');
  }
  if (eOut.buf) {
    const BO = book(eOut.buf);
    ok(BO.sheets.map(s => s.name).join() === '出库单,出库单（2）,出库单（3）,Sheet3', '实提出库单一次提货一张：O1、O2、O4 三张＋模板空 Sheet3（' + BO.sheets.map(s => s.name).join('、') + '）');
    const [s1, s2, s3] = BO.sheets.map(x => x.cells);
    ok(s1.A2.v === '货主：' + JC && s1.I2.v === '日期：2026-10-22' && s1.K2.v === '单据号：SJTH-202610-001' && s1.A3.v === '提货单位：乙建设' && s1.I3.v === '仓库：闻喜承岳库' && s1.K3.v === '提货车号：晋B1',
      '出库单抬头：' + ['A2', 'I2', 'K2', 'A3', 'I3', 'K3'].map(c => s1[c].v).join(' ｜ '));
    ok(s1.G5.v === 'Φ25' && s1.L5.v === 10 && s1.N5.v === p1 && s1.M5.v === '2026-10-17' && blank(s1.L6), 'O1 炉批号 H25A 对上 I1：10 吨按 I1 结算价 ' + s1.N5.v + '、入库时间取 I1');
    ok(blank(s1.K5), 'O1 闻喜库已填完、整行：件数列（K）也一律留空（表2 不写件数）');
    ok(s2.K2.v === '单据号：XS-O2' && s2.L5.v === 4.5 && s2.N5.v === p1 && blank(s2.L6), 'O2 炉批号对不上 → 先进先出：L1 12、L2 8.5 扣完后，落到本批 I1 的 4.5 吨 @' + p1 + '（实得 ' + [s2.L5.v, s2.N5.v].join('／') + '）');
    ok(blank(s2.K5), '拆开的出库行不写件数');
    ok(s3.L5.v === 4.5 && s3.N5.v === p2 && s3.G5.v === 'Φ8' && s3.M5.v === '2026-10-18' && blank(s3.K5), 'O4（闻喜库已确认）没炉批号 → 先进先出落 I2：4.5 吨 @' + p2 + '、入库时间取 I2，件数留空');
    ok(s1.O5.f === 'N5*L5' && near(s1.O5.v, 10 * p1), '出库金额 =N×L＝入库单价×实提重量');
    const all = BO.sheets.filter(s => s.name !== 'Sheet3').map(s => s.cells.K2.v).join('|');
    ok(!/O3|OBB|OH|OV|OD/.test(all), '没进的出库：闻喜库没填完 O3、本部 OBB、对接单位寄存 OH、作废 OV、直发 OD（单据号：' + all + '）');
    BO.sheets.filter(s => s.name !== 'Sheet3').forEach((sh, i) => compareSheet907('出库单第 ' + (i + 1) + ' 张', 'out', t7Out, sh, null));
    blanks907('出库单第 1 张', 'out', s1);
    const wsum = BO.sheets.filter(s => s.name !== 'Sheet3').reduce((t, x) => t + [5, 6, 7, 8, 9, 10, 11, 12, 13, 14].reduce((u, r) => u + (Number(x.cells['L' + r] && x.cells['L' + r].v) || 0), 0), 0);
    ok(near(wsum, 19), '出库重量以闻喜库填的数为准：本批三张合计 ' + wsum + ' 吨（10＋4.5＋4.5）');
  }
  // L1 批的出库单只有 O2 的 12 吨（拆行的另一半在回填批）
  const eL = await ex('o-jcp', 'iob_rOLD1', 'out');
  if (eL.buf) { const s = book(eL.buf).sheets.filter(x => x.name !== 'Sheet3'); ok(s.length === 1 && s[0].cells.L5.v === 12 && s[0].cells.N5.v === 3300, 'L1 批的出库单：O2 先进先出拆到 L1 的 12 吨 @3300'); }
  else ok(false, 'L1 批的出库单没导出：' + say(eL.r));
  // 4b. 第二批裁 1：闻喜库没填（只有库管盖章单 wbConfirmed）的整行螺纹钢，件数不写
  { const o1 = ord('O1'); const keep = o1.wxStatus; o1.wxStatus = ''; o1.wbConfirmed = true;
    const e = await ex('o-jcp', 'iob_' + R1, 'out'); o1.wxStatus = keep; delete o1.wbConfirmed;
    const c = e.buf ? book(e.buf).sheets[0].cells : null;
    ok(!!c && c.L5.v === 10 && blank(c.K5), 'O1 改成只有库管盖章单（闻喜库没填）：重量照列 10，件数留空（实得 ' + (c ? c.K5.v : '没导出') + '）'); }
  // 5. 构造批号：他单位的批、乱码、kind 乱填
  for (const [bid, kind, tag] of [['iob_bbx', 'in', '本部的批号'], ['iob_bbx', 'out', '本部的批号（出库）'], ['iob_nope', 'in', '不存在的批号'], ['../x', 'in', '路径批号'], [{ $ne: '' }, 'in', '对象批号'], ['iob_' + R1, 'xls', 'kind 乱填'], ['iobf_' + 'x', 'in', '标记文档号']]) {
    const e = await ex('o-jcp', bid, kind);
    ok(e.r && !e.r.ok && e.r.msg === MISS && !e.buf, '集采物采导 ' + tag + '：拒「' + (e.r && e.r.msg) + '」，没生成文件');
  }
  const mk = (S.settle_batches || []).find(b => /^iobf_/.test(b._id));
  if (mk) { const e = await ex('o-jcp', mk._id, 'in'); ok(e.r && !e.r.ok && !e.buf, '标记文档当批号导：拒'); }

  // 6. 运维当前单位是集采：可列可导
  const la = await call('o-a', { action: 'ioBatches', unit: JC });
  ok(la && la.ok && la.total === 5, '运维（当前单位集采）列批：' + say(la) + ' ' + (la && la.total));
  const ea = await ex('o-a', 'iob_' + R1, 'in', { unit: JC });
  ok(ea.r && ea.r.ok && !!ea.buf, '运维（当前单位集采）导入库单：' + say(ea.r));
  if (ea.buf) ok(book(ea.buf).sheets[0].cells.A2.v === '存货单位：' + JC, '运维（当前单位集采）导出的存货单位写集采');
  { const cA = CAP.filter(x => x.kind === 'in').pop();
    ok(!!cA && cA.meta.maker === '运维甲', '数据层制单人：运维导出，传给模板的 meta.maker＝运维本人（原断言 A17「制单人：运维甲」），得 ' + (cA && cA.meta.maker)); }
  if (OUTDIR && ea.buf) fs.writeFileSync(path.join(OUTDIR, '运维-' + ea.r.fileName), ea.buf);

  // 7. 本部的回填不记批；本部物采构造集采批号也拒
  const nb0 = S.settle_batches.length;
  S.orders.push(IN('BIN2', '2026-10-21', '晋B9', [it(SPEC, 'HB2', 3)], { stockOwner: BB, orgUnit: BB }));
  const SB = settleBook([{ date: '2026-10-21', truck: '晋B9', product: '螺纹钢', spec: SPEC, qty: 3, price: 3000 }]);
  const apB = await call('o-bbp', { action: 'apply', fileID: SB, reqId: rid() });
  ok(S.settle_batches.length === nb0 + 1 && (S.settle_batches || []).some(b => b.unit === BB && b.kind === 'import'), '问1299-06 本部物采回填：记一批在本部名下、不记到别的账（回填本身：' + say(apB) + '）');

  // 7b. 第二批裁 3：I1 红冲后重结（真回填：原行、红冲行、修正行一张表）→ 新批按重结数列；旧批照原快照、备注「已红冲，重结见 X 批」、合计不改
  const before3 = (await call('o-jcp', { action: 'ioBatches' }));
  const old3 = ((before3 && before3.batches) || []).find(b => b.id === 'iob_' + R1) || {};
  const SR = settleBook([{ date: '2026-10-17', truck: '晋A1', product: '螺纹钢', spec: SPEC, qty: 30.123, price: 3456.78 }, { date: '2026-10-17', truck: '晋A1', product: '螺纹钢', spec: SPEC, qty: -30.123, price: 3456.78 },
    { date: '2026-10-17', truck: '晋A1', product: '螺纹钢', spec: SPEC, qty: 30.123, price: 3501.5 }]);
  ord('I1').items[0].settleBy = 'manual';   // 问600②：I1 先当人工结算行，下面按建龙结算单红冲重结
  const R3 = rid();
  const ap3 = await call('o-jcp', { action: 'apply', fileID: SR, reqId: R3 });
  const p1n = Number((ord('I1').items[0] || {}).costPrice);
  ok(ap3 && ap3.ok && near(p1n, 3501.5), 'I1 红冲重结回填：' + say(ap3) + '，新价 ' + p1n);
  ok(ord('I1').items[0].settleBy === 'backfill', '②正：人工行按建龙结算单重述后，来源改记 backfill（得 ' + ord('I1').items[0].settleBy + '）');
  ok(ord('I2').items[0].settleBy === undefined, '②反：没重述、没带人工标记的 I2 行，来源不被改写（得 ' + ord('I2').items[0].settleBy + '）');
  const B3 = (S.settle_batches || []).find(b => b._id === 'iob_' + R3);
  ok(!!B3 && B3.lines.map(l => l.orderId + '#' + l.itemIndex).join() === 'I1#0' && near(B3.lines[0].p, 3501.5), '重结记成新的一批，只含 I1#0，快照 3501.5');
  const after3 = await call('o-jcp', { action: 'ioBatches' });
  ok(!(S.settle_batches || []).some(b => String(b._id).indexOf('iobm_') === 0 && (b.lines || []).some(l => l.orderId === 'I1')), '②正：重述后的行进建龙批 iob_' + R3.slice(0, 4) + '…，不在任何人工批里');
  const bs3 = (after3 && after3.batches) || [], byId3 = {}; bs3.forEach(b => { byId3[b.id] = b; });
  const o3 = byId3['iob_' + R1] || {}, n3 = byId3['iob_' + R3] || {};
  // 问600③：已发出的批号永不变；回填新插入的批取「同一半月下一个号」，其后已有的批号不后移
  { const noB = {}; ((before3 && before3.batches) || []).forEach(b => { noB[b.id] = b.no; });
    const moved = Object.keys(noB).filter(id => !byId3[id] || byId3[id].no !== noB[id]);
    ok(Object.keys(noB).length === 5 && moved.length === 0, '③正：新插一批后，原 5 批的批号一个不变（变动：' + (moved.join('、') || '无') + '）');
    const bse = no => String(no).replace(/\d+$/, ''), ser = no => Number((String(no).match(/(\d+)$/) || [0, 1])[1]) || 1;
    const sameBase = Object.keys(noB).filter(id => /^JC-RK-\d{6}[AB]/.test(noB[id]) && bse(noB[id]).replace(/(\d)$/, '$1') && String(noB[id]).replace(/\d+$/, '').slice(0, 13) === String(n3.no).replace(/\d+$/, '').slice(0, 13));
    const maxOld = sameBase.reduce((m, id) => Math.max(m, noB[id] === noB[id].replace(/\d+$/, '') ? 1 : ser(noB[id])), 0);
    ok(!sameBase.length || ser(n3.no) === maxOld + 1, '③反：新批号＝同一半月已有最大序号加一（得 ' + n3.no + '，同半月旧批 ' + sameBase.map(id => noB[id]).join('、') + '）'); }
  ok(bs3.length === 6 && !!o3.id && !!n3.id, '新旧两批都留（共 ' + bs3.length + ' 批）');
  ok(o3.amountWan === old3.amountWan && near(o3.inT, old3.inT) && o3.amountWan > 0, '旧批合计不改：' + o3.amountWan + ' 万元（重结前 ' + old3.amountWan + '）');
  ok(near(n3.inT, 30.123) && Math.abs(n3.amountWan - Math.round(30.123 * 3501.5 / 10) / 1000) < 0.0015, '新批按重结数：30.123 吨、' + n3.amountWan + ' 万元');
  const eo = await ex('o-jcp', 'iob_' + R1, 'in'), en = await ex('o-jcp', 'iob_' + R3, 'in');
  if (eo.buf && en.buf) {
    const O = book(eo.buf).sheets[0].cells, N = book(en.buf).sheets[0].cells;
    { const cO = CAP.filter(x => x.kind === 'in' && x.view.inRows.some(r => r.o._id === 'I1' && r.p === p1 && r.w === 30123)).pop(), cN = CAP.filter(x => x.kind === 'in' && x.view.inRows.length === 1 && x.view.inRows[0].p === 3501.5).pop();
      const noteO = k => cO ? cO.view.inRows.filter(r => r.o._id === k).map(r => r.note) : [];
      ok(noteO('I1').join() === '已红冲，重结见 ' + n3.no + ' 批', '数据层（传给模板前的入库行）：旧批 I1 行备注「' + noteO('I1').join() + '」＝已红冲，重结见 ' + n3.no + ' 批（原断言入库单 Q5）');
      ok(noteO('I2').join() === '', '数据层：旧批没红冲的 I2 行备注空（原断言 Q6 空），得「' + noteO('I2').join() + '」');
      ok(!!cN && cN.view.inRows[0].note === '' && cN.view.inRows[0].w === 30123 && cN.view.inRows[0].p === 3501.5, '数据层：新批入库行 I1 按重结价 3501.5、备注空（原断言新批 N5、Q5）'); }
    ok(O.K5.v === p1 && O.I5.v === 30.123, '旧批入库单 I1 行照原数 ' + O.I5.v + ' 吨 @' + O.K5.v + '（表2 没有备注列，「已红冲，重结见」字样不再出现在导出件里）');
    ok(near(O.L5.v + O.L6.v, 30.123 * p1 + 20.5 * p2), '旧批入库单各行金额合计照原数 ' + (O.L5.v + O.L6.v));
    ok(N.K5.v === 3501.5 && N.I5.v === 30.123 && blank(N.I6), '新批入库单 I1 行按重结价 3501.5，只这一行');
    if (OUTDIR) { fs.writeFileSync(path.join(OUTDIR, '红冲旧批-' + eo.r.fileName), eo.buf); fs.writeFileSync(path.join(OUTDIR, '红冲新批-' + en.r.fileName), en.buf); }
  } else ok(false, '红冲新旧两批入库单没导出：' + say(eo.r) + '／' + say(en.r));
  const eoo = await ex('o-jcp', 'iob_' + R1, 'out');
  if (eoo.buf) ok(book(eoo.buf).sheets[0].cells.N5.v === p1, '旧批出库单 O1 单价照旧批快照 ' + p1);
  else ok(false, '旧批出库单没导出：' + say(eoo.r));

  // 问600④：已有批的批名、日期区间定了就不变——单子的业务日期事后改了、重新列批也不重算批名、批日期、编号
  { const L0 = await call('o-jcp', { action: 'ioBatches' });
    const keyOf = r => (r.batches || []).map(b => [b.id, b.no, b.title, b.ymd].join('|')).sort().join(';');
    const snapD = JSON.stringify((S.settle_batches || []).map(b => [b._id, b.title, b.dates, b.ymd]));
    const o2 = ord('I2'), d0 = o2.date; o2.date = '2026-11-20';   // I2 业务日期改到 11 月
    const L1 = await call('o-jcp', { action: 'ioBatches' });
    ok(keyOf(L1) === keyOf(L0) && L0.total > 0, '④正：单子日期事后改了，重新列批，各批编号、批名、日期不变（' + L1.total + ' 批）');
    ok(JSON.stringify((S.settle_batches || []).map(b => [b._id, b.title, b.dates, b.ymd])) === snapD, '④反：库里批名、日期区间原样没被重算写回');
    o2.date = d0; }
  // 问600⑤：回填登记处（applyRows 的 dl.push）的排除——非重述、仍带人工标记的脏行，回填后仍是人工、不登记进建龙批
  { const nb5 = S.settle_batches.length;
    S.orders.push(IN('X1', '2026-10-03', '晋X1', [it(SPEC, 'HX1', 5)]), IN('XM', '2026-10-03', '晋XM', [it(SPEC, 'HXM', 6, { settleBy: 'manual' })]));
    const SX = settleBook([{ date: '2026-10-03', truck: '晋X1', product: '螺纹钢', spec: SPEC, qty: 5, price: 3100 }, { date: '2026-10-03', truck: '晋XM', product: '螺纹钢', spec: SPEC, qty: 6, price: 3100 }]);
    const RX = rid(), apX = await call('o-jcp', { action: 'apply', fileID: SX, reqId: RX });
    const BX = (S.settle_batches || []).find(b => b._id === 'iob_' + RX);
    ok(apX && apX.ok && ord('X1').items[0].settled === true && ord('XM').items[0].settled === true, '⑤：两行都回填了成本价（' + say(apX) + '）');
    ok(!!BX && BX.lines.map(l => l.orderId).join() === 'X1', '⑤正：正常行 X1 登记进建龙批，带人工标记的 XM 不登记（批里：' + (BX ? BX.lines.map(l => l.orderId).join() : '无批') + '）');
    ok(ord('XM').items[0].settleBy === 'manual' && ord('X1').items[0].settleBy === undefined, '⑤反：XM 仍记人工、X1 不被打标（' + ord('XM').items[0].settleBy + '／' + ord('X1').items[0].settleBy + '）');
    S.orders.length -= 2; S.settle_batches.length = nb5; }
  // 8. 守卫：settle_batches 只云函数读写；前端不直读；「查看全部」钮暂不响应；入口只在集采结算页
  const mp = p => { try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch (e) { return ''; } };
  const walk = d => { let o = []; try { fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).forEach(e => { const q = d + '/' + e.name; if (e.isDirectory()) { if (e.name !== 'node_modules') o = o.concat(walk(q)); } else if (/\.(js|wxml)$/.test(e.name)) o.push(q); }); } catch (e) {} return o; };
  const mpFiles = walk('miniprogram');
  ok(!mpFiles.some(f => /settle_batches/.test(mp(f))), '小程序端没有一处直读 settle_batches');
  const cfUse = walk('cloudfunctions').filter(f => /settle_batches/.test(mp(f)));
  ok(cfUse.join() === 'cloudfunctions/settle/index.js', '只 settle 云函数读写 settle_batches（' + cfUse.join('、') + '）');
  const CARD = 'miniprogram/pages/add-tool/sheets/iob-card/';
  const callB = mpFiles.filter(f => /action:\s*'ioBatches'/.test(mp(f))), callE = mpFiles.filter(f => /action:\s*'ioExport'/.test(mp(f)));
  ok(callB.join() === CARD + 'index.js', '取批入口只在出入库单组件（挂在结算页，主包页面里不再带取数代码）（' + callB.join('、') + '）');
  ok(callE.join() === CARD + 'index.js', '下载入口只在出入库单组件（' + callE.join('、') + '）');
  const users = mpFiles.filter(f => /\.wxml$/.test(f) && /<iob-card\b/.test(mp(f)));
  ok(users.join() === 'miniprogram/pages/add-tool/pg-settle/index.wxml,miniprogram/pages/settle/index.wxml', '出入库单组件只挂在结算页（' + users.join('、') + '）');
  let sj = {}; try { sj = JSON.parse(mp('miniprogram/pages/settle/index.json')); } catch (e) {}
  ok((sj.usingComponents || {})['iob-card'] === '/pages/add-tool/sheets/iob-card/index' && (sj.componentPlaceholder || {})['iob-card'] === 'view', '结算页（主包）按分包异步组件引 iob-card（有占位）');
  const wx = mp(CARD + 'index.wxml');
  const allBtn = (wx.match(/<view[^>]*class="iob-all"[^>]*>/) || [''])[0];
  ok(!!allBtn && !/bind|catch/.test(allBtn), '「查看全部 N 批 ›」保留、暂不响应（没绑事件）');
  ok(/wx:if="\{\{iob && iob.total\}\}"/.test(wx), '出入库单块只在有批时出');
  const cj = mp(CARD + 'index.js');
  const lj = (cj.match(/\n    load\(\) \{[\s\S]*?\n    \},\n/) || [''])[0];
  ok(/bookunits\.js'\)\.ioUnitOf\(me, as, cur\)/.test(lj), '出入库单组件按 ioUnitOf（三本账）判当前账，服务端仍是硬闸');
  const pj = mp('miniprogram/pages/settle/index.js');
  ok(!/loadIob|ioBatches/.test(pj) && /iobRev: this\.data\.iobRev \+ 1/.test(pj) && /<iob-card bk="\{\{bk\}\}" rev="\{\{iobRev\}\}"/.test(mp('miniprogram/pages/settle/index.wxml')), '结算页（主包）只留回填后 iobRev +1 的触发，取数不在主包');
  // 冻结区没碰
  const { execSync } = require('child_process');
  const cp = require('child_process');
// 问1017 已批例外（b1a54d8ea／9361c6ecf）：闻喜库任务列表和上传半屏各加一行「出货单位」（只显示）。冻结核对：只许多这十行新增，无删改、别处零差异
  const SHIP1017 = [/^\/\/ 问1017：出货单位圆点色（贸易 \/ 物贸 \/ 集采），只显示用$/, /^function shipDotOf\(u\) \{ u = String\(u \|\| ''\); return u\.indexOf\('集采'\) >= 0 \? 'wt-dot-jc' : \(u\.indexOf\('贸易分公司'\) >= 0 \? 'wt-dot-ty' : 'wt-dot-wm'\); \}$/,
    /^\s*shipUnit: String\(t\.shipUnit \|\| ''\), shipDot: shipDotOf\(t\.shipUnit\),(   \/\/ 问1017：出货单位一行，只显示)?$/,
    /^    <view class="wt-meta wt-ship" wx:if="\{\{t\.shipUnit\}\}">出货单位 <text class="wt-dot \{\{t\.shipDot\}\}">●<\/text>\{\{t\.shipUnit\}\}<\/view>$/,
    /^    <view class="wt-sheet-sub" wx:if="\{\{cur\.shipUnit\}\}">出货单位 <text class="wt-dot \{\{cur\.shipDot\}\}">●<\/text>\{\{cur\.shipUnit\}\}<\/view>$/,
    /^\.wt-dot\{ font-size:20rpx;margin-right:8rpx; \}$/, /^\.wt-dot-ty\{ color:#5E9A78; \}$/, /^\.wt-dot-wm\{ color:#C58B52; \}$/, /^\.wt-dot-jc\{ color:#5B8DB8; \}$/];
  const wxtaskStray = (root, base, paths) => { let d = ''; try { d = cp.execFileSync('git', ['diff', '-U0', base, '--'].concat(paths), { cwd: root, encoding: 'utf8' }); } catch (e) { return ['git 失败：' + e.message]; }
    const chg = d.split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
    const bad = chg.filter(l => !(l === require('./_role1184b.js').WANT[0]) && (l[0] === '-' || !SHIP1017.some(re => re.test(l.slice(1))))); return /utils\/role\.js/.test(d) && !require('./_role1184b.js').zeroOrCuststock(base) ? bad.concat(['role.js 有改动']) : bad; };
  const stray = wxtaskStray(ROOT, 'b4632c645', ['miniprogram/pages/wxtask', 'miniprogram/utils/role.js']);
  ok(stray.length === 0, '闻喜库页（只多问1017 已批的出货单位十行、无删改）、ROLE_TABS 没动' + (stray.length ? '（' + stray.join(' | ').slice(0, 200) + '）' : ''));

  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 条不过（共 ' + n + ' 条）' : '✅ 全过 ' + n + ' 条'));
  process.exit(bad ? 1 : 0);
})();
