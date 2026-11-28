// d2055 · 2026-10-16 用户裁定 B：客户（guest）不开无痕。服务端忽略 incognito，照常留痕；其他岗位不变
//   m1 客户带 incognito:true：留痕没有 incog 标记，问句、意图、工具参数照常记
//   m2 公司领导带 incognito:true：仍是无痕（incog:true，问句与意图不落库）——其他岗位不变
//   m3 反证：D2055_REVERT=1 把 incogOn 换回「谁带都算」，必须红
const fs = require('fs');
if (process.env.D2055_REVERT === '1') {
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !/cloudfunctions\/ai\/index\.js$/.test(String(f))) return t;
    const a = "e.incognito === true && !(me && me.role === 'guest')";
    if (t.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(3); }
    return t.split(a).join('e.incognito === true');
  };
}
const { ai, S, as, seed, fake } = require('./d2050_common');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  seed(s => {
    s.users.push({ _id: 'g', _openid: 'o-g', name: '高超', role: 'guest', status: 'active', company: '立昂', phoneVerified: true });
    s.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, roleLimits: { guest: { calls: 50, tokens: 100000 } } }];
  });
  fake([{ say: '好的。' }, { say: '好的。' }], {});
  as('o-g');
  await ai.main({ action: 'assistant', question: '我的计划到哪一步了', incognito: true });
  const g = S.ailogs.filter(l => l.openid === 'o-g').pop() || {};
  ok(g.incog !== true, 'm1 客户的留痕没有 incog 标记');
  ok(JSON.stringify(g.calls || []).indexOf('我的计划到哪一步了') >= 0, 'm1b 客户的问句照常留痕');
  as('o-bT');
  await ai.main({ action: 'assistant', question: '随便问一句库存', incognito: true });
  const b = S.ailogs.filter(l => l.openid === 'o-bT').pop() || {};
  ok(b.incog === true, 'm2 领导带无痕仍是无痕');
  ok(JSON.stringify(b.calls || []).indexOf('随便问一句库存') < 0, 'm2b 领导无痕：问句不落库');
  console.log(bad ? '\n有失败 ' + bad : '\n全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
