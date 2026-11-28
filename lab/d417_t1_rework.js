// d417 · 2026-09-27 代码：T1 返修（审核 5gf ①②③）
// ① 「状态与台账不一致」维持 / 复核通过：这家还有结果未明的请求（在办、未明、待核）指着这家的单或差异，不许关；本次请求自己不算；读失败回系统忙
// 2026-10-04 C21：删差异复核——reviewDiff 已删（回未知操作）；①这一关只剩处置「维持」（和补账），原复核通过的各场景改成：reviewDiff 被拒不动 + 同场景「维持」照这一关判；维持核齐即 closed
// ② 判完未核清、还没改单的那一段新开了差异：放行戳变了，改单事务不提交（库管转闻喜库、导出新版同）
// 审核 5gh：抬戳失败重试 2 次；仍失败落运维待办（auditMiss，带差异号）；改单事务里再复判一次未核清（戳没抬上也挡）
// 审核 5gk：那条待办点「已核对」先核这家待办之后有没有放行，没有才关，不补人造 oplog；读失败不关
// ③ 公司键、openid 都空的差异（归属不明）：每家按它涉及的规格未核清；指着的单也找不到按整家；通知单、每日表同口径；每日表只有 openid 的差异也落到这家
const H = require('./h83_common');
const { S, A, B, RID, seed, call, exp, say, U } = H;
const snap = () => JSON.stringify(['customer_stock_jobs', 'cust_stock_applies', 'customer_stock_ledger', 'diff_cases', 'counters', 'oplogs', 'exports'].map(c => S[c] || []));
const ok = H.mkOk();
const { load } = require('./load');
const core = load('cloudfunctions/dailyExportMail/exportCore.js');
const XLSX = require('xlsx');
const S20 = 'Φ20×12000', S22 = 'Φ22×12000', S25 = 'Φ25×12000';
const R = (spec, p) => ({ spec: spec, pieces: p, weight: p * 2 });
const LD = (id, spec, p, x) => Object.assign({ _id: id, companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: spec, pieces: p, weight: p * 2 }, x || {});
const JIN = { _id: 'jin', code: 'KH-RK-20260927-001', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: true, truck: '晋测A0009',
  rows: [R(S20, 10), R(S22, 10)], actualRows: [R(S20, 10), R(S22, 10)], wenxiBills: [{ ver: 1 }], logs: [], rev: 5 };
const CLEAN = () => [LD('a20', S20, 10, { jobId: 'jin' }), LD('a22', S22, 10, { jobId: 'jin' }), LD('o25', S25, 10),
  LD('b20', S20, 10, { companyKey: B, customerOpenid: 'o-h' }), LD('b25', S25, 10, { companyKey: B, customerOpenid: 'o-h' })];
const GAP = (id, st, x) => Object.assign({ _id: id, code: 'CY-' + id, kind: '状态与台账不一致', bizType: 'custstock', bizId: 'jin', companyKey: A, customerOpenid: 'o-g', status: st, events: [] }, x || {});
const ORPH = (id, x) => GAP(id, 'open', Object.assign({ companyKey: '', customerOpenid: '' }, x || {}));
const outJob = (id, st, rows, x) => Object.assign({ _id: id, code: 'KH-CK-20260927-0' + id.slice(-2), customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: st,
  truck: '晋测B00' + id.slice(-2), driver: '司机', driverPhone: '13800000001', rev: 3, rows: rows, alloc: [], wenxiBills: [], logs: [] }, x || {});
function base(led, diffs) {
  seed('open');
  S.customer_stock_jobs = [JSON.parse(JSON.stringify(JIN))];
  S.customer_stock_ledger = led || CLEAN();
  S.diff_cases = diffs || [];
}
let n = 0;
const sub = (rows, who) => call(who || 'o-g', { action: 'submitCustStock', reqId: RID('d417-' + (n++)), direction: 'out', truck: who === 'o-h' ? '晋测C0002' : '晋测C0001', driver: '司机', driverPhone: '13800000002', rows: rows });
const HOLD = sp => sp + ' 的存货在核对，暂不能出库', ALL = '本公司存货在核对，暂不能出库', KEEP = '本车有规格在核对，先不导出', DOWN = '暂时办不了，请稍后再试';
const RQ = (id, obj, code) => ({ _id: id, openid: 'o-g', action: 'submitCustStock', obj: obj, digest: 'x', code: code, at: new Date(), atMs: Date.now(), dv: 2 });
(async () => {
  console.log('\n【d417】T1 返修 ①②③');

  // ── ③ 归属不明
  base(CLEAN(), [ORPH('go')]); let s0 = snap();
  let r = await sub([R(S20, 1)]);
  const rb = await sub([R(S20, 1)], 'o-h');
  ok(!r.ok && r.msg === HOLD(S20) && !rb.ok && rb.msg === HOLD(S20) && snap() === s0, '★ 417-1 归属不明的差异（指着的单有 Φ20）：甲、乙两家 Φ20 出库都拒、零副作用（' + say(r) + ' / ' + say(rb) + '）');
  r = await sub([R(S25, 1)]); const rb2 = await sub([R(S25, 1)], 'o-h');
  ok(r.ok && rb2.ok, '417-1b 差异不涉及的 Φ25 两家照办（' + say(r) + ' / ' + say(rb2) + '）');
  base(CLEAN(), [ORPH('go', { bizId: 'nojob' })]); s0 = snap();
  r = await sub([R(S25, 1)]); const rb3 = await sub([R(S25, 1)], 'o-h');
  ok(!r.ok && r.msg === ALL && !rb3.ok && rb3.msg === ALL && snap() === s0, '★ 417-2 归属不明、指着的单也找不到：每家整家未核清（' + say(r) + ' / ' + say(rb3) + '）');
  base(CLEAN(), [ORPH('go', { status: 'closed' })]);
  r = await sub([R(S20, 1)], 'o-h');
  ok(r.ok, '417-2b 归属不明的差异关了：不挡（' + say(r) + '）');
  base(CLEAN(), [ORPH('go')]);
  const lb = await call('o-h', { action: 'custStockList' });
  const bb = ((lb.data && lb.data.balance) || {})[S20] || {};
  ok(bb.held === true && !JSON.stringify(lb).includes('CY-go') && !JSON.stringify(lb).includes('KH-RK-20260927-001'), '★ 417-3 乙家客户页 Φ20 显示核对中，不带差异号、甲家单号（' + JSON.stringify(bb) + '）');
  base(CLEAN(), [ORPH('go')]);
  S.customer_stock_jobs.push(outJob('cs02', 'keeper_export', [R(S20, 1)]), outJob('cs05', 'keeper_export', [R(S25, 1)]),
    outJob('cs09', 'keeper_export', [R(S20, 1)], { customerOpenid: 'o-h', companyKey: B, company: B }));
  s0 = snap();
  const k1 = await exp('o-k', { type: 'custstocknotice', jobId: 'cs02' }), k2 = await exp('o-k', { type: 'custstocknotice', jobId: 'cs09' });
  ok(!k1.ok && k1.msg === KEEP && !k2.ok && k2.msg === KEEP && snap() === s0, '★ 417-4 生成通知单：归属不明差异的规格甲、乙两家都不导出（' + say(k1) + ' / ' + say(k2) + '）');
  const k3 = await exp('o-k', { type: 'custstocknotice', jobId: 'cs05' });
  ok(k3.ok, '417-4b 生成通知单：别的规格照导（' + say(k3) + '）');
  base(CLEAN(), [ORPH('go', { bizId: 'nojob' })]);
  S.customer_stock_jobs.push(outJob('cs09', 'keeper_export', [R(S25, 1)], { customerOpenid: 'o-h', companyKey: B, company: B }));
  const k4 = await exp('o-k', { type: 'custstocknotice', jobId: 'cs09' });
  ok(!k4.ok && k4.msg === KEEP, '★ 417-4c 生成通知单：归属不明、单也找不到，整家不导出（' + say(k4) + '）');
  const cellsOf = async () => { const bk = await core.buildCustStockBook('2026-09-27 18:00'); const wb = XLSX.read(bk.buf, { type: 'buffer' }); return [].concat.apply([], wb.SheetNames.map(nm => XLSX.utils.sheet_to_json(wb.Sheets[nm], { header: 1 }))); };
  base(CLEAN(), [ORPH('go')]);
  let cells = await cellsOf();
  let r20 = cells.filter(x => x.indexOf(S20) >= 0), r25 = cells.filter(x => x.indexOf(S25) >= 0);
  ok(r20.length >= 2 && r20.every(x => x.indexOf('核对中') >= 0) && r25.length >= 2 && r25.every(x => x.indexOf('核对中') < 0), '★ 417-5 每日表：归属不明差异让每家的 Φ20 写「核对中」，Φ25 照出数（' + JSON.stringify(r20) + '）');
  base(CLEAN(), [GAP('gq', 'open', { companyKey: '' })]);
  cells = await cellsOf();
  r20 = cells.filter(x => x.indexOf(S20) >= 0);
  ok(r20.length >= 2 && r20.filter(x => x.indexOf('核对中') >= 0).length === 1, '★ 417-6 每日表：只带 openid 的差异落到这家（和出库同一把键），别家不写（' + JSON.stringify(r20) + '）');

  // ── ② 判完、改单前新开差异：不提交
  const race = async (act, id, st) => {
    let go; const p = new Promise(res => { go = res; });
    S.__hold = { col: 'diff_cases', after: true, when: w => !!w && w.companyKey === '' && w.customerOpenid === '', p: p };
    const pr = call('o-k', act === 'exportCustStock' ? { action: act, id: id } : { action: act, id: id });
    for (let i = 0; i < 200 && S.__hold; i++) await new Promise(res => setImmediate(res));
    const hit = S.__hold === null;
    S.customer_stock_ledger.push(LD('x22', S22, 3, { jobId: 'jin' }));   // 台账多出 3 件 → 定时扫开差异
    as0(); const t = await H.api.main({ Type: 'Timer', ledgerHold: true });
    const opened = S.diff_cases.some(d => d.bizId === 'jin' && d.status === 'open');
    go(); H.as('o-k');
    const rr = await pr;
    return { hit: hit, opened: opened, t: t, r: rr, st: (S.customer_stock_jobs.find(j => j._id === id) || {}).status, want: st };
  };
  const as0 = () => H.as('');
  base(CLEAN());
  S.customer_stock_jobs.push(outJob('cs01', 'keeper_export', [R(S22, 1)], { noticeGenerated: true, noticeFileID: 'cloud://lab/n01.xlsx', notices: [{ ver: 1, status: 'active', fileID: 'cloud://lab/n01.xlsx' }] }));
  let q = await race('exportCustStock', 'cs01');
  ok(q.hit && q.opened && !q.r.ok && q.r.msg === KEEP && q.st === 'keeper_export', '★ 417-7 转闻喜库：判完未核清、改单前定时扫新开差异 → 不提交、单还在库管导出（卡住 ' + q.hit + '，开差异 ' + q.opened + '，' + say(q.r) + '，' + q.st + '）');
  r = await call('o-k', { action: 'exportCustStock', id: 'cs01' });
  ok(!r.ok && r.msg === KEEP, '417-7b 再点一次：差异已在，照拒（' + say(r) + '）');
  base(CLEAN());
  S.customer_stock_jobs.push(outJob('cs01', 'keeper_export', [R(S22, 1)], { noticeGenerated: true, noticeFileID: 'cloud://lab/n01.xlsx', notices: [{ ver: 1, status: 'active', fileID: 'cloud://lab/n01.xlsx' }] }));
  r = await call('o-k', { action: 'exportCustStock', id: 'cs01' });
  ok(r.ok && S.customer_stock_jobs.find(j => j._id === 'cs01').status !== 'keeper_export', '417-7c 没有新开差异：照转（' + say(r) + '）');
  base(CLEAN());
  S.customer_stock_jobs.push(outJob('cs03', 'wenxi_pending', [R(S22, 1)], { exported: true, noticeFileID: 'cloud://lab/n03a.xlsx', notices: [{ ver: 1, status: 'void', fileID: 'cloud://lab/n03a.xlsx' }, { ver: 2, status: 'draft', fileID: 'cloud://lab/n03b.xlsx' }] }));
  const j3 = JSON.stringify(S.customer_stock_jobs.find(j => j._id === 'cs03'));
  q = await race('exportNoticeV2', 'cs03');
  ok(q.hit && q.opened && !q.r.ok && q.r.msg === KEEP && JSON.stringify(S.customer_stock_jobs.find(j => j._id === 'cs03')) === j3, '★ 417-8 导出新版：判完、改单前新开差异 → 不提交、单一字不动（卡住 ' + q.hit + '，开差异 ' + q.opened + '，' + say(q.r) + '）');
  base(CLEAN());
  S.customer_stock_jobs.push(outJob('cs03', 'wenxi_pending', [R(S22, 1)], { exported: true, noticeFileID: 'cloud://lab/n03a.xlsx', notices: [{ ver: 1, status: 'void', fileID: 'cloud://lab/n03a.xlsx' }, { ver: 2, status: 'draft', fileID: 'cloud://lab/n03b.xlsx' }] }));
  r = await call('o-k', { action: 'exportNoticeV2', id: 'cs03' });
  ok(r.ok, '417-8b 没有新开差异：导出新版照走（' + say(r) + '）');
  base(CLEAN());
  S.customer_stock_jobs.push(outJob('cs01', 'keeper_export', [R(S22, 1)], { noticeGenerated: true, noticeFileID: 'cloud://lab/n01.xlsx', notices: [{ ver: 1, status: 'active', fileID: 'cloud://lab/n01.xlsx' }] }));
  S.__throwOn = { switches: 'database request timeout (d417)' }; s0 = snap();
  r = await call('o-k', { action: 'exportCustStock', id: 'cs01' });
  S.__throwOn = null;
  // 2026-10-11 审核（终审修复后判据对齐）：exportCustStock 归共同停写闸，switches 读不出来时入口闸先按停回「系统维护中」，到不了里头的系统忙；照样拒、零副作用
  ok(!r.ok && (r.msg === DOWN || r.msg === '系统维护中，稍后再试') && snap() === s0, '★ 417-9 放行戳读不出来：拒、零副作用（' + say(r) + '）');

  // 2026-09-27 审核 5gg：放行戳抬不上 → 差异照样落库，之后的放行被扣住检查挡
  // 2026-09-27 审核 5gh：抬戳重试 2 次（共 3 次）；failFence(k) 让读戳连坏 k 次
  const failFence = k => { let left = k, hits = 0; Object.defineProperty(S, '__throwNth', { configurable: true, enumerable: false,
    get: () => left > 0 ? { col: 'switches', doc: true, when: w => !!w && w._id === 'csHoldFence' } : null, set: v => { if (v === null && left > 0) { left--; hits++; } } });
    return () => { delete S.__throwNth; S.__throwNth = null; return hits; }; };
  const fenceV = () => Number(((S.switches || []).find(x => x._id === 'csHoldFence') || {}).v || 0);
  const amFence = () => (S.auditMiss || []).filter(x => /^am_fence_/.test(x._id));
  const bumpFail = async (act, id, k) => {
    S.customer_stock_ledger.push(LD('x22', S22, 3, { jobId: 'jin' }));
    const off = failFence(k == null ? 3 : k);
    as0(); await H.api.main({ Type: 'Timer', ledgerHold: true });
    const hits = off(); H.as('o-k');
    const opened = S.diff_cases.some(d => d.bizId === 'jin' && d.status === 'open');
    const s1 = snap(); const rr = await call('o-k', { action: act, id: id });
    return { fired: hits === (k == null ? 3 : k), hits: hits, v: fenceV(), opened: opened, r: rr, same: snap() === s1 };
  };
  base(CLEAN());
  S.customer_stock_jobs.push(outJob('cs01', 'keeper_export', [R(S22, 1)], { noticeGenerated: true, noticeFileID: 'cloud://lab/n01.xlsx', notices: [{ ver: 1, status: 'active', fileID: 'cloud://lab/n01.xlsx' }] }));
  q = await bumpFail('exportCustStock', 'cs01');
  ok(q.fired && q.v === 0 && q.opened && !q.r.ok && q.r.msg === KEEP && q.same && S.customer_stock_jobs.find(j => j._id === 'cs01').status === 'keeper_export',
    '★ 417-18 放行戳抬不上：差异照开、戳没变，随后转闻喜库被扣住检查挡、零副作用（触发 ' + q.fired + '，v=' + q.v + '，开差异 ' + q.opened + '，' + say(q.r) + '）');
  base(CLEAN());
  S.customer_stock_jobs.push(outJob('cs03', 'wenxi_pending', [R(S22, 1)], { exported: true, noticeFileID: 'cloud://lab/n03a.xlsx', notices: [{ ver: 1, status: 'void', fileID: 'cloud://lab/n03a.xlsx' }, { ver: 2, status: 'draft', fileID: 'cloud://lab/n03b.xlsx' }] }));
  q = await bumpFail('exportNoticeV2', 'cs03');
  ok(q.fired && q.v === 0 && q.opened && !q.r.ok && q.r.msg === KEEP && q.same, '★ 417-18b 放行戳抬不上：随后导出新版同样被挡（' + say(q.r) + '）');
  // 5gh ③：三次都没抬上 → 落一条运维待办（auditMiss，带差异号），运维「审计没写上」分组看得到
  base(CLEAN());
  S.customer_stock_jobs.push(outJob('cs01', 'keeper_export', [R(S22, 1)], { noticeGenerated: true, noticeFileID: 'cloud://lab/n01.xlsx', notices: [{ ver: 1, status: 'active', fileID: 'cloud://lab/n01.xlsx' }] }));
  q = await bumpFail('exportCustStock', 'cs01');
  { const dc = (S.diff_cases.find(d => d.bizId === 'jin' && d.status === 'open') || {}).code || '?';
    const am = amFence(); const qa = await call('o-a', { action: 'qAuditMiss' });
    const li = ((qa.data && qa.data.list) || []).filter(x => x.act === '放行戳没抬上');
    ok(q.hits === 3 && q.v === 0 && am.length === 1 && am[0]._id === 'am_fence_' + dc && am[0].note.includes(dc) && am[0].src === 'fence' && li.length === 1 && li[0].note.includes(dc),
      '★ 417-18c 放行戳重试 3 次都没抬上：落一条运维待办「放行戳没抬上」带差异号 ' + dc + '，运维分组看得到（坏 ' + q.hits + ' 次，待办 ' + am.length + '，分组 ' + li.length + '）'); }
  // 5gh ①：坏两次、第三次抬上 → 戳 +1、不落待办
  base(CLEAN());
  S.customer_stock_jobs.push(outJob('cs01', 'keeper_export', [R(S22, 1)], { noticeGenerated: true, noticeFileID: 'cloud://lab/n01.xlsx', notices: [{ ver: 1, status: 'active', fileID: 'cloud://lab/n01.xlsx' }] }));
  q = await bumpFail('exportCustStock', 'cs01', 2);
  ok(q.hits === 2 && q.v === 1 && q.opened && amFence().length === 0 && !q.r.ok && q.r.msg === KEEP, '★ 417-18d 放行戳坏两次、重试第三次抬上：戳 +1、不落待办（坏 ' + q.hits + ' 次，v=' + q.v + '）');
  // 2026-09-27 审核 5gk：「放行戳没抬上」待办点「已核对」——核这家出库单从待办发生时起有没有放行；没有才关件，不补人造 oplog；原记录保留
  const fenceCase = async () => {
    base(CLEAN());
    S.customer_stock_jobs.push(outJob('cs01', 'keeper_export', [R(S22, 1)], { noticeGenerated: true, noticeFileID: 'cloud://lab/n01.xlsx', notices: [{ ver: 1, status: 'active', fileID: 'cloud://lab/n01.xlsx' }] }));
    await bumpFail('exportCustStock', 'cs01');
    return amFence()[0] || { _id: '?' };
  };
  const REL = (t) => ({ t: t, by: '人k', byRole: 'keeper', act: '导出入库/提货通知单转闻喜库', note: '' });
  const opFence = () => (S.oplogs || []).filter(o => /^op_fence_/.test(String(o._id)) || /^fence_/.test(String(o.opKey || '')));
  { const am = await fenceCase();
    S.customer_stock_jobs.push(outJob('cs04', 'wenxi_pending', [R(S22, 1)], { logs: [REL(new Date('2026-01-01'))] }),
      outJob('cs09', 'wenxi_pending', [R(S22, 1)], { customerOpenid: 'o-h', companyKey: B, company: B, logs: [REL(new Date(Date.now() + 1000))] }));
    const qa = await call('o-a', { action: 'qAuditMiss' }); const li = ((qa.data && qa.data.list) || []).find(x => x._id === am._id) || {};
    r = await call('o-a', { action: 'auditMissDone', id: am._id });
    const x = (S.auditMiss || []).find(y => y._id === am._id) || {};
    ok(li.src === 'fence' && r.ok && x.done === true && x.doneBy && x.doneAt && x.evidence && x.evidence.how === 'checked' && x.act === '放行戳没抬上' && x.at && opFence().length === 0,
      '★ 417-18e 放行戳待办点「已核对」：这家待办之后没有放行（之前的、别家的不算）→ 关件、记核对人和结果、原记录留着、不补 oplog（' + say(r) + '，补记 ' + opFence().length + '）'); }
  { const am = await fenceCase();
    S.customer_stock_jobs.push(outJob('cs04', 'wenxi_pending', [R(S22, 1)], { logs: [REL(new Date(Date.now() + 1000))] }));
    r = await call('o-a', { action: 'auditMissDone', id: am._id });
    const x = (S.auditMiss || []).find(y => y._id === am._id) || {};
    ok(!r.ok && /KH-CK-20260927-004/.test(r.msg || '') && x.done !== true && opFence().length === 0, '★ 417-18f 待办之后这家有一单转了闻喜库：不关件，回话写明哪一单（' + say(r) + '）'); }
  { const am = await fenceCase();
    S.__throwNth = { col: 'customer_stock_jobs', when: () => true };
    r = await call('o-a', { action: 'auditMissDone', id: am._id });
    const fired = S.__throwNth === null; S.__throwNth = null;
    const x = (S.auditMiss || []).find(y => y._id === am._id) || {};
    ok(fired && !r.ok && r.msg === DOWN && x.done !== true && opFence().length === 0, '★ 417-18g 核对时出库单读失败：系统忙、不关件（触发 ' + fired + '，' + say(r) + '）'); }
  // 2026-09-27 审核 5gl：三种失败分开回话，都不关件——差异号找不到、待办缺发生时刻、真读失败（差异表）
  { const am = await fenceCase();
    const dc = String(((am.objs || {}).diff_cases || [])[0] || '');
    S.diff_cases = (S.diff_cases || []).filter(d => d.code !== dc);
    r = await call('o-a', { action: 'auditMissDone', id: am._id });
    const x = (S.auditMiss || []).find(y => y._id === am._id) || {};
    ok(!!dc && !r.ok && r.msg === '差异 ' + dc + ' 找不到，未关' && x.done !== true && opFence().length === 0, '★ 417-18h 待办指的差异找不到：回「差异 ' + dc + ' 找不到，未关」、不关件（' + say(r) + '）'); }
  { const am = await fenceCase();
    const x0 = (S.auditMiss || []).find(y => y._id === am._id); if (x0) delete x0.at;
    r = await call('o-a', { action: 'auditMissDone', id: am._id });
    const x = (S.auditMiss || []).find(y => y._id === am._id) || {};
    ok(!!x0 && !r.ok && r.msg === '待办缺发生时刻，未关' && x.done !== true && opFence().length === 0, '★ 417-18i 待办缺发生时刻：回「待办缺发生时刻，未关」、不关件（' + say(r) + '）'); }
  { const am = await fenceCase();
    S.__throwNth = { col: 'diff_cases', when: () => true };
    r = await call('o-a', { action: 'auditMissDone', id: am._id });
    const fired = S.__throwNth === null; S.__throwNth = null;
    const x = (S.auditMiss || []).find(y => y._id === am._id) || {};
    ok(fired && !r.ok && r.msg === DOWN && x.done !== true && opFence().length === 0, '★ 417-18j 核对时差异表读失败：系统忙、不关件（触发 ' + fired + '，' + say(r) + '）'); }
  // 5gh ②：戳抬不上、同时有放行停在窗口里（判完未核清、还没改单）→ 改单前的复判挡住
  const raceNoBump = async (act, id) => {
    let go; const p = new Promise(res => { go = res; });
    S.__hold = { col: 'diff_cases', after: true, when: w => !!w && w.companyKey === '' && w.customerOpenid === '', p: p };
    const pr = call('o-k', { action: act, id: id });
    for (let i = 0; i < 200 && S.__hold; i++) await new Promise(res => setImmediate(res));
    const hit = S.__hold === null;
    S.customer_stock_ledger.push(LD('x22', S22, 3, { jobId: 'jin' }));
    const off = failFence(3);
    as0(); await H.api.main({ Type: 'Timer', ledgerHold: true });
    const hits = off();
    const opened = S.diff_cases.some(d => d.bizId === 'jin' && d.status === 'open');
    go(); H.as('o-k');
    return { hit: hit, hits: hits, v: fenceV(), opened: opened, r: await pr };
  };
  base(CLEAN());
  S.customer_stock_jobs.push(outJob('cs01', 'keeper_export', [R(S22, 1)], { noticeGenerated: true, noticeFileID: 'cloud://lab/n01.xlsx', notices: [{ ver: 1, status: 'active', fileID: 'cloud://lab/n01.xlsx' }] }));
  q = await raceNoBump('exportCustStock', 'cs01');
  ok(q.hit && q.hits === 3 && q.v === 0 && q.opened && !q.r.ok && q.r.msg === KEEP && S.customer_stock_jobs.find(j => j._id === 'cs01').status === 'keeper_export' && !(S.exports || []).length,
    '★ 417-19 戳抬不上、转闻喜库停在窗口里：改单前复判挡住，单还在库管导出（卡住 ' + q.hit + '，v=' + q.v + '，开差异 ' + q.opened + '，' + say(q.r) + '）');
  base(CLEAN());
  S.customer_stock_jobs.push(outJob('cs03', 'wenxi_pending', [R(S22, 1)], { exported: true, noticeFileID: 'cloud://lab/n03a.xlsx', notices: [{ ver: 1, status: 'void', fileID: 'cloud://lab/n03a.xlsx' }, { ver: 2, status: 'draft', fileID: 'cloud://lab/n03b.xlsx' }] }));
  { const j3b = JSON.stringify(S.customer_stock_jobs.find(j => j._id === 'cs03'));
    q = await raceNoBump('exportNoticeV2', 'cs03');
    ok(q.hit && q.v === 0 && q.opened && !q.r.ok && q.r.msg === KEEP && JSON.stringify(S.customer_stock_jobs.find(j => j._id === 'cs03')) === j3b,
      '★ 417-19b 戳抬不上、导出新版停在窗口里：复判挡住、单一字不动（卡住 ' + q.hit + '，' + say(q.r) + '）'); }

  // ── ① 未明请求算进解除条件
  const RV = () => GAP('dr', 'review', { resolvedByOpenid: 'o-a', result: '调整' });
  const pass = () => call('o-k', { action: 'reviewDiff', id: 'dr', pass: true, note: '核过' });
  const keep = () => call('o-k', { action: 'resolveDiff', id: 'do', result: '维持', reason: '核过' });
  const NOTC = '还有结果未明的请求没核清，不能关', NOTK = '还有结果未明的请求没核清，不能维持';
  // 2026-10-04 C21：原「复核通过」各场景——先断言 reviewDiff 已删（拒、未知操作、库不动），再把同一场景搬到 open 件的「维持」上判这一关
  const DO = () => GAP('dr', 'open');
  const keepDr = x => call('o-k', Object.assign({ action: 'resolveDiff', id: 'dr', result: '维持', reason: '核过' }, x || {}));
  const gone = async tag => { const t0 = snap(); const g = await pass(); return !g.ok && /未知操作/.test(g.msg) && snap() === t0 && S.diff_cases[0].status === 'review' ? '' : '（' + tag + ' reviewDiff 没按已删：' + say(g) + '）'; };
  for (const code of ['error', 'verify', 'pending']) {
    base(CLEAN(), [RV()]); S.reqResults = [RQ('rq1', 'jin|t' + code, code)];
    const g = await gone(code);
    base(CLEAN(), [DO()]); S.reqResults = [RQ('rq1', 'jin|t' + code, code)]; s0 = snap();
    r = await keepDr();
    ok(!g && !r.ok && r.msg === NOTK && snap() === s0 && S.diff_cases[0].status === 'open', '★ 417-10 这张单上有 ' + code + ' 的请求：reviewDiff 已删被拒不动；「维持」拒、差异不关（' + say(r) + g + '）');
  }
  base(CLEAN(), [RV()]); S.reqResults = [RQ('rq1', 'jin', 'ok'), RQ('rq2', 'jin', 'rejected'), RQ('rq3', 'jin', 'void')];
  let g = await gone('10b');
  base(CLEAN(), [DO()]); S.reqResults = [RQ('rq1', 'jin', 'ok'), RQ('rq2', 'jin', 'rejected'), RQ('rq3', 'jin', 'void')];
  r = await keepDr();
  ok(!g && r.ok && S.diff_cases[0].status === 'closed', '417-10b 请求都有结果（ok / rejected / void）：reviewDiff 已删被拒；「维持」直接结案 closed（' + say(r) + g + '）');
  base(CLEAN(), [RV()]); S.customer_stock_jobs.push(outJob('cs07', 'keeper_export', [R(S25, 1)])); S.reqResults = [RQ('rq1', 'cs07', 'error')];
  g = await gone('11');
  base(CLEAN(), [DO()]); S.customer_stock_jobs.push(outJob('cs07', 'keeper_export', [R(S25, 1)])); S.reqResults = [RQ('rq1', 'cs07', 'error')];
  r = await keepDr();
  ok(!g && !r.ok && r.msg === NOTK, '★ 417-11 未明请求在这家另一张单上：「维持」也不许关（' + say(r) + g + '）');
  base(CLEAN(), [RV()]); S.reqResults = [RQ('rq1', 'dr', 'error')];
  g = await gone('12');
  base(CLEAN(), [DO()]); S.reqResults = [RQ('rq1', 'dr', 'error')];
  r = await keepDr();
  ok(!g && !r.ok && r.msg === NOTK, '★ 417-12 未明请求指着这件差异本身：「维持」不许关（' + say(r) + g + '）');
  base(CLEAN(), [RV()]); S.customer_stock_jobs.push(outJob('cs09', 'keeper_export', [R(S25, 1)], { customerOpenid: 'o-h', companyKey: B, company: B })); S.reqResults = [RQ('rq1', 'cs09', 'error')];
  g = await gone('13');
  base(CLEAN(), [DO()]); S.customer_stock_jobs.push(outJob('cs09', 'keeper_export', [R(S25, 1)], { customerOpenid: 'o-h', companyKey: B, company: B })); S.reqResults = [RQ('rq1', 'cs09', 'error')];
  r = await keepDr();
  ok(!g && r.ok && S.diff_cases[0].status === 'closed', '417-13 未明请求在别家的单上：不影响这家「维持」结案（' + say(r) + g + '）');
  base(CLEAN(), [GAP('do', 'open')]); S.reqResults = [RQ('rq1', 'jin', 'error')]; s0 = snap();
  r = await keep();
  ok(!r.ok && r.msg === NOTK && snap() === s0, '★ 417-14 处置「维持」：有未明请求，拒（' + say(r) + '）');
  S.reqResults[0].code = 'ok';
  r = await keep();
  // 2026-10-04 C21：处置即结案——「维持」核清后直接 closed，不再送复核
  ok(r.ok && S.diff_cases[0].status === 'closed' && !!S.diff_cases[0].closedAt, '417-14b 核清以后「维持」直接结案 closed（' + say(r) + '）');
  base(CLEAN(), [RV()]);
  g = await gone('15');
  base(CLEAN(), [DO()]);
  S.__throwNth = { col: 'reqResults', when: w => !!w && w.code !== undefined }; s0 = snap();
  r = await keepDr();
  const fired = S.__throwNth === null; S.__throwNth = null;
  ok(!g && fired && !r.ok && r.msg === DOWN && snap() === s0, '★ 417-15 请求结果读失败：「维持」回系统忙、不关（触发 ' + fired + '，' + say(r) + g + '）');
  base(CLEAN(), [RV()]); S.reqResults = Array.from({ length: 500 }, (_, i) => RQ('cap' + i, 'x' + i, 'error'));
  g = await gone('16');
  base(CLEAN(), [DO()]); S.reqResults = Array.from({ length: 500 }, (_, i) => RQ('cap' + i, 'x' + i, 'error'));
  r = await keepDr();
  ok(!g && !r.ok && r.msg === NOTK, '★ 417-16 未明请求读到 500 条上限：按有，「维持」不关（' + say(r) + g + '）');
  base(CLEAN(), [DO()]); const mid = RID('d417-mine');
  r = await keepDr({ reqId: mid });
  ok(r.ok && S.diff_cases[0].status === 'closed' && (S.reqResults || []).some(x => x._id === mid), '417-17 本次请求自己的在办记录不算：「维持」带 reqId 照样结案（' + say(r) + '）');

  // 2026-09-27 U5 补（审核 5hr）：同公司开着出库单转人工的件，客户存货件补到 500 上限，通知单照导（出库单的件不占额）
  base(CLEAN(), [{ _id: 'om1', code: 'CY-om1', kind: '出库单转人工', bizType: 'order', bizId: 'O1', spec: 'orderHold', companyKey: A, customerOpenid: 'o-g', status: 'open', events: [] }]
    .concat(Array.from({ length: 499 }, (_, i) => ({ _id: 'cs-pad-' + i, kind: '其他', bizType: 'custstock', bizId: 'J-pad', companyKey: A, customerOpenid: 'o-g', status: 'open', events: [] }))));
  S.customer_stock_jobs.push(outJob('cs05', 'keeper_export', [R(S25, 1)]));
  r = await exp('o-k', { type: 'custstocknotice', jobId: 'cs05' });
  ok(r.ok, '★ 417-19 同公司开着 1 件出库单转人工、客户存货件 499 件：通知单照导（' + say(r) + '）');

  ok.end('d417');
})().catch(e => { console.error(e); process.exit(1); });
