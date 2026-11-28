// d2764 问088 L128：每分钟令牌桶——连点第 9 次起挡下，补充是连续的；挡下的不占日次数；运维不挡
// 反证：D2764_MUT=no_gate 把 index.js 里的取牌放行改成永远放行 → 连点断言变红
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
process.env.AI_RATE_CAP = '8';   // 先于 load.js，演练默认会调大
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D2764_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
// 1 令牌桶本体
const RB = require(path.join(AI, 'ratebucket.js'));
RB._reset();
let t = 1000000, pass = 0;
for (let i = 0; i < 10; i++) if (RB.take('u1', t).ok) pass++;
ok(pass === RB.CAP, '1 瞬间连点 10 次，放行 ' + RB.CAP + ' 次（' + pass + '）');
const r9 = RB.take('u1', t);
ok(r9.ok === false && r9.waitMs > 0 && r9.waitMs <= RB.REFILL_MS, '1 被挡时给等待毫秒（' + r9.waitMs + '）');
ok(RB.take('u1', t + RB.REFILL_MS).ok === true && RB.take('u1', t + RB.REFILL_MS).ok === false, '1 隔一个补充间隔只多放行 1 次（连续补充，不是整点重置）');
ok(RB.take('u2', t).ok === true, '1 别人的桶互不影响');
ok(RB.take('', t).ok === true, '1 没有 openid 不拦（交给原有校验）');
RB._reset();
RB.take('back', t + 100000); for (let i = 0; i < 3; i++) RB.take('back', t);   // 时钟往回拨：不倒扣
ok(RB.take('back', t + 100000).ok === true, '1 时钟往回拨不把令牌扣成负的');
RB._reset();
// 2 接进 index.js
const mutate = MUT === 'no_gate' ? [{ from: 'if (!tk.ok) return fail(', to: 'if (false) return fail(' }] : [];
const ai = load('cloudfunctions/ai/index.js', { replace: mutate });
const llm = require(path.join(AI, 'llm.js'));
let calls = 0;
llm._setModel(async p => { calls++; return { text: '好的。', messages: (p.messages || []).concat([{ role: 'assistant', content: '好的。' }]), usage: { total_tokens: 10 } }; });
const ask = async (who, q) => { as(who); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
(async () => {
  seed(S); RB._reset();
  const out = [];
  for (let i = 0; i < 10; i++) out.push(await ask('o-sA', '今天天气怎么样 ' + i));
  const blocked = out.filter(d => d.rate === true);
  ok(blocked.length >= 1 && out.slice(0, 8).every(d => d.rate !== true), '2 前 8 次不挡、之后被挡（挡下 ' + blocked.length + ' 次）');
  ok(blocked.every(d => /^问得有点快，请 \d+ 秒后再问。$/.test(d.msg || '')), '2 话术只说快了，不提额度');
  const slots = (S.ailogs || []).filter(l => l.openid === 'o-sA').length;
  ok(slots <= 8, '2 挡下的不占位不占日次数（留痕 ' + slots + ' 条）');
  RB._reset();
  const adm = [];
  for (let i = 0; i < 12; i++) adm.push(await ask('o-a', '今天天气怎么样 ' + i));
  ok(adm.every(d => d.rate !== true), '2 运维不挡');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
