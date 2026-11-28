// -*- coding: utf-8 -*-
// d4652 · 问088补 L247 守则版本灰度与一键回滚（服务端）。
// 判什么：①没配置＝g0（现状不变），g0 的守则原文与不传版本逐字相同；②灰度：名单内、尾号命中的人用新版，其余用当前版；
//   ③发布只认已注册的版本；④转全员后 prev 记上一版；⑤一键回滚：有灰度先撤灰度，没灰度退回上一版，没得退返回 null（不乱改）；
//   ⑥守则总长不许变长：变短的替换生效，变长的版本原样不动（守则不加长）；⑦接线：aiCfg 带出、回答前选版、留痕记 gv、setAiConfig 有 guardOp、运维配置页可读、7 处 agentSystem 都带 gv。
// 先红后绿：MUT=grow 去掉「不许变长」硬卡，⑥必红；MUT=tail 让尾号灰度失效，②必红。末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const L = require('./lib_d313x');
L.mutate({
  grow: ['cloudfunctions/ai/guardver.js', 'return len(out) <= len(lines) ? out : lines;', 'return out;'],
  tail: ['cloudfunctions/ai/guardver.js', "if (id && g.tails.indexOf(id.slice(-1).toLowerCase()) >= 0) return g.next;", ''],
});
const fs = require('fs'), path = require('path');
require('./load');
const GV = require('../cloudfunctions/ai/guardver.js');
const asst = require('../cloudfunctions/ai/assistant.js');
const me = { _id: 'u_ab3c', name: '甲', role: 'boss' };
L.ok(GV.pick(undefined, me) === 'g0' && GV.pick({}, me) === 'g0' && GV.pick('乱', me) === 'g0', '1 没配置或配置坏＝g0');
const base = asst.agentSystem(me), withG0 = asst.agentSystem(me, { gv: 'g0' }), withNone = asst.agentSystem(me, { gv: 'g99' });
L.ok(base === withG0 && base === withNone, '1b g0／不认识的版本：守则与现状逐字相同');
GV.VERSIONS.g1 = { replace: {} }; GV.VERSIONS.g2 = { replace: {} };
let st = GV.step({ active: 'g0' }, 'publish', { ver: 'g1', tails: ['C', 'x'], whitelist: ['u_yang', '运维乙'] });
L.ok(st && st.next === 'g1' && st.tails.length === 1 && st.tails[0] === 'c' && st.whitelist.length === 2, '2 发布灰度：尾号只收单个十六进制字符，名单收下');
L.ok(GV.pick(st, { _id: 'u_yang' }) === 'g1' && GV.pick(st, { _id: 'x', name: '运维乙' }) === 'g1', '2a 名单内（账号或姓名）用新版');
L.ok(GV.pick(st, { _id: 'u_ab3c' }) === 'g1' && GV.pick(st, { _id: 'u_ab3d' }) === 'g0', '2b 尾号命中用新版，不命中用当前版');
L.ok(GV.step(st, 'publish', { ver: 'g7' }) === null && GV.step(st, 'publish', { ver: 'g0' }) === null, '3 发布只认已注册且非当前的版本');
const pr = GV.step(st, 'promote');
L.ok(pr.active === 'g1' && pr.prev === 'g0' && pr.next === '' && GV.pick(pr, me) === 'g1' && GV.step(pr, 'promote') === null, '4 转全员：prev 记上一版，没灰度不能再转');
const rb1 = GV.step(st, 'rollback'), rb2 = GV.step(pr, 'rollback');
L.ok(rb1.next === '' && rb1.active === 'g0' && GV.pick(rb1, { _id: 'u_yang' }) === 'g0', '5 回滚（灰度中）：撤灰度，名单内的人也回当前版');
L.ok(rb2.active === 'g0' && rb2.prev === '' && GV.pick(rb2, me) === 'g0' && GV.step(rb2, 'rollback') === null, '5b 回滚（已全员）：退回上一版；没得退返回 null');
// 守则不加长
const lines = ['甲甲甲甲', '乙乙乙乙', '丙丙丙丙'];
L.ok(GV.apply(lines, 'g1', { g1: { replace: { 1: '短' } } }).join('') === '甲甲甲甲短丙丙丙丙', '6 变短的替换生效');
L.ok(GV.apply(lines, 'g1', { g1: { replace: { 1: '乙乙乙乙乙乙' } } }) === lines, '6b 变长的版本原样不动（守则不加长）');
GV.VERSIONS.g1 = { replace: { 3: '' } };
const sysG1 = asst.agentSystem(me, { gv: 'g1' });
L.ok(sysG1.length < base.length && sysG1 !== base, '6c 真走 agentSystem：变短的版本生效，总长不增');
GV.VERSIONS.g2 = { replace: { 3: base.split('\n')[3] + '加长加长' } };
L.ok(asst.agentSystem(me, { gv: 'g2' }) === base, '6d 真走 agentSystem：变长的版本不生效');
// 接线
const idx = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
const sys = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/assistant.js'), 'utf8');
const sites = (idx.match(/asst\.agentSystem\(me, \{/g) || []).length, withGv = (idx.match(/asst\.agentSystem\(me, \{ gv: ctx\.gv,/g) || []).length;
const wired = t => /guardVer: require\('\.\/guardver\.js'\)\.normalize\(c\.guardVer\)/.test(t) && /ctx\.gv = require\('\.\/guardver\.js'\)\.pick\(cfg\.guardVer, me\)/.test(t) && /ctx\.gv \? \{ gv: ctx\.gv \} : \{\}/.test(t)
  && /guardOp/.test(t) && /guardVer: me\.role === 'admin' \? c\.guardVer : undefined/.test(t);
L.ok(wired(idx), '7 index.js 接线：aiCfg 带出、回答前选版、留痕记 gv、setAiConfig 有 guardOp、配置页只给运维');
L.ok(sites >= 7 && sites === withGv, '7b 所有 agentSystem 调用都带 gv（' + withGv + '/' + sites + '）');
L.ok(/guardver\.js'\)\.apply\(\[/.test(sys) && /\], opts && opts\.gv\)\.join/.test(sys), '7c assistant.agentSystem 按版本改行');
L.ok(!wired(idx.replace(/ctx\.gv \? \{ gv: ctx\.gv \} : \{\}/, '')) && !wired(idx.replace(/guardOp/g, 'xx')), '7d 反证：去掉留痕或 guardOp，接线判据变红');
L.done(__filename, { grow: 1, tail: 1 });
