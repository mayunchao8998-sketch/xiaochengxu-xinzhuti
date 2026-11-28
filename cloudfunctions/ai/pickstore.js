// -*- coding: utf-8 -*-
// 问168：选项签发与核验。选项 id 不可伪造、绑 openid 与岗位、限时。
// 无状态云函数里做不了「库里记一笔」，所以 pid 自带负载并签名（HMAC-SHA256）：负载含类型、原句、选项（文字、点后发言、要调的工具和参数）、openid 指纹、岗位、过期时刻。
// 点选回传 { pid, oid }：服务端核签名、核 openid／岗位／有效期、再按 oid 取回当初签发的那一项；客户端文字一概不信。
// 签名钥匙只读环境变量 AI_PICK_SECRET（运维配置），未配置时退回代码内盐——此时 pid 的防伪弱一档，但还原出的参数仍要过工具层岗位闸（staffq.apply），不会越权。
'use strict';
const crypto = require('crypto');
const TTL_MS = 30 * 60 * 1000;
const FALLBACK = 'q168-pick-v1';
const PID_MAX = 6000;   // 问558：签发与核验同一个上限（前端 pages/aiask/pk.js 的 PID_MAX 与此相等，d5920／d5926 钉着）；签发超了就在签发侧收，不放宽核验
const b64 = s => Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
const fp = me => crypto.createHash('sha256').update(String((me && me._openid) || '')).digest('hex').slice(0, 16);
const sig = (body, secret) => crypto.createHmac('sha256', String(secret || process.env.AI_PICK_SECRET || FALLBACK)).update(body).digest('hex').slice(0, 32);

// pick: { kind, lead, src, opts:[{t, send, act, go, tone, calls}] } -> 下发给前端的 { kind, lead, pid, opts:[{oid,t,send,act,go,tone,kind}] }（calls 不下发）
function issue(me, pick, o) {
  o = o || {};
  const now = o.now == null ? Date.now() : o.now;
  let opts = (pick.opts || []).map((x, i) => Object.assign({}, x, { oid: 'o' + (i + 1) }));
  // 问558：负载含中文，base64 约 4 字符一个字，原句＋多选项＋calls 参数可超 PID_MAX 被 verify 判 format（点追问「这个选项已失效」）。
  // 签发侧分三档收：①src 只作留底，没有任何读取方，压成 120 字；②选项的 send／t 压到 160／40 字（程序生成的追问远短于此）；③还超就从尾部丢选项（至少留一项）。核验上限不动。
  // 问1191：desc／header 只管显示，不进签名负载（pid 不因说明文字变长）
  const mk = (srcN, list) => { const body = b64(JSON.stringify({ k: pick.kind, s: String(pick.src || '').slice(0, srcN), u: fp(me), r: (me && me.role) || '', x: now + TTL_MS, o: list.map(x => { const y = Object.assign({}, x); delete y.desc; return y; }) })); return body + '.' + sig(body, o.secret); };
  let pid = mk(1000, opts);
  if (pid.length > PID_MAX) pid = mk(120, opts);
  if (pid.length > PID_MAX) { opts = opts.map(x => Object.assign({}, x, { send: String(x.send || '').slice(0, 160), t: String(x.t || '').slice(0, 40) })); pid = mk(120, opts); }
  while (pid.length > PID_MAX && opts.length > 1) { opts = opts.slice(0, -1); pid = mk(120, opts); }
  const res = {
    kind: pick.kind, lead: pick.lead || '', pid,
    opts: opts.map(x => ({ oid: x.oid, t: x.t, send: x.send, act: x.act || 'send', go: x.go || undefined, tone: x.tone || undefined, kind: x.act || 'send' })),
  };
  const qs = cardOf(pick, opts);   // 问1191：提问卡结构；旧字段 lead／opts 照发，老前端照旧画
  if (qs) { res.questions = qs; res.step = 1; res.total = qs.length; }
  return res;
}

// 问1191：Claude 式提问卡。只给「问」「接着问」两类；确认类（kind=confirm）不走卡。
// 每题：qid、header（≤12 字）、lead（问句）、opts（oid／t≤40／desc≤60／send／act／go／tone）、other（自由输入，占位「自己填」）、skip（跳过）。
// 旧的「其他，自己写」假选项（act:'fill'）收进 other，不再当选项；skip.oid＝该题 tone:'rec' 的默认项（接着问没有默认项，跳过＝收起）。
// desc 全由调用方程序生成（数据里已有的字段），这里只截断、不编。
const HEAD_MAX = 12, DESC_MAX = 60, OTHER_PH = '自己填', SKIP_T = '跳过';
function cardOf(pick, opts) {
  if (!pick || ['ask', 'next'].indexOf(pick.kind) < 0) return null;
  const real = opts.filter(x => x.act !== 'fill' && x.act !== 'cancel' && x.act !== 'confirm');
  if (!real.length) return null;
  const rec = real.find(x => x.tone === 'rec' && (x.act || 'send') === 'send');
  const q = {
    qid: 'q1', header: String(pick.header || (pick.kind === 'next' ? '接着问' : '确认')).slice(0, HEAD_MAX),
    lead: String(pick.lead || (pick.kind === 'next' ? '接着问什么？' : '')).slice(0, 200), multi: false,
    opts: real.map(x => ({ oid: x.oid, t: String(x.t || '').slice(0, 40), desc: String(x.desc || '').slice(0, DESC_MAX), send: x.send, act: x.act || 'send', go: x.go || undefined, tone: x.tone || undefined })),
    other: { on: true, ph: OTHER_PH },
    skip: Object.assign({ on: true, t: SKIP_T }, rec ? { oid: rec.oid } : {}),
  };
  return [q];
}

// ref: { pid, oid } -> { ok:true, opt, kind, src } | { ok:false, why }
function verify(me, ref, o) {
  o = o || {};
  const pid = ref && typeof ref.pid === 'string' ? ref.pid : '', oid = ref && typeof ref.oid === 'string' ? ref.oid : '';
  const i = pid.lastIndexOf('.');
  if (i < 1 || pid.length > PID_MAX) return { ok: false, why: 'format' };
  const body = pid.slice(0, i), s = pid.slice(i + 1);
  const want = sig(body, o.secret);
  if (s.length !== want.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(want))) return { ok: false, why: 'sig' };
  let p; try { p = JSON.parse(unb64(body)); } catch (e) { return { ok: false, why: 'format' }; }
  if (!p || p.u !== fp(me) || p.r !== ((me && me.role) || '')) return { ok: false, why: 'owner' };
  if ((o.now == null ? Date.now() : o.now) > p.x) return { ok: false, why: 'expired' };
  const opt = (p.o || []).find(x => x.oid === oid);
  if (!opt) return { ok: false, why: 'oid' };
  return { ok: true, opt, kind: p.k, src: p.s };
}

// 问940 审核裁：线上没配 AI_PICK_SECRET 就不认固定盐（源码可见、可伪造 pid）——点选一律按普通问句重问
const secretOk = () => !!process.env.AI_PICK_SECRET;
module.exports = { issue, verify, secretOk, TTL_MS, PID_MAX };
