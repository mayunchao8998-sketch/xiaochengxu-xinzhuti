// d1210 · 2026-10-10 F 路（Codex 0003 F-2，P1）：qFlow 旧时间类型漏单。
//   原来 flowCurOf 只认 Date / 串，数值型、显式 null 的 createTime 都生成 t:null；首页 exists(true) 取到它们，
//   次页 t:null 只查 exists(false)——21 条全数值 / 全 null：首页 20、hasMore 真，次页 0，第 21 条丢。
//   改：游标带段（k）——Date → 串 → 数 → 显式 null → 缺字段，段内 createTime 倒序 + _id 正序（null / 缺字段段只按 _id），段间顺延；不改真实数据。
//   桩库按类型比较（_flowcur 打开 __typedCmp，同云库）。
// 反证：M1 段表去掉数值段 → n21、n45、x45 红；M2 去掉显式 null 段 → z21、z45、x45 红；M3 去掉串段 → s21、x45 红。
const H = require('./_flowcur');
const { ok, O, U, reset, q, RANGE, listPage, idsOf, dupOf, T0, API } = H;

// 第 i 张的 createTime 按类型造：d=Date、s=ISO 串、n=毫秒数、z=显式 null、x=缺字段
const CT = {
  d: i => new Date(T0 + i * 60000),
  s: i => new Date(T0 + i * 60000).toISOString(),
  n: i => T0 + i * 60000,
  z: () => null,
  x: () => undefined
};
const mk = (i, k) => { const o = O(i); if (k === 'x') delete o.createTime; else o.createTime = CT[k](i); KIND[o._id] = k; return o; };
const KIND = {};
const seed = (n, kinds) => { const os = []; for (let i = 0; i < n; i++) os.push(mk(i, kinds[i % kinds.length])); reset([U('a', 'admin')], os); return os; };

// 逐页取完：返回 { ids, pages:[{n, hasMore}], err }
async function walk(lim) {
  const pages = []; let cur = null, ids = [], err = '';
  for (let k = 0; k < (lim || 10); k++) {
    const r = await q('o-a', Object.assign({ cur: cur }, RANGE));
    if (!r.ok || !r.data || !Array.isArray(r.data.list)) { err = r.msg || '形状不对'; break; }
    pages.push({ n: r.data.list.length, hasMore: r.data.hasMore });
    ids = ids.concat(idsOf(r.data.list));
    if (!r.data.hasMore) break;
    cur = r.data.next;
  }
  return { ids, pages, err };
}
function judge(id, title, n, w) {
  const dup = dupOf(w.ids), miss = [];
  for (let i = 0; i < n; i++) if (w.ids.indexOf('F' + H.pad(i)) < 0) miss.push('F' + H.pad(i));
  const pn = Math.ceil(n / 20), hmOk = w.pages.length === pn && w.pages.every((p, i) => p.hasMore === (i < pn - 1));
  ok(id, !w.err && w.ids.length === n && !dup.length && !miss.length && hmOk,
    '★ ' + title + ' ' + n + ' 条：逐页取完 ' + w.ids.length + ' 条、' + w.pages.length + ' 页（每页 ' + w.pages.map(p => p.n + (p.hasMore ? '+' : '')).join('/') + '），重 ' + (dup.join(',') || '无') + '，漏 ' + (miss.slice(0, 3).join(',') || '无') + (miss.length > 3 ? '…共' + miss.length : '') + (w.err ? '，错：' + w.err : ''));
}

async function main() {
  // —— ① 单一旧类型：21 / 45 条 ——
  const T = [['n', '全数值'], ['z', '全显式 null'], ['x', '全缺字段'], ['s', '全 ISO 串'], ['d', '全 Date']];
  for (const [k, name] of T) for (const n of [21, 45]) { seed(n, [k]); judge(k + n, name, n, await walk()); }

  // —— ② 五类混合 ——
  for (const n of [21, 45]) { seed(n, ['d', 's', 'n', 'z', 'x']); judge('x' + n, '五类混合', n, await walk()); }

  // —— ③ 混合时的顺序：Date → 串 → 数 → null → 缺字段，段内录入越晚越前（null / 缺字段按 _id）——
  seed(45, ['d', 's', 'n', 'z', 'x']);
  const w = await walk(), kinds = w.ids.map(id => KIND[id]);
  const segOrder = kinds.filter((k, i) => i === 0 || kinds[i - 1] !== k).join('');
  const inSeg = ['d', 's', 'n'].every(k => { const s = w.ids.filter((id, i) => kinds[i] === k).map(id => Number(id.slice(1))); return s.every((v, i) => !i || s[i - 1] > v); })
    && ['z', 'x'].every(k => { const s = w.ids.filter((id, i) => kinds[i] === k); return s.every((v, i) => !i || s[i - 1] < v); });
  ok('o1', segOrder === 'dsnzx' && inSeg, '段序 Date→串→数→null→缺字段、段内有序（得段序 ' + segOrder + '）');

  // —— ④ 返回原地重取（until）落在数值段：只取到原处，后面再接着读不重不漏 ——
  seed(45, ['d', 's', 'n', 'z', 'x']);
  const p1 = await q('o-a', Object.assign({ cur: null }, RANGE)), p2 = await q('o-a', Object.assign({ cur: p1.data.next }, RANGE));
  const r0 = await q('o-a', Object.assign({ cur: null, until: p1.data.next }, RANGE));
  ok('u0', p1.data.next && p1.data.next.k === 'n' && r0.ok && idsOf(r0.data.list).join(',') === idsOf(p1.data.list).join(',') && r0.data.hasMore === true,
    '★ 原地重取 until=第 1 页末（数值段 ' + (p1.data.next && p1.data.next.k) + '）：正好 20 条同首页、hasMore 真（得 ' + (r0.ok ? r0.data.list.length : r0.msg) + '）');
  const rk = await q('o-a', Object.assign({ cur: null, until: p2.data.next }, RANGE));
  const head = idsOf(p1.data.list).concat(idsOf(p2.data.list));
  ok('u1', rk.ok && idsOf(rk.data.list).join(',') === head.join(',') && rk.data.hasMore === true && rk.data.next && rk.data.next.id === p2.data.next.id,
    '★ 原地重取 until=第 2 页末（缺字段段 ' + (p2.data.next && p2.data.next.k) + '）：正好 40 条同前两页、hasMore 真（得 ' + (rk.ok ? rk.data.list.length : rk.msg) + '）');
  const p3 = await q('o-a', Object.assign({ cur: rk.data.next }, RANGE));
  const all = head.concat(idsOf(p3.data.list));
  ok('u2', all.length === 45 && !dupOf(all).length && p3.data.hasMore === false, '从重取后的游标接着读：45 条不重（得 ' + all.length + '）');

  // —— ⑤ 老游标兼容、形状校验 ——
  seed(45, ['d', 'x']);
  const oldD = await q('o-a', Object.assign({ cur: { t: T0 + 40 * 60000, id: 'F040' } }, RANGE));
  const oldX = await q('o-a', Object.assign({ cur: { t: null, id: 'F001' } }, RANGE));
  ok('c1', oldD.ok && idsOf(oldD.data.list)[0] === 'F038' && oldX.ok && idsOf(oldX.data.list)[0] === 'F003',
    '老形状游标 {t,id} 照认：t 数＝Date 段、t null＝缺字段段（得 ' + (oldD.ok ? idsOf(oldD.data.list)[0] : oldD.msg) + ' / ' + (oldX.ok ? idsOf(oldX.data.list)[0] : oldX.msg) + '）');
  const bad = [{ k: 'q', id: 'F1' }, { k: 'n', t: 'x', id: 'F1' }, { k: 's', t: 5, id: 'F1' }, { k: 'd', t: -1, id: 'F1' }, { k: 'z', id: '' }];
  const br = []; for (const b of bad) br.push(await q('o-a', Object.assign({ cur: b }, RANGE)));
  ok('c2', br.every(r => !r.ok && r.msg === '翻页位置不对'), '段 / 值不对一律拒（' + br.map(r => r.ok ? '放行' : r.msg).join('、') + '）');

  // —— ⑥ 老调用 page 走混合也全 ——
  seed(45, ['d', 's', 'n', 'z', 'x']);
  let lp = []; for (let p = 0; p < 3; p++) { const r = await q('o-a', Object.assign({ page: p }, RANGE)); lp = lp.concat(r.ok && Array.isArray(r.data) ? idsOf(r.data) : []); }
  ok('l1', lp.length === 45 && !dupOf(lp).length, '老调用 page 0～2 混合也取全 45、不重（得 ' + lp.length + '）');

  // —— ⑦ 真流水页：五类混合 45 条，触底到底 ——
  seed(45, ['d', 's', 'n', 'z', 'x']);
  const pg = listPage('o-a', 'admin');
  pg.reload(); await pg.settle();
  for (let i = 0; i < 5 && !pg.data.done; i++) { pg.loadMore(); await pg.settle(); }
  const li = idsOf(pg.data.list);
  ok('p1', li.length === 45 && !dupOf(li).length && pg.data.done === true && !pg.data.error, '★ 流水页五类混合 45 张全出、不重、到底（得 ' + li.length + ' 张，done=' + pg.data.done + '）');
}

H.run(__filename, '流水翻页：旧时间类型（数值 / null / 串 / 缺字段）不漏', main, {
  M1: { what: '段表去掉数值段', want: ['n21', 'n45', 'x45', 'u0'], patch: [[API, "const FLOW_SEGS = ['d', 's', 'n', 'z', 'x'];", "const FLOW_SEGS = ['d', 's', 'z', 'x'];"]] },
  M2: { what: '段表去掉显式 null 段', want: ['z21', 'z45', 'x45'], patch: [[API, "const FLOW_SEGS = ['d', 's', 'n', 'z', 'x'];", "const FLOW_SEGS = ['d', 's', 'n', 'x'];"]] },
  M3: { what: '段表去掉串段', want: ['s21', 'x45'], patch: [[API, "const FLOW_SEGS = ['d', 's', 'n', 'z', 'x'];", "const FLOW_SEGS = ['d', 'n', 'z', 'x'];"]] }
});
