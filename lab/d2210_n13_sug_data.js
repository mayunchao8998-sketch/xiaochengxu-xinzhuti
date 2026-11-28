// d2210 N13-v4 审批空状态 AI 建议卡的数据（cloudfunctions/api/approvesug.js）：本周已批 / 驳回 / 计划吨数 / 每天几单、
//   已批类型占比、批了最久还没出库的计划（待出库吨数、已等天数、车辆数）。全部来自传入的记录，纯规则；每条配反证（改源码，断言必须变红）
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'cloudfunctions', 'api');
const src0 = fs.readFileSync(path.join(dir, 'approvesug.js'), 'utf8');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const mk = src => { const m = { exports: {} }; new Function('require', 'module', 'exports', src)(f => require(f.startsWith('.') ? path.join(dir, f) : f), m, m.exports); return m.exports; };
const SUG = mk(src0);
// 2026-10-16（周五）北京 15:00
const NOW = Date.parse('2026-10-16T15:00:00+08:00');
const at = (d, h) => new Date(Date.parse(d + 'T' + (h || '10:00') + ':00+08:00'));
const P = (id, st, d, w, x) => Object.assign({ _id: id, status: st, reviewTime: at(d), totalWeight: w, customerName: '甲客户' }, x || {});
const plans = [
  P('p1', 'approved', '2026-10-12', 20.5, { orderIds: ['o1'], trucks: [{}, {}] }),      // 周一，已出库
  P('p2', 'approved', '2026-10-13', 30, { orderIds: ['o2'], trucks: [{}, {}, {}] }),    // 周二，等出库
  P('p3', 'locked', '2026-10-14', 12.998),                                              // 周三 锁货也算批
  P('p4', 'approved', '2026-10-14', 7.5, { orderIds: ['o4'] }),                          // 周三
  P('p5', 'rejected', '2026-10-14', 9),                                                 // 周三 驳回
  P('p6', 'rejected', '2026-10-15', 4),                                                 // 周四 驳回
  P('p7', 'approved', '2026-10-09', 99, { orderIds: ['o7'], customerName: '乙客户', trucks: [{}] }),  // 上周五，等出库（更老）
  P('p8', 'approved', '2026-10-11', 5)                                                  // 周日（上周），没单
];
const reqs = [
  { _id: 'q1', kind: 'order', status: 'approved', reviewTime: at('2026-10-15') },
  { _id: 'q2', kind: 'plan', status: 'approved', reviewTime: at('2026-10-16') },
  { _id: 'q3', kind: 'profile', status: 'approved', reviewTime: at('2026-10-16') },
  { _id: 'q4', kind: 'order', status: 'rejected', reviewTime: at('2026-10-13') },
  { _id: 'q5', kind: 'order', status: 'approved', reviewTime: at('2026-10-08') }        // 上周，不算
];
const ords = { o1: { wbConfirmed: true }, o2: {}, o4: { wxStatus: 'done' }, o7: {} };
const run = (S, ps, rs, os) => S.build(ps || plans, rs || reqs, os || ords, NOW);
const r = run(SUG);
// 本周 = 10-12（周一）～10-16
ok('本周已批 = 计划 4（p1 p2 p3 p4）+ 申请 3（q1 q2 q3）= 7，上周的不算', r.approved === 7);
ok('驳回 = 计划 2 + 申请 1 = 3', r.rejected === 3);
ok('计划吨数 = 本周已批计划 totalWeight 之和（20.5+30+12.998+7.5 = 70.998，三位小数不丢）', r.tons === 70.998);
ok('周一到周五每天已批：1,1,2,1,2（周五今天 2）', JSON.stringify(r.days) === '[1,1,2,1,2]');
ok('today = 4（周五）', r.today === 4);
ok('类型占比：计划单 4 / 出库修改 2 / 资料修改 1', JSON.stringify(r.types) === '{"plan":4,"out":2,"data":1}');
ok('卡 3：批了最久且没出库的是 p7（乙客户，上周五 → 7 天），p1/p4 已出库不算', r.wait && r.wait.customer === '乙客户' && r.wait.days === 7 && r.wait.tons === 99 && r.wait.cars === 1);
const only = S => run(S, plans.filter(p => p.customerName !== '乙客户' && p._id !== 'p8'));
const r2 = only(SUG);
ok('p7 去掉后最久的是 p2：30 吨、已等 3 天、3 辆车', r2.wait && r2.wait.tons === 30 && r2.wait.days === 3 && r2.wait.cars === 3);
ok('没有等出库的计划 → wait 为空，不编', run(SUG, plans.filter(p => p._id === 'p1' || p._id === 'p4')).wait === null);
ok('订单没有车辆信息时车数取订单数，都没有取 0（不编）', run(SUG, [P('x', 'approved', '2026-10-15', 5, { orderIds: ['a', 'b'] })], [], {}).wait.cars === 2 && run(SUG, [P('x', 'approved', '2026-10-15', 5)], [], {}).wait.cars === 0);
ok('空库：全 0、无 wait', (() => { const z = run(SUG, [], [], {}); return z.approved === 0 && z.rejected === 0 && z.tons === 0 && z.wait === null; })());
ok('周一当天：本周窗口从当天算（不把上周日带进来）', (() => { const z = SUG.build([P('m', 'approved', '2026-10-11', 1)], [], {}, Date.parse('2026-10-12T09:00:00+08:00')); return z.approved === 0; })());
ok('北京时间边界：周日 23:30 属上周、周一 00:10 属本周', (() => { const a = SUG.build([{ _id: 'a', status: 'approved', reviewTime: new Date('2026-10-11T23:30:00+08:00'), totalWeight: 1 }, { _id: 'b', status: 'approved', reviewTime: new Date('2026-10-12T00:10:00+08:00'), totalWeight: 2 }], [], {}, NOW); return a.approved === 1 && a.tons === 2; })());
ok('读库窗口：往回取本周一与 60 天前更早的那个', SUG.sinceMs(NOW) === NOW - 60 * 86400000 && SUG.weekStartMs(NOW) === Date.parse('2026-10-12T00:00:00+08:00'));
console.log('--- 反证 ---');
const cp = (name, from, to, test) => { ok('反证：' + name + ' → 检查变红', from && src0.indexOf(from) >= 0 && !test(run(mk(src0.rg(from, to))))); };
cp('已批把锁货算掉', "p.status === 'approved' || p.status === 'locked'", "p.status === 'approved'", z => z.approved === 7);
cp('不看本周窗口', 'n >= w0 && n <= today', 'true', z => z.approved === 7);
cp('吨数乱取整', 'out.tons = r3(out.tons)', 'out.tons = Math.round(out.tons)', z => z.tons === 70.998);
cp('资料修改并进出库修改', "q && q.kind === 'profile' ? 'data' : 'out'", "'out'", z => z.types.data === 1);
ok('反证：已出库的也算等出库 → 检查变红', !(() => { const z = only(mk(src0.rg("o.wbConfirmed === true || o.wxStatus === 'done'", 'false'))); return z.wait.tons === 30 && z.wait.days === 3; })());
cp('取最新的不是最久的', 'n < best.n', 'n > best.n', z => z.wait.customer === '乙客户');
cp('已等天数写死', 'Math.max(0, today - best.n)', '3', z => z.wait.days === 7);
cp('驳回不数', "else if (p.status === 'rejected') out.rejected++;", '', z => z.rejected === 3);
console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
process.exit(bad ? 1 : 0);
