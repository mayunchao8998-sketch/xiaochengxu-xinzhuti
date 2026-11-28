// d311 · U 周报快照（规格-U周报快照-20260925；Codex 第九轮第 2 项；审核 5v 派；设计草稿，给代码抄进 lab/）
// 只看行为：正式生成（export 云函数 type report / batchpnl）后服务端留一份不可改快照；当前测算（api.qBatchPnl、报告页）不留。
// 09-26 审核 5cv ⑤：补九段（写快照超时读回核：已写 / 未写；读口读错回「没取到」；不下发 openid），三组各带注入打中的前提。
// 未实现先红，照实报。字段名、集合名、读口名按规格第三节（代码可改名，改了同步改下面 SNAP / RD1 / RDN 三个常量）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const crypto = require('crypto');
const { load, S, as } = require('./load');
const SDK = require('wx-server-sdk');
let bad = 0, pass = 0;
const ok = (c, m, why) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (why ? '\n       为什么：' + why : '')); if (c) pass++; else bad++; };
const near = (a, b, e) => Math.abs(Number(a) - Number(b)) <= (e || 0.01);
const sha = b => crypto.createHash('sha256').update(Buffer.isBuffer(b) ? b : Buffer.from(b || '')).digest('hex');
const clone = x => JSON.parse(JSON.stringify(x === undefined ? null : x));

const SNAP = 'reportSnapshots';      // 规格 §3.1 集合名（建议）
const RDN = 'qReportSnaps';          // 规格 §3.4 列表读口（建议）
const RD1 = 'qReportSnap';           // 规格 §3.4 单份读口（建议）
const NOPE = '无权限或不存在';

// ── 造数（同 d265：批 A 已结算 3420、批 B 暂估 3450、批 C Φ12 已结算 3610）──
const P = (dia, date, guide) => ({ diameter: dia, category: '螺纹钢', date, mill: guide + 103, spread: 103 });
const PRICES = [P(20, '2026-09-10', 3380), P(20, '2026-09-16', 3440), P(20, '2026-09-17', 3450), P(20, '2026-09-18', 3470), P(20, '2026-09-22', 3500),
  P(12, '2026-09-10', 3580), P(12, '2026-09-15', 3620)];
const S20 = 'Φ20×12000', S12 = 'Φ12×12000';
const IN = (id, code, date, items) => ({ _id: id, code, mode: 'in', date, items });
const OUT = (id, code, date, spec, w, sale) => ({ _id: id, code, mode: 'out', date, items: [{ spec, weight: w, saleAmount: Number((w * sale).toFixed(2)) }] });
const ORDERS = [
  IN('i1', 'SJ-RK0911-03', '2026-09-11', [{ spec: S20, weight: 20, settled: true, costPrice: 3420 }, { spec: S20, weight: 10.1, settled: true, costPrice: 3420 }]),
  IN('i2', 'SJ-RK0917-01', '2026-09-17', [{ spec: S20, weight: 28.6 }]),
  IN('i3', 'SJ-RK0910-01', '2026-09-10', [{ spec: S12, weight: 5, settled: true, costPrice: 3610 }]),
  OUT('o1', 'XS-0916-01', '2026-09-16', S20, 12, 3560),
  OUT('o2', 'XS-0918-01', '2026-09-18', S20, 8, 3590),
  OUT('o3', 'XS-0922-01', '2026-09-22', S20, 20, 3540),
  OUT('o5', 'XS-0915-01', '2026-09-15', S12, 7, 3600)
];
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
const PERIOD = { start: '2026-09-15', end: '2026-09-24' };
// 报告页前端拼好的 Word（非批次各节前端算；批次那一节服务端按凭证换）
const REP = () => ({ title: '经营周报', sub: '报告期间：2026 年 09-15 — 09-24', sections: [
  { key: 'sum', h: '一、经营概况', lines: ['本期销售出库 47 吨'] },
  { key: 'batchpnl', h: '二、批次价格涨跌', lines: ['前端写的 987654 元'] }] });

(async () => {
  console.log('\n【d311】U 周报快照');
  const api = load('cloudfunctions/api/index.js');
  const ex = load('cloudfunctions/export/index.js');
  const up = []; const _up = SDK.uploadFile;
  SDK.uploadFile = async o => { up.push(o); return _up(o); };
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = [];
  S.users = [U('bt', 'boss', { orgUnit: '公司领导' }), U('bt2', 'boss', { orgUnit: '公司领导' }), U('bb', 'boss', { orgUnit: '电商分公司' }), U('bb2', 'boss', { orgUnit: '建材分公司' }),
    U('a', 'admin'), U('s', 'sales', { orgUnit: '电商分公司' }), U('k', 'keeper'), U('p', 'purchase'), U('g', 'guest', { company: '山西测试甲钢铁有限公司', companyKey: '山西测试甲钢铁有限公司' })];
  S.orders = clone(ORDERS); S.prices = clone(PRICES);
  const snaps = () => (S[SNAP] || []);
  const otherSnapColls = () => Object.keys(S).filter(k => !/^__/.test(k) && k !== SNAP && /snap/i.test(k));
  const qb = async (who, extra) => { as(who); return api.main(Object.assign({ action: 'qBatchPnl' }, PERIOD, extra || {})); };
  const word = async (who, voucher, extra) => { up.length = 0; as(who); return ex.main(Object.assign({ type: 'report', report: REP(), batchVoucher: voucher, fileName: '经营周报', operator: '冒名顶替' }, PERIOD, extra || {})); };
  const xls = async (who, voucher, extra) => { up.length = 0; as(who); return ex.main(Object.assign({ type: 'batchpnl', voucher: voucher, fileName: '批次价格涨跌', operator: '冒名顶替' }, extra || {})); };
  const lotOf = (sn, code) => (((sn && sn.lots) || []).find(L => L && L.code === code)) || null;

  // ════ 一、当前测算不落快照 ════
  console.log('\n一 · 当前测算（qBatchPnl）不落快照');
  const n0 = snaps().length;
  const q1 = await qb('o-bt'); await qb('o-a'); await qb('o-bt', { all: true });
  const v1 = (q1 && q1.ok && q1.data && q1.data.voucher) || '';
  ok(q1 && q1.ok && !!v1 && snaps().length === n0, '公司领导、运维查三次当前测算：快照数不变（' + n0 + ' → ' + snaps().length + '），凭证照发（' + v1 + '）',
    'Codex 第 2 项：实时查询叫「当前测算」，不必每次点开都存永久快照；存了会把「看一眼」和「发出去」混成一类');

  // ════ 二、正式生成：Word 报告 ════
  console.log('\n二 · 公司领导导出 Word（正式生成）→ 留一份快照，字段齐');
  const r1 = await word('o-bt', v1);
  const buf1 = up.length ? up[up.length - 1].fileContent : null;
  ok(r1 && r1.ok && !!r1.fileID, '导出 Word 成功（' + ((r1 && r1.msg) || 'ok') + '）', '前提');
  const s1 = snaps().filter(x => x && x.kind === 'report');
  ok(s1.length === 1, '导出一次 → ' + SNAP + ' 里多一份 kind=report 的快照（现在 ' + s1.length + ' 份' + (otherSnapColls().length ? '；另有集合 ' + otherSnapColls().join('、') : '') + '）',
    'Codex 第 2 项：「正式生成/发出」的每期报告存一份服务端快照；打印版本号找不回当时各行数字');
  const W1 = s1[0] || null;
  const W1copy = clone(W1);
  const hasF = (o, ks) => ks.filter(k => !(o && o[k] !== undefined && o[k] !== null && o[k] !== ''));
  const need = ['start', 'end', 'genAt', 'algoVer', 'srcAsOf', 'srcVer', 'srcMark', 'lots', 'sum', 'genBy', 'contentHash', 'fileID', 'version', 'scope'];
  const miss = W1 ? hasF(W1, need.filter(k => k !== 'scope')).concat(W1.scope === undefined ? ['scope'] : []) : need;
  ok(!!W1 && miss.length === 0, '快照字段齐：期间、生成时间、算法版本、源数据截至、水位/版本、每批关键数、总数、生成者、内容哈希、原文件 ID、版本号、单位范围（缺：' + (miss.join('、') || '无') + '）',
    'Codex 第 2 项逐字列的字段；缺一项就答不上「当时按什么算、谁发的、发的是哪个文件」');
  ok(!!W1 && W1.start === PERIOD.start && W1.end === PERIOD.end && Number(W1.version) === 1 && !W1.prevId && W1.scope === '',
    '期间 09-15～09-24、第 1 版、无上一版、范围＝全公司（现在：' + (W1 ? [W1.start, W1.end, W1.version, W1.prevId, JSON.stringify(W1.scope)].join(' / ') : '无') + '）', '第一版不挂 prevId；全公司口径 scope 为空串（分公司领导的另记单位）');
  ok(!!W1 && W1.srcVer === q1.data.ver && W1.srcAsOf === q1.data.asOf, '源数据截至 / 版本和生成那一刻的服务端测算一致（' + (W1 ? W1.srcAsOf + ' / ' + W1.srcVer : '无') + ' vs ' + q1.data.asOf + ' / ' + q1.data.ver + '）',
    '快照要能对回当时那一次服务端计算；自己另算一遍会和文件上印的对不上');
  const A1 = lotOf(W1, 'SJ-RK0911-03'), B1 = lotOf(W1, 'SJ-RK0917-01');
  ok(!!A1 && near(A1.gpSum, 4252) && near(A1.cost, 3420) && A1.method === '先进先出测算' && !!B1 && near(B1.cost, 3450) && B1.est === true,
    '每批关键数：A 合计 4252、成本 3420、匹配方式「先进先出测算」；B 成本 3450 带「估」（现在：A ' + (A1 ? A1.gpSum + '/' + A1.cost + '/' + A1.method : '无') + '，B ' + (B1 ? B1.cost + '/' + B1.est : '无') + '）',
    '规格-周报批次价格涨跌 §四：已出的周报留「当时暂估价」；第九轮其余意见第一条：保留「先进先出测算」标识');
  ok(!!W1 && W1.sum && Number(W1.sum.earn) === 2 && Number(W1.sum.lose) === 1, '总数：赚 2 批 · 亏 1 批（现在：' + JSON.stringify(W1 && W1.sum) + '）', '「每批关键数字及总数」');
  ok(!!W1 && W1.genBy && W1.genBy.openid === 'o-bt' && W1.genBy.name === 'bt', '生成者取服务端认证的人（bt），不信事件里的 operator「冒名顶替」（现在：' + JSON.stringify(W1 && W1.genBy) + '）',
    '同 export 制表人口径：前端传的名字谁都能改');
  ok(!!W1 && !!buf1 && W1.contentHash === sha(buf1) && W1.fileID === r1.fileID, '内容哈希 = 实际上传文件的 sha256，原文件 ID = 返回给用户的 fileID',
    'Codex 第 2 项「内容哈希、原文件 ID」：拿到一份外面流传的文件，要能验出是不是系统当时发的那份');
  ok(!!W1 && !JSON.stringify(W1).includes('987654'), '前端塞进批次那一节的 987654 不进快照', '快照里的批次数只认服务端凭证（D25 ⑥ 同一条）');

  // ════ 三、正式生成：批次 Excel ════
  console.log('\n三 · 公司领导导出批次 Excel（正式生成）→ 也留快照');
  const r2 = await xls('o-bt', v1);
  const buf2 = up.length ? up[up.length - 1].fileContent : null;
  const X1 = snaps().filter(x => x && x.kind === 'batchpnl')[0] || null;
  ok(r2 && r2.ok && !!X1 && X1.fileID === r2.fileID && !!buf2 && X1.contentHash === sha(buf2) && X1.start === PERIOD.start && X1.end === PERIOD.end,
    'Excel 也留一份 kind=batchpnl 的快照，哈希、文件 ID、期间对得上（现在：' + (X1 ? 'v' + X1.version : '无') + '）',
    '批次 Excel 是周报的一部分、同样会发出去（规格-周报批次价格涨跌 §六-3）');

  // ════ 四、不可改 ════
  console.log('\n四 · 快照不可改');
  const W1id = W1 && W1._id;
  const tries = ['updateReportSnap', 'setReportSnap', 'editReportSnap', 'delReportSnap', 'removeReportSnap', 'voidReportSnap'];
  const tr = [];
  for (const who of ['o-a', 'o-bt']) for (const act of tries) { as(who); tr.push(await api.main({ action: act, id: W1id, data: { lots: [], sum: { earn: 99 } } })); }
  ok(!!W1id && tr.every(x => !(x && x.ok)) && JSON.stringify(snaps().find(x => x._id === W1id)) === JSON.stringify(W1copy),
    '运维、公司领导调任何改 / 删快照的动作都不成，快照一字不差', 'Codex：「不可改」；连运维也不给改口，更正只能另生新版');
  // 导出时带 snapshotId / overwrite / version 想盖旧版
  as('o-bt'); const qx = await api.main(Object.assign({ action: 'qBatchPnl' }, PERIOD));
  const rOv = await word('o-bt', qx.data.voucher, { snapshotId: W1id, overwrite: true, version: 1, prevId: '' });
  const W1now = snaps().find(x => x._id === W1id);
  ok(!!W1id && rOv && rOv.ok && JSON.stringify(W1now) === JSON.stringify(W1copy) && snaps().filter(x => x.kind === 'report').length >= 2,
    '导出事件里带 snapshotId / overwrite:true / version:1：旧快照不动，另起一条', '前端参数不能指定写到哪条、第几版');
  // 定时清理跑一年后：凭证被清，快照还在
  const vDoc = (S.batchPnlVouchers || []).find(x => x._id === v1);
  await api.main({ Type: 'Timer', nowMs: Date.now() + 400 * 86400000 });
  ok(!!W1id && !!snaps().find(x => x._id === W1id) && !(S.batchPnlVouchers || []).some(x => x._id === v1) && !!vDoc,
    '定时清理（模拟一年后）：30 分钟凭证已清掉，快照还在', '凭证是临时通行证、快照是留档，清理只许碰前者');

  // ════ 五、源数据变了，旧快照数字不变；重估另生新版 ════
  console.log('\n五 · 源数据变了：旧快照不变；重估生新版、关联旧版');
  const iB = S.orders.find(o => o._id === 'i2');
  iB.items = [{ spec: S20, weight: 28.6, settled: true, costPrice: 3465 }];
  iB.logs = [{ t: new Date(Date.now() + 1000), act: '结算回填', by: '物采', note: '' }];
  S.orders.push(OUT('o9', 'XS-0924-01', '2026-09-24', S20, 3, 3600));   // 补录一张期内出库
  ok(!!W1id && JSON.stringify(snaps().find(x => x._id === W1id)) === JSON.stringify(W1copy) && !!lotOf(W1copy, 'SJ-RK0917-01') && near(lotOf(snaps().find(x => x._id === W1id), 'SJ-RK0917-01').cost, 3450),
    'B 结算回填 3465、补录一张出库之后：第 1 版里 B 仍是 3450 估，整份一字不差', '规格-周报批次价格涨跌 §四：同一张旧周报不许无提示地变数');
  as('o-bt'); const q2 = await api.main(Object.assign({ action: 'qBatchPnl' }, PERIOD));
  ok(q2 && q2.ok && q2.data.ver !== q1.data.ver, '前提：当前测算版本变了（' + q1.data.ver + ' → ' + (q2 && q2.data && q2.data.ver) + '）', '');
  const before = snaps().filter(x => x.kind === 'report').map(x => x._id);
  const r3 = await word('o-bt', q2.data.voucher);
  const buf3 = up.length ? up[up.length - 1].fileContent : null;
  const W2 = snaps().filter(x => x.kind === 'report' && before.indexOf(x._id) < 0)[0] || null;
  const chain = snaps().filter(x => x.kind === 'report' && x.scope === '' && x.start === PERIOD.start && x.end === PERIOD.end);
  const maxV = chain.reduce((m, x) => Math.max(m, Number(x.version) || 0), 0);
  ok(r3 && r3.ok && !!W2 && Number(W2.version) === maxV && Number(W2.version) >= 2 && !!W2.prevId && chain.some(x => x._id === W2.prevId) && W2.prevId !== W2._id,
    '重估后再导：新一条快照，版本号升（v' + (W2 && W2.version) + '）、prevId 指向同期上一版（' + (W2 && W2.prevId) + '）',
    'Codex：更正另生「重估版」，与旧版关联，不覆盖旧版');
  ok(!!W2 && W2.rev === '重估版' && near((lotOf(W2, 'SJ-RK0917-01') || {}).cost, 3465) && ((lotOf(W2, 'SJ-RK0917-01') || {}).est === false),
    '新版标「重估版」，B 成本 3465、不再带「估」（现在：' + (W2 && W2.rev) + ' / ' + JSON.stringify(lotOf(W2, 'SJ-RK0917-01') && lotOf(W2, 'SJ-RK0917-01').cost) + '）', '重估版写明变动；字样只用状态字');
  ok(!!W2 && Array.isArray(W2.revLots) && W2.revLots.some(x => x && x.code === 'SJ-RK0917-01' && /^结算 \d{2}-\d{2} \d{2}:\d{2}$/.test(String(x.why || ''))),
    '新版记下是哪一批变了、原因和时刻（B：结算 MM-DD HH:mm）（现在：' + JSON.stringify(W2 && W2.revLots) + '）', '规格-周报批次价格涨跌 §四：重估版写明变动原因和变动时刻');
  ok(!!W2 && !!buf3 && W2.contentHash === sha(buf3) && W2.fileID === r3.fileID, '新版的哈希、文件 ID 对新文件', '');
  as('o-bt'); const g1 = await api.main({ action: RD1, id: W1id });
  ok(g1 && g1.ok && g1.data && Number(g1.data.version) === 1 && near((lotOf(g1.data, 'SJ-RK0917-01') || {}).cost, 3450) && g1.data.fileID === W1copy.fileID,
    '旧版还查得到：' + RD1 + ' 取第 1 版，B 仍 3450，原文件 ID 还在（' + ((g1 && g1.msg) || 'ok') + '）', 'Codex：旧版可查，文件丢了也能找回当时各行数字');
  as('o-bt'); const gl = await api.main(Object.assign({ action: RDN }, PERIOD));
  const glv = ((gl && gl.data && (gl.data.list || gl.data)) || []);
  ok(gl && gl.ok && Array.isArray(glv) && glv.some(x => x._id === W1id) && glv.some(x => W2 && x._id === W2._id),
    RDN + ' 按期间列：第 1 版和重估版都在（' + ((gl && gl.msg) || (Array.isArray(glv) ? glv.length + ' 条' : 'ok')) + '）', '');

  // ════ 六、隔离 ════
  console.log('\n六 · 隔离：按单位 / 角色');
  const rb = await word('o-bb', '');
  const Wb = snaps().filter(x => x.kind === 'report' && x.genBy && x.genBy.openid === 'o-bb')[0] || null;
  ok(rb && rb.ok && !!Wb && Wb.scope === '电商分公司' && !((Wb.lots || []).length) && !JSON.stringify(Wb).includes('SJ-RK'),
    '分公司领导导 Word 也留快照：范围记「电商分公司」，没有批次那一节的数（现在：' + (Wb ? JSON.stringify(Wb.scope) + ' / lots ' + (Wb.lots || []).length : '无') + '）',
    '分公司领导的 Word 照旧能导但不含批次一节（审核定 A）；快照照它实际发出的内容存');
  const listOf = async who => { as(who); const r = await api.main(Object.assign({ action: RDN }, PERIOD)); return { r, l: (r && r.ok && ((r.data && (r.data.list || r.data)) || [])) || [] }; };
  const Lbt = await listOf('o-bt'), La = await listOf('o-a'), Lbb = await listOf('o-bb'), Lbb2 = await listOf('o-bb2');
  ok(Lbt.l.some(x => x._id === W1id) && Lbt.l.some(x => Wb && x._id === Wb._id) && La.l.some(x => x._id === W1id) && La.l.some(x => Wb && x._id === Wb._id),
    '公司领导、运维：全公司和各分公司的快照都列得出', '同经营报告页现有可见范围：公司领导看全公司');
  ok(Lbb.r && Lbb.r.ok && Lbb.l.some(x => Wb && x._id === Wb._id) && !Lbb.l.some(x => x.scope !== '电商分公司'),
    '电商分公司领导：只列本单位那份，看不到全公司版（现在 ' + Lbb.l.length + ' 条，' + ((Lbb.r && Lbb.r.msg) || 'ok') + '）', '批次成本是公司整本库存进价，分公司领导这一块不出（审核定 A）');
  ok(!Lbb2.l.some(x => Wb && x._id === Wb._id), '建材分公司领导：列不出电商分公司那份', '1.7 按单位隔开');
  as('o-bb'); const gx = await api.main({ action: RD1, id: W1id });
  as('o-bb'); const gn = await api.main({ action: RD1, id: 'no-such-snap' });
  as('o-bb2'); const gy = await api.main({ action: RD1, id: Wb && Wb._id });
  ok(!!W1id && gx && !gx.ok && gx.msg === NOPE && gn && !gn.ok && gn.msg === NOPE && !JSON.stringify(gx).includes('SJ-RK') && gy && !gy.ok && gy.msg === NOPE,
    '知道单号直接取：分公司领导取全公司版、别单位取电商那份，都回「' + NOPE + '」，和不存在同一句（现在：' + [gx && gx.msg, gn && gn.msg, gy && gy.msg].join(' / ') + '）', 'E4：无权与不存在同一句，不指路');
  const others = [];
  for (const who of ['o-s', 'o-k', 'o-p', 'o-g']) { as(who); others.push([who, await api.main({ action: RD1, id: W1id }), await api.main(Object.assign({ action: RDN }, PERIOD))]); }
  ok(others.every(([, a1, a2]) => !(a1 && a1.ok) && !(a2 && a2.ok) && !JSON.stringify([a1, a2]).includes('SJ-RK')),
    '业务经理、库管、物采、客户：列表、单份都拒，不带任何批次（' + others.map(([w, a1]) => w + ':' + ((a1 && a1.msg) || 'ok')).join('，') + '）', '经营报告页本来只给领导、运维');

  // ════ 七、凭证 ≠ 留档 ════
  console.log('\n七 · 30 分钟凭证不能代替留档');
  as('o-bt'); const q3 = await api.main(Object.assign({ action: 'qBatchPnl' }, PERIOD));
  const V3 = (S.batchPnlVouchers || []).find(x => x._id === q3.data.voucher); if (V3) V3.atMs = Date.now() - 31 * 60000;
  const rOld = await xls('o-bt', q3.data.voucher);
  as('o-bt'); const gOld = await api.main({ action: RD1, id: W1id });
  ok(rOld && !rOld.ok && gOld && gOld.ok && gOld.data && gOld.data.fileID === W1copy.fileID, '凭证过期后导不出新文件，但已留档的第 1 版照样查得到、原文件 ID 在（' + ((gOld && gOld.msg) || 'ok') + '）',
    'Codex：30 分钟导出凭证不能代替报告留档——两者寿命、用途不同');
  const rSnapAsV = await xls('o-bt', W1id || 'x');
  ok(rSnapAsV && !rSnapAsV.ok, '拿快照编号当凭证导 Excel：拒（' + ((rSnapAsV && rSnapAsV.msg) || 'ok') + '）', '快照只读留档，不是导出通行证；要旧文件就取原文件 ID');

  // ════ 八、快照写不上，发出要拦（审核 09-25 定）════
  console.log('\n八 · 快照写不上：不发（审核 09-25 定）');
  as('o-bt'); const q4 = await api.main(Object.assign({ action: 'qBatchPnl' }, PERIOD));
  S.__missing = [SNAP];
  const n4 = snaps().length;
  const rF = await word('o-bt', q4.data.voucher);
  ok(rF && !rF.ok && !rF.fileID, '快照集合写失败：Word 导出回失败、不给 fileID（现在：' + (rF && rF.ok ? '照发了 ' + rF.fileID : ((rF && rF.msg) || '')) + '）',
    '审核 09-25 定，照 Codex 第 3 项「失败关闭」——钱相关报表发出去却没留档，事后就对不上是哪份');
  const rF2 = await xls('o-bt', q4.data.voucher);
  ok(rF2 && !rF2.ok && !rF2.fileID, '快照集合写失败：批次 Excel 同样不发（现在：' + (rF2 && rF2.ok ? '照发了' : ((rF2 && rF2.msg) || '')) + '）', '同上');
  S.__missing = [];
  ok(snaps().length === n4, '失败那两次没留半条快照', '要么完整留档并发出，要么都不做');

  // ════ 九、写快照超时读回核、读口回话（审核 09-26 定 5cv ⑤）════
  // 注入：只坏 reportSnapshots 这一个集合；桩的 count()、doc().get() 各走各的，这里在演练文件里统一包一层并计数（不改 lab）
  console.log('\n九 · 写快照超时读回核；读口不下发 openid、读错回「没取到」（审核 09-26 定 5cv）');
  const QP = Object.getPrototypeOf(SDK.database().collection(SNAP));
  let FT = null;   // { mode: 'ghost'（写上了再报超时）| 'lost'（没写上就报超时）| 'read'（读都报错）, hits }
  const tmo = () => { const e = new Error('database request timeout (d311 注入)'); e.errCode = -501001; return e; };
  const _add = QP.add, _get = QP.get, _count = QP.count, _doc = QP.doc;
  QP.add = async function (o) { if (FT && this.name === SNAP && (FT.mode === 'ghost' || FT.mode === 'lost')) { FT.hits++; if (FT.mode === 'ghost') await _add.call(this, o); throw tmo(); } return _add.apply(this, arguments); };
  QP.get = async function () { if (FT && this.name === SNAP && FT.mode === 'read') { FT.hits++; throw tmo(); } return _get.apply(this, arguments); };
  QP.count = async function () { if (FT && this.name === SNAP && FT.mode === 'read') { FT.hits++; throw tmo(); } return _count.apply(this, arguments); };
  QP.doc = function (id) { const d = _doc.call(this, id), g = d.get, nm = this.name; d.get = async function () { if (FT && nm === SNAP && FT.mode === 'read') { FT.hits++; throw tmo(); } return g.apply(this, arguments); }; return d; };
  // 写超时、其实已落上
  as('o-bt'); const q5 = await api.main(Object.assign({ action: 'qBatchPnl' }, PERIOD));
  const n5 = snaps().length;
  FT = { mode: 'ghost', hits: 0 };
  const rG = await word('o-bt', q5.data.voucher);
  const bufG = up.length ? up[up.length - 1].fileContent : null;
  const hG = FT.hits; FT = null;
  ok(hG > 0, '前提：写快照那一次真的报了超时（打中 ' + hG + ' 次）', '故障没打进去，下面两条绿了也不算数');
  const gh = snaps().slice(n5);
  ok(rG && rG.ok && !!rG.fileID && gh.length === 1 && gh[0].fileID === rG.fileID && !!bufG && gh[0].contentHash === sha(bufG),
    '写快照超时、其实已落上：按 _id 读回、哈希对得上 → 算写成，照发，只一份快照（现在：' + (rG && rG.ok ? '发了' : ((rG && rG.msg) || '')) + '，多 ' + gh.length + ' 份）',
    '55 口径：超时可能已经落上；读回核才知道，不能一律当失败把已留档的删了又说没导出（审核 09-26 定 5cv）');
  // 写超时、确实没落上
  as('o-bt'); const q6 = await api.main(Object.assign({ action: 'qBatchPnl' }, PERIOD));
  const n6 = snaps().length;
  FT = { mode: 'lost', hits: 0 };
  const rL = await word('o-bt', q6.data.voucher);
  const hL = FT.hits; FT = null;
  ok(hL > 0, '前提：写快照那一次真的报了超时（打中 ' + hL + ' 次）', '');
  ok(rL && !rL.ok && !rL.fileID, '写快照超时、确实没落上：读回读不到 → 回失败、不给 fileID（现在：' + (rL && rL.ok ? '照发了 ' + rL.fileID : ((rL && rL.msg) || '')) + '）',
    '没留档就不许发出（审核 09-25 定），超时也一样（审核 09-26 定 5cv）');
  ok(snaps().length === n6, '同上：没留半条快照（' + n6 + ' → ' + snaps().length + '）', '要么完整留档并发出，要么都不做');
  // 读口：读库出错
  FT = { mode: 'read', hits: 0 };
  as('o-bt'); const eg1 = await api.main({ action: RD1, id: W1id });
  as('o-bt'); const egN = await api.main(Object.assign({ action: RDN }, PERIOD));
  const hR = FT.hits; FT = null;
  const GOT = '没取到，请稍后再试';
  ok(hR > 0, '前提：读口读快照集合真的报了错（打中 ' + hR + ' 次）', '');
  ok(eg1 && !eg1.ok && eg1.msg === GOT, RD1 + ' 读库出错：回「' + GOT + '」，不回「' + NOPE + '」（现在：' + ((eg1 && eg1.msg) || (eg1 && eg1.ok ? 'ok' : '')) + '）',
    '读错不等于没权限 / 不存在，同 50e（审核 09-26 定 5cv）');
  const egl = egN && egN.data && (egN.data.list || egN.data);
  ok(egN && !egN.ok && egN.msg === GOT && !(Array.isArray(egl)), RDN + ' 读库出错：回「' + GOT + '」，不回空列表（现在：' + ((egN && egN.msg) || (egN && egN.ok ? 'ok' : '')) + '）',
    '回空会出「本期还没导出过」这种不实的空态（审核 09-26 定 5cv）');
  // 读口：不下发 openid
  as('o-bt'); const og1 = await api.main({ action: RD1, id: W1id });
  as('o-bt'); const ogN = await api.main(Object.assign({ action: RDN }, PERIOD));
  const ogl = (ogN && ogN.ok && ((ogN.data && (ogN.data.list || ogN.data)) || [])) || [];
  ok(og1 && og1.ok && og1.data && og1.data.genBy && og1.data.genBy.name === 'bt' && og1.data.genBy.openid === undefined && !JSON.stringify(og1.data).includes('o-bt')
    && Array.isArray(ogl) && ogl.length > 0 && !JSON.stringify(ogl).includes('o-bt'),
    RD1 + ' / ' + RDN + ' 下发的生成者只给名字、岗位、单位，不带 openid（现在：' + JSON.stringify(og1 && og1.data && og1.data.genBy) + '）',
    '53 以后 openid 一律打码或不下发；库里留档照存 openid（第 9 条）（审核 09-26 定 5cv）');
  Object.assign(QP, { add: _add, get: _get, count: _count, doc: _doc });

  SDK.uploadFile = _up;
  console.log('\n' + (bad ? '❌ d311 ' + pass + ' 过 · ' + bad + ' 红' : '✅ d311 全部通过（' + pass + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
