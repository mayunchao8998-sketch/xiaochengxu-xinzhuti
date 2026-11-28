// d428 · 2026-09-27 代码：第十一轮 U1（Codex E10 补充反证 CLOSED_READ_TIMEOUT）——openDiff 已关件误报受理
// 读失败回结果未明、不回成功；撞键回查到已关 → 开下一轮（同基号 _2 / _3…，编号 CY-xxxx-2）；回查失败不报受理成功；并发两次只开一件；
// 轮次满了回明确失败、不死循环；三个入口同一套：客户报差异、库管开差错单（都是 reportDiff）、转人工（openManual）
const H = require('./h83_common');
const { S, A, RID, seed, call, say } = H;
const ok = H.mkOk();
const S20 = 'Φ20×12000', S22 = 'Φ22×12000';
const R = (spec, p) => ({ spec: spec, pieces: p, weight: p * 2 });
const JIN = { _id: 'jin', code: 'KH-RK-20260927-001', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: true, truck: '晋测A0009',
  rows: [R(S20, 10), R(S22, 10)], actualRows: [R(S20, 10), R(S22, 10)], wenxiBills: [{ ver: 1 }], logs: [], rev: 5 };
function base() {
  seed('open');
  S.customer_stock_jobs = [JSON.parse(JSON.stringify(JIN))];
  S.customer_stock_ledger = [];
  S.diff_cases = [];
}
let n = 0;
const REP = (who, x) => call(who, Object.assign({ action: 'reportDiff', reqId: RID('d428-rep-' + (++n)), id: 'jin', spec: S20, kind: '少', pieces: 2 }, x || {}));
const MAN = (who, x) => call(who, Object.assign({ action: 'openManual', reqId: RID('d428-man-' + (++n)), id: 'jin', act: '差异结案' }, x || {}));
const cases = () => S.diff_cases || [];
const close = id => { const d = cases().find(x => x._id === id); d.status = 'closed'; };
const readTimeout = id => { S.__throwNth = { col: 'diff_cases', doc: true, when: w => w._id === id }; };
// 读和写之间别人插了一件：这一号第一次按 _id 读时装作还没有，读完就把那件放进库（写时撞键）；then 在放进去后执行
function blindOnce(id, doc, then) {
  const arr = S.diff_cases; let done = false; const f0 = arr.find;
  arr.find = function (fn) { if (!done && fn({ _id: id }) && !arr.some(x => x._id === id)) { done = true; arr.push(doc); if (then) then(); return undefined; } return f0.call(this, fn); };
}
// 一直装作读不到（写照旧撞键）；读到第 20 次放行，免得坏版本死循环卡住演练；回读了几次
function blindAlways(id, doc) {
  const arr = S.diff_cases; let k = 0; const f0 = arr.find; arr.push(doc);
  arr.find = function (fn) { if (fn({ _id: id })) { k++; if (k < 20) return undefined; } return f0.call(this, fn); };
  return () => k;
}
// 三个入口：客户报差异、库管开差错单、转人工
const ENTRIES = [['客户报差异', w => REP('o-g', w)], ['库管开差错单', w => REP('o-k', Object.assign({ note: '现场少两件' }, w))], ['转人工', w => MAN('o-g', w)]];
(async () => {
  console.log('\n【d428】U1 openDiff 已关件不误报受理');

  for (const [nm, go] of ENTRIES) {
    // ── 一、Codex CLOSED_READ_TIMEOUT：开一件 → 关掉 → 再开时读这一件超时 → 不许回成功、不许回那件已关的编号
    base();
    let r = await go();
    const id1 = r.ok && r.data.id, code1 = r.ok && r.data.code;
    ok(r.ok && !!id1 && cases().length === 1, nm + ' U1-1 先开一件（' + say(r) + ' ' + code1 + '）');
    close(id1);
    readTimeout(id1);
    r = await go();
    ok(!r.ok && cases().length === 1 && !(r.data && r.data.id === id1), '★ ' + nm + ' U1-2 CLOSED_READ_TIMEOUT：读已关件超时 → 不回成功、不回旧编号（' + say(r) + '）');
    ok(!r.ok && !/已受理|已转人工/.test(String(r.msg || '')), nm + ' U1-2b 超时那一下不说受理');
    // 再点一次（读正常了）：开第二轮，新编号带 -2，旧那件仍是已关
    r = await go();
    const d2 = cases().find(x => x._id === id1 + '_2') || {};
    ok(r.ok && r.data.id === id1 + '_2' && r.data.code === code1 + '-2' && !r.data.again && d2.status === 'open' && d2.round === 2 && cases().find(x => x._id === id1).status === 'closed',
      '★ ' + nm + ' U1-3 再点一次：开第二轮（' + say(r) + ' ' + (r.data && r.data.code) + '），旧件仍已关');
    // 第二轮开着时再报：回同一件
    r = await go();
    ok(r.ok && r.data.id === id1 + '_2' && r.data.again === true && cases().length === 2, nm + ' U1-3b 第二轮开着再报：回同一件、不多开（' + say(r) + '）');

    // ── 二、第二轮读超时（非基号那一轮）同样不回成功
    close(id1 + '_2'); readTimeout(id1 + '_2');
    r = await go();
    ok(!r.ok && cases().length === 2, nm + ' U1-4 读第二轮超时：不回成功（' + say(r) + '）');

    // ── 三、撞键回查到已关 → 开下一轮：读时没有，写之前别人开了又关了
    base();
    r = await go(); const b = r.data.id; S.diff_cases = [];
    blindOnce(b, { _id: b, status: 'closed', kind: 'x', code: 'CY-X' });
    r = await go();
    ok(r.ok && r.data.id === b + '_2' && !r.data.again && cases().length === 2 && cases().find(x => x._id === b).status === 'closed', '★ ' + nm + ' U1-5 撞键回查到已关：开下一轮、不回已关那件（' + say(r) + ' ' + (r.data && r.data.id) + '）');

    // ── 四、撞键后回查失败：不报受理成功
    base(); S.diff_cases = [];
    blindOnce(b, { _id: b, status: 'open', kind: 'x', code: 'CY-X' }, () => { S.__throwNth = { col: 'diff_cases', doc: true, when: w => w._id === b }; });
    r = await go();
    ok(!r.ok && cases().length === 1, '★ ' + nm + ' U1-6 撞键后回查超时：不报受理成功（' + say(r) + '）');
    S.__throwNth = null;

    // ── 四b、撞键一直撞（读回没有、写回撞键）：回查有上限，不死循环、不报成功
    base(); S.diff_cases = [];
    const reads = blindAlways(b, { _id: b, status: 'open', kind: 'x', code: 'CY-X' });
    r = await go();
    ok(!r.ok && reads() <= 5 && cases().length === 1, '★ ' + nm + ' U1-6b 一直撞键：回查有上限、不报成功（读 ' + reads() + ' 次，' + say(r) + '）');

    // ── 五、并发两次只开一件
    base();
    const [x1, x2] = await Promise.all([go(), go()]);
    ok(x1.ok && x2.ok && x1.data.id === x2.data.id && cases().length === 1 && (!!x1.data.again !== !!x2.data.again), '★ ' + nm + ' U1-7 并发两次：只开一件、一次新开一次回同一件（' + say(x1) + ' / ' + say(x2) + '）');

    // ── 六、并发两次撞到已关：只开一件第二轮
    close(x1.data.id);
    const [y1, y2] = await Promise.all([go(), go()]);
    ok(y1.ok && y2.ok && y1.data.id === x1.data.id + '_2' && y2.data.id === y1.data.id && cases().length === 2, nm + ' U1-7b 已关后并发两次：只开一件第二轮（' + say(y1) + ' / ' + say(y2) + '）');

    // ── 七、轮次上限：50 轮都已关 → 明确失败、不开第 51 件、不死循环
    base();
    r = await go(); const b0 = r.data.id; S.diff_cases = [];
    for (let i = 1; i <= 50; i++) S.diff_cases.push({ _id: i === 1 ? b0 : b0 + '_' + i, status: 'closed', kind: 'x', code: 'CY-X', round: i });
    r = await go();
    ok(!r.ok && r.msg === '这张单同类事项已满，请联系运维' && cases().length === 50 && !cases().some(x => x.status !== 'closed'), '★ ' + nm + ' U1-8 50 轮都已关：明确失败、不开新件（' + say(r) + '）');
  }

  // ── 八、写入超时（非撞键）：不回成功（报差异也一样；转人工 d424 已覆盖）
  base(); S.__addThrowOn = { diff_cases: 'database request timeout (模拟)' };
  let r = await REP('o-g');
  ok(!r.ok && cases().length === 0, 'U1-9 报差异写入超时：不回成功（' + say(r) + '）');
  S.__addThrowOn = null;

  // ── 九、集合不在：照旧明确失败
  base(); S.__missing = ['diff_cases'];
  r = await REP('o-g');
  ok(!r.ok && /差异事项还没开通/.test(r.msg), 'U1-10 集合不在：明确失败（' + say(r) + '）');

  ok.end('d428');
})().catch(e => { console.error(e); process.exit(1); });
