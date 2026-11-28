// -*- coding: utf-8 -*-
// d3211 · 问088 L218：每岗 8～10 个高频场景预设应答（规则直答＋评测用例）。
// 反证：撤掉接入、岗位不隔、不看工具名单、精确改模糊、多出非直答场景被直答，对应断言变红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const L = require('./lib_d313x');
if (process.env.MUT !== 'unwired') L.mutate({
  anyrole: ['cloudfunctions/ai/scenes.js', 'const list = (BY_ROLE[role] || []).concat(EXTRA_BY_ROLE[role] || []);', 'const list = [].concat.apply([], Object.keys(BY_ROLE).map(k => BY_ROLE[k]));'],
  noextra: ['cloudfunctions/ai/scenes.js', 'const list = (BY_ROLE[role] || []).concat(EXTRA_BY_ROLE[role] || []);', 'const list = BY_ROLE[role] || [];'],   // 问1162：撤掉补充表后 2e 必须变红
  noallow: ['cloudfunctions/ai/scenes.js', 'if (!Array.isArray(allowed) || allowed.indexOf(sc.tool) < 0) return null;', ''],
  fuzzy: ['cloudfunctions/ai/scenes.js', 'sc.qs.map(norm).indexOf(t) < 0', 'sc.qs.map(norm).every(x => t.indexOf(x) < 0)'],
  nondirect: ['cloudfunctions/ai/scenes.js', '!sc.direct || ', '']
});
const { S, as, load } = require('./load');
const { seed } = require('./aieval/seed');
const SC = require('../cloudfunctions/ai/scenes.js');
const llm = require('../cloudfunctions/ai/llm.js'), FAST = require('../cloudfunctions/ai/fastpath.js');
let CALLS = 0;
llm._setModel(async p => { CALLS++; return { text: '模型答', messages: (p.messages || []).concat([{ role: 'assistant', content: '模型答' }]), usage: { total_tokens: 1 } }; });
const WHO = { boss: 'o-bT', admin: 'o-a', keeper: 'o-k', purchase: 'o-p', sales: 'o-sA', guest: 'o-g' };
const ALL = t => [t];
const roles = Object.keys(SC.BY_ROLE);
L.ok(roles.join() === 'boss,admin,keeper,purchase,sales,guest', '1 六个岗位：' + roles.join());
roles.forEach(r => { const n = SC.BY_ROLE[r].length; L.ok(n >= 8 && n <= 10, '2 ' + r + ' 场景数 ' + n + ' 在 8～10 之间'); });
// 问1162：直答场景拆表——BY_ROLE 每岗 8～10 条（上面第 2 条不变），多出的直答另放 EXTRA_BY_ROLE
{ const EX = SC.EXTRA_BY_ROLE || {};
  L.ok(Object.keys(EX).join() === 'boss,admin,sales', '2b 补充直答表只给 boss／admin／sales：' + Object.keys(EX).join());
  const exAll = []; Object.keys(EX).forEach(r => EX[r].forEach(s => exAll.push([r, s])));
  L.ok(exAll.length === 15 && exAll.every(([, s]) => s.direct), '2c 补充表共 ' + exAll.length + ' 条且全是直答');
  const base = {}; Object.keys(SC.BY_ROLE).forEach(r => SC.BY_ROLE[r].forEach(s => s.qs.forEach(q => { base[r + '|' + SC.norm(q)] = 1; })));
  L.ok(exAll.every(([r, s]) => s.qs.every(q => !base[r + '|' + SC.norm(q)])), '2d 补充表的问法与 BY_ROLE 不重复');
  L.ok(exAll.every(([r, s]) => { const t = SC.match(r, s.qs[0], [s.tool]); return t && t.tool === s.tool; }), '2e match() 能命中补充表场景');
  const baseIds = new Set(); Object.keys(SC.BY_ROLE).forEach(r => SC.BY_ROLE[r].forEach(s => baseIds.add(r + '-' + s.id)));
  L.ok(exAll.every(([r, s]) => !baseIds.has(r + '-' + s.id)), '2f 补充表编号不与 BY_ROLE 撞');
}
const ids = []; roles.forEach(r => SC.BY_ROLE[r].forEach(s => ids.push(r + '-' + s.id)));
L.ok(new Set(ids).size === ids.length, '3 场景编号不重复');
const direct = []; roles.forEach(r => SC.BY_ROLE[r].forEach(s => { if (s.direct) direct.push([r, s]); }));
L.ok(direct.length >= 40, '4 直答场景 ' + direct.length + ' 个（其余只进评测）');
let hitAll = true, wrongTool = '';
direct.forEach(([r, s]) => s.qs.forEach(q => { const m = SC.match(r, q, [s.tool], false); if (!m || m.tool !== s.tool) { hitAll = false; wrongTool = r + ':' + q; } }));
L.ok(hitAll, '5 直答场景的每句问法在本岗位精确命中 ' + wrongTool);
const first = SC.BY_ROLE.boss.find(s => s.id === 'credit');
L.ok(SC.match('boss', '额度还剩多少？', ['getCredit'], false) && SC.match('boss', ' 额度 还剩多少 ', ['getCredit'], false), '6 标点空格规整后仍精确命中');
L.ok(SC.match('boss', '额度还剩多少', ['getCredit'], true) === null, '7 接着上文问：不命中');
L.ok(SC.match('boss', '额度还剩多少，写明来源', ['getCredit'], false) === null && SC.match('boss', '额度', ['getCredit'], false) === null, '8 多一句、少一截：不命中（精确相等）');
L.ok(SC.match('boss', '额度还剩多少', ['getStock'], false) === null && SC.match('boss', '额度还剩多少', undefined, false) === null, '9 本岗位工具名单里没有该工具：不命中');
L.ok(SC.match('guest', '额度还剩多少', ['getCredit'], false) === null && SC.match('keeper', '额度还剩多少', ['getCredit'], false) === null, '10 别的岗位的场景问句：客户、库管不命中领导的场景');
L.ok(SC.match('sales', '帮我提一张提货计划', ['draftPlan'], false) === null && SC.match('guest', '我想提一批货', ['draftPlan'], false) === null, '11 非直答场景（起草、导出、要参数的）不直答');
L.ok(SC.match('boss', '本周经营怎么样', ['getBizSummary'], false) === null, '12 带期间的问法不直答（工具默认期间不一定是问的那段）');
L.ok(SC.match('boss', '', ['getCredit'], false) === null && SC.match('nobody', '额度还剩多少', ['getCredit'], false) === null, '13 空问句、未知岗位：不命中');
const txt = L.src('cloudfunctions/ai/scenes.js');
L.ok(!/闻喜/.test(txt) && !/wxtask/.test(txt), '14 场景表里没有闻喜库的任何东西');
const shots = require('../cloudfunctions/ai/guide_shots.json');
L.ok(shots.length === 90, '15 示范库条数仍 90（场景不进示范库）');
// 评测用例
const cases = require('./aieval/cases_scenes');
const exN = Object.keys(SC.EXTRA_BY_ROLE || {}).reduce((n, r) => n + SC.EXTRA_BY_ROLE[r].length, 0);
L.ok(cases.length === ids.length + exN && cases.every(c => c.expect && c.expect.tools && c.stub), '16 评测用例与场景一一对应：' + cases.length);
L.ok(cases.filter(c => /规则直答/.test(c.source)).every(c => SC.match(({ 'o-bT': 'boss', 'o-a': 'admin', 'o-k': 'keeper', 'o-p': 'purchase', 'o-sA': 'sales', 'o-g': 'guest' })[c.who], c.q, [c.expect.tools[0]], false) === null), '17 直答场景的评测问句避开精确命中（考的是模型路径）');
const runSrc = require('fs').readFileSync(path.join(__dirname, 'aieval/run.js'), 'utf8');
L.ok(/cases_scenes/.test(runSrc), '18 评测入口已加载 cases_scenes');
// 端到端
const UNW = process.env.MUT === 'unwired';   // index.js 走 load 的 replace 撤修（lib 的 mutate 只管 require）
const ai = load('cloudfunctions/ai/index.js', UNW ? { replace: [{ from: "|| require('./scenes.js').match(me.role, q0, allowed, history.length > 0));", to: ');' }] } : undefined);
(async () => {
  const ask = async (who, q) => { seed(S); FAST.clear(); if (who === 'o-sT') S.users.push({ _id: 'sT', _openid: 'o-sT', name: '业务丙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }); as(who); CALLS = 0; const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
  let allNo = true, noText = '';
  for (const [r, s] of direct) { const d = await ask(r === 'sales' && s.id === 'credit' ? 'o-sT' : WHO[r], s.qs[0]);   // 问736：业务经理额度只对自营单位（贸易分公司）放开，电商分公司的 o-sA 另测被拒
    if (CALLS !== 0 || !String(d.text || '').length || /模型答/.test(String(d.text))) { allNo = false; noText = r + ':' + s.id; } }
  L.ok(allNo, '19 端到端：每个直答场景不调模型、用工具自己的话作答 ' + noText);
  { const dz = await ask('o-sA', '预付额度还剩多少'); L.ok(/500\.000/.test(String(dz.text || '')) && /96\.600/.test(String(dz.text || '')) && CALLS === 0, '19b 自营账其他单位（电商分公司）的业务经理问额度（问737 用户令不分单位）：答自营账实数 500.000／已用 96.600，直答不调模型；集采、本部寄存账只答本账，见 d6079'); }
  const d1 = await ask('o-bT', '额度还剩多少');
  L.ok(CALLS === 0 && /预付额度/.test(String(d1.text)) && /\d+\.\d{3} 万元/.test(String(d1.text)), '20 领导问额度：万元三位小数，出自额度工具 ' + String(d1.text).slice(0, 36));
  const d2 = await ask('o-bT', '额度还剩多少，写明来源');
  L.ok(CALLS >= 1, '21 多说一句就走模型（调用 ' + CALLS + ' 次）');
  const d3 = await ask('o-g', '额度还剩多少');
  L.ok(!/预付额度/.test(String(d3.text)), '22 客户问额度：不会拿到额度数 ' + String(d3.text).slice(0, 30));
  const d4 = await ask('o-k', '仓库还有多少货');
  L.ok(CALLS === 0 && /在库/.test(String(d4.text)), '23 库管问仓库还有多少货：直查库存 ' + String(d4.text).slice(0, 30));
  const d5 = await ask('o-g', '有什么货');
  L.ok(CALLS === 0 && !/成本|毛利|进价|采购价/.test(String(d5.text)), '24 客户问有什么货：只给现货，不带成本字样 ' + String(d5.text).slice(0, 30));
  L.done(__filename, { unwired: 1, noextra: 1, anyrole: 1, noallow: 1, fuzzy: 1, nondirect: 1 });
})();
