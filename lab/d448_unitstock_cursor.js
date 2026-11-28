'use strict';
// d448 · 单位寄存货分页游标：不带别单位的 _id，且能翻完（不漏行、不死循环）
const assert = require('node:assert/strict');
const { setup } = require('./d660-unitstock');
function seedQueries(db) {
  const direct = db.collection;
  db.command = { gt: value => ({ _gt: value }) };
  db.collection = col => ({ ...direct(col), where(filter) { let n = 0; return { orderBy() { return this; }, limit(v) { n = v; return this; },
    async get() { const data = Object.entries(db.dump()).filter(([k, v]) => k.startsWith(col + '/') && v._id > filter._id._gt).map(([k, v]) => v).sort((a, b) => a._id.localeCompare(b._id)); return { data: data.slice(0, n) }; } }; } });
}
const sales = { role: 'sales', orgUnit: '贸易分公司', _openid: 'fixture-sales' };
const keeper = { role: 'keeper', _openid: 'fixture-keeper', name: '人工库管' };
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('  ❌ ' + m); } };
async function walk(svc, me, action, limit, extra) {
  const ids = [], cursors = []; let cursor;
  for (let n = 0; n < 60; n++) {
    const r = await svc.execute(action, me, Object.assign({ limit }, extra || {}, cursor ? { cursor } : {}));
    r.rows.forEach(x => ids.push(x._id)); if (!r.nextCursor) return { ids, cursors, done: true };
    cursors.push(r.nextCursor); cursor = r.nextCursor;
  }
  return { ids, cursors, done: false };
}
(async () => {
  console.log('【d448】单位寄存货分页游标');
  const { svc, db } = setup(); seedQueries(db);
  // 本单位一行，后面跟别单位一行，再交替：每页 1 行，游标不许是别单位的 id
  // _id 按字典序真正交替：本、本、别、本、别、别、本、别、别（limit 2 时第一页凑满处后面同一批里还跟着别单位行）
  const U = '贸易分公司', V = '集采分公司';
  const spec = [['01', U], ['02', U], ['03', V], ['04', U], ['05', V], ['06', V], ['07', U], ['08', V], ['09', V]];
  spec.forEach(([k, u]) => db.seed('unit_stock_jobs', 'usj_' + k, { _id: 'usj_' + k, code: 'DW-RK-x', unit: u, direction: 'in', status: 'purchase_check', createdBy: 'fixture-sales', rows: [], logs: [] }));
  const other = new Set(spec.filter(x => x[1] === '集采分公司').map(x => 'usj_' + x[0]));
  for (const limit of [1, 2, 3, 100]) {
    const w = await walk(svc, sales, 'qUnitStockJobs', limit);
    ok(w.done, `limit ${limit}：翻得到底`);
    ok(JSON.stringify(w.ids) === JSON.stringify(['usj_01', 'usj_02', 'usj_04', 'usj_07']), `limit ${limit}：本单位 4 行不漏不重 ${JSON.stringify(w.ids)}`);
    ok(w.cursors.every(c => !other.has(c)), `limit ${limit}：游标里没有别单位 _id ${JSON.stringify(w.cursors)}`);
  }
  // 整批都被滤掉：后面一长串别单位，游标要往前走，且读完后收口
  for (let i = 0; i < 12; i++) db.seed('unit_stock_jobs', 'usj_z' + String(i).padStart(2, '0'), { _id: 'usj_z' + String(i).padStart(2, '0'), code: 'DW-RK-x', unit: '集采分公司', direction: 'in', status: 'purchase_check', createdBy: 'fixture-sales', rows: [], logs: [] });
  const w2 = await walk(svc, sales, 'qUnitStockJobs', 2);
  ok(w2.done && w2.ids.length === 4, '尾部全是别单位：照样翻完 ' + w2.ids.length + ' 行');
  for (let i = 0; i < 12; i++) other.add('usj_z' + String(i).padStart(2, '0'));
  ok(w2.cursors.every(c => !other.has(c)), '尾部全是别单位：游标仍不带别单位 id');
  // 库管看全部：行数、顺序照旧
  const k = await walk(svc, keeper, 'qUnitStockJobs', 5);
  ok(k.done && k.ids.length === spec.length + 12 && JSON.stringify(k.ids) === JSON.stringify(k.ids.slice().sort()), '库管翻完全部 ' + k.ids.length + ' 行、顺序不变');
  console.log(bad ? bad + ' 处不符' : '全部一致');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
