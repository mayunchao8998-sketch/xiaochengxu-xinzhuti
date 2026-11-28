// d459 · 2026-09-28 V4 存疑 6（第十二轮；Codex 云测试）：定时分支各段的「现在」只取一个来源 tNow——nowMs 优先、其次 now、都没有取 Date.now()
// ① 只传 nowMs：超时提醒也按它判工作时间（原来前三段只认 now，拿的是真实时钟）
// ② 只传 now：reqResults 清理也按它判 30 天（原来后四段只认 nowMs）
// ③ 两个都传、不一样：以 nowMs 为准；④ 都不传：取真实时钟
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const bj = s => Date.parse(s + '+08:00');
const SUN = bj('2026-09-27T10:00:00'), TUE = bj('2026-09-29T10:00:00');
const D = 86400000;
function seed(rows) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = []; S.orders = []; S.plans = []; S.requests = []; S.oplogs = []; S.counters = [];
  S.reqResults = (rows || []).map((ms, i) => ({ _id: 'rq' + i, code: 'fail', atMs: ms, at: new Date(ms) }));
}
const tick = async ev => { as(''); const r = await api.main(Object.assign({ Type: 'Timer' }, ev)); return (r && r.data) || {}; };
const skipped = d => !!(d.overdue && d.overdue.skipped);
const tomb = id => !!(S.reqResults.find(x => x._id === id) || {}).tomb;

(async function () {
  console.log('\n【d459】定时分支统一 tNow');
  const real = Date.now();

  console.log('\n① 只传 nowMs');
  seed(); let a = await tick({ nowMs: SUN });
  seed(); let b = await tick({ nowMs: TUE });
  ok(skipped(a) && !skipped(b), '周日 10 点跳过、周二 10 点照扫（' + JSON.stringify([a.overdue && a.overdue.skipped || '扫', b.overdue && b.overdue.skipped || '扫']) + '）');

  console.log('\n② 只传 now');
  const far = real + 40 * D;
  seed([real - D]); a = await tick({ now: far });
  ok(a.reqSwept === 1 && tomb('rq0'), '40 天后：一天前的结果记录转墓碑（' + a.reqSwept + '）');
  seed([real - D]); a = await tick({ now: new Date(far) });
  ok(a.reqSwept === 1 && tomb('rq0'), 'now 是 Date 也认（' + a.reqSwept + '）');

  console.log('\n③ 两个都传、不一样');
  seed([real - D]); a = await tick({ nowMs: SUN, now: far });
  ok(skipped(a) && a.reqSwept === 0 && !tomb('rq0'), '以 nowMs 为准：超时按周日跳过、清理按周日不清（' + a.reqSwept + '）');

  console.log('\n④ 都不传');
  seed([real - D, real - 31 * D]); a = await tick({});
  ok(a.reqSwept === 1 && !tomb('rq0') && tomb('rq1'), '真实时钟：31 天前的清、1 天前的留（' + a.reqSwept + '）');
  seed([real - 31 * D]); a = await tick({ nowMs: 'x', now: 0 });
  ok(a.reqSwept === 1 && tomb('rq0'), '传了不认的值也落回真实时钟（' + a.reqSwept + '）');

  console.log('\n' + (bad ? '❌ d459 失败 ' + bad + ' 项' : '✅ d459 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
