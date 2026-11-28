// d460 · 2026-09-28 代码：V5（用户定：本版改导出）每日流水表最末加一列「回款状态」
// 正向：表头第 40 列「回款状态」、前 39 列列名列位一格不动、隐藏列还是那 14 列；值取 orders.payStatus 原值（paid 已回款、unpaid 未回款），
//   字段不在或别的值留空不猜，入库行留空（入库单库里是 unpaid 也不印）；合计行、墓碑行补齐到 42 格；厂边库 sync_from_flow 按表头名读得到
// 2026-09-28 审核（Codex 讨论稿 :39 第 4 条）：「回款状态」之后再追加隐藏列 editCount（orders.editCount 原值）、diffOpen（diff_cases bizType=order 且 open → true，读失败「没读出来」；2026-10-04 C21：旧 review 按已结案）
// 2026-09-28 审核 ⑨：再追加隐藏列 fixCount（logs 里 act 为「按凭证订正单据」「订正单号」「订正复位：撤销销售结算」的条数；运维订正不加 editCount）
// 反证（改源码的临时副本，不动仓库）：撤掉取值、把列插到「资料待补」前面、缺字段猜「未回款」——都要红
// 2026-09-28 rel-0929（Codex 20b6899 意见，审核转）：列名改「回款状态（系统记载）」；paid 系统记载已付、unpaid 系统记载未付、空或没字段 系统未记载、别的值 系统记载未知·原值。
//   另验 paid 的默认值来源：业务经理建对外直发单、领导批准客户计划建出库单，两条路都是建单时直接置 paid（不是到账核实），导出只写「系统记载已付」；
//   paid 带付款凭证也一样。sync_from_flow 读法：环境变量 D460_SFF 指定脚本（新版未换上真目录前用），不给用厂边库真目录那份
//   D460_SFF 要指向带 cols.py 的整套目录里那份（sff 按 import cols 找同目录）：~/Desktop/厂边库/_备份/20260928-V5/第二轮/回款/新版/sync_from_flow.py（该目录附 sha1清单.txt）
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const path = require('path'), fs = require('fs'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const { load, S, as } = require('./load');
const XLSX = require('xlsx');
// 付款凭证在不在：cloud://proof/ok 开头的算还在（同 d296）
require('wx-server-sdk').getTempFileURL = async o => ({ fileList: ((o && o.fileList) || []).map(f => ({ fileID: f, status: /^cloud:\/\/proof\/ok/.test(f) ? 0 : -1 })) });
const ROOT = path.join(__dirname, '..');
const OLD = ['序号', '单据编号', '类型', '结算方式', '业务日期', '装卸时间', '车牌号', '司机',
  '供货/收货单位', '提货通知单号', '规格', '牌号', '炉批号',
  '件数', '理论重量(吨)', '采购单价(元/吨)', '采购金额(元)', '销售单价(元/吨)', '销售金额(元)',
  '凭证', '结算状态', '登记人', '登记时间', '备注',
  'orderId', 'lineId', 'vehicleId', 'deleted', 'rev', 'payEvidence', 'payProofIds', 'receiptId', 'docStatus', 'docStatusText', 'voided', 'companyKey', 'sfn', 'lineHash',
  '资料待补'];
const D = '2026-09-21';
const PAY = '回款状态（系统记载）';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = []; S.prices = [];
  const it = (n, w) => [{ spec: 'Φ12×12', pieces: n, weight: w, salePrice: 3300, saleAmount: w * 3300, lineId: 'l' + n }];
  S.orders = [
    { _id: 'P', mode: 'out', code: 'T460-PAID', date: D, voided: false, channel: 'external', payStatus: 'paid', editCount: 2, items: it(1, 2), logs: [],
      lineTombs: [{ lineId: 'l9', deleted: true, spec: 'Φ14×12', weight: 5 }] },
    { _id: 'U', mode: 'out', code: 'T460-UNPAID', date: D, voided: false, channel: 'internal', payStatus: 'unpaid', items: it(2, 3),
      logs: [{ act: '按凭证订正单据' }, { act: '订正单号' }, { act: '订正复位：撤销销售结算' }, { act: '改单' }, { act: '按凭证订正单据' }] },
    { _id: 'M', mode: 'out', code: 'T460-MISSING', date: D, voided: false, channel: 'external', items: it(3, 4), logs: [] },
    { _id: 'X', mode: 'out', code: 'T460-ODD', date: D, voided: false, channel: 'external', payStatus: 'partial', items: it(4, 5), logs: [] },
    { _id: 'R', mode: 'direct', code: 'T460-DIRECT', date: D, voided: false, channel: 'external', payStatus: 'paid', items: it(5, 6), logs: [] },
    { _id: 'I', mode: 'in', code: 'T460-IN', date: D, voided: false, payStatus: 'unpaid', items: it(6, 7), logs: [] },
    { _id: 'E', mode: 'out', code: 'T460-EMPTY', date: D, voided: false, channel: 'external', payStatus: '', items: it(7, 8), logs: [] },
    { _id: 'N', mode: 'out', code: 'T460-NULL', date: D, voided: false, channel: 'external', payStatus: null, items: it(8, 9), logs: [] },
    { _id: 'V', mode: 'out', code: 'T460-PROOF', date: D, voided: false, channel: 'external', payStatus: 'paid', planId: 'PL1', items: it(9, 10), logs: [] }];
  S.plans = [{ _id: 'PL1', payProof: ['cloud://proof/ok1'] }];
  S.diff_cases = [{ _id: 'c1', bizType: 'order', bizId: 'U', status: 'open' }, { _id: 'c2', bizType: 'order', bizId: 'M', status: 'closed' },
    { _id: 'c3', bizType: 'custstock', bizId: 'X', status: 'open' }, { _id: 'c4', bizType: 'order', bizId: 'R', status: 'review' }];
}
async function sheet(rel) {
  seed();
  const core = load(rel);
  const ws = await core.buildFlowSheet(D, D, '演练');
  return { ws, aoa: XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) };
}
async function check(rel, say) {
  let bad = 0;
  const ok = (c, m) => { if (say) console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
  let ws, aoa;
  try { ({ ws, aoa } = await sheet(rel)); } catch (e) { ok(false, '出表出错：' + e.message); return bad; }
  const hdr = aoa[3] || [];
  ok(hdr.length === 43 && hdr[39] === PAY && hdr[40] === 'editCount' && hdr[41] === 'diffOpen' && hdr[42] === 'fixCount', '第 40 列「' + PAY + '」，其后 editCount、diffOpen、fixCount（' + hdr.length + ' 列，第 40 列「' + hdr[39] + '」）');
  ok(hdr.indexOf('回款状态') < 0, '旧列名「回款状态」不再出现');
  ok(OLD.every((h, i) => hdr[i] === h), '前 39 列列名列位一格不动');
  const cols = ws['!cols'] || [];
  ok(cols.slice(24, 38).every(c => c && c.hidden) && !(cols[23] || {}).hidden && !(cols[38] || {}).hidden && !(cols[39] || {}).hidden && cols.slice(40, 43).every(c => c && c.hidden), '隐藏列：第 25～38 列那 14 列 + 末尾 editCount、diffOpen、fixCount；「资料待补」和回款列可见');
  const row = c => aoa.find(x => x[1] === c && typeof x[0] === 'number') || [];
  const v = c => row(c)[39];
  ok(v('T460-PAID') === '系统记载已付' && v('T460-DIRECT') === '系统记载已付', 'payStatus=paid → 系统记载已付（出库、直发）');
  ok(v('T460-PROOF') === '系统记载已付' && row('T460-PROOF')[29] === '已有付款凭证', 'paid 带付款凭证 → 照样「系统记载已付」（凭证只进 payEvidence「已有付款凭证」）');
  ok(v('T460-UNPAID') === '系统记载未付', 'payStatus=unpaid → 系统记载未付');
  ok(v('T460-MISSING') === '系统未记载' && v('T460-EMPTY') === '系统未记载' && v('T460-NULL') === '系统未记载', '没字段、空串、null → 系统未记载');
  ok(v('T460-ODD') === '系统记载未知·partial', '别的值 → 系统记载未知·原值（' + v('T460-ODD') + '）');
  ok(v('T460-IN') === '', '入库行留空（库里 unpaid 也不印）');
  ok(aoa.every(x => x.indexOf('已回款') < 0 && x.indexOf('未回款') < 0), '整张表没有「已回款」「未回款」字样');
  ok(row('T460-PAID')[38] === '' && row('T460-PAID')[23] === '', '回款状态没挤进「资料待补」「备注」');
  const tots = aoa.filter(x => /^合计/.test(String(x[0])));   // 问869-13：按类型各一行「合计（入库）」等
  ok(tots.length >= 1 && tots.every(tot => tot.length === 43 && tot[39] === '' && tot[40] === '' && tot[41] === '' && tot[42] === ''), '合计行（每类型一行）补到 43 格、回款状态和末尾三列空');
  const col = (c, h) => row(c)[hdr.indexOf(h)];
  ok(col('T460-PAID', 'editCount') === 2 && col('T460-UNPAID', 'editCount') === 0, 'editCount 取原值（改过 2 次 → 2，没有字段 → 0）');
  // 2026-10-04 C21：删差异复核，库里旧的 review 按已结案——直发单 R 上那件 review 不再算未结（原断言 true 改 false）
  ok(col('T460-UNPAID', 'diffOpen') === 'true' && col('T460-DIRECT', 'diffOpen') === 'false' && col('T460-MISSING', 'diffOpen') === 'false' && col('T460-ODD', 'diffOpen') === 'false',
    'diffOpen：本单 open → true；已关的、旧 review（C21 按已结案）、客户存货的差异不算 → false');
  ok(col('T460-UNPAID', 'fixCount') === 4 && col('T460-PAID', 'fixCount') === 0 && col('T460-MISSING', 'fixCount') === 0,
    'fixCount：三种订正 act 各算一条（订正过 4 条 → 4，普通「改单」不算；没有订正 → 0）');
  const tomb = aoa.find(x => x[27] === 'true') || [];
  ok(tomb.length === 43 && tomb[23] === '（已删）' && tomb[39] === '' && tomb[40] === 2 && tomb[42] === 0, '墓碑行补到 43 格、回款状态格空、editCount、fixCount 跟原单');
  const { KU, need } = require('./extdata');   // 厂边库位置可用 KU 改，单个脚本可用 D460_SFF 改
  const mac = process.env.D460_SFF || path.join(KU, '04-库存台账/sync_from_flow.py');
  if (say && need(mac)) {
    const f = path.join(os.tmpdir(), 'd460-flow-' + process.pid + '.xlsx');
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '出入库流水表'); XLSX.writeFile(wb, f);
    const r = require('child_process').spawnSync('python3', ['-c',
      'import sys,json; sys.path.insert(0, sys.argv[1]); import sync_from_flow as s; rows, _ = s.read_flow(sys.argv[2]); print(json.dumps({x["code"]: [x["pay"], x.get("edit"), x.get("diff"), x.get("fix"), x.get("pay_col")] for x in rows}, ensure_ascii=False))',
      path.dirname(mac), f], { encoding: 'utf8' });
    fs.unlinkSync(f);
    let got = {}; try { got = JSON.parse(r.stdout); } catch (e) {}
    const G = (c, i) => (got[c] || [])[i];
    ok(G('T460-PAID', 0) === '系统记载已付' && G('T460-UNPAID', 0) === '系统记载未付' && G('T460-MISSING', 0) === '系统未记载' && G('T460-IN', 0) === '' && G('T460-PAID', 4) === 'new' &&
      G('T460-PAID', 1) === '2' && G('T460-UNPAID', 1) === '0' && G('T460-UNPAID', 2) === 'true' && G('T460-MISSING', 2) === 'false' && G('T460-UNPAID', 3) === '4' && G('T460-PAID', 3) === '0',
      '厂边库 sync_from_flow.read_flow（' + (process.env.D460_SFF ? 'D460_SFF' : '真目录') + '）按表头名读到新回款列、editCount、diffOpen、fixCount（' + JSON.stringify(got) + '）' + (r.status ? r.stderr.slice(-200) : ''));
  }
  return bad;
}
// paid 的默认值来源（审核要行号）：api actAddOrderBody 建单 payStatus 按 channel 置（对外 → paid，:4347）；actReviewPlan 批准建出库单按计划 channel 置（:7726 多车、:7850 单车）。
// 两条路都是建单那一刻直接置 paid，没有到账核实——导出只能写「系统记载已付」
async function defaults(say) {
  let bad = 0;
  const ok = (c, m) => { if (say) console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const CO = '甲客户公司';
  S.users = [
    { _id: 'u-g', _openid: 'o-g', name: '客户甲', role: 'guest', status: 'active', company: CO, companyKey: CO },
    { _id: 'u-s', _openid: 'o-s', name: '经理甲', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'u-b', _openid: 'o-b', name: '领导甲', role: 'boss', status: 'active' }];
  S.orders = [{ _id: 'in1', code: 'RK20260913-01', mode: 'in', stockOwner: '物资贸易总部', date: '2026-09-13', voided: false, settleStatus: 'none',
    items: [{ spec: 'Φ14×9000', pieces: 100, weight: 260.30 }], totalWeight: 260.30, logs: [] }];
  S.cust_pays = [{ _id: 'pay1', ownerUnit: '物资贸易总部', customerKey: CO, customerName: CO, amountFen: 100000000, payDate: '2026-09-13', voucherNo: 'V1', at: new Date() }]; S.plans = []; S.requests = []; S.oplogs = []; S.counters = []; S.prices = []; S.diff_cases = [];
  const api = load('cloudfunctions/api/index.js');
  const call = async (openid, ev) => { as(openid); return await api.main(ev); };
  // ① 业务经理建对外直发单，不传回款状态、回款方式给「先货后款」也一样
  let r = await call('o-s', { action: 'addOrder', order: { mode: 'direct', channel: 'external', payMode: 'credit', truck: '晋A00002', date: D, party: '乙项目', amount: 30000,
    items: [{ spec: 'Φ14×9000', weight: 9.5, salePrice: 3200 }], address: '山西省运城市闻喜县' } });
  const o1 = S.orders.find(o => o.mode === 'direct');
  ok(r.ok && o1 && o1.payStatus === 'paid', '① 业务经理建对外直发单（不传回款状态、回款方式填先货后款）：库里 payStatus 直接是 paid（' + (o1 && o1.payStatus) + '）');
  // ② 客户提计划 → 业务经理确认 → 领导批准，建出库单
  const tr = { truckNo: '晋A00001', driver: '司机甲', driverPhone: '13850000002', driverIdNo: '142522199001011234', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }] };
  r = await call('o-g', { action: 'submitPlan', salesManager: '经理甲', projectName: '项目', address: '山西省运城市闻喜县', trucks: [tr] });
  const pid = r.data && r.data.id;
  await call('o-s', { action: 'confirmPlan', planId: pid, projectName: '项目', address: '山西省运城市闻喜县', salesManager: '经理甲', trucks: [tr] });
  r = await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
  const oid = r.data && (r.data.orderId || (r.data.orderIds || [])[0]);
  const o2 = S.orders.find(o => o._id === oid);
  ok(r.ok && o2 && o2.payStatus === 'paid' && !((S.plans.find(p => p._id === pid) || {}).payProof || []).length, '② 领导批准客户计划建出库单：没有任何付款凭证，payStatus 直接是 paid（' + (o2 && o2.payStatus) + '）');
  // 两张都导出成「系统记载已付」
  const core = load('cloudfunctions/dailyExportMail/exportCore.js');
  const got = [], skipped = [];
  for (const o of [o1, o2].filter(Boolean)) {
    const aoa = XLSX.utils.sheet_to_json(await core.buildFlowSheet(o.date, o.date, '演练'), { header: 1, defval: '' });
    const row = aoa.find(x => x[1] === o.code && typeof x[0] === 'number') || [];
    if (row.length) got.push(row[39]); else skipped.push(o.code);
  }
  // 口径（exportCore 2026-10-16 审核裁定「寄存货（stockOwner 非空）的出库不进自营日流水」；问1014 货主账本：客户计划落本部账）：
  //   手算：o1 是业务经理建的对外直发单（自营，无 stockOwner）→ 进流水 1 行；o2 是客户计划批准出的出库单，库存只有本部寄存入库 in1（stockOwner＝物资贸易总部）→ stockOwner＝本部，不进自营流水。
  //   所以自营流水里应只有 o1 一行，且回款列是「系统记载已付」；o2 已付状态在上一条库里核过。
  ok(!!o2 && o2.stockOwner === '物资贸易总部' && !o1.stockOwner && got.length === 1 && skipped.length === 1 && skipped[0] === o2.code && got[0] === '系统记载已付', '自营直发单导出回款列是「系统记载已付」；客户计划出库单属本部寄存账，不进自营日流水（' + got.join('、') + '；不进：' + skipped.join('、') + '）');
  return bad;
}
function mutant(tag, pairs) {
  const src = path.join(ROOT, 'cloudfunctions/dailyExportMail');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd460-' + tag + '-'));
  fs.cpSync(src, dir, { recursive: true });
  const f = path.join(dir, 'exportCore.js');
  let t = fs.readFileSync(f, 'utf8');
  pairs.forEach(([a, b]) => { if (t.split(a).length !== 2) throw new Error('反证原文不是恰好一处：' + a); t = t.rg(a, b); });
  fs.writeFileSync(f, t);
  return { rel: path.relative(ROOT, f), dir };
}

(async () => {
  console.log('\n【d460】V5 每日流水表加「回款状态」');
  let bad = await check('cloudfunctions/dailyExportMail/exportCore.js', true);
  console.log('\npaid 的默认值来源');
  bad += await defaults(true);
  console.log('\n反证');
  const R = [
    ['撤掉取值（这一列恒空）', [["  const v = o.payStatus;\n", "  return '';\n"]]],
    ['列插到「资料待补」前面', [["concat(FLOW_HIDDEN, ['资料待补', PAY_COL], FLOW_TAIL)", "concat(FLOW_HIDDEN, [PAY_COL, '资料待补'], FLOW_TAIL)"],
      ["[k === 0 ? sfxNote(o) : '', flowPayStatus(o)]", "[flowPayStatus(o), k === 0 ? sfxNote(o) : '']"]]],
    ['退回旧口径 paid 写「已回款」', [["if (v === 'paid') return '系统记载已付';", "if (v === 'paid') return '已回款';"]]],
    ['退回旧列名「回款状态」', [["const PAY_COL = '回款状态（系统记载）';", "const PAY_COL = '回款状态';"]]],
    ['缺字段猜「系统记载未付」、入库也印', [["  if (o.mode === 'in') return '';\n  const v", '  const v'], ["return '系统未记载';", "return '系统记载未付';"]]],
    ['别的值留空不带原值', [["return '系统记载未知·' + String(v);", "return '';"]]],
    ['editCount 恒写 0', [['return [Number(o.editCount || 0),', 'return [0,']]],
    ['fixCount 恒写 0', [['(o.logs || []).filter(l => l && FIX_ACTS.indexOf(l.act) >= 0).length', '0']]],
    ['fixCount 连普通改单也算', [['FIX_ACTS.indexOf(l.act) >= 0', "/订正|改/.test(l.act)"]]],
    ['差异不按单查（恒 false）', [["((hid.diffOf || {})[id] ? 'true' : 'false')", "'false'"]]],
    // 2026-10-04 C21：exportCore 原文改成只认 open（status: 'open'），反证原文跟着换
    ['差异不看状态（已关的也算）', [["bizId: _.in(oids.slice(k, k + 50)), status: 'open' }", 'bizId: _.in(oids.slice(k, k + 50)) }']]]];
  for (const [name, pairs] of R) {
    const m = mutant(String(R.findIndex(x => x[0] === name)), pairs);
    const b = await check(m.rel, false);
    fs.rmSync(m.dir, { recursive: true, force: true });
    console.log((b ? '  ✅ ' : '  ❌ ') + '反证·' + name + '：' + (b ? '红 ' + b + ' 项' : '没红，判据失效'));
    if (!b) bad++;
  }
  console.log('\n' + (bad ? '❌ d460 失败 ' + bad + ' 项' : '✅ d460 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
