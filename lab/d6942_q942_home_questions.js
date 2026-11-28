// -*- coding: utf-8 -*-
// 问942：问AI 首屏每个岗位的推荐问题，逐个当首问发出：必须不经模型选工具（固定流程）、取到数或明说单据里没有、不出「AI 不能用」。
//   输出「逐个问题点验表」（桩模型，秒数是桩的，真调秒数由审核跑真模型补）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const { seed: seed0, seedExtra } = require('./aieval/seed');
const seed = S => { seed0(S); seedExtra(S, 'consign2'); };   // 问1085-02：电商／天津已撤销，另带集采领导 o-bJ、贸易领导 o-bM
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const llm = require(path.join(AI, 'llm.js'));
let N = 0, K = 0; const ok = (c, m) => { N++; if (!c) K++; console.log((c ? '通过 ' : '失败 ') + m); };
let SEEN = [];
llm._setModel(async p => {
  const msgs = p.messages || [], toolMsgs = msgs.filter(m => m.role === 'tool'), nt = (p.tools || []).length;
  const hasData = msgs.some(m => String(m.content || '').indexOf('【以下是查询结果数据') >= 0) || toolMsgs.length > 0;
  SEEN.push({ nt, hasData });
  const msg = { role: 'assistant', content: hasData ? '已按数据回答。' : '没有取数的回答。' };
  return { text: msg.content, messages: msgs.concat([msg]), usage: { total_tokens: 1 } };
});
const ai = load('cloudfunctions/ai/index.js');
const WHO = [['boss', 'o-bT'], ['boss', 'o-bJ'], ['boss', 'o-bM'], ['admin', 'o-a'], ['sales', 'o-sA'], ['keeper', 'o-k'], ['purchase', 'o-p'], ['guest', 'o-g']];
(async () => {
  let n = 0, good = 0; const rows = [], bad = [];
  for (const [role, who] of WHO) {
    as(who); seed(S);
    const ql = (await ai.main({ action: 'quickList' })) || {}, sg = ((ql.data || {}).suggest || []), spid = (ql.data || {}).suggestPid;
    ok(sg.length >= 2 && sg.every(x => x.ask && x.label && x.ask.length <= 20), who + '（' + role + '）首屏问题 ' + sg.length + ' 条，全是一句话提问');
    ok(!sg.some(x => /待出库|资料缺项|待对账|我的计划|待开票/.test(x.label) && !/[几多吗？?]|哪/.test(x.label)), who + ' 推荐里没有功能入口名');
    for (const x of sg) {
      SEEN = []; as(who); seed(S);
      const t0 = Date.now();
      const r = await ai.main(Object.assign({ action: 'assistant', question: x.ask }, x.oid && spid ? { pick: { pid: spid, oid: x.oid } } : {})) || {};   // 前端点一下＝带签名的问题；直答问法无 oid 原样发
      const sec = ((Date.now() - t0) / 1000).toFixed(1), txt = String((r.data && r.data.text) || '');
      const nt = SEEN.reduce((s, y) => s + y.nt, 0), data = SEEN.some(y => y.hasData) || (SEEN.length === 0 && txt && !/没有取数/.test(txt));
      const good1 = r.ok === true && txt.length > 0 && !/AI 不能用|连不上|暂不可用/.test(txt) && nt === 0 && data;
      n++; if (good1) good++; else bad.push(who + '「' + x.ask + '」ok=' + r.ok + ' 工具数=' + nt + ' 取到数=' + data + ' ' + txt.slice(0, 18));
      rows.push([role + '/' + who, x.ask, sec, good1 ? '是' : '否', data ? '有' : '无']);
    }
  }
  console.log('\n| 岗位/账号 | 问题 | 秒(桩) | 固定流程直答 | 有数 |\n|---|---|---|---|---|\n' + rows.map(r => '| ' + r.join(' | ') + ' |').join('\n'));
  ok(bad.length === 0, '每个首屏问题都不经模型选工具就取到数：' + good + '/' + n + (bad.length ? '；失败：' + bad.join('；') : ''));
  console.log(K ? '共 ' + N + ' 项，失败 ' + K : '全部通过：' + N + ' 项'); process.exit(K ? 1 : 0);
})();
