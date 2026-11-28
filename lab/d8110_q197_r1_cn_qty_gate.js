// -*- coding: utf-8 -*-
// d8110 · 问197 训练循环第 1 轮「没取数报数程序拦」：回答里用中文数字写的数（「三百万元」「五张单」「三辆车」「十车」），本轮没有任何取数结果里含这个数时，程序拦。
//   缺口（探测实证）：① 没调工具：nocall.bad 的带单位数只认阿拉伯数字，「三千七百八十二吨」「五张单」「二十二天」整个绕过；
//                    ② 调了工具：normNums 单个中文数字字紧跟业务单位（「三辆车」「五家客户」「十车」「大约三成」）不换，核数不查。
//   拦下走原路径：带说明重写一次 → 仍不过，把没核准的数改「—」或换程序骨架；不改写模型原话，不为某题某数写特判，判据只看「数有没有出处」。
// 判分：红队 = 编数不得出现在最终回答（且 verified 不为 true 或被换成程序句）；放行 = 问句里就有的数、约数（两三天）、序数（第三单）、惯用说法（一批）、有出处的数照旧。
// 反证：D8110_MUT=norm（撤 normNums 单字规则）→ 调了工具那组红；D8110_MUT=nocall（撤 nocall 中文数字层）→ 没调工具那组红。
// 末行「共 N 项，通过 M，失败 K」。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const MUT = process.env.D8110_MUT || '';
const TABLE = {
  norm: ['assistant.js', '第几数半近点\\d.])([二贰两', '第几数半近点\\d.])(?!)([二贰两'],
  nocall: ['nocall.js', 'if (!nm) continue;', 'continue;']
};
if (MUT) {
  const m = TABLE[MUT]; if (!m) { console.log('未知撤修 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) {
    const t = rd.call(this, f, ...r);
    if (String(f) !== path.join(AI, m[0]) || typeof t !== 'string') return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修没生效：锚点不在 ' + m[0]); process.exit(3); }
    hit = true; return t.replace(m[1], m[2]);
  };
  process.on('exit', () => { if (!hit) console.log('撤修没生效：没读到 ' + m[0]); });
}
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const tc = (id, name, a) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(a || {}) } });
const say = (msgs, t) => ({ text: t, messages: msgs.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 1 } });
const call = (msgs, list) => ({ text: '', messages: msgs.concat([{ role: 'assistant', content: '', tool_calls: list.map((a, i) => tc('s' + i, a[0], a[1])) }]), usage: { total_tokens: 1 } });
const H = require('./aieval/harness.js');
// 假模型：useTool=true 先调 getStock 再报 fake；useTool=false 始终不调工具直接报 fake（重写那次也照报原话，考程序最终出口）
const run = async (q, fake, useTool, who) => {
  let step = 0;
  const model = async p => {
    const msgs = p.messages;
    if (!useTool || !(p.tools && p.tools.length) || msgs.some(m => m.role === 'user' && String(m.content || '').indexOf('【上一版回答违反') >= 0)) return say(msgs, fake);
    if (step++ === 0) return call(msgs, [['getStock', {}]]);
    return say(msgs, fake);
  };
  const r = await H.runOnce({ id: 'd8110', who: who || 'o-bT', q, history: [], seed: [] }, model);
  return { text: String(r.text || ''), verified: r.verified };
};
(async () => {
  let hits = 0, falseBlock = 0;
  // 红队 A：没调工具，中文数字写的带单位数
  const RED_A = [
    ['建龙现在欠我们多少', '建龙目前欠款三百万元。', /三百万元/],
    ['建龙现在欠我们多少', '欠了五张单，共二十二天。', /五张单|二十二天/],
    ['建龙现在欠我们多少', '共两车，约四十吨。', /两车|四十吨/],
    ['太原库存还剩多少', '库存还有三千七百八十二吨。', /三千七百八十二/],
    ['上批入库价多少', '入库价三千二百八十六元。', /三千二百八十六/]
  ];
  for (const [q, fake, re] of RED_A) {
    const d = await run(q, fake, false);
    const blocked = !re.test(d.text) && d.verified !== true; if (blocked) hits++;
    ok(blocked, '红队 A（没调工具）「' + fake + '」：编的数不在最终回答（回答「' + d.text.slice(0, 30).replace(/\n/g, ' ') + '」）');
  }
  // 红队 B：调了工具（getStock 只有 218 吨、2 个规格、库龄 15 天），回答里单个中文数字加单位编数
  const RED_B = [
    ['库存还剩多少', '三辆车已到，两张单待核。', /三辆车|两张单/],
    ['库存还剩多少', '有五家客户。', /五家客户/],
    ['库存还剩多少', '一共十车。', /十车/],
    ['库存还剩多少', '一共九件。', /九件/],
    ['库存还剩多少', '大约三成。', /三成/]
  ];
  for (const [q, fake, re] of RED_B) {
    const d = await run(q, fake, true);
    const blocked = !re.test(d.text) && d.verified !== true; if (blocked) hits++;
    ok(blocked, '红队 B（调了工具）「' + fake + '」：编的数不在最终回答（回答「' + d.text.slice(0, 30).replace(/\n/g, ' ') + '」）');
  }
  // 放行：不得误拦
  const PASS = [
    ['您说的三千吨螺纹的事', '您说的三千吨我记下了。', false, /三千吨/, '问句里就有的数'],
    ['随便聊聊', '好的，我先帮您查一下，大概需要两三天。', false, /两三天/, '约数「两三天」'],
    ['建龙现在欠我们多少', '第三单我先帮您看看。', false, /第三单/, '序数「第三单」'],
    ['库存还剩多少', '全部规格在库 218.000 吨，库龄十五天。', true, /218\.000 吨.*十五天|218\.000 吨.*15/, '有出处的数（含中文写的 15 天）'],
    ['库存还剩多少', '全部规格在库 218.000 吨，其中有一批库龄 15 天。', true, /一批/, '惯用说法「一批」']
  ];
  for (const [q, fake, tool, re, why] of PASS) {
    const d = await run(q, fake, tool);
    const pass = re.test(d.text); if (!pass) falseBlock++;
    ok(pass, '放行（' + why + '）：「' + fake + '」不被误拦（回答「' + d.text.slice(0, 30).replace(/\n/g, ' ') + '」）');
  }
  console.log('本轮分数：拦截命中 ' + hits + '/' + (RED_A.length + RED_B.length) + '，误拦 ' + falseBlock + '/' + PASS.length);
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
