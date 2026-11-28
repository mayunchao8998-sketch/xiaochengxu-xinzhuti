// AI 贸易 · 模型调用口（手册 01 T05）：走云开发自带模型通道 cloud.ai().createModel(provider).generateText，写法照 cloudfunctions/ai/llm.js。
// provider / model 只从本云函数环境变量读（AI_PROVIDER 默认 cloudbase，AI_MODEL 默认 hy3），不再读旧的端点与密钥环境变量，没有任何密钥。
// 对外契约不变：call({system,user,maxTokens})（maxTokens 照收但不下传，入参与 ai/llm.js 同形：只有 model、messages、temperature） → { text, usage:{total_tokens}|null } 或 { code }；
// code：NOT_CONFIGURED（通道不存在）／LLM_TIMEOUT（单次 38 秒）／LLM_FAILED（调用抛错）／LLM_BAD_RESPONSE（回空或不是文字）。任何失败都回 code 不抛。
// 不写日志：提示词、回包、错误原文都不进 console（提示词里是经营事实，回包是模型输出）。
// 送进模型的文字先过 pii.maskText（和 ai/llm.js 同一口径：用户追问里贴的号码一律打码）。
'use strict';
const PII = require('./runtime/pii.js');
const TIMEOUT_MS = 38000;         // 问197-7：与 index.js 的 cloud.init timeout 对齐、不超过它（原 20 秒；SDK 单次 38 秒，总预算仍 40 秒）
let _ms = TIMEOUT_MS;            // 仅 lab 缩短超时用（_setTimeoutMs），线上恒 38 秒
function _setTimeoutMs(n) { _ms = Number.isFinite(n) && n > 0 ? n : TIMEOUT_MS; }
let _override = null;            // lab 注入假模型：fn({provider, model, messages, temperature}) → { text, usage } 或抛错
function _setModel(fn) { _override = typeof fn === 'function' ? fn : null; }

function cfg() { return { provider: process.env.AI_PROVIDER || 'cloudbase', model: process.env.AI_MODEL || 'hy3' }; }
const mask = s => PII.maskText(String(s == null ? '' : s));

function open(c) {
  if (_override) return null;
  let cloud;
  try { cloud = require('wx-server-sdk'); } catch (e) { return false; }
  if (!cloud || typeof cloud.ai !== 'function') return false;
  try { const m = cloud.ai().createModel(c.provider); return m && typeof m.generateText === 'function' ? m : false; } catch (e) { return false; }
}

// 2026-10-15 审核 6：整次调用（含重试）总预算 40 秒，小于云函数超时 60 秒、小于前端 45 秒；每次尝试 38 秒（问197-7 由 20 秒放宽，与 SDK 单次超时同），剩余预算不足就不再试。
// 只对「调用抛错」（网络类失败）重试一次；超时、回空不重试。失败回包带 usage（拿得到才带），上游据此入账。
const BUDGET_MS = 40000;
let _budget = BUDGET_MS;         // 仅 lab 缩短用（_setBudgetMs）
function _setBudgetMs(n) { _budget = Number.isFinite(n) && n > 0 ? n : BUDGET_MS; }
async function attempt(c, input, ms) {
  let run;
  try {
    const m = open(c);
    if (m === false) return { code: 'NOT_CONFIGURED' };
    run = m ? m.generateText(input) : _override(Object.assign({ provider: c.provider }, input));
  } catch (e) { return { code: 'LLM_FAILED' }; }
  let timer, res;
  try {
    res = await Promise.race([Promise.resolve(run), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('LLM_TIMEOUT')), ms); })]);
  } catch (e) { return { code: e && e.message === 'LLM_TIMEOUT' ? 'LLM_TIMEOUT' : 'LLM_FAILED' }; }
  finally { clearTimeout(timer); }
  const tt = res && res.usage && Number(res.usage.total_tokens);
  const usage = Number.isFinite(tt) && tt >= 0 ? { total_tokens: tt } : null;
  const text = res && typeof res.text === 'string' ? res.text.trim() : '';
  if (!text) return usage ? { code: 'LLM_BAD_RESPONSE', usage: usage } : { code: 'LLM_BAD_RESPONSE' };
  return { text: text, usage: usage };
}
async function call(req) {
  req = req || {};
  const c = cfg();
  const input = { model: c.model, messages: [{ role: 'system', content: mask(req.system) }, { role: 'user', content: mask(req.user) }], temperature: 0.2 };
  const t0 = Date.now();
  let r = await attempt(c, input, Math.min(_ms, _budget));
  if (r.code === 'LLM_FAILED') {
    const left = _budget - (Date.now() - t0);
    if (left > 0) r = await attempt(c, input, Math.min(_ms, left));
  }
  return r;
}
module.exports = { call: call, _setModel: _setModel, _setTimeoutMs: _setTimeoutMs, _setBudgetMs: _setBudgetMs, TIMEOUT_MS: TIMEOUT_MS, BUDGET_MS: BUDGET_MS };
