// -*- coding: utf-8 -*-
// 演练 d6906 · 问906：发票包对账核销「一劳永逸」——真包回归＋变体反例＋状态／幂等／写失败／超期告警
// 真包只按路径读（尿袋，不进仓库）；不在的跳过并大声说。变体包现造。只读线上＝不连；全程内存桩。
require('./clock_after_launch');
// 反证：MUT=<k> 撤掉 894-1 的批次标识逻辑，本演练必须变红（崩溃退出码 2，不算红）
const L = require('./lib_d313x');
const SF = 'cloudfunctions/settle/index.js';
const MUTS = {
  no_batch_stamp: [SF, "if (kv.multi) { it.invoiceBatch = kv.batch; it.invoiceNos = kv.nos.slice(); }", ""],
  overwrite_foreign: [SF, "if (it.invoiced === true && (it.invoiceNo || it.invoiceBatch)) { amb++; return; }", ""]
};
L.mutate(MUTS);
const fs = require('fs');
const XLSX = require('xlsx-js-style');
const { load, S, as } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
const settle = load('cloudfunctions/settle/index.js');
const FILES = {};
require('./load').stub.downloadFile = async ({ fileID }) => { if (!FILES[fileID]) throw new Error('无 ' + fileID); return { fileContent: FILES[fileID] }; };
function zipStore(list) {
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = (b) => { let c = -1; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const locals = [], central = []; let off = 0;
  list.forEach(({ name, data }) => {
    const nm = Buffer.from(name, 'utf8'), c = crc(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt32LE(c, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nm.length, 26);
    locals.push(lh, nm, data);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt32LE(c, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    central.push(ch, nm); off += 30 + nm.length + data.length;
  });
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(list.length, 8); end.writeUInt16LE(list.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([Buffer.concat(locals), cd, end]);
}

const r2 = (x) => Math.round(x * 100) / 100;
function wbBuf(sheets) { const wb = XLSX.utils.book_new(); sheets.forEach(([n, a]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a), n)); return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }); }
const HO_HEAD = ['序号', '发票属性\n（专票/普票）', '发票代码', '发票号码', '开票日期', '开票方名称', '不含税金额', '税额', '含税金额', '税率', '备注', '结算日期'];
// 现造一包：lines=[{no,spec,qty,amt,tax}]；opt.head：'full'|'noamt'|'none'；opt.ho：[{no,amt,tax,inc}]（默认按明细合计）；opt.period；opt.lineInc：false＝明细不带价税合计列
function mk(lines, opt) {
  opt = opt || {};
  const nos = []; lines.forEach(l => { if (nos.indexOf(l.no) < 0) nos.push(l.no); });
  const sum = (no, k) => r2(lines.filter(l => l.no === no).reduce((a, l) => a + l[k], 0));
  const det = [['发票号码', '开票项目名称', '规格型号', '单位', '数量', '金额', '价税合计', '税率', '税额']];
  lines.forEach(l => det.push([l.no, '*黑色金属冶炼压延品*螺纹钢 HRB400E', l.spec, '吨', l.qty, l.amt, opt.lineInc === false ? '' : r2(l.amt + l.tax), '0.130000', l.tax]));
  const sheets = [];
  if (opt.head !== 'none') {
    if (opt.head === 'noamt') sheets.push(['已开票', [['发票号码', '税额', '价税合计']].concat(nos.map(n => [n, sum(n, 'tax'), r2(sum(n, 'amt') + sum(n, 'tax'))]))]);
    else sheets.push(['已开票', [['发票号码', '金额', '税额', '价税合计']].concat(nos.map(n => [n, sum(n, 'amt'), sum(n, 'tax'), r2(sum(n, 'amt') + sum(n, 'tax'))]))]);
  }
  sheets.push(['已开票明细', det]);
  const hoRows = opt.ho || nos.map(n => ({ no: n, amt: sum(n, 'amt'), tax: sum(n, 'tax'), inc: r2(sum(n, 'amt') + sum(n, 'tax')) }));
  const ho = [['山西建投物资贸易有限公司交接发票登记表'], [], HO_HEAD];
  hoRows.forEach((h, i) => ho.push([i + 1, '专票', '', h.no, 46329, '山西建龙实业有限公司', h.amt, h.tax, h.inc, 0.13, '山晋国际', opt.period || '10.26-10.31']));
  const hs = (k) => r2(hoRows.reduce((a, h) => a + (Number(h[k]) || 0), 0));
  ho.push(['合计：', '', '', '', '', '', hs('amt'), hs('tax'), hs('inc')]);
  return zipStore([{ name: 'a/开票信息.xlsx', data: wbBuf(sheets) }, { name: 'a/移交.xlsx', data: wbBuf([['26.11.3山晋国际', ho]]) }]);
}
S.users = [{ _id: 'u-p', _openid: 'o-p', name: '物采员', role: 'purchase', status: 'active' }];
const st = async (ev) => { as('o-p'); return await settle.main(ev); };
const mkOrder = (id, date, spec, qty, inc, tax) => ({ _id: id, code: id, ticketNo: 'T' + id, mode: 'in', date: date, voided: false, settleStatus: 'settled', party: '山西建龙实业有限公司', items: [{ spec: spec, weight: qty, settled: true, settleQty: qty, costAmount: inc, tax: tax }] });
const stamped = () => S.orders.filter(o => o.items.some(i => i.invoiced === true));
const NO1 = '26142000006060000001', NO2 = '26142000006060000002';
const SA = 'Φ16×9000', SB = 'Φ20×12000';
// 基础场景：A 规格 2 车各 10 吨、B 规格 1 车 5 吨，全在 10.26-10.31
const baseOrders = () => [mkOrder('B-A1', '2026-10-27', SA, 10, 11300, 1300), mkOrder('B-A2', '2026-10-28', SA, 10, 11300, 1300), mkOrder('B-B1', '2026-10-29', SB, 5, 5650, 650)];
const baseLines = (no) => [{ no: no || NO1, spec: SA, qty: 20, amt: 20000, tax: 2600 }, { no: no || NO1, spec: SB, qty: 5, amt: 5000, tax: 650 }];
async function run(name, zip, orders) { S.orders = orders; FILES[name] = zip; const p = await st({ action: 'invoiceParse', fileID: name }); return p; }

(async () => {
  // ───── 一、变体：基线（全对上）＋ 幂等＋撤销往返 ─────
  console.log('— 基线：全对上');
  let p = await run('base', mk(baseLines()), baseOrders());
  if (process.env.D6906_DBG) console.log(JSON.stringify(p).slice(0, 1500));
  ok(p.ok && p.result.state === 'balanced', '状态 balanced');
  ok(p.result.checks.hoGap && p.result.checks.hoGap.inc === 0 && p.result.checks.hoGap.noTax === 0 && p.result.checks.hoGap.tax === 0, 'hoGap 三项（含税／不含税／税）都是 0');
  ok(Object.keys(p.result.sources || {}).length >= 1, '每张票有数据来源标记 ' + JSON.stringify(p.result.sources));
  let a = await st({ action: 'invoiceApply', fileID: 'base' });
  ok(a.ok && a.state === 'applied' && a.applied.cars === 3 && stamped().length === 3, '核销：state=applied、盖 3 车');
  ok(a.applied.detail && a.applied.detail.stamped && a.applied.detail.stamped.list.length === 3 && a.applied.detail.stamped.cars === 3, '逐单明细 detail.stamped 有 3 条');
  let a2 = await st({ action: 'invoiceApply', fileID: 'base' });
  ok(a2.ok && a2.state === 'already' && a2.applied.cars === 0 && stamped().length === 3, '重复上传同一包：state=already，不重复盖');
  let u = await st({ action: 'invoiceUnapply', fileID: 'base' });
  ok(u.ok && stamped().length === 0, '撤销：全部还原');
  ok(S.orders.every(o => o.items.every(i => i.invoiced !== true && !i.invoiceNo) && (o.invoiceStatus === 'none' || o.invoiceStatus === undefined || o.invoiceStatus === '')), '撤销后 invoiced 非真、invoiceNo 空、invoiceStatus 回 none');
  let u2 = await st({ action: 'invoiceUnapply', fileID: 'base' });
  ok(!u2.ok, '第二次撤销：ok=false（没有可撤的）');
  a = await st({ action: 'invoiceApply', fileID: 'base' });
  ok(a.ok && a.state === 'applied' && stamped().length === 3, '撤销后可重新核销');

  // ───── 二、写失败不报成功 ─────
  console.log('— 写失败');
  S.orders = baseOrders(); FILES.base = FILES.base;
  S.__updThrowOn = { orders: '写入超时（演练桩）' };
  a = await st({ action: 'invoiceApply', fileID: 'base' });
  delete S.__updThrowOn;
  ok(a.ok === false && a.state === 'failed' && a.applied.failed.cars === 3, '全部写失败：ok=false、state=failed、失败 3 单');
  ok(stamped().length === 0 && a.applied.cars === 0, '失败的单不算盖上（盖 0 单）');
  a = await st({ action: 'invoiceApply', fileID: 'base' });
  ok(a.ok && a.state === 'applied' && stamped().length === 3, '库恢复后重传同一包即补齐');

  // ───── 三、票头缺不含税金额 ─────
  console.log('— 票头缺不含税金额');
  p = await run('noamt', mk(baseLines(), { head: 'noamt' }), baseOrders());
  ok(p.ok && p.result.state === 'balanced', '能从明细推出 → balanced（不当 0、不空跑）');
  ok(p.result.sources[NO1] && p.result.sources[NO1] !== 'head', '数据来源标明不是票头：' + JSON.stringify(p.result.sources));
  // 反例：票头无、明细无价税合计列、移交单不含税金额为空 → 取不到，必须点名
  p = await run('noamt-bad', mk(baseLines(), { head: 'none', lineInc: false, ho: [{ no: NO1, amt: '', tax: 3250, inc: 28250 }] }), baseOrders());
  ok(p.ok && p.result.state === 'unobtainable', '反例：真取不到 → unobtainable（不用 0 糊过去）：' + p.result.state);
  ok((p.result.missing || []).some(m => m.invoiceNo === NO1 && m.column === '不含税金额'), 'missing 点名发票号和缺的列「不含税金额」');
  a = await st({ action: 'invoiceApply', fileID: 'noamt-bad' });
  ok(a.ok === false && a.state === 'unobtainable' && stamped().length === 0, '取不到时核销被拒、一单不盖');

  // ───── 四、两表不配套 ─────
  console.log('— 两表不配套');
  p = await run('mismatch', mk(baseLines(), { ho: [{ no: NO2, amt: 25000, tax: 3250, inc: 28250 }] }), baseOrders());
  ok(p.ok && p.result.checks.invoiceNoMatch === false && p.result.state === 'unbalanced', '移交单是另一批票号：invoiceNoMatch=false、state=unbalanced');
  a = await st({ action: 'invoiceApply', fileID: 'mismatch' });
  ok(a.ok === false && stamped().length === 0, '核销被拒、一单不盖');

  // ───── 五、移交单金额拆三项差 ─────
  console.log('— hoGap 三项');
  p = await run('hogap', mk(baseLines(), { ho: [{ no: NO1, amt: 25005, tax: 3245, inc: 28250 }] }), baseOrders());
  const g = p.result.checks.hoGap;
  ok(g && g.inc === 0 && Math.abs(g.noTax + 5) < 0.001 && Math.abs(g.tax - 5) < 0.001, '含税差 0、不含税差 −5、税差 +5（票头减移交单；拆开报，不被抵消）：' + JSON.stringify(g));
  ok(p.result.state === 'unbalanced', '差 5 元不放过：state=unbalanced');
  p = await run('hogap2', mk(baseLines(), { ho: [{ no: NO1, amt: 25000.01, tax: 3250, inc: 28250.01 }] }), baseOrders());
  ok(p.result.state === 'unbalanced' && p.result.checks.hoGap.inc !== 0, '移交单差 0.01 元不算对平（零容差，问894 保留）：' + p.result.state + ' ' + JSON.stringify(p.result.checks.hoGap));
  p = await run('hogap0', mk(baseLines(), { ho: [{ no: NO1, amt: 25000, tax: 3250, inc: 28250 }] }), baseOrders());
  ok(p.result.state === 'balanced' && p.result.checks.hoGap.inc === 0 && p.result.checks.hoGap.noTax === 0 && p.result.checks.hoGap.tax === 0, '正例：移交单差 0.00 才 balanced');
  p = await run('hogap3', mk(baseLines(), { ho: [{ no: NO1, amt: 25000.05, tax: 3250, inc: 28250.05 }] }), baseOrders());
  ok(p.result.state !== 'balanced', '差 0.05 元不容忍（只严不松）');

  // ───── 六、一个规格对不上 → partial，只核销对上的 ─────
  console.log('— 部分对上');
  const ord6 = baseOrders(); ord6[2].items[0].settleQty = 6; ord6[2].items[0].weight = 6;   // B 规格结算 6 吨、发票 5 吨
  p = await run('part', mk(baseLines()), ord6);
  ok(p.ok && p.result.state === 'partial' && p.result.okCount === 1, '一个规格对上、一个对不上：state=partial、okCount=1');
  a = await st({ action: 'invoiceApply', fileID: 'part' });
  ok(a.ok === false && a.state === 'partial' && a.needConfirm === true && stamped().length === 0, '不带确认：拒绝并提示可选只核销对上的，一单不盖');
  a = await st({ action: 'invoiceApply', fileID: 'part', partial: true });
  ok(a.ok && a.state === 'partial' && stamped().length === 2 && stamped().every(o => o.items[0].spec === SA), '带确认：只盖对上的 A 规格 2 车，B 不盖');
  ok(a.applied.heldSpecs === 1, 'heldSpecs＝被留下的规格数 1：' + JSON.stringify(a.applied.heldSpecs));

  // ───── 七、一个规格跨多张票 → 按批次标识盖章（问894-1），标识对不上的仍列待认领 ─────
  console.log('— 规格跨多张票');
  const L7 = [{ no: NO1, spec: SA, qty: 10, amt: 10000, tax: 1300 }, { no: NO2, spec: SA, qty: 10, amt: 10000, tax: 1300 }, { no: NO1, spec: SB, qty: 5, amt: 5000, tax: 650 }];
  const ho7 = [{ no: NO1, amt: 15000, tax: 1950, inc: 16950 }, { no: NO2, amt: 10000, tax: 1300, inc: 11300 }];
  const ord7 = baseOrders();
  // 另一单 A 规格早已盖了别批的批次标识：不得被覆盖，必须列待认领（ambiguous 计数）
  const foreign = mkOrder('B-A9', '2026-10-30', SA, 7, 7910, 910); foreign.items[0].invoiced = true; foreign.items[0].invoiceNo = 'X000'; foreign.items[0].invoiceBatch = 'PKother0000'; foreign.items[0].invoiceNos = ['X000', 'X001'];
  ord7.push(foreign);
  p = await run('span', mk(L7, { ho: ho7 }), ord7);
  a = await st({ action: 'invoiceApply', fileID: 'span', partial: true });
  const pk7 = a.applied && a.applied.pkgId;
  const byId = (id) => S.orders.find(o => o._id === id).items[0];
  ok(/^PK[0-9a-f]{10}$/.test(pk7 || ''), '回执带包号 pkgId：' + pk7);
  ok(['B-A1', 'B-A2'].every(id => byId(id).invoiced === true && byId(id).invoiceBatch === pk7 && JSON.stringify(byId(id).invoiceNos) === JSON.stringify([NO1, NO2])), '跨票 A 规格两车盖同一包号 + 全部票号（不瞎指一张票）');
  ok(byId('B-B1').invoiced === true && byId('B-B1').invoiceNo === NO1 && !byId('B-B1').invoiceBatch, '单票 B 规格只写票号、不带批次');
  ok(byId('B-A9').invoiceBatch === 'PKother0000' && byId('B-A9').invoiceNo === 'X000', '别批已盖的单不被覆盖');
  ok(a.applied.detail.stamped.list.every(x => x.no !== 'TB-A9') && a.applied.cars === 3, '别批标识的单不计入本包盖章（本包只盖 3 车）');
  // 跨票规格对不平（A 规格结算 19 吨、发票 20 吨）：标识不乱盖，该规格列待认领（held）并写原因，对上的 B 规格照盖
  const ord7b = baseOrders(); ord7b[1].items[0].settleQty = 9; ord7b[1].items[0].weight = 9;
  p = await run('span2', mk(L7, { ho: ho7 }), ord7b);
  a = await st({ action: 'invoiceApply', fileID: 'span2', partial: true });
  ok(a.applied && a.applied.heldSpecs === 1 && (a.applied.held || []).length === 1 && /数量或金额对不平/.test(String(a.applied.held[0].reason || '')) && S.orders.filter(o => o.items[0].spec === SA).every(o => o.items[0].invoiced !== true && !o.items[0].invoiceBatch) && byId('B-B1').invoiced === true, '跨票规格对不上：不盖批次标识、列待认领并写原因，对上的 B 照盖：' + JSON.stringify(a.applied && a.applied.held));

  // ───── 八、跨月区间 ─────
  console.log('— 跨月区间 10.29-11.03');
  const ord8 = [mkOrder('M-1', '2026-10-28', SA, 10, 11300, 1300), mkOrder('M-2', '2026-10-30', SA, 10, 11300, 1300), mkOrder('M-3', '2026-11-02', SB, 5, 5650, 650), mkOrder('M-4', '2026-11-05', SB, 5, 5650, 650)];
  p = await run('xm', mk([{ no: NO1, spec: SA, qty: 10, amt: 10000, tax: 1300 }, { no: NO1, spec: SB, qty: 5, amt: 5000, tax: 650 }], { period: '10.29-11.03' }), ord8);
  ok(p.ok && p.result.state === 'balanced', '跨月区间对账 balanced（区间内 10.30、11.02 两车）');
  a = await st({ action: 'invoiceApply', fileID: 'xm' });
  ok(a.ok && JSON.stringify(stamped().map(o => o._id).sort()) === JSON.stringify(['M-2', 'M-3']), '只盖区间内的 M-2（10.30）、M-3（11.02），区间外 10.28、11.05 不盖');

  // ───── 九、超 15 天未开票告警 ─────
  console.log('— 超期未开票告警');
  const T = Date.parse('2026-11-11T00:00:00+08:00'), D = 86400000;
  const ov = (id, party, ago, extra) => Object.assign({ _id: id, code: id, party: party, mode: 'in', voided: false, date: '2026-10-01', logs: ago == null ? [] : [{ act: '结算回填', t: new Date(T - ago * D).toISOString() }], items: [{ settled: true, settleQty: 10, costAmount: 11300 }] }, extra || {});
  const sc = settle.__invoiceOverdueScan([ov('o16', '甲钢厂', 16), ov('o14', '甲钢厂', 14), ov('o20', '乙钢厂', 20), ov('oinv', '甲钢厂', 30, { invoiceStatus: 'invoiced' }), ov('onolog', '甲钢厂', null), ov('ovoid', '甲钢厂', 30, { voided: true })], T, 15);
  ok(sc.alarm === true && sc.cars === 2 && sc.groups.length === 2, '16 天、20 天各一车告警，按供应商分两组：' + JSON.stringify(sc.groups.map(x => x.supplier + x.cars)));
  ok(!sc.groups.some(x => x.list.some(y => y.no === 'o14' || y.no === 'oinv' || y.no === 'onolog' || y.no === 'ovoid')), '14 天、已开票、无回填记录、已作废都不算');
  ok(settle.__invoiceOverdueScan([ov('o15', '甲钢厂', 15)], T, 15).alarm === false, '正好 15 天不告警（超过才告）');
  const nowD = Date.now(); S.orders = [Object.assign(ov('o16', '甲钢厂', 16, { date: new Date(nowD + 8 * 3600000 - 20 * D).toISOString().slice(0, 10) }), { logs: [{ act: '结算回填', t: new Date(nowD - 16 * D).toISOString() }] })];
  const ovr = await st({ action: 'invoiceOverdue' });
  if (process.env.D6906_DBG) console.log(JSON.stringify(ovr));
  ok(ovr.ok && ovr.alarm === true, '线上动作 invoiceOverdue 可调（只读）');

  // ───── 十、真包（尿袋，按路径读） ─────
  console.log('— 真包回归');
  const GOLD = JSON.parse(fs.readFileSync(__dirname + '/d6906_gold.json', 'utf8'));
  const REAL = [
    ['a', '/Volumes/尿袋/草稿/问905/建龙-10.26-10.31.zip'],
    ['b', '/Volumes/尿袋/草稿/问905/建龙-10.19-10.25.zip'],
    ['w1', '/Volumes/尿袋/草稿/w1.zip'], ['w2', '/Volumes/尿袋/草稿/w2.zip']
  ];
  const STUB = [
  ['RK20261019-001', '2026-10-19', 'Φ16×12000', 36.975, 113217.45, 13025.02], ['RK20261019-002', '2026-10-19', '盘螺Φ8', 35.08, 112326.16, 12922.48], ['RK20261019-003', '2026-10-19', '盘螺Φ8', 35.2, 112710.4, 12966.68],
  ['RK20261021-001', '2026-10-21', 'Φ20×12000', 35.266, 104457.89, 12017.28], ['RK20261022-001', '2026-10-22', 'Φ22×12000', 36.482, 111707.88, 12851.35],
  ['RK20261022-002', '2026-10-22', 'Φ28×12000', 36.51, 113619.12, 13071.23], ['RK20261022-003', '2026-10-22', 'Φ28×12000', 36.51, 113619.12, 13071.23],
  ['RK20261022-004', '2026-10-22', 'Φ32×12000', 37.485, 116653.32, 13420.29], ['RK20261022-005', '2026-10-22', 'Φ32×12000', 27.489, 85545.77, 9841.55],
  ['RK20261023-001', '2026-10-23', 'Φ12×9000', 36.358, 113873.26, 13100.46], ['RK20261024-001', '2026-10-24', 'Φ12×12000', 37.504, 117462.53, 13513.39],
  ['RK20261028-001', '2026-10-28', 'Φ25×9000', 35.896, 108477.71, 12479.74],
  ['RK20261030-001', '2026-10-30', 'Φ20×12000', 35.266, 103399.91, 11895.57], ['RK20261031-001', '2026-10-31', 'Φ20×12000', 35.266, 103399.91, 11895.57],
  ['RK20261031-002', '2026-10-31', 'Φ20×12000', 35.266, 103399.91, 11895.57], ['RK20261031-003', '2026-10-31', 'Φ20×12000', 35.266, 103399.91, 11895.57],
  ['RK20261031-004', '2026-10-31', 'Φ28×12000', 34.076, 105022.23, 12082.2], ['RK20261031-005', '2026-10-31', 'Φ28×12000', 34.076, 105022.23, 12082.2]
];
  const real = () => STUB.map(r => ({ _id: r[0], code: r[0], ticketNo: 'T' + r[0], mode: 'in', date: r[1], voided: false, settleStatus: 'settled', party: '山西建龙实业有限公司', items: [{ spec: r[2], weight: r[3], settled: true, settleQty: r[3], costAmount: r[4], tax: r[5] }] }));
  const EXP = {
    a: { cars: 7, amount: 732121.81, ids: STUB.slice(11).map(x => x[0]), inv: { '26142000001655547526': 7 } },
    b: { cars: 11, amount: 1215192.9, ids: STUB.slice(0, 11).map(x => x[0]), inv: { '26142000001602328516': 9, '26142000001602328531': 2 } }
  };
  for (const [k, path] of REAL) {
    if (!fs.existsSync(path)) { console.log('  ⚠️ 跳过（文件不在）：' + path + (GOLD[k] ? '' : '  ← 此包无金标，仅提示')); continue; }
    const buf = fs.readFileSync(path);
    const pkg = settle.parseInvoiceZip(buf);
    const g0 = GOLD[k];
    if (!g0) { console.log('  ⚠️ ' + path + ' 无金标，只确认能解析：票 ' + Object.keys(pkg.linesData.invMeta).length + ' 张'); continue; }
    const rc = settle.reconcileInvoice(pkg, {});
    ok(pkg.handover.invoices[0].period === g0.period, k + '：区间 ' + g0.period);
    ok(JSON.stringify(Object.keys(pkg.linesData.invMeta).sort()) === JSON.stringify(g0.invoices.map(x => x.no)), k + '：票号 ' + g0.invoices.map(x => x.no).join('、'));
    g0.invoices.forEach(x => { const m = pkg.linesData.invMeta[x.no]; ok(Math.round(m.inc * 100) === Math.round(x.inc * 100) && Math.round(m.amt * 100) === Math.round(x.amt * 100) && Math.round(m.tax * 100) === Math.round(x.tax * 100) && m.src === x.src, k + '：票 …' + x.no.slice(-6) + ' 含税 ' + x.inc + '／不含税 ' + x.amt + '／税 ' + x.tax + '（来源 ' + x.src + '）'); });
    const per = {}; pkg.linesData.lines.forEach(l => { const q = per[l.spec] || (per[l.spec] = { amt: 0, tax: 0 }); q.amt += l.amtNoTax; q.tax += l.tax; });
    g0.specs.forEach(s => { const r = rc.rows.find(x => x.spec === s.spec); const q = per[s.spec] || {}; ok(!!r && Math.abs(r.invQty - s.qty) < 0.0005 && Math.round(r.invInc * 100) === Math.round(s.inc * 100) && Math.round(q.amt * 100) === Math.round(s.amt * 100) && Math.round(q.tax * 100) === Math.round(s.tax * 100), k + '：规格 ' + s.spec + ' 数量 ' + s.qty + ' 含税 ' + s.inc + ' 不含税 ' + s.amt + ' 税 ' + s.tax); });
    ok(rc.checks.invoiceNoMatch === true && rc.checks.hoGap.inc === 0 && rc.checks.hoGap.noTax === 0 && rc.checks.hoGap.tax === 0 && rc.checks.lineVsMeta === 0 && rc.checks.lineTaxVsMeta === 0, k + '：包内各项差全 0、票号配套');
    if (EXP[k]) {
      const E = EXP[k];
      const pr = await run('r' + k, buf, real());
      ok(pr.ok && pr.result.state === 'balanced' && pr.result.diffCount === 0, k + '：对线上桩单 balanced、diffCount=0');
      const ra = await st({ action: 'invoiceApply', fileID: 'r' + k });
      ok(ra.ok && ra.state === 'applied' && ra.applied.cars === E.cars && Math.abs(ra.applied.amount - E.amount) < 0.005, k + '：盖 ' + E.cars + ' 车、含税 ' + E.amount);
      ok(JSON.stringify(stamped().map(o => o._id).sort()) === JSON.stringify(E.ids.slice().sort()), k + '：盖章单号集合正好是本包区间内的单');
      const bi = {}; S.orders.forEach(o => o.items.forEach(i => { if (i.invoiced === true) bi[i.invoiceNo] = (bi[i.invoiceNo] || 0) + 1; }));
      ok(JSON.stringify(bi) === JSON.stringify(E.inv) || Object.keys(E.inv).every(n => bi[n] === E.inv[n]), k + '：各票盖章车数 ' + JSON.stringify(E.inv));
      const rb = await st({ action: 'invoiceApply', fileID: 'r' + k });
      ok(rb.ok && rb.state === 'already' && rb.applied.cars === 0, k + '：重复上传不重复盖');
    }
  }
  // 仓内合成样本（八月，移交单是数据来源）
  const SYN = __dirname + '/_ref/发票-合成样本-20260918.zip';
  if (fs.existsSync(SYN)) {
    const pkg = settle.parseInvoiceZip(fs.readFileSync(SYN)); const rc = settle.reconcileInvoice(pkg, {});
    ok(JSON.stringify(Object.keys(pkg.linesData.invMeta).sort()) === JSON.stringify(['80000000001', '80000000002']) && pkg.handover.invoices[0].period === '8.10-8.16', '合成样本：票号、区间 8.10-8.16');
    ok(pkg.linesData.invMeta['80000000001'].inc === 113000 && pkg.linesData.invMeta['80000000002'].inc === 226000 && pkg.linesData.invMeta['80000000001'].src === 'handover', '合成样本：含税 113000／226000，来源 handover');
    ok(rc.checks.invoiceNoMatch === true && rc.checks.hoGap.inc === 0, '合成样本：配套、含税差 0');
  }
  if (!process.env.MUT) {
    Object.keys(MUTS).forEach(n => {
      const r = require('child_process').spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', __filename], { env: Object.assign({}, process.env, { MUT: n }), encoding: 'utf8' });
      ok(r.status === 1, '反证 ' + n + '：撤修后必须有断言变红（退出码 ' + r.status + '，崩溃=2 不算红）');
    });
  }
  console.log('\n' + (bad ? '❌ d6906 有 ' + bad + ' 处不对' : '✅ d6906 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ 崩了：', e); process.exit(process.env.MUT ? 2 : 1); });
