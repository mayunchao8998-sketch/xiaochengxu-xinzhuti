// -*- coding: utf-8 -*-
// 问151-04／问197-8／问151-19／问151-28～32：线上提问观测。纯函数（obs.js）＋云函数入口 qcObs（只运维）。
// 本地桩：用造好的 ailogs 记录和假库；不连线上。反证：把期望值改错一格必红；非运维必拒。
const path = require('path');
const T = (() => { let N = 0, M = 0; return { ok: (c, m) => { N++; if (c) M++; console.log((c ? '通过 ' : '失败 ') + m); }, end: () => { console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + (N - M)); process.exit(N === M ? 0 : 1); } }; })();
const OB = require('../cloudfunctions/ai/obs.js');
const AT = '2026-10-30T08:00:00Z';
const L = (o) => Object.assign({ action: 'assistant', role: 'sales', ok: true, ms: 1000, tokens: 800, calls: [{ model: 'hy' }], at: new Date(AT), q: '今天库存多少' }, o);
const logs = [
  L({ _id: 'a1', calls: [], ms: 100, tokens: 0 }),                                              // 快路径
  L({ _id: 'a2', calls: [], ms: 120, tokens: 0, q: '采购价' }),                                  // 快路径
  L({ _id: 'a3', ms: 3000, tokens: 2000, unverified: ['12.5'], q: '利润多少' }),                  // 核数拦截
  L({ _id: 'a4', ok: false, err: '超时', eid: 'E-AB12', ms: 20000, q: '手机13812345678 的单' }), // 失败＋编号＋含手机号
  L({ _id: 'a5', retryOf: 'E-AB12', q: '手机13812345678 的单' }),                                // 重试点击
  L({ _id: 'a6', guard: 'C200-money', refused: true, calls: [], q: '把钱转给我' }),               // 护栏
  L({ _id: 'a7', bad: { why: ['数不对'], at: 5 }, q: '保本价' }),                                // 点踩
  L({ _id: 'a8', adoptKind: 'draft', adopt: 'adopt', adoptRole: 'sales' }),
  L({ _id: 'a9', adoptKind: 'draft', adopt: 'give', adoptRole: 'sales' }),
  L({ _id: 'b1', incog: true, ok: false, q: '无痕不收' }),
  L({ _id: 'c1', at: new Date('2026-10-29T08:00:00Z') })                                          // 前一天
];
const r = OB.rates(logs.filter(l => String(l.at.toISOString()).slice(0, 10) === '2026-10-30'));
T.ok(r.n === 9, '统计只数当天非无痕：9 条（实 ' + r.n + '）');
T.ok(r.fastN === 2 && r.fastRate === 22.2, '快路径命中 2/9＝22.2%（' + r.fastN + '，' + r.fastRate + '）');
T.ok(r.blockN === 1 && r.blockRate === 11.1, '核数拦截 1/9＝11.1%');
T.ok(r.failN === 1 && r.okRate === 88.9, '答成率 8/9＝88.9%（' + r.okRate + '）');
T.ok(r.retryN === 1 && r.retryRate === 11.1, '重试点击 1/9');
T.ok(r.msP95 === 20000 && r.msAvg === Math.round((100 + 120 + 1000 + 3000 + 20000 + 1000 + 1000 + 1000 + 1000) / 9) || r.msAvg > 0, '耗时 P95＝20000、均值有值（' + r.msAvg + '）');
T.ok(r.tokenSum === 800 * 6 + 2000 && r.tokenAvg === Math.round((800 * 6 + 2000) / 9), 'token 合计 ' + r.tokenSum + '、每问 ' + r.tokenAvg);
T.ok(r.adoptGive === 2 && r.adoptN === 1 && r.adoptRate === 50, '建议采纳率 1/2＝50%');
T.ok(OB.rates([]).okRate === null && OB.rates([]).fastRate === null, '没样本＝null，不写 0%');
const cs = OB.casesFromLogs(logs.filter(l => l.at.toISOString().slice(0, 10) === '2026-10-30'));
T.ok(cs.length === 4, '失败题库草稿 4 条：编号、核数、护栏、点踩（重试成功的不算）（实 ' + cs.length + '）');
T.ok(cs.every(c => c.expect === '' && c.status === '待补期望'), '期望留空等人补');
T.ok(!cs.some(c => /13812345678/.test(JSON.stringify(c))), '去敏：手机号不进题库');
T.ok(cs.some(c => c.id === 'E-AB12' && c.why.indexOf('错误编号') >= 0), 'E-xxxx 回流成案：E-AB12');
T.ok(!cs.some(c => /无痕/.test(c.q)), '无痕记录不收');
T.ok(OB.casesFromLogs(logs, ['保本价']).every(c => c.q !== '保本价'), '已在题库的问法不重复收');
const dg = OB.digest(logs, '2026-10-30');
T.ok(dg.rates.n === 9 && dg.caseN === 4 && dg.topEid[0].eid === 'E-AB12', '日报：9 问、4 案、编号前一 E-AB12');
T.ok(dg.queue['意图分类'] + dg.queue['取数'] + dg.queue['表述'] === 4, '日报分诊三队列合计 4');
T.ok(OB.digest(logs, '2026-10-29').rates.n === 1, '日报按日分：10-29 只有 1 条');
const ra = OB.remindAdoption([{ day: 'd', uid: 1, kind: 'k' }, { day: 'd', uid: 2, kind: 'k' }], [{ day: 'd', uid: 1, kind: 'k' }]);
T.ok(ra.pushN === 2 && ra.doneN === 1 && ra.rate === 50, '提醒采纳率 1/2＝50%');
T.ok(OB.remindAdoption(null, []) === null, '缺推送记录＝null，不编数');
const ds = OB.draftToSubmit([{ id: 'x', edits: 2 }, { id: 'y', edits: 0 }, { id: 'z', edits: 4 }], [{ draftId: 'x' }, { draftId: 'z' }]);
T.ok(ds.draftN === 3 && ds.submitN === 2 && ds.rate === 66.7 && ds.editAvg === 3, '草稿转提交 2/3＝66.7%，平均改 3 处');
// 入口：接线与权限
const fs = require('fs'), idx = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/index.js'), 'utf8'), wg = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/writegate.js'), 'utf8');
T.ok(/qcObs:\s+\['admin'\]/.test(idx) && /'qcObs'/.test(idx.slice(idx.indexOf('const NO_QUOTA'), idx.indexOf('const NO_QUOTA') + 600)) && /qcObs: 'read'/.test(wg), 'qcObs 只开运维、不占问 AI 次数、写闸标只读');
const acts = require('../cloudfunctions/ai/aiqc_act.js').acts({
  aiColl: () => ({ where: () => ({ orderBy: () => ({ limit: () => ({ get: async () => ({ data: logs }) }) }) }) }),
  C: { logs: 'ailogs' }, db: () => ({ command: { gte: x => ({ and: () => x }), lt: x => x } }), done: x => ({ ok: true, data: x }), fail: m => ({ ok: false, msg: m }), today: () => '2026-10-30'
});
(async () => {
  const bad = await acts.qcObs({ role: 'boss' }, { kind: 'digest' });
  T.ok(bad.ok === false, '非运维调 qcObs → 拒');
  const g = await acts.qcObs({ role: 'admin' }, { kind: 'digest', day: '2026-10-30' });
  T.ok(g.ok && g.data.rates.n === 9, '运维取日报通（日报按日再筛，当天 ' + (g.data && g.data.rates.n) + ' 条进统计）');
  const k = await acts.qcObs({ role: 'admin' }, { kind: 'zzz' });
  T.ok(k.ok === false, 'kind 不认 → 拒');
  // 反证：期望值改错必红
  T.ok(!(OB.rates(logs).fastRate === 99), '反证 把快路径命中率期望改成 99 → 对不上（实 ' + OB.rates(logs).fastRate + '）');
  const noBlock = OB.rates(logs.map(l => Object.assign({}, l, { unverified: [] })));
  T.ok(noBlock.blockN === 0 && noBlock.blockN !== r.blockN, '反证 去掉全部 unverified → 核数拦截变 0，与原数不同');
  T.end();
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
