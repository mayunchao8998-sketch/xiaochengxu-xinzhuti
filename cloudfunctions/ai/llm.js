// 大模型调用：云开发 AI+（wx-server-sdk 4.x 的 cloud.ai()）。
// 只做纯文字：AI_PROVIDER/AI_MODEL（云函数环境变量可换）。看图方案按 2026-09-17 精简决定取消，
// 单据一律「OCR 认字 + 模型整理」。
const cloud = require('wx-server-sdk');

// 资源点套餐用 cloudbase 通道（hunyuan-exp 是体验模型，只给小程序成长计划，会 429；2026-09-18 查官方文档确认）
const TEXT = { provider: process.env.AI_PROVIDER || 'cloudbase', model: process.env.AI_MODEL || 'hy3' };
const VISION = { provider: process.env.AI_VISION_PROVIDER || 'cloudbase', model: process.env.AI_VISION_MODEL || 'hunyuan-vision' };

let _override = null;            // lab 注入假模型
function _setModel(fn) { _override = fn; }

// 2026-09-24 个人信息出口 #45 / #46（审核定）：送进第三方模型之前，所有文字先过 pii.maskText——用户贴进来、传上来的号码
// （提问、最近几轮、单据 OCR 全文、表格前几行、规格归一）一律打码；模型不需要号码也能干活。图片内容本身没法在这里打码（照片里手写的号码记一笔）
const PII = require('./pii.js');
function scrubMsg(m) {
  if (!m || typeof m !== 'object') return m;
  const c = m.content;
  if (typeof c === 'string') return Object.assign({}, m, { content: PII.maskText(c) });
  if (Array.isArray(c)) return Object.assign({}, m, { content: c.map(function (p) { return p && typeof p.text === 'string' ? Object.assign({}, p, { text: PII.maskText(p.text) }) : p; }) });
  return m;
}
async function raw(cfg, messages, opts) {
  messages = (messages || []).map(scrubMsg);
  if (_override) return _override(Object.assign({ provider: cfg.provider, model: cfg.model, messages }, opts || {}));
  const m = cloud.ai().createModel(cfg.provider);
  const input = { model: cfg.model, messages: messages.slice(), temperature: (opts && opts.temperature !== undefined) ? opts.temperature : 0.2 };
  if (opts && opts.tools && opts.tools.length) input.tools = opts.tools;
  if (opts && opts.maxSteps) input.maxSteps = opts.maxSteps;
  return m.generateText(input);
}

// system/user 为文字；images 为可访问的图片 URL（临时链接）
async function chat(p) {
  const vision = Array.isArray(p.images) && p.images.length > 0;
  const cfg = vision ? VISION : TEXT;
  const user = vision
    ? [{ type: 'text', text: p.user }].concat(p.images.map(u => ({ type: 'image_url', image_url: { url: u } })))
    : p.user;
  const messages = [{ role: 'system', content: p.system }, { role: 'user', content: user }];
  const t0 = Date.now();
  const res = await raw(cfg, messages, { temperature: p.temperature });
  const text = String((res && res.text) || '').trim();
  if (!text) throw new Error('模型返回为空');
  return { text, usage: (res && res.usage) || null, provider: cfg.provider, model: cfg.model, ms: Date.now() - t0, vision };
}

// 工具调用（Agent）：每一步只让 SDK 跑 1 步（maxSteps:1），工具由我们自己执行。
// 不用 SDK 的 registerFunctionTool：它是进程级全局表，同一个热实例里两个不同岗位的请求会互相串工具。
// tools：[{ name, description, parameters }]；runTool(name, args) 由调用方按岗位再校验一遍后执行。
async function chatTools(p) {
  const tools = (p.tools || []).map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }));
  const msgs = [{ role: 'system', content: p.system }].concat(p.history || [], [{ role: 'user', content: p.user }]);
  const steps = [];
  let usage = 0;
  const t0 = Date.now();
  for (let step = 0; step < (p.maxSteps || 4); step++) {
    const res = await raw(TEXT, msgs, { tools, maxSteps: 1, temperature: p.temperature !== undefined ? p.temperature : 0.2 });
    usage += Number((res && res.usage && res.usage.total_tokens) || 0);
    const all = (res && res.messages) || [];
    const last = all[all.length - 1] || { role: 'assistant', content: (res && res.text) || '' };
    const calls = Array.isArray(last.tool_calls) ? last.tool_calls : [];
    if (!calls.length) {
      const text = String(last.content || (res && res.text) || '').trim();
      if (!text) throw new Error('模型返回为空');
      return { text, steps, usage: { total_tokens: usage }, provider: TEXT.provider, model: TEXT.model, ms: Date.now() - t0 };
    }
    msgs.push({ role: 'assistant', content: last.content || '', tool_calls: calls });
    for (const c of calls.slice(0, 3)) {
      let args = {};
      try { args = JSON.parse((c.function && c.function.arguments) || '{}') || {}; } catch (e) { args = {}; }
      const name = c.function && c.function.name;
      const result = await p.runTool(name, args);
      steps.push({ tool: name, args, result });
      // 工具结果给模型看的长度 3000 → 6000：规格多的时候前面几条就把额度占满了，后面的它看不到
      msgs.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(result).slice(0, 6000) });
    }
  }
  // 步数用完还在调工具：让它基于已有结果收尾，不再给工具
  const res = await raw(TEXT, msgs.concat([{ role: 'user', content: '请根据上面已查到的结果直接回答，不要再调用工具。' }]), { maxSteps: 1 });
  const text = String((res && res.text) || '').trim();
  if (!text) throw new Error('模型返回为空');
  return { text, steps, usage: { total_tokens: usage }, provider: TEXT.provider, model: TEXT.model, ms: Date.now() - t0 };
}

// 从模型输出里抠 JSON（模型常包一层 ```json ... ```，或在前后加解释）
function pickJson(text) {
  const s = String(text || '');
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fence ? fence[1] : s;
  const i = Math.min(...['{', '['].map(c => { const k = body.indexOf(c); return k < 0 ? Infinity : k; }));
  if (!isFinite(i)) return null;
  const open = body[i], close = open === '{' ? '}' : ']';
  const j = body.lastIndexOf(close);
  if (j <= i) return null;
  try { return JSON.parse(body.slice(i, j + 1)); } catch (e) { return null; }
}

// 自检用：指定通道和模型试一次，返回文字；失败抛错
async function probe(cfg) {
  const res = await raw(cfg, [{ role: 'system', content: '只回复“好”。' }, { role: 'user', content: 'ping' }], {});
  return String((res && res.text) || '').trim();
}

module.exports = { chat, chatTools, pickJson, probe, TEXT, VISION, _setModel };
