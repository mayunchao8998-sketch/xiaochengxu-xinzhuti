// d457 · 2026-09-28 V4 十条 12（第十二轮；Codex 云测试）：issuingSweep 按 _id 游标翻页处理全部出单中计划
// ① 450 张卡住的：全部放回已锁（原来 limit(200) 只处理 200）
// ② 翻页中途处理掉的掉出条件：不漏后面的（按 _id 游标，不按 skip）
// ③ 读报错：照实抛，Timer 返回 issuingBack 为空、进日志
// ④ 超过 50 页：照实抛、进日志；恰好 50 页不报
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ERRS = []; const e0 = console.error; console.error = (...a) => { ERRS.push(a.map(x => x && x.message ? x.message : String(x)).join(' ')); };
const now = Date.parse('2026-09-28T04:00:00Z'), old = now - 30 * 60000;
function seed() { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.__throwOn = null; S.users = []; S.orders = []; S.requests = []; S.oplogs = []; S.counters = []; S.reqResults = []; S.plans = []; ERRS.length = 0; }
const P = (i, x) => Object.assign({ _id: 'P' + String(i).padStart(6, '0'), status: 'pending', lockMode: false, issuing: true, issuingAt: old, planDate: '2026-09-27', lockPlanDate: '2026-09-20',
  rows: [], logs: [], rev: 1, schemeCode: 'JH-' + i, customerName: '甲' }, x || {});
const timer = async ms => { as(''); return api.main({ Type: 'Timer', nowMs: ms }); };
const back = r => r && r.data ? r.data.issuingBack : (r || {}).issuingBack;
(async () => {
  console.log('\n【d457】十条 12 issuingSweep 游标翻页');
  console.log('\n① 450 张卡住');
  seed(); for (let i = 0; i < 450; i++) S.plans.push(P(i));
  let r = await timer(now);
  const left = S.plans.filter(p => p.issuing === true).length, locked = S.plans.filter(p => p.status === 'locked').length;
  ok(back(r) === 450 && left === 0 && locked === 450, '450 张全部放回已锁（返回 ' + back(r) + '，还挂着 ' + left + '）');
  ok(S.oplogs.filter(x => /出单中卡住放回已锁/.test(JSON.stringify(x))).length === 450, '每张一条审计');
  r = await timer(now + 60000);
  ok(back(r) === 0, '再扫一轮：0 张（' + back(r) + '）');
  console.log('\n② 前几页全被清掉、后面还有');
  seed(); for (let i = 0; i < 420; i++) S.plans.push(P(i, i < 400 ? { orderId: 'O' + i, status: 'approved' } : {}));
  r = await timer(now);
  ok(S.plans.filter(p => p.issuing === true).length === 0 && S.plans.filter(p => p.status === 'locked').length === 20 && back(r) === 20, '前 400 张有单号清标记、后 20 张放回，一张不漏（返回 ' + back(r) + '）');
  console.log('\n③ 读报错');
  seed(); for (let i = 0; i < 3; i++) S.plans.push(P(i));
  S.__throwOn = { plans: true };
  r = await timer(now);
  S.__throwOn = null;
  ok(back(r) == null && S.plans.every(p => p.issuing === true), '读报错：issuingBack 为空（不是 0），计划一张没动（' + back(r) + '）');
  ok(ERRS.some(x => /出单中兜底没跑成/.test(x)), '错误进日志');
  console.log('\n④ 页数上限');
  seed(); for (let i = 0; i < 10001; i++) S.plans.push(P(i, { issuingAt: now - 60000 }));
  r = await timer(now);
  ok(back(r) == null && ERRS.some(x => /出单中兜底没跑成.*超过 50 页/.test(x)), '10001 张（超过 50 页）：照实抛、进日志（' + back(r) + '）');
  seed(); for (let i = 0; i < 10000; i++) S.plans.push(P(i, { issuingAt: now - 60000 }));
  S.plans[S.plans.length - 1].issuingAt = old;   // 第 50 页最后一张是卡住的
  r = await timer(now);
  ok(back(r) === 1 && !ERRS.some(x => /超过 50 页/.test(x)), '恰好 10000 张（50 页满）：不报，最后一页那张照放回（' + back(r) + '）');
  console.error = e0;
  console.log(bad ? ('\n❌ d457 失败 ' + bad + ' 项') : '\n✅ d457 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error = e0; console.error(e); process.exit(2); });
