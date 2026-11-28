// -*- coding: utf-8 -*-
// d6027 · 问628 程序批量出题：规格 × 时间词 × 岗位 × 说法 → 工具结果和标准答案对。
// 标准答案由本文件从同一份桩数据独立算出（不调 finddoc.js、不写死）：业务经理＝本人名下的出库单＋提货计划；业务领导＝本单位全部出库单＋提货计划。
// 留出卷（按题号哈希留出约三成）只报分、不逐题展开、不拿来改工具；全卷要求满分（判分只许更严）。
// 撤修反证：m1 丢规格判断；m2 最近／最早取反 → 总分掉下来。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const Q = require('./q628_fixture'), { ok, S } = Q;
const A = 'cloudfunctions/ai/finddoc.js';
const SPECS = ['18', '25', '20', '32', '28', 'Φ18', 'φ25', 'Φ18×9000', 'Φ18×12000'];
const TIMES = [{ w: '', a: {} }, { w: '最近', a: { order: 'latest' } }, { w: '最早', a: { order: 'earliest' } }, { w: '十月中旬', a: { from: '2026-10-11', to: '2026-10-20' } }];
const PHR = [{ n: '提的', a: { mine: true } }, { n: '不限', a: {} }];
const ROLES = ['sb', 'bm'];
const hash = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const specKeyOf = s => String(s).replace(/^[Φφ]/, '').replace(/\s/g, '');
function pool(id) {
  const me = Q.meOf(id), unit = me.orgUnit, open = 'o-' + id;
  const os = S.orders.filter(x => (x.mode === 'out' || x.mode === 'direct') && !x.voided && x.orgUnit === unit && (me.role !== 'sales' || x.salesOpenid === open))
    .map(x => ({ code: x.code, date: x.date || '', specs: x.items.map(i => specKeyOf(i.spec)), mine: x.salesOpenid === open }));
  const ps = S.plans.filter(x => x.orgUnit === unit && (me.role !== 'sales' || x._openid === open)).map(x => ({ code: x.schemeCode, date: x.planDate || '', specs: (x.rows || []).map(i => specKeyOf(i.spec)), mine: x._openid === open }));
  return os.concat(ps);
}
function expected(id, spec, t, p) {
  const sk = specKeyOf(spec), full = sk.indexOf('×') >= 0;
  let l = pool(id).filter(d => d.specs.some(s => full ? s === sk : s === sk || s.indexOf(sk + '×') === 0));
  if (p.a.mine) l = l.filter(d => d.mine);
  if (t.a.from) l = l.filter(d => d.date >= t.a.from && d.date <= t.a.to);
  if (t.a.order && l.length) {
    const dated = l.filter(d => d.date).map(d => d.date).sort(); const edge = t.a.order === 'latest' ? dated[dated.length - 1] : dated[0];
    l = dated.length ? l.filter(d => d.date === edge) : l;
  }
  return l.map(d => d.code).sort();
}
async function exam(mods, report) {
  Q.seed();
  const run = Q.runner(mods);
  let n = 0, pass = 0, hn = 0, hpass = 0; const bad = [];
  for (const id of ROLES) for (const sp of SPECS) for (const t of TIMES) for (const p of PHR) {
    const key = [id, sp, t.w, p.n].join('|'), held = hash(key) % 10 < 3;
    const exp = expected(id, sp, t, p);
    const r = await run(Q.meOf(id), Object.assign({ spec: sp }, t.a, p.a));
    const got = (r.table || []).map(x => x.单号).sort();
    let good;
    if (exp.length === 0) good = r.docKind === 'none' || r.docKind === 'closest' && !got.length || (r.docKind === 'closest' && got.every(c => exp.indexOf(c) < 0) && /没有完全对上/.test(r.text));   // 标准答案是「没有」：不许把别的单当成对上的
    else good = (r.docKind === 'one' || r.docKind === 'many') && got.slice(0, 5).every(c => exp.indexOf(c) >= 0) && (exp.length <= 5 ? got.join() === exp.join() : got.length === 5) && (exp.length === 1 ? r.docKind === 'one' : r.docKind === 'many');
    if (held) { hn++; if (good) hpass++; } else { n++; if (good) pass++; if (!good) bad.push(key + ' 标准=' + exp.join('、') + ' 实得=' + r.docKind + ':' + got.join('、')); }
  }
  if (report) {
    console.log('  开放卷 ' + pass + '/' + n + '；留出卷 ' + hpass + '/' + hn + '（只报分）');
    bad.slice(0, 8).forEach(b => console.log('  ✗ ' + b));
  }
  ok(pass === n && hpass === hn && n > 40 && hn > 10, '批量出题满分（开放 ' + pass + '/' + n + '，留出 ' + hpass + '/' + hn + '）');
}
(async () => {
  await exam(null, true);
  console.log('\n══ 撤修反证 ══');
  await Q.proof('m1 丢规格判断', () => exam({ [A]: { replace: [{ from: "if (args.specKey && !(d.specs", to: "if (false && !(d.specs" }] } }));
  await Q.proof('m2 最近／最早取反', () => exam({ [A]: { replace: [{ from: "order === 'earliest' ? byOld : byNew", to: "order === 'earliest' ? byNew : byOld" }] } }));
  const bad = Q.fails();
  console.log(bad ? '\n❌ d6027 有 ' + bad + ' 处不对' : '\n✅ d6027 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d6027 异常'); process.exit(1); });
