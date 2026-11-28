// -*- coding: utf-8 -*-
// d3268 · 问088 L374～L380／L382／L389／L395：问 AI 页接线（页面沙盒）。
// 按岗位显示新控件；网络失败自动重试 3 次再出「重新提问」；回答中输入排队、取回、防重；图 N 芯片；语音填框；全屏编辑；提醒取消；详略与档位随请求带出。
const L = require('./lib_d313x');
const MUTS_T = {
  nofx: ['miniprogram/pages/aiask/index.js', "['remind', 'deep', 'queue', 'chips', 'full', 'mode', 'proc', 'voice', 'vers'].forEach(k => { fx[k] = AC.can(k, role, tier); });", "['remind', 'deep', 'queue', 'chips', 'full', 'mode', 'proc', 'voice', 'vers'].forEach(k => { fx[k] = true; });"],
  noretry: ['miniprogram/pages/aiask/index.js', "if ((!r || !r.ok) && this.retryMaybe(req, rn, r, { vgrp, fixg })) return;", ''],
  noqueue: ['miniprogram/pages/aiask/index.js', "this.data.fx.queue && String(this.data.input || '').trim() && !this.data.editId) { this.qPut(); return; }", "false) { this.qPut(); return; }"],
  nodetail: ['miniprogram/pages/aiask/index.js', "const o = { detail: this.data.detail || '简洁' }", "const o = {}"],
  novoice: ['miniprogram/pages/aiask/index.js', 'const v = AC.voiceFill(this.data.input, text);', 'const v = { input: this.data.input, cursor: -1 };'],
  norenum: ['miniprogram/pages/aiask/index.js', ".map((x, k) => ({ i: k + 1, t: '图 ' + (k + 1), name: x.name }))", ''],
  nooff: ['miniprogram/pages/aiask/index.js', "Object.assign({}, x, { rst: 'off' })", 'x']
};
const F = 'miniprogram/pages/aiask/index.js';
// 页面沙盒用 fs 读源码，反证要让它读到撤修后的文本
{ const rf = L.fs.readFileSync, MUTS = MUTS_T; const m = MUTS[process.env.MUT || '']; if (m && rf.call(L.fs, L.path.join(L.ROOT, m[0]), 'utf8').indexOf(m[1]) < 0) { console.log('撤修锚点没找到'); process.exit(3); }
  L.fs.readFileSync = function (f, o) { const t = rf.apply(this, arguments); return m && String(f).endsWith(F) && typeof t === 'string' ? t.split(m[1]).join(m[2]) : t; }; }
const { loadPage } = require('./_n15_fake.js');
const tick = (n) => new Promise(r => setTimeout(r, n || 20));
(async () => {
  const mk = (o) => { const r = loadPage(F, o || {}); r.pg._idk = 'k1'; return r; };
  // 1 岗位与档位决定新控件
  const a = mk({ role: 'sales' }); a.pg.fxApply({ tier: 'sales' });
  L.ok(a.pg.data.fx.queue && a.pg.data.fx.chips && a.pg.data.fx.voice && a.pg.data.fx.remind && !a.pg.data.fx.proc && !a.pg.data.fx.deep && !a.pg.data.fx.mode, '1 业务经理：排队、芯片、语音、提醒有；过程、深度、档位没有');
  const b = mk({ role: 'boss' }); b.pg.fxApply({ tier: 'top' });
  L.ok(b.pg.data.fx.proc && b.pg.data.fx.deep && b.pg.data.fx.mode && b.pg.data.fx.full && !b.pg.data.fx.queue, '2 公司领导（top 档）：过程、深度、档位、全屏有');
  const g = mk({ role: 'guest' }); g.pg.fxApply({ tier: 'guest' });
  L.ok(Object.keys(g.pg.data.fx).every(k => !g.pg.data.fx[k]), '3 客户：一个新控件都没有');
  // 2 详略与档位随请求
  const c = mk({ role: 'boss', ask: () => new Promise(() => {}) }); c.pg.fxApply({ tier: 'top' });
  c.pg.setData({ detail: '讲解', mode: 'deep' });
  c.pg.run({ question: '库存多少' }, '库存多少');
  const q = c.calls.ask.filter(x => x[0] === 'assistant')[0][1];
  L.ok(q.detail === '讲解' && q.mode === 'deep', '4 请求带当前详略与档位 ' + q.detail + '/' + q.mode);
  const c2 = mk({ role: 'sales', ask: () => new Promise(() => {}) }); c2.pg.fxApply({ tier: 'sales' }); c2.pg.setData({ mode: 'deep' });
  c2.pg.run({ question: '库存多少' }, '库存多少');
  const q2 = c2.calls.ask.filter(x => x[0] === 'assistant')[0][1];
  L.ok(q2.mode === undefined && q2.detail === '简洁', '5 没有档位权限的岗位不带档位参数');
  // 3 弱网重试
  const d = mk({ role: 'sales', ask: () => ({ ok: false }) }); d.pg.fxApply({ tier: 'sales' });
  d.pg.run({ question: '库存多少' }, '库存多少');
  await tick();
  L.ok(d.pg.data.retry && d.pg.data.retry.n === 1 && d.pg.data.retry.sec === 2 && d.pg.data.thinking === true && !d.pg.data.msgs.some(m => m.kind === 'fail'), '6 网络失败：不立刻出失败气泡，状态区写第 1 次、倒计时 2 秒');
  L.ok(d.pg.data.retry.cells.map(x => x.k).join() === '第几次,共（次）,倒计时（秒）', '7 重试数格标签带单位');
  d.pg.retryStop();
  L.ok(d.pg.data.retry === null, '8 点停止清掉重试');
  const e = mk({ role: 'sales', ask: () => ({ ok: false }) }); e.pg.fxApply({ tier: 'sales' }); e.pg._rn = 3;
  e.pg.run({ question: '库存多少' }, '库存多少');
  await tick();
  const fb = e.pg.data.msgs.filter(m => m.kind === 'fail').pop();
  L.ok(fb && fb.rcells && fb.rcells.map(x => x.k).join() === '已重试（次）,共（次）' && fb.text === '网络不稳，没有查到' && !e.pg.data.retry, '9 三次用完：出失败气泡，写已重试 3 共 3');
  // 4 排队
  const f = mk({ role: 'sales', ask: () => new Promise(() => {}) }); f.pg.fxApply({ tier: 'sales' });
  f.pg.setData({ thinking: true, input: '再查一句' }); f.pg.send();
  L.ok(f.pg.data.queue.length === 1 && f.pg.data.input === '' && f.calls.ask.filter(x => x[0] === 'assistant').length === 0, '10 回答中发送＝排队，输入栏清空，不发请求');
  f.pg.setData({ input: '再查一句' }); f.pg.send();
  L.ok(f.pg.data.queue.length === 1, '11 同一句连点只排一次');
  f.pg.qBack({ currentTarget: { dataset: { id: f.pg.data.queue[0].id } } });
  L.ok(f.pg.data.queue.length === 0 && f.pg.data.input === '再查一句', '12 取回：文字回输入栏');
  // 5 芯片
  const h = mk({ role: 'sales' }); h.pg.fxApply({ tier: 'sales' });
  h.pg.addAtt({ name: 'a' }); h.pg.addAtt({ name: 'b' }); h.pg.addAtt({ name: 'c' });
  h.pg.delAtt({ currentTarget: { dataset: { i: 1 } } });
  L.ok(h.pg.data.atts.map(x => x.t + x.name).join() === '图 1b,图 2c', '13 删掉一张后序号重排');
  h.pg.refAtt({ currentTarget: { dataset: { t: '图 2' } } });
  L.ok(h.pg.data.input === '图 2', '14 点芯片把「图 N」放进输入框');
  // 6 语音、全屏、提醒、详略
  const i = mk({ role: 'keeper' }); i.pg.setData({ input: '你好' }); i.pg.recDone('库存');
  L.ok(i.pg.data.input === '你好库存' && i.pg.data.cur === 4 && i.pg.data.rec === '', '15 语音：先填进输入框，光标在末尾，不直接发');
  const j = mk({ role: 'boss' }); j.pg.setData({ input: 'x' }); j.pg.fullOpen(); j.pg.fullInput({ detail: { value: '长文' } }); j.pg.fullClose();
  L.ok(j.pg.data.input === '长文' && !j.pg.data.fullEdit, '16 全屏编辑：收起时文字带回输入栏');
  const k = mk({ role: 'sales' }); k.pg.setData({ msgs: [{ id: 'm1', who: 'ai', rst: 'on', rset: { days: [1], time: '08:00', what: 'x' } }] });
  k.pg.rmCancel({ currentTarget: { dataset: { id: 'm1' } } });
  L.ok(k.pg.data.msgs[0].rst === 'off', '17 取消提醒：这条回显标已取消');
  const l = mk({ role: 'boss' }); l.pg.setData({ leftCalls: 1 }); l.pg.detailPick({ currentTarget: { dataset: { t: '讲解' } } });
  L.ok(l.pg.data.detail === '简洁', '18 额度不足时选不了讲解');
  l.pg.setData({ leftCalls: 9 }); l.pg.detailPick({ currentTarget: { dataset: { t: '讲解' } } });
  L.ok(l.pg.data.detail === '讲解', '19 额度够就能选');
  L.done(__filename, { nofx: 1, noretry: 1, noqueue: 1, nodetail: 1, novoice: 1, norenum: 1, nooff: 1 });
})();
