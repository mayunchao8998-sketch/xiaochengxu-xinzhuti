// -*- coding: utf-8 -*-
// d4654 · 问088补 L332 服务端记 voice：语音提问的回合在历史存档里带 voice:true，普通提问不带；日志记录原本就带。
// 判什么：①history.save 传 voice:true → 回合带 voice；②不传／传假值 → 不带；③追加第二回合各自独立；④index.js 把 e.voice 传给 HIST.save；
//   ⑤撤修反证：turnOf 不再写 voice、index 不再传 voice，各自必须变红。末行「共 N 项，通过 M，失败 K」。
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const CF = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const rd = p => fs.readFileSync(p, 'utf8');
const rq = m => m.charAt(0) === '.' ? require(path.join(CF, m)) : require(m);
const load = src => { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, rq); return m.exports; };
const mkColl = rows => ({
  where: q => ({ limit: () => ({ get: async () => ({ data: rows.filter(r => r.openid === q.openid && r.sid === q.sid) }) }), orderBy: () => ({ limit: () => ({ get: async () => ({ data: rows.filter(r => r.openid === q.openid) }) }) }) }),
  add: async ({ data }) => { rows.push(Object.assign({ _id: 'n' + rows.length }, data)); },
  doc: id => ({ update: async ({ data }) => { Object.assign(rows.find(r => r._id === id), data); }, remove: async () => { rows.splice(rows.findIndex(r => r._id === id), 1); } })
});
const me = { _openid: 'o1', role: 'boss', company: 'A' };
const hsrc = rd(path.join(CF, 'history.js')), isrc = rd(path.join(CF, 'index.js'));
async function run(H) {
  const rows = []; const c = mkColl(rows);
  await H.save(c, me, 'sess10000001', '查库存', { text: '库存 3 吨。' }, { voice: true });
  await H.save(c, me, 'sess10000001', '再查一次', { text: '还是 3 吨。' }, {});
  await H.save(c, me, 'sess10000001', '第三次', { text: '好。' }, { voice: 'yes' });
  return rows.filter(r => r.kind !== 'curobj')[0].turns;   // 问754 起同集合先写一行当前对象（kind:curobj），回合行要跳过它
}
(async () => {
  const t = await run(load(hsrc));
  ok(t[0].voice === true, '1 语音提问的回合带 voice:true');
  ok(!('voice' in t[1]), '2 普通提问的回合不带 voice');
  ok(!('voice' in t[2]), '3 非 true 的假值（字符串）不算语音');
  ok(/voice: e\.voice === true/.test(isrc) && /HIST\.save\(/.test(isrc), '4 index.js 把 e.voice 传给 HIST.save');
  ok(/e && e\.voice === true \? \{ voice: true \}/.test(isrc), '5 日志记录同样记 voice');
  const bad1 = await run(load(hsrc.replace("voice === true ? { voice: true } : {}", "{}")));
  ok(!('voice' in bad1[0]), '6 撤修反证：turnOf 不写 voice 时第 1 项会变红');
  ok(!/voice: e\.voice === true/.test(isrc.replace('voice: e.voice === true', 'x')), '7 撤修反证：index 不传 voice 时第 4 项会变红');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
