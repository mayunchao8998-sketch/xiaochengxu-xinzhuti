// -*- coding: utf-8 -*-
// 问155-05：AI 调用留痕保留 90 天的清理（cloudfunctions/ai/index.js 每日批量末尾）。
//   读源码取出 RETAIN_DAYS 与清理那一行，放进桩 db 执行：89 天的留、91 天的删；
//   恰好 90 天：条件是 lt（严格小于），边界那条的 at 比截止时刻晚几毫秒或相等都不算早于截止，故留下（演练里钉住这个口径）。
//   反证用「读源码＋替换」造坏版本，不改真文件：RETAIN_DAYS 改 9999、删清理行、lt 改 gt，都必须变红。
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'index.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const DAY = 86400000, NOW = Date.UTC(2026, 9, 28, 12, 0, 0);

// 从源码里取清理行（含「await aiColl(C.logs).where(...lt(...RETAIN_DAYS...)).remove()」），没有返回 null
function cleanLine(src) {
  const m = src.match(/^[ \t]*await aiColl\(C\.logs\)\.where\(\{ at: db\(\)\.command\.lt\(new Date\(Date\.now\(\) - RETAIN_DAYS \* 86400000\)\) \}\)\.remove\(\)\.catch\(\(\) => \{\}\);/m);
  return m ? m[0] : null;
}
function retainOf(src) { const m = src.match(/^const RETAIN_DAYS = (\d+);/m); return m ? Number(m[1]) : null; }

// 桩 db：logs 集合里放若干 {_id, at}；where({at: {op,v}}).remove() 按 op 删
async function run(src) {
  const line = cleanLine(src), days = retainOf(src);
  const docs = [
    { _id: 'd89', at: new Date(NOW - 89 * DAY) },
    { _id: 'd91', at: new Date(NOW - 91 * DAY) },
    { _id: 'd90edge', at: new Date(NOW - 90 * DAY) },     // 恰好 90 天：等于截止时刻，lt 不删
    { _id: 'd1', at: new Date(NOW - 1 * DAY) },
    { _id: 'd400', at: new Date(NOW - 400 * DAY) }
  ];
  if (line === null || days === null) return { docs, ran: false, line, days };
  const cmp = { lt: (a, b) => a < b, gt: (a, b) => a > b };
  const aiColl = () => ({ where: q => ({ remove: () => { const c = q.at; for (let i = docs.length - 1; i >= 0; i--) if (cmp[c.op](docs[i].at.getTime(), c.v.getTime())) docs.splice(i, 1); return Promise.resolve({}); } }) });
  const db = () => ({ command: { lt: v => ({ op: 'lt', v }), gt: v => ({ op: 'gt', v }) } });
  const RealDate = Date, fakeNow = NOW;
  function FakeDate(...a) { return a.length ? new RealDate(...a) : new RealDate(fakeNow); }
  FakeDate.now = () => fakeNow;
  const fn = new Function('aiColl', 'db', 'C', 'RETAIN_DAYS', 'Date', 'return (async () => { ' + line.replace(/\.catch\(\(\) => \{\}\);$/, '.catch(() => {});') + ' })();');
  await fn(aiColl, db, { logs: 'ai_logs' }, days, FakeDate);
  return { docs, ran: true, line, days };
}
const ids = r => r.docs.map(d => d._id).sort().join(',');

(async () => {
  // 真源码
  const r = await run(SRC);
  ok(r.ran, '真源码里找到 RETAIN_DAYS 与清理行');
  ok(r.days === 90, 'RETAIN_DAYS 必须是 90，实为 ' + r.days);
  ok(ids(r).indexOf('d89') >= 0, '89 天的必须留');
  ok(ids(r).indexOf('d91') < 0, '91 天的必须删');
  ok(ids(r).indexOf('d400') < 0, '400 天的必须删');
  ok(ids(r).indexOf('d1') >= 0, '1 天的必须留');
  ok(ids(r).indexOf('d90edge') >= 0, '恰好 90 天（等于截止时刻）按 lt 留下');
  ok(ids(r) === 'd1,d89,d90edge', '清理后只剩 d1、d89、d90edge，实为 ' + ids(r));
  // 清理行在每日批量里、返回之前
  const iClean = SRC.indexOf(cleanLine(SRC) || '@@'), iRet = SRC.indexOf('return { day, bands: bands.length', iClean);
  ok(iClean > 0 && iRet > iClean && iRet - iClean < 400, '清理行紧挨在每日批量 return 之前');

  // 反证：读源码＋替换，不改真文件
  const bad1 = SRC.replace(/^const RETAIN_DAYS = 90;/m, 'const RETAIN_DAYS = 9999;');
  ok(bad1 !== SRC, '反证①造坏版本生效');
  const b1 = await run(bad1);
  ok(!(b1.days === 90 && ids(b1) === 'd1,d89,d90edge'), '反证①：RETAIN_DAYS=9999 必红');
  ok(ids(b1).indexOf('d91') >= 0, '反证①实测：9999 下 91 天的没被删');
  const line = cleanLine(SRC);
  const bad2 = SRC.replace(line, '');
  ok(bad2 !== SRC, '反证②造坏版本生效');
  const b2 = await run(bad2);
  ok(!b2.ran, '反证②：删掉清理行，找不到清理行必红');
  const bad3 = SRC.replace(line, line.replace('command.lt(', 'command.gt('));
  ok(bad3 !== SRC, '反证③造坏版本生效');
  const b3 = await run(bad3);
  ok(ids(b3) !== 'd1,d89,d90edge', '反证③：lt 改 gt 必红');
  const bad4 = SRC.replace(/^const RETAIN_DAYS = 90;/m, 'const RETAIN_DAYS = 30;');
  const b4 = await run(bad4);
  ok(ids(b4).indexOf('d89') < 0, '反证④：RETAIN_DAYS=30 时 89 天的被误删，与真版本结果不同必红');

  console.log('共 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
  process.exit(fail ? 1 : 0);
})();
