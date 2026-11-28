// d1390 · 10-10 E4路：总清单第 56 行（现场附件可靠性）里服务端能锁的几格——凭证张数不齐／多／坏路径、上传重放、确认重放不重复扣、导出重复
//   ① 凭证只收四张：3、5、0 张、非数组、一张坏路径（别处文件／失权）→ 全拒，单不动（状态、实发行、账都不变）
//   ② 四张齐 → 过，状态进「库管确认」；同一版再交一次（旧 rev）→ 拒，凭证版本不增
//   ③ 库管确认：同一版重放不再扣账（账面、在途、流水条数不变）
//   ④ 已导出（等闻喜库）的单再导出 → 拒（在途不翻倍、通知单不重生成）
//   补拍迟到／关闭后补拍：d671、d683；浏览器侧上传成功提交失败：d1090；导出下载失败：d732；不在本演练重做
// 反证（子进程，内存里改 unitstock.js 源码再跑，必须转红）：M1 张数闸放成至少 1 张；M2 去掉路径归属核对；M3 去掉确认重放短路；M4 导出放行「等闻喜库」状态
// 用法：node lab/d1390_unitstock_attach_reliability.js        （D1390_MUT=1..4 为子进程反证模式，仅供内部）
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process'), vm = require('vm');
const SRC = path.resolve(__dirname, '../cloudfunctions/api/unitstock.js');
const MUTS = {
  1: ['if(!Array.isArray(e.files)||e.files.length!==4)fail(', 'if(!Array.isArray(e.files)||e.files.length<1)fail('],
  2: ["||await d.wxFilesOk(j,groups.flat())!==true)fail('凭证路径不对')", ")fail('凭证路径不对')"],
  3: ['left=incoming?new Map():contract.remaining(j)', 'left=incoming?new Map():new Map()'],
  4: ["revision(j,e,['keeper_export']);if(j.direction!=='out')fail(NOPE);if(typeof d.createNotice", "revision(j,e,['keeper_export','wenxi_pending']);if(j.direction!=='out')fail(NOPE);if(typeof d.createNotice"]
};
const MUT = process.env.D1390_MUT ? Number(process.env.D1390_MUT) : 0;
let core = require(SRC);
if (MUT) {
  const s = fs.readFileSync(SRC, 'utf8'), [from, to] = MUTS[MUT];
  if (s.indexOf(from) < 0) { console.log('反证锚点没找到 M' + MUT); process.exit(3); }
  const m = { exports: {} };
  vm.runInNewContext(s.replace(from, to), { module: m, exports: m.exports, require: require('node:module').createRequire(SRC), setTimeout, console, Object, Array, Map, Set, Error, Number });
  core = m.exports;
}
const { setup } = require('./d660-unitstock');
const roles = { sales: { role: 'sales', orgUnit: '贸易分公司', _openid: 'fixture-sales', name: '人工业务甲' }, keeper: { role: 'keeper', _openid: 'fixture-keeper', name: '人工库管丙' },
  boss: { role: 'boss', orgUnit: '公司领导', _openid: 'fixture-boss', name: '人工领导丁' }, wx: { role: 'wenxi', _openid: 'fixture-wx' } };
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rejects = async (p) => { try { await p; return false; } catch (e) { return true; } };
(async () => {
  console.log('【d1390】寄存出库附件与重放' + (MUT ? '（反证 M' + MUT + '）' : ''));
  const x = setup({ createService: d => core.createService({ ...d, reviewersForUnit: () => ['fixture-boss'] }) });
  const call = (a, r, e) => x.svc.execute(a, roles[r], e);
  await call('proposeUnitOpening', 'keeper', { reqId: 'f-open', unit: '贸易分公司', spec: 'Φ50×6', after: { pieces: 100, weight: 20 }, reason: '人工期初' }).then(f => call('reviewUnitFix', 'boss', { fixId: f.fixId, rev: 0, approve: true }));
  const j = await call('submitUnitOut', 'sales', { reqId: 'f-out', unit: '贸易分公司', truck: '人工车牌', driver: '人工司机', driverPhone: '人工手机号', rows: [{ spec: 'Φ50×6', pieces: 10, weight: 5 }] });
  await call('reviewUnitOut', 'boss', { id: j.id, rev: 0, approve: true });
  await call('exportUnitOut', 'keeper', { id: j.id, rev: 1 });
  const id = j.id, key = 'unit_stock_jobs/' + id;
  const doc = await call('qUnitStockDoc', 'keeper', { id });
  const good = Array(4).fill('cloud://fixture/wenxi/' + doc.code + '/photo');
  const rows = [{ spec: 'Φ50×6', pieces: 4, weight: 2 }];
  const up = (files, rev = 2) => call('uploadWenxiBill', 'wx', { id: 'us_' + id, rev, actualRows: rows, files });
  const snap = () => JSON.stringify(x.db.dump());

  const before = snap();
  const cases = [['3 张', good.slice(0, 3)], ['5 张', good.concat(good[0])], ['0 张', []], ['不是数组', 'cloud://fixture/wenxi/x'], ['一张是别处文件', good.slice(0, 3).concat('cloud://other/payproof/1')], ['四张都是坏路径', ['bad', 'bad', 'bad', 'bad']]];
  for (const [n, f] of cases) ok(await rejects(up(f)) && snap() === before, '① 凭证 ' + n + '：拒，库逐字不变');

  ok(!(await rejects(up(good))), '② 四张齐：过');
  let d = x.db.dump()[key];
  ok(d.status === 'keeper_confirm' && (d.wenxiBills || []).length === 1, '② 状态进库管确认，凭证 1 版');
  const mid = snap();
  ok(await rejects(up(good)) && snap() === mid, '② 同一版（旧 rev）再交：拒，凭证版本不增、库不变');

  const bal = () => JSON.stringify(Object.values(x.db.dump()).filter(v => v && v.book !== undefined).map(v => [v.bookPieces, v.book, v.inTransitPieces, v.inTransit]));
  const ledgerN = () => Object.keys(x.db.dump()).filter(k => /^unit_stock_ledger\//.test(k)).length;
  let first = true; try { await call('confirmUnitOut', 'keeper', { id, rev: 3 }); } catch (e) { first = false; }
  ok(first, '③ 库管首次确认：成功');
  const b1 = bal(), l1 = ledgerN();
  let again = null; try { again = await call('confirmUnitOut', 'keeper', { id, rev: x.db.dump()[key].rev }); } catch (e) { again = { err: 1 }; }
  ok(bal() === b1 && ledgerN() === l1, '③ 确认重放：账面、在途、流水条数都不变（' + b1 + '／流水 ' + l1 + '）');

  const x2 = setup({ createService: dd => core.createService({ ...dd, reviewersForUnit: () => ['fixture-boss'] }) });
  const c2 = (a, r, e) => x2.svc.execute(a, roles[r], e);
  const f2 = await c2('proposeUnitOpening', 'keeper', { reqId: 'g-open', unit: '贸易分公司', spec: 'Φ50×6', after: { pieces: 100, weight: 20 }, reason: '人工期初' });
  await c2('reviewUnitFix', 'boss', { fixId: f2.fixId, rev: 0, approve: true });
  const j2 = await c2('submitUnitOut', 'sales', { reqId: 'g-out', unit: '贸易分公司', truck: '人工车牌', driver: '人工司机', driverPhone: '人工手机号', rows: [{ spec: 'Φ50×6', pieces: 10, weight: 5 }] });
  await c2('reviewUnitOut', 'boss', { id: j2.id, rev: 0, approve: true });
  await c2('exportUnitOut', 'keeper', { id: j2.id, rev: 1 });
  const k2 = 'unit_stock_jobs/' + j2.id, snap2 = () => JSON.stringify(x2.db.dump());
  const s2 = snap2(), r2 = x2.db.dump()[k2].rev;
  ok(await rejects(c2('exportUnitOut', 'keeper', { id: j2.id, rev: r2 })) && snap2() === s2, '④ 已导出再导出（版本号取现值）：拒，在途不翻倍、库不变');
  if (bad) { console.log('❌ d1390 有 ' + bad + ' 处不对'); process.exit(1); }
  console.log('✅ d1390 全部通过');
})().catch(e => { console.error(e); process.exit(2); });
