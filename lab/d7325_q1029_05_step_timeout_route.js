// -*- coding: utf-8 -*-
// d7325 · 问1029-05（问878「12×12的出货情况」选工具那一步撞分步限时，回「AI 这会儿连不上」）：问197「先治慢」——
//   模型那一步超时时，程序按选工具词表接着查、用工具的话答，不报连不上。根因＝词表里没有「出货情况／出货量／发货情况」，
//   routeFor 返回空 → 兜底也无路可走。修法＝补词表（通用说法）＋问句带规格（含「12×12」简写）时带给工具；不为这一题写特判、不动守则、不动判分。
//   反证 D7325_MUT=1：撤掉新增词表 → routeFor 查不到 → 必红；没词表的闲聊问法照旧走「连不上」（不乱查）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const fs = require('fs');
const MUT = process.env.D7325_MUT === '1';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
let asst = require(path.join(AI, 'assistant.js'));
if (MUT) {   // 撤改反证：只读原文件、写临时副本（不动正本，退出即删），routeFor 用撤掉新增词表的副本
  const tmp = path.join(AI, '__d7325_assistant.js');
  fs.writeFileSync(tmp, fs.readFileSync(path.join(AI, 'assistant.js'), 'utf8').replace('/(?:出货|发货)(?:情况|量|怎么样|如何)/', '/(?:不存在的词)/'));
  process.on('exit', () => { try { fs.unlinkSync(tmp); } catch (e) {} });
  asst = require(tmp);
}
llm._setModel(async () => { const e = new Error('模型调用超时（分步限时）'); e.code = 'LLM_BUDGET'; e.stepTimeout = true; throw e; });   // 选工具那一步必超时
const ask = async (who, q) => { as(who); seed(S); return ai.main({ action: 'assistant', question: q }); };
const allowed = ['getOutbound', 'getStock', 'getSales'];
(async () => {
  for (const q of ['12×12的出货情况', 'Φ12×12000 的出货情况', '螺纹钢这周的发货情况', '这个月出货量怎么样']) {
    const r = asst.routeFor(q, allowed, [], { today: '2026-09-20' });
    ok(!!r && r.tool === 'getOutbound', 'routeFor：「' + q + '」→ 出库工具（' + (r && r.tool) + '）');
  }
  const r1 = asst.routeFor('12×12的出货情况', allowed, [], { today: '2026-09-20' });
  ok(!MUT ? (r1 && r1.args.spec === '12×12') : true, '问句带的规格（简写「12×12」）原样交给工具，由工具层认规格：' + JSON.stringify(r1 && r1.args));
  ok(asst.routeFor('今天天气怎么样', allowed, [], { today: '2026-09-20' }) === null, '反证：没词表的闲聊问法 routeFor 为空，不乱查');
  if (!MUT) {
    for (const [who, role, q] of [['o-bT', '公司领导', '12×12的出货情况'], ['o-sA', '业务经理', '12×12的出货情况'], ['o-a', '运维', 'Φ12×12000 的出货情况']]) {
      const r = await ask(who, q);
      ok(r.ok === true && !r.fallback && r.data && r.data.intent === 'getOutbound', role + '「' + q + '」选工具超时：程序查出库作答，不报连不上（ok=' + r.ok + ' fallback=' + !!r.fallback + '）');
    }
    const rc = await ask('o-bT', '随便聊聊你喜欢什么颜色');
    // 问885 起混元超时不再报「连不上」：没词表可走时只说没取到数并给可问的几项，不编、不乱查（steps 为空）
    ok(rc.ok === true && rc.data && rc.data.intent === 'chat' && /没取到数/.test(rc.data.text) && !/连不上/.test(rc.data.text) && (rc.data.steps || []).length === 0 && !rc.data.verified, '反证：问的不是查数、没词表可走 → 只说没取到数（不报连不上、不编、不乱查）');
  }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K + (MUT ? '（反证）' : ''));
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
