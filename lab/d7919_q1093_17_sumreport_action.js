// -*- coding: utf-8 -*-
// d7919 · 问1093-17（工具侧）· 经营报告页「按所选期间出 AI 总结」的云函数动作 sumReport
//   断言：①boss／admin／sales 取得到（带起止、正文、节、下一步），不占模型额度；
//         ②guest／keeper／purchase 拒；起止缺、写歪、倒置一律拒；
//         ③集采业务经理取到的总结没有本部独有串（本账隔离由子工具裁）。
//   反证：gate 把客户放进岗位 → ②红；quota 撤掉免额度 → ①红；
//         leak 去掉本账（子工具不分账）→ ③红由 d7918 管，这里只管岗位与额度。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7919_q1093_17_sumreport_action.js
const L = require('./lib_d313x');
L.mutate({
  gate: ['cloudfunctions/ai/index.js', "sumReport:    ['boss', 'admin', 'sales'],", "sumReport:    ['boss', 'admin', 'sales', 'guest', 'keeper', 'purchase'],"],
  quota: ['cloudfunctions/ai/index.js', "const NO_QUOTA = ['sumReport', ", "const NO_QUOTA = ["],
  dates: ['cloudfunctions/ai/index.js', "|| e.from > e.to) return fail('请选好起止日期');", "|| false) return fail('请选好起止日期');"]
});
const { load, S, as } = require('./load');
(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'u-s', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '集采分公司' },
    { _id: 'u-k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '集采分公司' },
    { _id: 'u-p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '集采分公司' },
    { _id: 'u-g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '甲公司' }
  ];
  ['ailogs', 'aichecks', 'aipredicts', 'aidocs', 'oplogs', 'requests', 'counters', 'prices', 'plans', 'orders'].forEach(c => { S[c] = []; });
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false }];
  const ai = load('cloudfunctions/ai/index.js');
  const ev = { action: 'sumReport', from: '2026-10-01', to: '2026-10-30' };
  for (const o of ['o-b', 'o-a', 'o-s']) {
    as(o); const x = await ai.main(ev);
    L.ok(x.ok === true && x.data && x.data.from === '2026-10-01' && x.data.to === '2026-10-30' && typeof x.data.text === 'string' && Array.isArray(x.data.节) && Array.isArray(x.data.下一步), '1 ' + o + ' 取得到总结（带起止、正文、节、下一步）；实得 ' + JSON.stringify(x).slice(0, 80));
  }
  const ixs = L.src('cloudfunctions/ai/index.js');
  L.ok(((ixs.match(/const NO_QUOTA = \[([^\]]*)\]/) || [])[1] || '').indexOf("'sumReport'") >= 0, '1c 取总结不占模型额度');
  for (const o of ['o-g', 'o-k', 'o-p']) { as(o); const x = await ai.main(ev); L.ok(!x.ok, '2 ' + o + ' 被拒'); }
  as('o-b');
  for (const [m, bad] of [['缺起止', { action: 'sumReport' }], ['日期写歪', { action: 'sumReport', from: '2026/10/01', to: '2026-10-30' }], ['起止倒置', { action: 'sumReport', from: '2026-10-30', to: '2026-10-01' }], ['非字符串', { action: 'sumReport', from: 20261001, to: 20261030 }]]) {
    const x = await ai.main(bad); L.ok(!x.ok, '2b ' + m + ' 被拒');
  }
  L.ok(/sumReport:\s+\['boss', 'admin', 'sales'\],/.test(ixs), '2c 岗位表只给公司领导、运维、业务经理');
  L.done(__filename, { gate: 1, quota: 1, dates: 1 });
})().catch(e => { console.error(e); process.exit(2); });
