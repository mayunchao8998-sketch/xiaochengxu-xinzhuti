// d328 · 2026-09-26 本机代码：审核 5bm 第 56 条（规格 §7.3）——lab 桩的事务：回调里抛任何错都回滚事务里写过的（真机就是这样），不只 tx.rollback()
// 回滚原地还原（演练手里拿着的对象引用照样对）；事务回调里经 db.collection（不经 tx）写的不在事务里，真机不回滚，这里也不回滚
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { S } = require('./load');
const db = require('wx-server-sdk').database();
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  console.log('\n【d328】桩事务回滚');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.t = [{ _id: 'a', n: 1 }, { _id: 'b', n: 1 }]; S.u = [];
  const refA = S.t[0];
  let thrown = '';
  try {
    await db.runTransaction(async tx => {
      await tx.collection('t').doc('a').update({ data: { n: 2 } });
      await tx.collection('t').where({ _id: 'b' }).update({ data: { n: 3 } });
      await tx.collection('t').add({ data: { _id: 'c', n: 9 } });
      await tx.collection('t').doc('b').remove();
      await db.collection('u').add({ data: { _id: 'outside', n: 1 } });   // 不经 tx：不在事务里
      throw new Error('业务拒绝（不是 tx.rollback）');
    });
  } catch (e) { thrown = e.message; }
  ok(thrown === '业务拒绝（不是 tx.rollback）', '（前提）事务回调抛的原错照样往外抛');
  ok(S.t.length === 2 && S.t.find(x => x._id === 'a').n === 1 && S.t.find(x => x._id === 'b').n === 1 && !S.t.some(x => x._id === 'c'), '★ 抛普通错：事务里改的、加的、删的全回到事务前（' + JSON.stringify(S.t) + '）');
  ok(refA === S.t.find(x => x._id === 'a') && refA.n === 1, '★ 原地还原：演练手里拿着的对象引用还是那一个');
  ok(S.u.length === 1, '事务回调里不经 tx 的写不回滚（真机同）');
  const r = await db.runTransaction(async tx => { await tx.collection('t').doc('a').update({ data: { n: 5 } }); tx.rollback('回滚值'); });
  ok(r === '回滚值' && S.t.find(x => x._id === 'a').n === 1, 'tx.rollback 照旧：回滚、返回给的值');
  await db.runTransaction(async tx => { await tx.collection('t').doc('a').update({ data: { n: 7 } }); });
  ok(S.t.find(x => x._id === 'a').n === 7, '正常提交的照旧写上');
  console.log(bad ? '\n❌ d328 有 ' + bad + ' 处不对' : '\n✅ d328 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
