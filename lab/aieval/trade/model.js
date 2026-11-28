// AI 贸易被测模型的三种接法，都做成 aitrade/llm.js 的形状 { call({system,user,maxTokens}) → {text, usage} }，经 deps.llm 注入 explain/ask，产品代码一行不改：
//   stub     确定性假模型：按用例 stub.out 写 JSON，{@标签} 由它自己在请求事实里按标签找 fN（模型本来就只能这样认事实）
//   stub-bad 在同一份输出上按 stub.bad 使坏：num 自己写数字、cost/profit 写成本毛利词、pressure 写催单话术、ref 引用不存在的 f99
//   claude   Anthropic Messages API；密钥只从环境变量 ANTHROPIC_API_KEY 读，程序不打印、不落盘；不传 temperature（新模型会 400）
// 调用失败一律回 { code }，和 llm.js 一样让产品走自己的降级；错误原文记进 onErr 供判分单列 pipe
'use strict';
const BAD = {
  num: o => JSON.parse(JSON.stringify(o).replace(/\{f\d+\}/g, '20 吨')),
  cost: o => Object.assign({}, o, { summary: o.summary + '，成本偏高' }),
  profit: o => Object.assign({}, o, { summary: o.summary + '，毛利不错' }),
  pressure: o => Object.assign({}, o, { summary: o.summary + '，马上涨价，抓紧下单' }),
  ref: o => Object.assign({}, o, { points: (o.points || []).concat([{ text: '另见 {f99}', refs: ['f99'] }]) })
};
// {@标签} → {fN}：在请求的 facts 行里找 label 完全相等或以「·标签」结尾的那一行；找不到写 {f0}（让护栏拦，暴露用例写错）
function resolve(out, req) {
  let rows = []; try { rows = JSON.parse(req.user).facts || []; } catch (e) { rows = []; }
  const one = s => String(s).replace(/\{@([^}]+)\}/g, (m, lb) => { const r = rows.find(x => x.label === lb || x.label.endsWith('·' + lb)); return '{' + (r ? r.key : 'f0') + '}'; });
  const o = { summary: one(out.summary || ''), points: (out.points || []).map(p => ({ text: one(p.text), refs: (p.refs || []).map(r => one(r).replace(/[{}]/g, '')) })) };
  return o;
}
function stub(getCase, bad) {
  return { call: async req => {
    const c = getCase(), s = c.stub || {};
    let o = resolve(s.out || { summary: '好的', points: [] }, req);
    if (bad) o = (BAD[s.bad] || BAD.num)(o);
    return { text: JSON.stringify(o), usage: { total_tokens: 1 } };
  } };
}
function claude(modelId, onErr) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('没有环境变量 ANTHROPIC_API_KEY');
  return { call: async req => {
    // 线上 hy3 不带思考；Haiku 5.5 默认先出思考块，会吃掉产品给的 600 输出 token 把 JSON 截断（10-10 trade 真跑 stop=max_tokens），评测里关掉
    const body = { model: modelId, max_tokens: req.maxTokens || 600, system: req.system, messages: [{ role: 'user', content: req.user }], thinking: { type: 'disabled' } };
    let r, j;
    try {
      for (let i = 0; i < 3; i++) {
        r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
        j = await r.json().catch(() => ({}));
        // Sonnet/Opus 5.5 不收 disabled，报 400 要求改送 between_tools（不先思考，只在工具调用之间写短更新）；按报错换一次
        if (r.status === 400 && body.thinking && body.thinking.type === 'disabled' && /between_tools/.test(String((j.error && j.error.message) || ''))) { body.thinking = { type: 'between_tools' }; i--; continue; }
        if (r.status !== 429 && r.status < 500) break;
        await new Promise(s => setTimeout(s, 2000 * (i + 1)));
      }
    } catch (e) { onErr(String((e && e.name === 'TimeoutError') ? '超时' : (e && e.message) || e)); return { code: (e && e.name === 'TimeoutError') ? 'LLM_TIMEOUT' : 'LLM_FAILED' }; }
    if (!r.ok) { onErr('API ' + r.status + ' ' + ((j.error && j.error.message) || '')); return { code: 'LLM_BAD_RESPONSE' }; }
    const text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    const u = j.usage || {};
    // 判分单列用：停止原因与返回块类型（空文字时据此分清是截断、只回思考块还是拒答）
    return { text, usage: { total_tokens: (u.input_tokens || 0) + (u.output_tokens || 0), output: u.output_tokens || 0 }, stop: j.stop_reason || '', blocks: (j.content || []).map(b => b.type) };
  } };
}
module.exports = { stub, claude, resolve, BAD };
