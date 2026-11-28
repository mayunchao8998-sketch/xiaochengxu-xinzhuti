// -*- coding: utf-8 -*-
// 问1004 回考113b 裁定②：工具成功、回空表 → 程序直接用工具原话作答，不再叫模型成文、不让模型同参重发。
//   正证：全是成功空表 → 只调一次模型（选工具那步）、答案＝工具原话、provider program
//   反证：有结果带数／报错／要重试／拒绝／草稿／空文字 → 照旧让模型成文（走原路）
//   撤修反证：去掉直出分支，套件必须变红
const K = require('./d3090_common');
const { ok } = K;
const TOOLS = [{ name: 't', description: 'd', parameters: { type: 'object', properties: {} } }];
function model(counter) {
  return async p => {
    counter.n++;
    const last = p.messages[p.messages.length - 1];
    if (last && last.role === 'tool') return { text: '模型成文', usage: { total_tokens: 2 } };
    return { messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [{ id: 'c' + counter.n, type: 'function', function: { name: 't', arguments: '{}' } }] }]), usage: { total_tokens: 1 } };
  };
}
async function run(rep, result) {
  const llm = K.load('cloudfunctions/ai/llm.js', rep ? { replace: rep } : undefined);
  const c = { n: 0 }; llm._setModel(model(c));
  const r = await llm.chatTools({ system: 's', user: 'u', tools: TOOLS, runTool: async () => result, maxSteps: 3 });
  return { r, n: c.n };
}
async function suite(rep) {
  const EMPTY = { text: '2026-09-14 至 2026-09-20 没有入库批次。\n（以上数据取自：自营账）', table: [] };
  let x = await run(rep, EMPTY);
  ok('1', x.r.provider === 'program' && x.r.text === EMPTY.text && x.n === 1, '成功空表：程序直出工具原话、只调模型 ' + x.n + ' 次（选工具那步）');
  x = await run(rep, { text: '有数 3.000 吨', table: [{ a: 1 }] });
  ok('2', x.r.text === '模型成文' && x.n === 2, '表里有数：照旧模型成文（调 ' + x.n + ' 次）');
  x = await run(rep, { text: '出错了', table: [], error: '没有权限' });
  ok('3', x.r.text === '模型成文', '带报错的空表不直出');
  x = await run(rep, { text: '这个客户不在您名下', table: [], refused: true });
  ok('4', x.r.text === '模型成文', '拒绝的空表不直出');
  x = await run(rep, { text: '重试', table: [], retry: true });
  ok('5', x.r.text === '模型成文', '要重试的空表不直出');
  x = await run(rep, { text: '', table: [] });
  ok('6', x.r.text === '模型成文', '工具没话（空文字）不直出');
  x = await run(rep, { text: '草稿', table: [], draft: { a: 1 } });
  ok('7', x.r.text === '模型成文', '带草稿不直出');
}
(async () => {
  console.log('\n【d7316】成功空结果程序直出');
  await suite();
  console.log('\n── 撤修反证（应出现 ❌）──');
  await K.rev('去掉直出分支', suite, [{ from: "if (p.emptyDirect !== false && steps.length", to: "if (false && steps.length" }]);
  K.done('d7316');
})();
