// 被测模型的接法：
//   stub      每条用例自带的 stub.good（一份正确的输出），用来验判分器和管道
//   stub-bad  每条用例自带的 stub.bad（故意错的输出，可以是数组，每个都必须被判错），用来反证判分器
//   hunyuan   腾讯混元（线上同款，走云开发 AI 网关、同一套订阅）；需环境变量 CLOUDBASE_ENV_ID、CLOUDBASE_API_KEY（控制台生成，只从环境变量读，不打印、不落盘）；可选 CLOUDBASE_AI_PATH、HUNYUAN_MODEL；req.effort 有值才带 reasoning_effort
//   claude    Anthropic Messages API；密钥只从环境变量 ANTHROPIC_API_KEY 读，不打印、不落盘；不传 temperature
// 返回统一形状：{ text } 或 { error }
'use strict';
const L = require('../../limits');   // 问151-34 评测硬约束
const stamp = req => { req.seed = L.LIMITS.seed; L.STATS.requests++; L.STATS.seeded++; return req; };   // 每个评测请求固定种子
const asText = v => (typeof v === 'string' ? v : JSON.stringify(v));
const goods = c => [asText(c.stub.good)];
const bads = c => (Array.isArray(c.stub.bad) ? c.stub.bad : [c.stub.bad]).map(asText);
function claude(modelId) {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('没有环境变量 ANTHROPIC_API_KEY');
  return async req => {
    stamp(req); const key = process.env.ANTHROPIC_API_KEY;
    // 线上模型不带思考；新模型默认先出思考块会吃掉输出额度，评测里关掉
    const body = { model: modelId, max_tokens: L.outTokens(req.maxTokens), system: req.system, messages: [{ role: 'user', content: req.user }], thinking: { type: 'disabled' } };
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
    } catch (e) { return { error: (e && e.name === 'TimeoutError') ? '超时' : String((e && e.message) || e).slice(0, 120) }; }
    if (!r.ok) return { error: 'API ' + r.status + ' ' + String((j.error && j.error.message) || '').slice(0, 120) };
    const text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    const u = j.usage || {};
    return { text, tokens: (u.input_tokens || 0) + (u.output_tokens || 0), stop: j.stop_reason || '' };
  };
}
// 线上 llm.js 走 cloud.ai().createModel('cloudbase')；这里走同一环境的云开发 HTTP AI 网关（docs.cloudbase.net/ai/model/curl-access），
// 路径默认 /v1/ai/cloudbase/chat/completions，控制台写法不同时用 CLOUDBASE_AI_PATH 改；effort 字段名未经真机验证。
function hunyuan() {
  if (!process.env.CLOUDBASE_ENV_ID || !process.env.CLOUDBASE_API_KEY) throw new Error('没有环境变量 CLOUDBASE_ENV_ID 或 CLOUDBASE_API_KEY');
  // 只查格式不打印值：占位中文原样 export 进来会在请求头处报 ByteString 错
  if (!/^[a-z0-9-]+$/i.test(process.env.CLOUDBASE_ENV_ID)) throw new Error('CLOUDBASE_ENV_ID 不是环境 ID 的样子（应只含字母数字和-），请换成控制台里的真实环境 ID');
  if (!/^[\x21-\x7e]+$/.test(process.env.CLOUDBASE_API_KEY)) throw new Error('CLOUDBASE_API_KEY 含中文或空格，像是占位字没替换，请粘贴控制台生成的真实 Key');
  return async req => {
    stamp(req); const key = process.env.CLOUDBASE_API_KEY;
    const url = 'https://' + process.env.CLOUDBASE_ENV_ID + '.api.tcloudbasegateway.com' + (process.env.CLOUDBASE_AI_PATH || '/v1/ai/cloudbase/chat/completions');
    const body = { model: process.env.HUNYUAN_MODEL || process.env.AI_MODEL || 'hy3', messages: [{ role: 'system', content: req.system }, { role: 'user', content: req.user }], temperature: req.temperature !== undefined ? req.temperature : 0.2 };
    // 线上 llm.js 不传 max_tokens；这里同样不传，否则先思考会吃光额度、正文为空（10-16 首考 28/30 空）
    if (req.effort) body.reasoning_effort = req.effort;
    if (process.env.AIEVAL_SEND_SEED === '1') body.seed = req.seed;   // 网关是否认 seed 字段未经真机验证，默认只盖在请求对象上不往外发
    // 2026-11-11 问900：关思考开关，环境变量 HUNYUAN_THINK：none（默认，reasoning_effort:"none"）／disabled（thinking:{type:"disabled"}）／both／keep（都不发，同改前）；req.thinkOn=true 该步不关
    if (!req.thinkOn && !req.effort) {
      const tm = process.env.HUNYUAN_THINK || 'none';
      if (tm === 'none' || tm === 'both') body.reasoning_effort = 'none';
      if (tm === 'disabled' || tm === 'both') body.thinking = { type: 'disabled' };
    }
    let r, j;
    try {
      for (let i = 0; i < 3; i++) {
        r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
        j = await r.json().catch(() => ({}));
        if (r.status !== 429 && r.status < 500) break;
        await new Promise(s => setTimeout(s, 2000 * (i + 1)));
      }
    } catch (e) { return { error: (e && e.name === 'TimeoutError') ? '超时' : String((e && e.message) || e).slice(0, 120) }; }
    if (!r.ok) return { error: 'API ' + r.status + ' ' + String((j.error && j.error.message) || '').slice(0, 120) };
    const ch = (j.choices || [])[0] || {};
    const text = String((ch.message && ch.message.content) || '').replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim();
    const u = j.usage || {};
    return { text, tokens: u.total_tokens || 0, stop: ch.finish_reason || '' };
  };
}
// 问276：带工具调用的真调（run276.js）要同一条网关、同一套环境变量与格式校验，只是请求体多了 tools；这里只导出地址和校验，不改 hunyuan() 本身
function gatewayInfo() {
  if (!process.env.CLOUDBASE_ENV_ID || !process.env.CLOUDBASE_API_KEY) throw new Error('没有环境变量 CLOUDBASE_ENV_ID 或 CLOUDBASE_API_KEY');
  if (!/^[a-z0-9-]+$/i.test(process.env.CLOUDBASE_ENV_ID)) throw new Error('CLOUDBASE_ENV_ID 不是环境 ID 的样子（应只含字母数字和-），请换成控制台里的真实环境 ID');
  if (!/^[\x21-\x7e]+$/.test(process.env.CLOUDBASE_API_KEY)) throw new Error('CLOUDBASE_API_KEY 含中文或空格，像是占位字没替换，请粘贴控制台生成的真实 Key');
  return { url: 'https://' + process.env.CLOUDBASE_ENV_ID + '.api.tcloudbasegateway.com' + (process.env.CLOUDBASE_AI_PATH || '/v1/ai/cloudbase/chat/completions'), model: process.env.HUNYUAN_MODEL || process.env.AI_MODEL || 'hy3', auth: () => 'Bearer ' + process.env.CLOUDBASE_API_KEY };
}
module.exports = { hunyuan, gatewayInfo, claude, asText, goods, bads };
