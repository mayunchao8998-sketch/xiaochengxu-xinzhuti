// d2191 N15 端到端：真云函数问一句→存→histList→histGet→真页面 openHist 回填→续问带同一 sid；删掉后列表没了。反证：撤服务端存储钩子／撤页面 sid，端到端必须变红
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { loadPage } = require('./_n15_fake.js');
const llm = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'llm.js'));
let AGENT = [];
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (/当前用户岗位/.test(sys)) { const step = AGENT.shift() || { say: '（没脚本）' }; const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: step.call, arguments: '{}' } }] } : { role: 'assistant', content: step.say }; return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 30 } }; }
  return { text: '（模型解释）', usage: { total_tokens: 10 } };
});
let bad = 0, n = 0;
const ok = (name, c) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + name); if (!c) bad++; };
async function run(ai, tag, pageReplace) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'b', _openid: 'o-b', name: 'b', role: 'boss', status: 'active', phoneVerified: true }, { _id: 's', _openid: 'o-s', name: 's', role: 'sales', status: 'active', phoneVerified: true }];
  S.orders = []; S.plans = []; S.prices = []; S.millstock = [{ _id: 'LATEST', asOf: '2026-10-30', rows: [{ cat: '螺纹', name: 'Φ25×9000', stock: 86.4 }] }]; S.aidaily = []; S.ailogs = []; S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }]; S.ai_sessions = [];
  const call = (who, action, extra) => { as(who); return ai.main(Object.assign({ action }, extra || {})); };
  AGENT = [{ call: 'getMillStock' }, { call: 'getMillStock' }, { say: '厂库三级螺纹 25 有 86.400 吨。' }]; // 问197-4：数必须先调工具取到
  const r1 = await call('o-b', 'assistant', { question: '三级螺纹 25 还剩几吨', sid: 'sidE2E00001' });
  ok(tag + '问答成功', r1.ok);
  const l = await call('o-b', 'histList');
  ok(tag + '列表里有这条，标题取自首问', l.ok && l.data.list.length === 1 && l.data.list[0].title.indexOf('三级螺纹 25') === 0);
  // 页面用真云函数结果回填
  const { pg, calls } = loadPage('miniprogram/pages/aiask/index.js', { ask: (a, d) => call('o-b', a, d) });
  pg._idk = 'k1'; pg.openHist('sidE2E00001'); await new Promise(r => setTimeout(r, 60));
  const m = pg.data.msgs || [];
  ok(tag + '页面回填出一问一答，答案含真数 86.400（先调库存工具取到，问197-4）', m.length === 2 && m[0].text === '三级螺纹 25 还剩几吨' && /86\.400/.test(m[1].text || ''));
  ok(tag + '回填后沿用同一 sid', pg._sid === 'sidE2E00001');
  pg.setData({ thinking: false }); pg.run({ question: '再问一句' }, '再问一句');
  const q = calls.ask.filter(c => c[0] === 'assistant').pop();
  ok(tag + '续问带同一 sid', q && q[1].sid === 'sidE2E00001');
  await new Promise(r => setTimeout(r, 80));
  ok(tag + '续问后服务端同一会话追加成 2 回合', (() => { const ss = S.ai_sessions.filter(x => x.kind !== 'curobj'); return ss.length === 1 && ss[0].turns.length === 2; })());
  const other = await call('o-s', 'histGet', { sid: 'sidE2E00001' });
  ok(tag + '别的账号走同一路径取不到', !other.ok);
  const d = await call('o-b', 'histDel', { sid: 'sidE2E00001' });
  const l2 = await call('o-b', 'histList');
  ok(tag + '删除后列表没了', d.ok && l2.ok && l2.data.list.length === 0);
}
(async () => {
  const log = console.log;
  await run(load('cloudfunctions/ai/index.js'), '');
  console.log('--- 反证 ---');
  const muts = [['撤服务端存储（保存条件永假）', 'cloudfunctions/ai/index.js', "&& !incogOn(me, e) && e.sid", "&& false && e.sid"]];
  for (const [nm, f, from, to] of muts) {
    const before = bad; let ai2, thrown = false;
    try { ai2 = load(f, { replace: [{ from, to }] }); } catch (e) { thrown = true; }
    console.log = () => {};
    try { if (!thrown) await run(ai2, 'M:'); } catch (e) { bad++; }
    console.log = log;
    const red = bad > before; bad = before; n++;
    console.log((red || thrown ? '  ✅ ' : '  ❌ ') + '反证：' + nm + ' → 端到端变红'); if (!(red || thrown)) bad++;
  }
  // 页面侧反证：续问不带 sid
  const fs = require('fs'); const src = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/index.js'), 'utf8');
  n++; const has = /req = Object\.assign\(\{\}, req, \{ sid: this\._sid \}\)/.test(src);
  console.log((has ? '  ✅ ' : '  ❌ ') + '页面带 sid 的赋值存在（撤掉则上面「续问带同一 sid」变红，见 d2187）'); if (!has) bad++;
  console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
  process.exit(bad ? 1 : 0);
})();
