// d6561 · 问885：混元任何一步超时、报错、空回、乱回，工具能答的问句都不准再出「AI 这会儿连不上」；工具真取不到才说缺什么并给候选。
// 模型一律桩（不真调）。REVERT=1：index.js 载入 3f2196864 旧版（无词表兜底），必须有红。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mk } = require('./d1800_base');
const { ok, done } = mk();
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const llm = require(path.join(AI, 'llm.js'));
let ai;
if (process.env.REVERT) {
  const tmp = path.join(AI, '__base_index.js');
  fs.writeFileSync(tmp, require('child_process').execFileSync('git', ['show', '3f2196864:cloudfunctions/ai/index.js'], { cwd: path.join(__dirname, '..'), maxBuffer: 1 << 26 }));
  try { ai = load('cloudfunctions/ai/__base_index.js'); } finally { fs.unlinkSync(tmp); }
} else ai = load('cloudfunctions/ai/index.js');
function seed(role) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const U = (id, r) => ({ _id: id, _openid: 'o-' + id, name: id, role: r, status: 'active', phoneVerified: true });
  S.users = [U('u', role)];
  S.orders = []; S.prices = []; S.config = []; S.ailogs = []; S.aidaily = []; S.aipredicts = []; S.aichecks = []; S.counters = []; S.requests = []; S.plans = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false }];
}
// 四种坏法：超时（步超时）、网关报错、空回、乱回（无工具调用的乱码）
const MODES = {
  超时: () => { const e = new Error('模型调用超时（分步限时）'); e.code = 'LLM_BUDGET'; e.stepTimeout = true; throw e; },
  报错: () => { const e = new Error('网关错误'); e.status = 502; throw e; },
  空回: () => { throw new Error('模型返回为空'); },
  乱回: async p => ({ text: '＠＃￥％…… 嗯嗯', messages: p.messages.concat([{ role: 'assistant', content: '＠＃￥％…… 嗯嗯' }]), usage: { total_tokens: 4 } })
};
// 工具能答的问句（不依赖某句特判：覆盖价格、库存、计划、到货、出库五类；用词刻意避开问法路由的固定说法）
const QS = ['现在价格啥行情', '库里还有多少货', '我手上有几个计划', '最近进了啥货', '这几天发走了多少'];
const down = r => /连不上/.test(String((r && (r.msg || (r.data && r.data.text) || r.text)) || ''));
(async () => {
  let bad = 0, total = 0; const rows = [];
  for (const [mn, fn] of Object.entries(MODES)) {
    for (const q of QS) {
      seed('boss'); as('o-u'); llm._setModel(fn);
      const t0 = Date.now(); const r = await ai.main({ action: 'assistant', question: q });
      const l = (S.ailogs || []).filter(x => x.action === 'assistant')[0] || {};
      total++;
      const isDown = down(r) || r.ok === false;
      const tx = String((r && (r.data && r.data.text || r.text || r.msg)) || '');
      const junk = /嗯嗯/.test(tx);   // 乱回的原话不许原样递给用户
      if (isDown || junk) bad++;
      rows.push(mn + ' / ' + q + (junk ? ' 〔' + tx.slice(0,50) + '〕' : '') + ' → ' + (isDown ? '连不上' : '有答') + ' res1=' + JSON.stringify(l.res1 || null) + ' ' + (Date.now() - t0) + 'ms');
    }
  }
  rows.forEach(x => console.log('  ' + x));
  ok(bad === 0, '1 四种坏法×五类问句共 ' + total + ' 例，工具能答的全部有答、无「连不上」（连不上 ' + bad + ' 例）');
  // 2 降级留痕：每问一行结果（res1：r/step/ms）
  seed('boss'); as('o-u'); llm._setModel(MODES.超时);
  await ai.main({ action: 'assistant', question: '库里还有多少货' });
  const l2 = (S.ailogs || []).filter(x => x.action === 'assistant')[0] || {};
  ok(l2.res1 && l2.res1.r === '降级' && typeof l2.res1.ms === 'number' && l2.res1.step, '2 超时降级的留痕带 res1（实得 ' + JSON.stringify(l2.res1) + '）');
  // 3 取不到才说缺什么并给候选：闲聊式问句、本岗位没有可取的工具
  seed('boss'); as('o-u'); llm._setModel(MODES.报错);
  const r3 = await ai.main({ action: 'assistant', question: '那个东西怎么弄' });
  const t3 = String((r3 && (r3.data && r3.data.text || r3.text || r3.msg)) || '');
  ok(r3.ok && !/连不上/.test(t3) && /可以直接问|想查哪一项/.test(t3), '3 取不到数：说缺什么并给候选，不报连不上（实得 ' + t3.slice(0, 60) + '）');
  // 4 内部提示句不外露（问877）
  const RS = require(path.join(AI, 'rescue.js'));
  ok(RS.INTERNAL.test('还缺「吨数、报价」，先问用户补全再查；不要替用户填默认值或猜') && !RS.INTERNAL.test('库存合计 98.000 吨'), '4 内部提示句识别：命中泄漏句、不误伤正常数字句');
  // 5 工具侧统一输出不再带写给模型的内部指令（问877）
  const TGm = require(path.join(AI, 'toolguard.js'));
  const t5 = TGm.askText(['tons', 'quote']) + TGm.badNumText(['quote']);
  ok(/还差「吨数」、「报价」，补上后我就能接着算。/.test(t5) && !RS.INTERNAL.test(t5) && !/不要替用户|先问用户/.test(t5), '5 缺参追问和数字防呆的话是用户能直接读的（实得 ' + t5 + '）');
  done('d6561');
})().catch(e => { console.log('  ❌ 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
