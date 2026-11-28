// -*- coding: utf-8 -*-
// d7431 · 问1029-11：版本指针状态机（沿用 guardver 的发灰度／转全员／回滚）——
//  ①没有指针＝基线；②灰度只对名单（id 或姓名）、尾号内的人，其余仍走 active；③publish 要版本文档在、不是当前版、没被回滚过；
//  ④promote：next→active、旧 active→prev，灰度清空；⑤rollback：有灰度先撤灰度（版本进 rolled），没灰度退回 prev（没有 prev 就退回基线，已在基线则拒）；⑥被回滚的版本不能再发；
//  ⑦坏指针（版本号乱写、非对象）按基线走，不抛。
// 反证 D7431_MUT：rolled＝撤掉「回滚过不能再发」；tail＝撤掉尾号灰度，必须变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
const L = require('./d743x_lib');
L.boot();
const MUT = process.env.D7431_MUT || '';
const c = L.counter();
let TC = require(path.join(L.AI, 'toolcfg.js'));
if (MUT === 'rolled') TC = require(L.mutCopy(L.AI, 'toolcfg.js', "g.rolled.indexOf(q.ver) >= 0) return null;", "false) return null;", 'd7431'));
if (MUT === 'tail') TC = require(L.mutCopy(L.AI, 'toolcfg.js', "if (id && g.tails.indexOf(id.slice(-1).toLowerCase()) >= 0) return { ver: g.next, gray: true };", "", 'd7431'));
const has = () => true;
const me = (id, name) => ({ _id: id, name: name || '' });
c.ok(TC.pick(undefined, me('a')).ver === '' && TC.pick(null, null).ver === '' && TC.pick('x', me('a')).ver === '', '①没有指针／坏指针：基线（ver 空）');
c.ok(TC.pick({ active: 'bad', next: 'zz' }, me('a')).ver === '', '⑦指针里版本号乱写：当没有，不抛');
let p = TC.step({}, 'publish', { ver: 't1' }, has);
c.ok(!!p && p.next === 't1' && p.active === '', '③发灰度 t1：next=t1，active 仍空（基线）');
p = TC.step({ active: 't1' }, 'publish', { ver: 't2', tails: ['a', 'bad', 'C'], whitelist: ['u-x', '张三'] }, has);
c.ok(p && p.next === 't2' && JSON.stringify(p.tails) === '["a","c"]' && p.whitelist.length === 2, '③灰度尾号只收单个 16 进制字符并转小写（a、c），名单照收');
c.ok(TC.step({ active: 't1' }, 'publish', { ver: 't1' }, has) === null, '③发当前正在用的版本：拒');
c.ok(TC.step({}, 'publish', { ver: 't9' }, () => false) === null, '③版本文档不存在：拒');
c.ok(TC.step({}, 'publish', { ver: 'x1' }, has) === null && TC.step({}, 'bogus', {}, has) === null, '③版本号格式不对／动作不认：拒');
const ptr = { active: 't1', next: 't2', tails: ['a'], whitelist: ['u-x', '张三'] };
c.ok(TC.pick(ptr, me('u-x')).ver === 't2' && TC.pick(ptr, me('u-x')).gray === true, '②名单内（id）走 t2 并标灰度');
c.ok(TC.pick(ptr, me('u-q', '张三')).ver === 't2', '②名单内（姓名）走 t2');
c.ok(TC.pick(ptr, me('openid-xxxA')).ver === 't2', '②尾号 a（不分大小写）走 t2');
c.ok(TC.pick(ptr, me('u-other')).ver === 't1' && TC.pick(ptr, me('u-other')).gray === false, '②其余人仍走 active t1');
c.ok(TC.pick(ptr, null).ver === 't1', '②取不到人：走 active');
const pr = TC.step(ptr, 'promote', {}, has);
c.ok(pr && pr.active === 't2' && pr.prev === 't1' && pr.next === '' && pr.tails.length === 0 && pr.whitelist.length === 0, '④转全员：t2 成 active，旧 t1 进 prev，灰度清空');
c.ok(TC.step({ active: 't1' }, 'promote', {}, has) === null, '④没有灰度可转：拒');
const rb1 = TC.step(ptr, 'rollback', {}, has);
c.ok(rb1 && rb1.active === 't1' && rb1.next === '' && rb1.rolled.indexOf('t2') >= 0, '⑤有灰度先撤灰度：active 不动，t2 进 rolled');
const rb2 = TC.step(pr, 'rollback', {}, has);
c.ok(rb2 && rb2.active === 't1' && rb2.prev === '' && rb2.rolled.indexOf('t2') >= 0, '⑤没灰度退回 prev：active=t1，被退的 t2 进 rolled');
const rb3 = TC.step({ active: 't1' }, 'rollback', {}, has);
c.ok(rb3 && rb3.active === '' && rb3.rolled.indexOf('t1') >= 0, '⑤首版从基线转正后没有 prev：回滚退回代码基线，t1 进 rolled');
c.ok(TC.step({ active: '' }, 'rollback', {}, has) === null && TC.step(null, 'rollback', {}, has) === null, '⑤已经在基线、没灰度：回滚拒');
c.ok(TC.step(rb1, 'publish', { ver: 't2' }, has) === null, '⑥被回滚过的 t2 不能再发灰度');
c.ok(TC.step(rb2, 'publish', { ver: 't2' }, has) === null, '⑥被退回的 t2 也不能再发');
c.ok(!!TC.step(rb1, 'publish', { ver: 't3' }, has), '⑥换新版本 t3 照常能发');
c.ok(JSON.stringify(ptr) === JSON.stringify({ active: 't1', next: 't2', tails: ['a'], whitelist: ['u-x', '张三'] }), '入参指针没被改动（纯函数）');
if (!MUT) L.needRed(c, __filename, 'D7431_MUT', ['rolled', 'tail']);
c.end();
