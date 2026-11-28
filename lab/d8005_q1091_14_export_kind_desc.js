// -*- coding: utf-8 -*-
// d8005 · 问1091-14：「导出某日出库明细」模型把 exportFile 的 kind 选成 outbill（提货申请单，逐张、要单号），兜底只答「没找到可以导提货申请单的单」。
//   线上原记录：11-10 两条「导出2026-11-10出库明细」，选的 exportFile／kind=outbill，40 秒超时兜底。层＝工具描述：kind 没有「每类是什么」的说明，模型只能靠英文枚举猜。
//   修法：exportFile 的 kind 参数写明每类含义（flow＝出入库流水表，要出库明细的文件选它；outbill＝逐张提货申请单；只看数用 getOutbound）。
//   1 交给模型的工具表里 exportFile.kind 带说明：出库明细→flow、outbill 是提货申请单
//   2 说明里指到 getOutbound（只看数不要文件）
//   3 反证：getOutbound 的描述没被动（仍写「问出了几车」；任一次请求的工具表里都算，且必须展开过）
//   4 反证：getOutbound 定义本身的描述没被动（不依赖补问是否发生）
//   稳定性（问1288）：原来只看最后一次请求的工具表，而补问次数随耗时变（拨钟固定后恒定），慢机器上第 1 次的表没有 getOutbound，3 会时红时绿；现拨钟＋看全部请求＋加 4
// 撤修 D8005_MUT=nodesc（去掉 kind 说明）→ 1、2 红。末行「共 N 项，通过 M，失败 K」。
'use strict';// -*- coding: utf-8 -*-
// d5982 · 问652-②点3：一问里让模型自己选工具最多 2 轮（CAP），第 3 轮起不再给工具，用已取数成文；收尾提示改为「上面已有查到的结果，请直接回答」，不再说「没查全」。
//   1 模型想连查 3 轮（getBizSummary、getSales、getStock）：只查前两轮，第 3 轮的 getStock 不查库；末次调用不带工具、收到「直接回答」提示且不含「没查全」
//   2 反证：模型只查 1 轮就成文：照常，没有收尾提示，不被截
//   3 反证：同一轮并行 3 个调用算 1 轮，三个都查
// 判分/闸影响：收尾不再要求回答声明「没查全」，所以「查询步数到限」不再自带免责句；闸里「数不齐」判据看的是回答数字有无出处，不看免责句，本批未改任何闸。
// 撤修 D5982_MUT=nocap（不封顶）→ 1 红。末行「共 N 项，通过 M，失败 K」。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
function hook(MUT, table) {
  if (!MUT) return;
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) {
    const t = rd.call(this, f, ...r); const m = table[MUT];
    if (!m) { console.log('未知撤修 ' + MUT); process.exit(3); }
    if (String(f) !== path.join(AI, m[0]) || typeof t !== 'string') return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修没生效：锚点不在'); process.exit(3); }
    hit = true; return t.replace(m[1], m[2]);
  };
  process.on('exit', () => { if (!hit) console.log('撤修没生效：没读到 ' + table[MUT][0]); });
}
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const fin = () => { console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0); };
const tc = (id, name, a) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(a || {}) } });
const say = (msgs, t) => ({ text: t, messages: msgs.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 1 } });
const call = (msgs, list, tag) => ({ text: '', messages: msgs.concat([{ role: 'assistant', content: '', tool_calls: list.map((a, i) => tc(tag + i, a[0], a[1])) }]), usage: { total_tokens: 1 } });

hook(process.env.D8005_MUT || '', { nodesc: ['assistant.js', "kind: { type: 'string', description: '导出哪一类：", "kind: { type: 'string', xdescription: '导出哪一类："] });
const H = require('./aieval/harness.js');
let seen = null;
const allSeen = [];   // 每次请求交给模型的工具表都留着：这一问会被程序补问 2 次，第 1 次的表里没有 getOutbound、补问后才展开（实测 3 次调用）；补问是否发生受耗时影响，只看最后一次会时红时绿（问1288 查出的那一次红）
// 补问次数随「这一问已用了多久」变：桩秒回时真钟只走几毫秒，补问时有时无（实测 1～3 次）。这里把钟冻住、每次请求固定走 5 秒，补问就恒为「第 2 次起带 getOutbound」，不再看机器快慢。
let clockOff = 0; const baseNow = Date.now(); Date.now = () => baseNow + clockOff;   // 钟完全冻住：只随请求次数走，磁盘慢、机器忙也不影响（问1288：只拨偏移时慢盘下仍会红）
const stub = async p => { seen = p.tools; allSeen.push(p.tools || []); clockOff += 5000; return say(p.messages, '好的'); };
(async () => {
  await H.runOnce({ id: 'd8005', who: 'o-a', q: '导出2026-11-10出库明细', history: [], seed: [] }, stub);
  const ef = (seen || []).map(t => t.function || t).find(t => t.name === 'exportFile');
  const kd = ef && ef.parameters && ef.parameters.properties && ef.parameters.properties.kind && ef.parameters.properties.kind.description || '';
  ok(/出库明细.{0,12}flow|flow.{0,30}出库明细/.test(kd) && /outbill＝逐张提货申请单/.test(kd), '1 kind 说明：出库明细→flow，outbill 是提货申请单 ← ' + kd.slice(0, 40));
  ok(/getOutbound/.test(kd), '2 只看数指到 getOutbound');
  const go = [].concat.apply([], allSeen).map(t => t.function || t).find(t => t.name === 'getOutbound');
  ok(!!go && /问出了几车/.test(go.description || ''), '3 反证：getOutbound 描述未动（任一次请求的工具表里都算）');
  const stat = require(path.join(AI, 'assistant.js')).TOOLS.getOutbound;
  ok(!!stat && /问出了几车/.test(stat.description || ''), '4 反证：getOutbound 定义本身的描述未动（不依赖补问是否发生）');
  fin();
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
