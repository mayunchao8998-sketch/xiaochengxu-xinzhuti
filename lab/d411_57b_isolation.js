// d411 · 2026-09-27 代码：第 57b 条 上线前隔离（规格-57b-上线前隔离 §5，审核 5gb）——
// 未核清的规格出库拒、干净规格照办；旧键已配对不挡、旧键非零 / 旧批次差异挡；读台账失败回系统忙；entry.pause.custStockOut 出库六处都拒、读开关出错按关、入库照办；
// 运维待办「台账未核清」只运维有、读失败写 —；定时扫只开差异不动台账和原单、整表读不出来不盖旧记录；补账遇未核清不设已核齐；闻喜库上传、库管确认不受影响；客户页和每日导出写「核对中」
const H = require('./h83_common');
const { S, A, RID, seed, call, exp, say, as, api } = H;
// 业务副作用：单、申请、台账、差异、发号、留痕、导出、开关（reqResults 的「已拒」回执和登录记月份不算）
const snap = () => JSON.stringify(['customer_stock_jobs', 'cust_stock_applies', 'customer_stock_ledger', 'diff_cases', 'counters', 'oplogs', 'exports', 'switches'].map(c => S[c] || []));
const ok = H.mkOk();
const { load } = require('./load');
const core = load('cloudfunctions/dailyExportMail/exportCore.js');
const XLSX = require('xlsx');
const S20 = 'Φ20×12000', S22 = 'Φ22×12000', S25 = 'Φ25×12000';
const R = (spec, p) => ({ spec: spec, pieces: p, weight: p * 2 });
const LD = (id, spec, p, x) => Object.assign({ _id: id, companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: spec, pieces: p, weight: p * 2 }, x || {});
// 一张已完成入库单：Φ20 原单 10 件、台账 12 件（多）；Φ22 齐
const JIN = { _id: 'jin', code: 'KH-RK-20260927-001', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: true, truck: '晋测A0009',
  rows: [R(S20, 10), R(S22, 10)], actualRows: [R(S20, 10), R(S22, 10)], wenxiBills: [{ ver: 1 }], logs: [], rev: 5 };
const outJob = (id, st, rows, x) => Object.assign({ _id: id, code: 'KH-CK-20260927-0' + id.slice(-2), customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: st,
  truck: '晋测B00' + id.slice(-2), driver: '司机', driverPhone: '13800000001', rev: 3, rows: rows, alloc: [], wenxiBills: [], logs: [] }, x || {});
const DIRTY = () => [LD('l20', S20, 12, { jobId: 'jin' }), LD('l22', S22, 10, { jobId: 'jin' })];
function base(led) {
  seed('open');
  S.customer_stock_jobs = [JSON.parse(JSON.stringify(JIN))];
  S.customer_stock_ledger = led || DIRTY();
}
const sub = (k, rows, dir) => ({ action: 'submitCustStock', reqId: RID('d411-' + k), direction: dir || 'out', truck: '晋测C0001', driver: '司机', driverPhone: '13800000002', rows: rows });
const multi = (k, spec, p) => ({ action: 'submitCustStock', reqId: RID('d411m-' + k), direction: 'out', trucks: [1, 2].map(i => ({ truck: '晋测D000' + i, driver: '司机' + i, driverPhone: '1380000001' + i, rows: [R(spec, p || 1)] })) });
const HOLD20 = S20 + ' 的存货在核对，暂不能出库', KEEP = '本车有规格在核对，先不导出', DOWN = '暂时办不了，请稍后再试', PAUSE = '系统维护中，稍后再试';
const pause = on => { S.switches = S.switches.filter(x => x._id !== 'entry'); if (on !== undefined) S.switches.push({ _id: 'entry', pause: { custStockOut: on } }); };
(async () => {
  console.log('\n【d411】57b 上线前隔离');

  // ── 一、两规格：Φ20 多 → 拒；Φ22 齐 → 照办（单车、多车）
  base(); let s0 = snap();
  let r = await call('o-g', sub('h20', [R(S20, 1)]));
  ok(!r.ok && r.msg === HOLD20 && snap() === s0, '★ 57b-1 Φ20 台账比原单多：客户出库拒、一行不写（' + say(r) + '）');
  r = await call('o-g', sub('h22', [R(S22, 1)]));
  ok(r.ok && S.customer_stock_jobs.length === 2, '57b-1b 同一请求换干净规格 Φ22 办得成（' + say(r) + '）');
  base(); s0 = snap();
  r = await call('o-g', sub('h2x', [R(S22, 1), R(S20, 1)]));
  ok(!r.ok && r.msg === HOLD20 && snap() === s0, '57b-1c 一单两行夹一行未核清：整单拒（' + say(r) + '）');
  base(); s0 = snap();
  r = await call('o-g', multi('m20', S20));
  ok(!r.ok && /Φ20×12000 的存货在核对，暂不能出库/.test(r.msg) && snap() === s0, '★ 57b-2 多车出库带未核清规格：拒、一行不写（' + say(r) + '）');
  r = await call('o-g', multi('m22', S22));
  ok(r.ok && S.customer_stock_jobs.filter(j => j.direction === 'out').length === 2, '57b-2b 多车换 Φ22 办得成（' + say(r) + '）');
  // 客户页余额：Φ20 held、可用按 0；Φ22 照常
  base();
  r = await call('o-g', { action: 'custStockList' });
  const b20 = (r.data && r.data.balance || {})[S20] || {}, b22 = (r.data && r.data.balance || {})[S22] || {};
  ok(r.ok && b20.held === true && Number(b20.weight) === 0 && Number(b20.pieces) === 0 && !b22.held && Number(b22.weight) === 20, '★ 57b-3 客户页余额：Φ20 带 held、可用 0；Φ22 照常 20 吨（' + JSON.stringify([b20, b22]) + '）');

  // ── 二、旧键：已配对不挡；非零挡；旧批次差异没冲回挡
  base([LD('a20', S20, 10, { jobId: 'jin' }), LD('a22', S22, 10, { jobId: 'jin' }),
    LD('ok1', S20, 3, { jobId: 'jin', kind: 'repair', repairKey: 'old_jin_1' }), LD('ok1_rev', S20, 3, { jobId: 'jin', kind: 'repairRev', repairKey: 'old_jin_1', direction: 'out' })]);
  r = await call('o-g', sub('pair', [R(S20, 1)]));
  ok(r.ok, '★ 57b-4 旧键补账已冲回（净额 0）：不挡（' + say(r) + '）');
  base([LD('a20', S20, 10, { jobId: 'jin' }), LD('a22', S22, 10, { jobId: 'jin' }), LD('nz1', S20, 3, { jobId: 'jin', kind: 'repair', repairKey: 'old_jin_1' })]);
  s0 = snap(); r = await call('o-g', sub('nz', [R(S20, 1)]));
  const r2 = await call('o-g', sub('nz22', [R(S22, 1)]));
  ok(!r.ok && r.msg === HOLD20 && r2.ok, '★ 57b-5 旧键补账净额不为 0：挡 Φ20、Φ22 照办（' + say(r) + ' / ' + say(r2) + '）');
  base([LD('a20', S20, 10, { jobId: 'jin' }), LD('a22', S22, 10, { jobId: 'jin' }), LD('o25', S25, 10), LD('dc1', S25 + ' KH-RK-20260901-001', 1, { kind: 'diffCase', direction: 'out' })]);
  r = await call('o-g', sub('kh', [R(S25, 1)]));
  ok(!r.ok && r.msg === S25 + ' 的存货在核对，暂不能出库', '★ 57b-6 旧批次差异（spec 带 KH-RK-）没冲回：挡真实规格 Φ25（' + say(r) + '）');
  S.customer_stock_ledger.push(LD('dc1_rev', S25 + ' KH-RK-20260901-001', 1, { kind: 'diffCaseRev' }));
  r = await call('o-g', sub('kh2', [R(S25, 1)]));
  ok(r.ok, '57b-6b 冲回以后放行（' + say(r) + '）');

  // ── 三、读台账失败：系统忙、一行不写
  base(); s0 = snap();
  S.__throwOn = { customer_stock_ledger: 'database request timeout (d411)' };
  r = await call('o-g', sub('rf', [R(S22, 1)]));
  S.__throwOn = null;
  ok(!r.ok && r.msg === DOWN && snap() === s0, '★ 57b-7 读台账失败：回「' + DOWN + '」、一行不写（' + say(r) + '）');
  base(); s0 = snap();
  S.__throwOn = { customer_stock_ledger: 'database request timeout (d411)' };
  r = await call('o-g', multi('rfm', S22));
  S.__throwOn = null;
  ok(!r.ok && /暂时办不了，请稍后再试/.test(r.msg) && snap() === s0, '★ 57b-7c 多车出库读台账失败：回系统忙、一行不写（' + say(r) + '）');
  base(); s0 = snap();
  S.__throwNth = { col: 'customer_stock_jobs', skip: 0, when: w => !!w && JSON.stringify(w).indexOf('completed') >= 0 };
  r = await call('o-g', sub('rfj', [R(S22, 1)]));
  const firedJ = S.__throwNth === null; S.__throwNth = null;
  ok(firedJ && !r.ok && r.msg === DOWN && snap() === s0, '★ 57b-7b 读已完成的单失败（未核清那一步）：按整家未核清、回系统忙（触发 ' + firedJ + '，' + say(r) + '）');

  // ── 四、总开关 entry.pause.custStockOut：出库六处都拒、入库照办；读开关出错按关
  function sites() {
    base([LD('a20', S20, 10, { jobId: 'jin' }), LD('a22', S22, 60, { jobId: 'jin' })]);
    S.customer_stock_jobs[0].actualRows = S.customer_stock_jobs[0].rows = [R(S20, 10), R(S22, 60)];
    S.customer_stock_jobs.push(
      outJob('cs01', 'keeper_export', [R(S22, 1)], { noticeGenerated: true, noticeFileID: 'cloud://lab/n01.xlsx', notices: [{ ver: 1, status: 'active', fileID: 'cloud://lab/n01.xlsx' }] }),
      outJob('cs02', 'keeper_export', [R(S22, 1)]),
      outJob('cs03', 'wenxi_pending', [R(S22, 1)], { exported: true, noticeFileID: 'cloud://lab/n03a.xlsx', notices: [{ ver: 1, status: 'void', fileID: 'cloud://lab/n03a.xlsx' }, { ver: 2, status: 'draft', fileID: 'cloud://lab/n03b.xlsx' }] }));
  }
  const SIX = [
    ['客户出库单车', () => call('o-g', sub('p1', [R(S22, 3)]))],
    ['客户出库多车', () => call('o-g', multi('p2', S22, 4))],
    ['客户出库改单', () => call('o-g', { action: 'applyCustChange', id: 'cs02', reason: '改件数', rows: [R(S22, 2)] })],
    ['库管生成提货通知单', () => exp('o-k', { type: 'custstocknotice', jobId: 'cs02' })],
    ['库管转闻喜库', () => call('o-k', { action: 'exportCustStock', id: 'cs01' })],
    ['库管导出新版通知单', () => call('o-k', { action: 'exportNoticeV2', id: 'cs03' })]
  ];
  for (const [name, f] of SIX) {
    sites(); pause(true); s0 = snap();
    r = await f();
    const shut = !r.ok && r.msg === PAUSE && snap() === s0;
    sites(); pause(false);
    const r3 = await f();
    ok(shut && r3.ok, '★ 57b-8 ' + name + '：custStockOut 开着拒「' + PAUSE + '」、零副作用；关掉同一请求办得成（' + say(r) + ' / ' + say(r3) + '）');
  }
  sites(); pause(true);
  r = await call('o-g', sub('pin', [R(S22, 1)], 'in'));
  ok(r.ok && S.customer_stock_jobs.some(j => j.direction === 'in' && j.status !== 'completed'), '★ 57b-9 custStockOut 开着：客户入库照办（' + say(r) + '）');
  // 读开关出错：只坏第二次读 entry（第一次是 E8 分发处的总闸，让它过；第二次是出库总开关）
  sites(); pause(false); s0 = snap();
  S.__throwNth = { col: 'switches', skip: 1, when: w => !!w && w._id === 'entry' };
  r = await call('o-g', sub('prf', [R(S22, 3)]));
  const firedS = S.__throwNth === null; S.__throwNth = null;
  ok(firedS && !r.ok && r.msg === PAUSE && snap() === s0, '★ 57b-10 出库总开关读出错按关：拒「' + PAUSE + '」、零副作用（触发 ' + firedS + '，' + say(r) + '）');
  // 库管侧也挡未核清
  sites();
  S.customer_stock_jobs.find(j => j._id === 'cs01').rows = [R(S20, 1)];
  S.customer_stock_jobs.find(j => j._id === 'cs02').rows = [R(S20, 1)];
  S.customer_stock_ledger.push(LD('x20', S20, 2, { jobId: 'jin' }));
  s0 = snap();
  const k1 = await call('o-k', { action: 'exportCustStock', id: 'cs01' });
  const k2 = await exp('o-k', { type: 'custstocknotice', jobId: 'cs02' });
  ok(!k1.ok && k1.msg === KEEP && !k2.ok && k2.msg === KEEP && snap() === s0, '★ 57b-11 库管转闻喜库 / 生成通知单：本车有未核清规格不导出、零副作用（' + say(k1) + ' / ' + say(k2) + '）');

  // ── 五、闻喜库上传、库管确认实发不受影响（总开关开着、有未核清规格）
  sites(); pause(true);
  S.customer_stock_jobs.push(outJob('cs04', 'wenxi_pending', [R(S20, 1)], { exported: true, noticeFileID: 'cloud://lab/n04.xlsx', notices: [{ ver: 1, status: 'active', fileID: 'cloud://lab/n04.xlsx' }] }));
  S.customer_stock_ledger.push(LD('x20', S20, 2, { jobId: 'jin' }));
  r = await call('o-w', { action: 'uploadWenxiBill', id: 'cs_cs04', bill: ['cloud://bill'], stamp: ['cloud://notice'], head: ['cloud://head'], tail: ['cloud://tail'], pieces: [{ spec: S20, pieces: 1 }] });
  const st4 = (S.customer_stock_jobs.find(j => j._id === 'cs04') || {}).status;
  const r4 = await call('o-k', { action: 'confirmCustStock', id: 'cs04' });
  ok(r.ok && st4 === 'keeper_confirm' && r4.ok && S.customer_stock_jobs.find(j => j._id === 'cs04').status === 'completed', '★ 57b-12 闻喜库上传、库管确认实发照走（' + say(r) + ' / ' + say(r4) + '）');

  // ── 六、定时扫：只开差异、不动台账和原单；幂等；按家读失败记 errCos；整表读不出来不写
  base();
  const led0 = JSON.stringify(S.customer_stock_ledger), job0 = JSON.stringify(S.customer_stock_jobs);
  as(''); let t = await api.main({ Type: 'Timer', ledgerHold: true });
  const lh = S.switches.find(x => x._id === 'ledgerHold') || {};
  const dj = S.diff_cases.filter(d => d.bizId === 'jin' && d.kind === '状态与台账不一致' && d.status === 'open');
  ok(t.ok && dj.length === 1 && JSON.stringify(S.customer_stock_ledger) === led0 && JSON.stringify(S.customer_stock_jobs) === job0 && Array.isArray(lh.errCos) && lh.errCos.length === 0,
    '★ 57b-13 定时扫：未核清的单开「状态与台账不一致」、台账和原单一字不动、errCos 空（' + JSON.stringify(t.data && t.data.ledgerHold) + '）');
  as(''); t = await api.main({ Type: 'Timer', ledgerHold: true });
  ok(S.diff_cases.filter(d => d.bizId === 'jin').length === 1, '57b-13b 再扫一遍不重开');
  base();
  S.switches.push({ _id: 'ledgerHold', ymd: '2026-09-26', errCos: ['旧家'] });
  S.__throwOn = { customer_stock_ledger: 'database request timeout (d411)' };
  as(''); await api.main({ Type: 'Timer', ledgerHold: true });
  S.__throwOn = null;
  const lh2 = S.switches.find(x => x._id === 'ledgerHold') || {};
  ok(JSON.stringify(lh2.errCos) === JSON.stringify([A]) && S.diff_cases.length === 0, '★ 57b-14 某家台账读失败：errCos 记这家、不开差异（' + JSON.stringify(lh2.errCos) + '）');
  base();
  S.switches.push({ _id: 'ledgerHold', ymd: '2026-09-26', errCos: ['旧家'] });
  S.__throwOn = { customer_stock_jobs: 'database request timeout (d411)' };
  as(''); await api.main({ Type: 'Timer', ledgerHold: true });
  S.__throwOn = null;
  const lh3 = S.switches.find(x => x._id === 'ledgerHold') || {};
  ok(JSON.stringify(lh3.errCos) === '["旧家"]' && lh3.ymd === '2026-09-26', '★ 57b-15 整张单表读不出来：不写、上次的 errCos 不被空的盖掉（' + JSON.stringify(lh3) + '）');

  // ── 七、运维待办「台账未核清」：数 = 未关差异 + 读失败家；库管、客户没有；读失败写 —
  base();
  as(''); await api.main({ Type: 'Timer', ledgerHold: true });
  S.switches = S.switches.filter(x => x._id !== 'ledgerHold'); S.switches.push({ _id: 'ledgerHold', ymd: '2026-09-27', errCos: ['乙家'] });
  const row = async who => { const q = await call(who, { action: 'qTodo' }); return { q: q, it: ((q.data && q.data.mine) || []).filter(x => x && x.label === '台账未核清')[0] || null }; };
  const ta = await row('o-a'), tk = await row('o-k'), tg = await row('o-g');
  ok(ta.it && ta.it.n === 2 && !tk.it && !tg.it, '★ 57b-16 运维有「台账未核清」n = 1 张差异 + 1 家读失败 = 2；库管、客户没有（' + JSON.stringify(ta.it) + '）');
  S.__throwOn = { diff_cases: 'database request timeout (d411)' };
  const tf = await row('o-a');
  S.__throwOn = null;
  ok(tf.it && tf.it.n === '—', '★ 57b-17 待办这一行自己读失败：n 写「—」，不当 0（' + JSON.stringify(tf.it) + '）');

  // ── 八、补账：逐行齐了（lineCheck 不认 diffCase）但本单的旧批次差异没冲回 → 不设已核齐
  base([LD('a20', S20, 10, { jobId: 'jin' }), LD('a22', S22, 10, { jobId: 'jin' }), LD('dcj', S20 + ' KH-RK-20260927-001', 1, { jobId: 'jin', kind: 'diffCase', direction: 'out' })]);
  S.customer_stock_jobs[0].ledgered = false;
  S.diff_cases = [{ _id: 'dj', code: 'CY-411', kind: '状态与台账不一致', bizType: 'custstock', bizId: 'jin', companyKey: A, status: 'open', events: [] }];
  const lj = JSON.stringify([S.customer_stock_ledger, S.customer_stock_jobs]);
  r = await call('o-a', { action: 'repairCustLedger', diffId: 'dj', reason: '核实' });
  const lc = (S.diff_cases[0].lineCheck || []).map(x => x.state).join('');
  ok(!r.ok && r.msg === '台账和原单对不上，已列差异，不自动补' && JSON.stringify([S.customer_stock_ledger, S.customer_stock_jobs]) === lj && S.customer_stock_jobs[0].ledgered === false,
    '★ 57b-18 补账遇未核清（逐行都齐）：不设已核齐、台账和原单不动（' + say(r) + '，' + lc + '）');

  // ── 九、每日导出客户存货表：未核清那格写「核对中」
  base();
  const bk = await core.buildCustStockBook('2026-09-27 18:00');
  const wb = XLSX.read(bk.buf, { type: 'buffer' });
  const cells = [].concat.apply([], wb.SheetNames.map(n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 })));
  const l20 = cells.find(x => x.indexOf(S20) >= 0) || [], l22 = cells.find(x => x.indexOf(S22) >= 0) || [];
  ok(l20.indexOf('核对中') >= 0 && l22.indexOf('核对中') < 0, '★ 57b-19 每日导出：Φ20 可用写「核对中」，Φ22 照出数（' + JSON.stringify([l20, l22]) + '）');

  ok.end('d411');
})().catch(e => { console.error(e); process.exit(1); });
