// d1154 · 2026-10-10 F 路（核2「qFlow 翻页」③）：其他读流水的口子照旧、不错位。
//   ① 我的页 · 物采「本月入库」合计：原来 page 0,1,2… skip 翻完整月——翻到一半封存一张，后面整体上挪一格，漏算一张；
//      改按游标翻、按 _id 去重；50 批还没到底明说没读全（出重试行），不拿半截数当合计。
//   ② 老调用（只带 page、不带 cur）仍回数组，内部按游标走到第 page 页（不用 skip），与游标第 page+1 页一致。
//   ③ 翻页位置不对（cur / until 形状坏）一律拒；周报 E 跨月下钻的 ids 路仍回数组、权限照旧（业务经理只见本人、分公司领导按单位）。
// 反证：M1 我的页超 50 批静默当合计 → m3 红；M2 老调用撤游标逐页走（停在首页）→ l1 红；M3 撤 cur 形状校验 → b1 红。
const H = require('./_flowcur');
const { ok, O, U, reset, q, RANGE, idsOf, dupOf, S, T0, as, api, tick, API, MINE } = H;
const { mkPage } = require('./mpload');

function minePage(openid, role, hook) {
  globalThis.wx._store = { user_role: role };
  const calls = [];
  const pg = mkPage('pages/mine/index.js', { call: async (a, d) => {
    if (a !== 'qFlow') return a === 'qPageBoot' ? {} : [];
    const dd = Object.assign({}, d || {}, RANGE);   // 本月口径按演练数据的月份
    calls.push(dd);
    if (hook) await hook(calls.length);
    as(openid); const r = await api.main(Object.assign({ action: a }, dd));
    if (!r || !r.ok) throw new Error((r && r.msg) || a + ' 失败');
    return r.data;
  }, alert: () => {}, modal: () => {} });
  pg.calls = calls;
  return pg;
}
const settle = async () => { for (let i = 0; i < 200; i++) await tick(); };

async function main() {
  // —— ① 我的页：读完第 1 批后封存其中一张（F040）——原 skip 下后面整体上挪一格，F024 漏算 ——
  const seedIn = n => { const os = []; for (let i = 0; i < n; i++) os.push(O(i, { mode: 'in', totalWeight: 1 })); reset([U('p', 'purchase')], os); };
  seedIn(45);
  const m = minePage('o-p', 'purchase', n => { if (n === 2) S.orders.find(x => x._id === 'F040').todoSealed = true; });
  m.loadPurchaseView(); await settle();
  ok('m1', m.data.pHeroTons === '45.000' && !m.data.pErr && m.calls.every(c => 'cur' in c && !('page' in c)), '★ 本月入库 45 张都算上（F040 读到时还没封存，F024 不漏）＝45.000 吨（得 ' + m.data.pHeroTons + '；' + m.calls.length + ' 次请求）');
  ok('m2', m.calls.length === 3, '按游标 3 批读完（得 ' + m.calls.length + '）');
  // 超 50 批：服务端一直说还有
  const m3 = mkPage('pages/mine/index.js', { call: async (a, d) => (a === 'qFlow' ? { list: [{ _id: 'Z' + ((d.cur && d.cur.id) || '0') + 'x', mode: 'in', totalWeight: 1 }], hasMore: true, next: { t: 1, id: 'Z' + ((d.cur && d.cur.id) || '0') + 'x' } } : (a === 'qPageBoot' ? {} : [])), alert: () => {}, modal: () => {} });
  m3.loadPurchaseView(); await settle();
  ok('m3', m3.data.pHeroTons === '—' && !!m3.data.pErr, '★ 50 批还没到底：数字位出「—」、给重试行，不拿半截当合计（得 ' + m3.data.pHeroTons + '；' + (m3.data.pErr || '无重试行') + '）');

  // —— ② 老调用（page）——
  const seed = () => { const os = []; for (let i = 0; i < 45; i++) os.push(O(i)); reset([U('a', 'admin'), U('s', 'sales', { orgUnit: '贸易分公司' }), U('b', 'boss', { orgUnit: '铸造分公司' })], os); };
  seed();
  const c0 = await q('o-a', Object.assign({ cur: null }, RANGE)), c1 = await q('o-a', Object.assign({ cur: c0.data.next }, RANGE));
  const l1 = await q('o-a', Object.assign({ page: 1 }, RANGE)), l0 = await q('o-a', Object.assign({}, RANGE));
  ok('l1', l1.ok && Array.isArray(l1.data) && idsOf(l1.data).join(',') === idsOf(c1.data.list).join(','), '★ 老调用 page:1 回数组，与游标第 2 页一致（得 ' + (l1.ok && Array.isArray(l1.data) ? idsOf(l1.data)[0] + '…' + l1.data.length + ' 张' : '非数组') + '）');
  ok('l2', l0.ok && Array.isArray(l0.data) && idsOf(l0.data).join(',') === idsOf(c0.data.list).join(','), '老调用不带 page＝首页数组');
  const l9 = await q('o-a', Object.assign({ page: 9 }, RANGE)), l50 = await q('o-a', Object.assign({ page: 50 }, RANGE));
  ok('l3', l9.ok && Array.isArray(l9.data) && !l9.data.length && l50.ok && Array.isArray(l50.data) && !l50.data.length, '翻过头 / 超 50 页回空数组');

  // —— ③ 形状校验、ids 路 ——
  const bad = [{ cur: { t: 'x', id: 'F001' } }, { cur: { t: 1, id: 7 } }, { cur: [1] }, { cur: 'F001' }, { cur: null, until: { t: -1, id: 'F001' } }, { cur: { t: 1, id: 'x'.repeat(65) } }];
  const br = [];
  for (const b of bad) br.push(await q('o-a', Object.assign({}, RANGE, b)));
  ok('b1', br.every(r => !r.ok && r.msg === '翻页位置不对'), '★ 游标形状不对一律拒「翻页位置不对」（' + br.map(r => r.ok ? '放行' : r.msg).join('、') + '）');
  S.orders.find(x => x._id === 'F003').todoSealed = true;
  S.orders.find(x => x._id === 'F004').salesOpenid = 'o-s'; S.orders.find(x => x._id === 'F004').orgUnit = '贸易分公司';
  S.orders.find(x => x._id === 'F006').orgUnit = '铸造分公司';
  const ia = await q('o-a', { ids: ['F001', 'F003', 'F004', 'F006'] });
  ok('i1', ia.ok && Array.isArray(ia.data) && idsOf(ia.data).sort().join(',') === 'F001,F004,F006', 'ids 路回数组，封存的不给（得 ' + (ia.ok ? idsOf(ia.data).sort().join(',') : ia.msg) + '）');
  const is = await q('o-s', { ids: ['F001', 'F004', 'F006'] }), ib = await q('o-b', { ids: ['F001', 'F004', 'F006'] });
  ok('i2', is.ok && Array.isArray(is.data) && idsOf(is.data).join(',') === 'F004', '业务经理 ids 路只见本人（得 ' + (is.ok ? idsOf(is.data).join(',') : is.msg) + '）');
  ok('i3', ib.ok && Array.isArray(ib.data) && idsOf(ib.data).join(',') === 'F006', '分公司领导 ids 路按单位（得 ' + (ib.ok ? idsOf(ib.data).join(',') : ib.msg) + '）');
  const cs = await q('o-s', Object.assign({ cur: null }, RANGE)), cb = await q('o-b', Object.assign({ cur: null }, RANGE));
  ok('i4', cs.ok && idsOf(cs.data.list).join(',') === 'F004' && cb.ok && idsOf(cb.data.list).join(',') === 'F006', '游标路同样：业务经理只见本人、分公司领导按单位（得 ' + (cs.ok ? idsOf(cs.data.list).join(',') : cs.msg) + ' / ' + (cb.ok ? idsOf(cb.data.list).join(',') : cb.msg) + '）');
  void dupOf;
}

H.run(__filename, '流水翻页：我的页合计 / 老调用 / ids 路照旧', main, {
  M1: { what: '我的页超 50 批静默当合计', want: ['m3'], patch: [[MINE, "if (n >= 50) throw new Error('本月入库流水没读全');", 'if (n >= 50) return next;']] },
  M2: { what: '老调用撤游标逐页走', want: ['l1'], patch: [[API, 'c = sc.next; sc = await flowScan(base, c, FLOW_PAGE, null);', 'c = sc.next;']] },
  M3: { what: '撤 cur 形状校验', want: ['b1'], patch: [[API, "if (cur === false || until === false) return fail('翻页位置不对');", '']] }
});
