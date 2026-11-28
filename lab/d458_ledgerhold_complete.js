// d458 · 2026-09-28 V4 十条 13（第十二轮；Codex 云测试）：ledgerHoldSweep 全部成功才记「今天扫过」；未关差异按 _id 游标取全
// ① 某家台账读失败：errCos 记这家、ymd 不写今天 → 下一轮（不强制）照扫；扫全了才写今天，再下一轮跳过
// ② 未关差异 1100 条（原来 limit(1000)）：排在第 1000 条之后的那张单已有差异，不再重开一张
// ③ 差异超过 50 页：按读不出来，这次不写、上次的记录不被盖
const H = require('./h83_common');
const { S, A, seed, as, api } = H;
const ok = H.mkOk();
const ERRS = []; const e0 = console.error; console.error = (...a) => { ERRS.push(a.map(x => x && x.message ? x.message : String(x)).join(' ')); };
const S20 = 'Φ20×12000', S22 = 'Φ22×12000';
const R = (spec, p) => ({ spec: spec, pieces: p, weight: p * 2 });
const LD = (id, spec, p, x) => Object.assign({ _id: id, companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: spec, pieces: p, weight: p * 2 }, x || {});
// 同 d411：已完成入库单 Φ20 原单 10 件、台账 12 件（未核清）
const JIN = { _id: 'jin', code: 'KH-RK-20260927-001', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: true,
  rows: [R(S20, 10), R(S22, 10)], actualRows: [R(S20, 10), R(S22, 10)], wenxiBills: [{ ver: 1 }], logs: [], rev: 5 };
function base() { seed('open'); S.customer_stock_jobs = [JSON.parse(JSON.stringify(JIN))]; S.customer_stock_ledger = [LD('l20', S20, 12, { jobId: 'jin' }), LD('l22', S22, 10, { jobId: 'jin' })]; S.diff_cases = S.diff_cases || []; ERRS.length = 0; }
const DF = (id, bizId) => ({ _id: id, bizType: 'custstock', bizId: bizId, kind: '状态与台账不一致', status: 'open', companyKey: A, customerOpenid: 'o-g', createdAt: new Date() });
const sw = () => S.switches.find(x => x._id === 'ledgerHold') || {};
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const timer = async force => { as(''); const t = await api.main(force ? { Type: 'Timer', ledgerHold: true } : { Type: 'Timer' }); return (t && t.data && t.data.ledgerHold) || null; };
(async () => {
  console.log('\n【d458】十条 13 ledgerHoldSweep');
  console.log('\n① 全部成功才记今天');
  base();
  S.__throwOn = { customer_stock_ledger: 'database request timeout (d458)' };
  let lh = await timer(false);
  S.__throwOn = null;
  ok(JSON.stringify(sw().errCos) === JSON.stringify([A]) && sw().ymd === '', '某家读失败：errCos 记这家，ymd 不写今天（' + JSON.stringify({ ymd: sw().ymd, n: (sw().errCos || []).length }) + '）');
  lh = await timer(false);
  const dj = S.diff_cases.filter(d => d.bizId === 'jin' && d.status === 'open');
  ok(lh && !lh.skipped && dj.length === 1 && sw().ymd === today && sw().errCos.length === 0, '下一轮不强制也照扫：开出差异、这回全成功写今天（' + JSON.stringify(lh) + '）');
  lh = await timer(false);
  ok(lh && lh.skipped === true, '再下一轮：今天扫过，跳过（' + JSON.stringify(lh) + '）');
  console.log('\n② 未关差异 1100 条');
  base();
  for (let i = 0; i < 1100; i++) S.diff_cases.push(DF('a' + String(i).padStart(5, '0'), 'other' + i));
  S.diff_cases.push(DF('zz-jin', 'jin'));   // _id 排最后，第 1101 条
  lh = await timer(true);
  const nj = S.diff_cases.filter(d => d.bizId === 'jin').length;
  ok(nj === 1 && lh && lh.opened === 0, '排在 1000 条之后的已开差异也认得：不重开（jin 的差异 ' + nj + ' 张，' + JSON.stringify(lh) + '）');
  console.log('\n③ 超过 50 页');
  base();
  S.switches.push({ _id: 'ledgerHold', ymd: '2026-09-26', errCos: ['旧家'] });
  for (let i = 0; i < 10001; i++) S.diff_cases.push(DF('a' + String(i).padStart(6, '0'), 'other' + i));
  lh = await timer(true);
  ok(lh && lh.err === true && sw().ymd === '2026-09-26' && JSON.stringify(sw().errCos) === '["旧家"]', '10001 条：按读不出来，这次不写、上次记录不盖（' + JSON.stringify(lh) + '）');
  ok(ERRS.some(x => /台账未核清全量读不出来/.test(x)), '进日志');
  console.error = e0;
  ok.end('d458');
})().catch(e => { console.error = e0; console.error(e); process.exit(2); });
