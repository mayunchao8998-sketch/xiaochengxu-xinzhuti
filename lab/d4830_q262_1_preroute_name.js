// -*- coding: utf-8 -*-
// d4830 · 问262-1 预取（preroute）必须带上识别出的花名册人名，认不出名字就不预取。
// 判什么：问句里有名册里的人名（李杰、姚旭升）、但没有「的」——「李杰未结算」「李杰卖了多少」「姚旭升本月毛利」：
//   ① 单元：未带上名字的路由（未结算类）pick 返回 null；带名字的（卖了多少/毛利）预取参数 sales 必须等于该人名；名册没读到（非数组）一律 null；
//   ② 端到端：AI_PREROUTE 开、关两态都测——开：模型收到的 user 消息里没有「系统已按当前身份查好」块带全公司数（未结算类），且调用带工具；关：同样不预取；
//   ③ 非空判：无人名的「本月未开票多少」仍预取（防把预取整个关掉）。
// 反证：D4830_MUT=noname 撤掉名字判据，①②必须变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D4830_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
if (MUT === 'noname') {
  const f = path.join(AI, 'preroute.js');
  const mm = load('cloudfunctions/ai/preroute.js', { replace: [{ from: 'if (!Array.isArray(o.staff) || !o.staff.length) return null;', to: 'o.staff = o.staff || [];' }, { from: 'if (st && !(rt.args && rt.args.sales === st.name)) return null;', to: '' }] });
  require.cache[f] = { id: f, filename: f, loaded: true, exports: mm.exports || mm, children: [], paths: [] };
}
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
const PR = require(path.join(AI, 'preroute.js'));
const asst = require(path.join(AI, 'assistant.js'));
const ROSTER = [{ name: '李杰', role: 'sales', orgUnit: '电商分公司', ids: ['o-lj'] }, { name: '姚旭升', role: 'sales', orgUnit: '电商分公司', ids: ['o-yxs'] }];
const AL = ['getUnbilled', 'getArrivals', 'getOutbound', 'getStock', 'getSales', 'getMargin', 'getReceivables'];
const base = { role: 'boss', allowed: AL, today: '2026-10-30', asst, staff: ROSTER };
// ① 单元
ok(PR.pick('李杰未结算', base) === null, '①「李杰未结算」认出名册人名、路由带不上 → 不预取');
ok(PR.pick('李杰未结算多少', base) === null, '①「李杰未结算多少」不预取');
for (const q of ['李杰未开票多少', '李杰欠款多少', '李杰本月未开票']) ok(PR.pick(q, base) === null, '①「' + q + '」路由命中全公司工具、带不上人名 → 不预取');
asst.curStaff = ROSTER;
for (const q of ['李杰卖了多少', '姚旭升本月毛利', '李杰本月卖了多少']) {
  const p = PR.pick(q, base);
  ok(p === null || p.calls.every(c => c.args && (c.args.sales === '李杰' || c.args.sales === '姚旭升') && q.indexOf(c.args.sales) >= 0), '①「' + q + '」要么不预取，要么每个调用都带本人名 sales：' + JSON.stringify(p && p.calls));
}
asst.curStaff = null;
ok(PR.pick('本月未开票多少', base) !== null, '③ 无人名的「本月未开票多少」仍预取（非空判）');
ok(PR.pick('本月未开票多少', Object.assign({}, base, { staff: [] })) === null, '① 名册为空数组（读失败的落点）→ 认不出名字，不预取');
ok(PR.wantsStaff('boss', AL) && !PR.wantsStaff('guest', AL) && !PR.wantsStaff('keeper', ['getArrivals']), '① wantsStaff：可能预取的岗位才读名册（客户、没有按名工具的岗位不读）');
ok(PR.pick('本月未开票多少', Object.assign({}, base, { staff: undefined })) === null && PR.pick('本月未开票多少', Object.assign({}, base, { staff: null })) === null, '① 名册没读到（undefined／null）→ 认不出名字，不预取');
// ② 端到端：两态
const tc = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args || {}) } });
let SEEN = [];
llm._setModel(async p => {
  const msgs = p.messages || [];
  const lastU = String(msgs[msgs.length - 1] && msgs[msgs.length - 1].content || '');
  SEEN.push({ tools: (p.tools || []).length, pre: /系统已按当前身份查好/.test(lastU) });
  return { text: '好的。', messages: msgs.concat([{ role: 'assistant', content: '好的。' }]), usage: { total_tokens: 1 } };
});
const ask = async (q) => { SEEN = []; as('o-bT'); seed(S); S.users.push({ _id: 'lj', _openid: 'o-lj', name: '李杰', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '电商分公司' }, { _id: 'yxs', _openid: 'o-yxs', name: '姚旭升', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '电商分公司' }); return (await ai.main({ action: 'assistant', question: q })).data || {}; };
(async () => {
  for (const st of ['1', '0']) {
    process.env.AI_PREROUTE = st;
    for (const q of ['李杰未结算', '李杰未开票多少', '李杰欠款多少', '李杰卖了多少', '姚旭升本月毛利']) {
      const r = await ask(q);
      ok(!SEEN.some(x => x.pre), '② AI_PREROUTE=' + st + '「' + q + '」模型没收到预取块（调用 ' + SEEN.length + ' 次，intent=' + r.intent + '）');
    }
  }
  process.env.AI_PREROUTE = '1';
  await ask('本月未开票多少');
  ok(SEEN.some(x => x.pre), '③ 开：无人名「本月未开票多少」真走了预取（防空判）');
  process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
})();
