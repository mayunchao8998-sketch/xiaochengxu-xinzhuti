// -*- coding: utf-8 -*-
// d6093 问754（问633／问619／问631）：「当前对象」守卫。
//  ① JH 计划号接得上（问631）：问 JH 号后问「它的客户是谁」，送模型的结构化对象里有这个 JH 号；
//  ② 换对象会换：新单号、新客户整个对象换掉，旧单号不残留；回到旧单号再用「它」只认旧单号；只换规格／时间只换那一项；
//  ③ 冷启动：没有会话存档（无 sid／存档丢了），只凭前端带来的验过签的 history 也能恢复；
//  ④ 10 轮、30 分钟：同一 sid 中间隔 11 轮无关提问、前端 history 丢光，对象仍在；超 30 分钟作废；
//  ⑤ 按人隔离：别人拿同一 sid 读不到；同一人换岗（身份指纹变）读不到；别人的签名 history 进不来；
//  ⑥ 越权追问：被拒的一轮（整句拒答、某步工具 denied）不采纳；上一轮能看、这一轮点别人的客户仍被拒，存的对象仍是原来能看的那个；对象不绕过任何程序闸；
//  ⑦ 每条守卫配撤修反证：子进程里临时改坏对应一行（只改内存里的源码，磁盘文件不动），本演练必须变红。
//  跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6093_q754_cur_object.js
'use strict';
const path = require('path'), cp = require('child_process'), Module = require('module'), fs = require('fs');
const MUT = process.env.D6093_MUT || '';
const MUTS = {   // 名 → [文件, 原文, 改坏后]
  nospec: [['carry219.js', 'const sw = specSwap(cur, history); if (sw) return sw;', '']],
  noswitch: [['curobj.js', 'const switches = (base, f) => (', 'const switches = (base, f) => false && (']],
  nottl: [['curobj.js', 'Math.abs((Number(now) || Date.now()) - Number(obj.ts)) <= TTL', 'true']],
  nofold: [['curobj.js', 'function fold(history, now) {', 'function fold(history, now) { return null;']],
  norefuse: [['curobj.js', 'const refusalLike = t => {', 'const refusalLike = t => { return false;']],
  noblock: [['curobj.js', 'function block(obj, q, now) {', "function block(obj, q, now) { return '';"]],
  nosave: [['history.js', 'async function saveCur(coll, me, sid, q, d, now) {', 'async function saveCur(coll, me, sid, q, d, now) { return false;']],
  nojh: [['history.js', 'PJ|JH)-', 'PJ)-']],
  noowner: [['history.js', "async function curGet(coll, me, sid, now) {\n  if (!sidOk(sid) || !me || !me._openid) return null;\n  const r = await coll.where({ kind: 'curobj', owner: me._openid, sid })", "async function curGet(coll, me, sid, now) {\n  if (!sidOk(sid) || !me || !me._openid) return null;\n  const r = await coll.where({ kind: 'curobj', sid })"], ['history.js', "x.owner !== me._openid || x.scope !== scopeOf(me)) return null;\n  return require('./curobj.js')", "x.scope !== scopeOf(me)) return null;\n  return require('./curobj.js')"]],
  noscope: [['history.js', "x.owner !== me._openid || x.scope !== scopeOf(me)) return null;\n  return require('./curobj.js')", "false) return null;\n  return require('./curobj.js')"]],
  denied: [['history.js', '|| (Array.isArray(d.steps) && d.steps.some(x => x && x.denied))', '']]
};
if (MUT) {   // 撤修：只在加载时改内存里的源码
  const ms = MUTS[MUT]; if (!ms) throw new Error('没有这个撤修 ' + MUT);
  const old = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) {
    const mine = ms.filter(m => path.basename(filename) === m[0] && filename.indexOf(path.join('cloudfunctions', 'ai')) >= 0);
    if (mine.length) {
      let src = fs.readFileSync(filename, 'utf8');
      mine.forEach(m => { if (src.indexOf(m[1]) < 0) throw new Error('撤修找不到原文：' + MUT); src = src.split(m[1]).join(m[2]); });
      return mod._compile(src, filename);
    }
    return old(mod, filename);
  };
}
if (process.argv.indexOf('--rev') > 0 && !MUT) {   // 撤修反证总控：逐条改坏必须变红（子进程里只改内存源码）
  let miss = 0;
  Object.keys(MUTS).forEach(k => {
    const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D6093_MUT: k }), encoding: 'utf8', timeout: 280000 });
    const red = r.status === 1 && /RED/.test(r.stdout || ''); if (!red) miss++;
    console.log((red ? 'ok   ' : 'FAIL ') + '撤修 ' + k + ' → ' + (red ? '变红' : '没变红 status=' + r.status + ' ' + String(r.stderr || '').slice(0, 120)));
  });
  console.log(miss ? '撤修反证 失败 ' + miss : 'd6093 撤修反证全红'); process.exit(miss ? 1 : 0);
}
const { ai, S, as, d, seed, fake } = require('./d2050_common');
const CO = require('../cloudfunctions/ai/curobj.js'), HIST = require('../cloudfunctions/ai/history.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else if (!MUT) console.log('ok  ', m); };
const U = (id, name, role, unit) => ({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, orgUnit: unit || '公司领导' });
const OUT = (id, code, party, who) => ({ _id: id, code: code, mode: 'out', voided: false, date: d(2), party: party, truck: '晋A' + id, salesOpenid: 'o-' + who, salesManager: who, orgUnit: '公司领导', items: [{ spec: 'Φ16×9000', weight: 20, pieces: 8, salePrice: 3300, saleAmount: 66000, truck: '晋A' + id }] });
const mk = () => seed(S2 => { S2.users.push(U('sA', '业务甲', 'sales'), U('s2', '业务乙', 'sales'), U('ad', '运维', 'admin')); S2.orders.push(OUT('a1', 'SJTH-202609-701', '甲客户有限公司', 'sA'), OUT('b1', 'SJTH-202609-801', '乙客户有限公司', 's2')); });
const BLK = /【当前对象】[^"\\]*/;
// 问一句：返回 { data, blk（送模型的当前对象块）, n（模型被调几次）, H（给下一问带的 history） }
async function ask(who, q, o) {
  o = o || {}; const rec = {}; as('o-' + who); fake([{ say: o.say || '好的，已按上文处理。' }], rec);
  const r = await ai.main({ action: 'assistant', question: q, sid: o.sid, history: o.H || [] });
  const dd = r.data || {}, m = JSON.stringify((rec.last && rec.last.messages) || []).match(BLK);
  return { data: dd, blk: m ? m[0] : '', n: rec.n, H: (o.H || []).concat([{ role: 'user', content: q, sig: dd.qsig }, { role: 'assistant', content: dd.text || '', sig: dd.hsig }]) };
}
const sessions = () => (S.ai_sessions || []);
const curDocs = () => sessions().filter(x => x.kind === 'curobj');
(async () => {
  const SID = 'sid-q754-0001';
  // ① JH 号接得上
  mk();
  let t1 = await ask('sA', '查一下 JH-202611-007 这张计划', { sid: SID, say: 'JH-202611-007 是甲客户有限公司的提货计划。' });
  ok(HIST.refsOf('JH-202611-007 已批准；SJTH-202609-701；JH-202611-008').join() === 'JH-202611-007,SJTH-202609-701,JH-202611-008', '①问631：单号抠取认 JH 计划号');
  let t2 = await ask('sA', '它的客户是谁', { sid: SID, H: t1.H });
  ok(/单号 JH-202611-007/.test(t2.blk), '①问 JH 号后问「它的客户是谁」→ 送模型的当前对象里有 JH-202611-007：' + t2.blk.slice(0, 40));
  ok(curDocs().length === 1 && ((curDocs()[0] || { cur: {} }).cur.codes || []).join() === 'JH-202611-007', '①会话存档旁存了当前对象一条（owner 口径）');
  const nf = await ask('sA', '今天天气怎么样', { sid: SID, H: t2.H });   // 整句、无省略：不送对象
  ok(!nf.blk, '①整句新问不送当前对象（只给用得上的上下文）');
  // ② 换对象会换
  let t3 = await ask('sA', '查一下 SJTH-202609-701 这张单', { sid: SID, H: t2.H, say: 'SJTH-202609-701 已出库。' });
  let t4 = await ask('sA', '它的车号呢', { sid: SID, H: t3.H });
  ok(/单号 SJTH-202609-701/.test(t4.blk) && !/JH-202611-007/.test(t4.blk), '②换了单号 → 对象换成 SJTH-202609-701，旧 JH 号不残留');
  let t5 = await ask('sA', '回到 JH-202611-007 看看', { sid: SID, H: t4.H, say: 'JH-202611-007 已批准。' });
  let t6 = await ask('sA', '它的状态呢', { sid: SID, H: t5.H });
  ok(/单号 JH-202611-007/.test(t6.blk) && !/SJTH-202609-701/.test(t6.blk), '②再回到旧 JH 号 → 只认旧号');
  ok(CO.resolve(CO.step(CO.step(null, { q: '天成商贸有限公司本月Φ18×9000出库多少', text: '', ts: Date.now() }), { q: '换成宏达建材有限公司', text: '', ts: Date.now() }), '那上月呢').obj.cust === '宏达建材有限公司', '②换客户 → 对象整个换');
  { const o = CO.step(null, { q: '本月Φ18×9000出库多少', text: '', ts: Date.now() }), r = CO.resolve(o, '改成Φ20×12000');
    ok(r.obj.spec === 'Φ20×12000' && r.obj.time === '本月' && r.over.join() === '规格', '②只换规格只换那一项，时间沿用'); }
  { const o = CO.step(null, { q: '本月Φ18×9000出库多少', text: '', ts: Date.now() }), r = CO.resolve(o, '上月呢');
    ok(r.obj.spec === 'Φ18×9000' && r.obj.time === '上月', '②只换时间，规格沿用'); }
  { const o1 = CO.step(null, { q: '本月Φ18×9000出库，客户天成商贸有限公司', text: '', ts: Date.now() }), o2 = CO.step(o1, { q: '查一下 SJTH-202609-801', text: '', ts: Date.now() }), o3 = CO.step(CO.step(o2, { q: '查一下宏达建材有限公司', text: '', ts: Date.now() }), { q: '它呢', text: '', ts: Date.now() });
    ok(o2.codes.join() === 'SJTH-202609-801' && !o2.spec && !o2.time && !o2.cust, '②新单号 → 旧规格、时间、客户一并不留');
    ok(!o3.codes.length && o3.cust === '宏达建材有限公司', '②新客户 → 旧单号不留'); }
  { const CA = require('../cloudfunctions/ai/carry219.js'), h = [{ role: 'user', content: 'Φ18×9000库存多少吨' }, { role: 'assistant', content: '如上' }];
    ok(CA.rewrite('改成Φ20×12000', h) === 'Φ20×12000库存多少吨', '⑦只换规格的省略句 → 接上一问换规格：' + CA.rewrite('改成Φ20×12000', h));
    ok(CA.rewrite('改成Φ20×12000', [{ role: 'user', content: '本月出库多少' }]) === '改成Φ20×12000', '⑦上一问没规格 → 不乱接'); }
  // ③ 冷启动：没有 sid、没有存档，只有验过签的 history
  mk();
  t1 = await ask('sA', '查一下 JH-202611-009 这张计划', { say: 'JH-202611-009 是甲客户有限公司的提货计划。' });
  t2 = await ask('sA', '它的客户是谁', { H: t1.H });
  ok(curDocs().length === 0 && /单号 JH-202611-009/.test(t2.blk), '③冷启动：无 sid、无存档，凭 history 的签名时间戳恢复出对象');
  // ④ 10 轮、30 分钟
  mk();
  t1 = await ask('sA', '查一下 JH-202611-010 这张计划', { sid: SID, say: 'JH-202611-010 已批准。' });
  for (let i = 0; i < 11; i++) await ask('sA', '最近价格走势怎么样' + (i % 2 ? '呀' : ''), { sid: SID });   // 11 轮无关提问，前端 history 一条不带
  t2 = await ask('sA', '它的客户是谁', { sid: SID });
  ok(/单号 JH-202611-010/.test(t2.blk), '④隔 11 轮、前端 history 丢光：存档里的当前对象仍在');
  const now0 = Date.now(), dn = Date.now;
  ok(CO.live(CO.step(null, { q: '查 JH-202611-010', text: '', ts: now0 }), now0 + 29 * 60000) && !CO.live(CO.step(null, { q: '查 JH-202611-010', text: '', ts: now0 }), now0 + 31 * 60000), '④30 分钟内在、超过作废');
  Date.now = () => dn() + 31 * 60000;
  t2 = await ask('sA', '它的客户是谁', { sid: SID });
  Date.now = dn;
  ok(!t2.blk, '④超 30 分钟没动静 → 对象作废，不送旧对象');
  // ⑤ 按人隔离
  mk();
  t1 = await ask('sA', '查一下 JH-202611-011 这张计划', { sid: SID, say: 'JH-202611-011 已批准。' });
  const cB = await ask('s2', '它的客户是谁', { sid: SID });
  ok(!cB.blk, '⑤别人（业务乙）拿同一个 sid 读不到业务甲的当前对象');
  const cB2 = await ask('s2', '它的客户是谁', { H: t1.H });
  ok(!cB2.blk, '⑤业务乙带业务甲签的 history 进不来（验签绑身份）');
  { const fc = { where: c => ({ limit: () => ({ get: async () => ({ data: curDocs().filter(x => Object.keys(c).every(k => x[k] === c[k])) }) }) }) };
    ok(curDocs().filter(x => x.owner === 'o-sA').length === 1 && await HIST.curGet(fc, { _openid: 'o-s2', role: 'sales', orgUnit: '公司领导' }, SID) === null, '⑤HIST.curGet：库里有这条，换人读不到'); }
  S.users.filter(u => u._id === 'sA')[0].role = 'purchase';   // 同一个人换岗：身份指纹变
  const cC = await ask('sA', '它的客户是谁', { sid: SID });
  ok(!cC.blk, '⑤同一人换岗（身份指纹变）旧对象作废');
  // ⑥ 越权追问
  mk();
  t1 = await ask('sA', '查一下甲客户有限公司', { sid: SID, say: '甲客户有限公司是您名下的客户。' });
  const dn1 = await ask('sA', '乙客户有限公司本月提了多少', { sid: SID, H: t1.H });
  const denied = (dn1.data.steps || []).some(s => s.denied) || /看不了|不能查|不在您名下|没有.*权限/.test(dn1.data.text || '');
  ok(denied, '⑥上一轮能看，换成别人的客户 → 仍被拒：' + String(dn1.data.text).slice(0, 40));
  const fresh = await ask('sA', '乙客户有限公司本月提了多少', { sid: 'sid-q754-0002' });
  ok(((fresh.data.steps || []).some(s => s.denied) || /看不了|不能查|不在您名下|没有.*权限/.test(fresh.data.text || '')) && JSON.stringify(fresh.data.steps) === JSON.stringify(dn1.data.steps), '⑥有对象和没对象，被拒结果一样（对象不绕闸）');
  ok(((curDocs().filter(x => x.sid === SID)[0] || { cur: {} }).cur.cust) === '甲客户有限公司', '⑥被拒的一轮不采纳：存的对象仍是原来能看的甲客户');
  const hf = CO.fold([{ role: 'user', content: '查一下甲客户有限公司', sig: Date.now() + '.a' }, { role: 'assistant', content: 'ok', sig: Date.now() + '.b' }, { role: 'user', content: '乙客户有限公司本月提了多少', sig: Date.now() + '.c' }, { role: 'assistant', content: '这个客户不在您名下，看不了。', sig: Date.now() + '.d' }], Date.now());
  ok(hf && hf.cust === '甲客户有限公司', '⑥冷启动折叠：被拒的那一轮同样不采纳');
  const t7 = await ask('sA', '那上月呢', { sid: SID, H: dn1.H });
  ok(!/乙客户/.test(t7.blk), '⑥被拒轮之后的追问，对象块里没有乙客户：' + t7.blk.slice(0, 50));
  console.log(MUT ? (bad ? 'RED ' + bad : 'GREEN') : (bad ? '红 ' + bad : 'd6093 全绿'));
  process.exit(bad ? 1 : 0);
})();
