// d1645 · F1 路 5b＋6b（P120／P121 帧 6）：合并／转交过程中没改成的单，服务端回原因（changedWhy），页面写「CK…　已作废，没改」「已封账，没转」
// 另：P120 禁用按钮照定稿 .ab.off{opacity:.4}（平灰，不换渐变）
const F = require('./_f1x');
const API = 'cloudfunctions/api/index.js', MJ = 'pages/opsfix/merge.js', TJ = 'pages/opsfix/transfer.js', MW = 'miniprogram/pages/opsfix/merge.wxss';
// 服务端 lostWhy：从源码抽出来配假库跑（它只读一张单）
function mkWhy(src) {
  const m = src.match(/async function lostWhy\(coll, id\) \{[\s\S]*?\n\}/);
  if (!m) return null;
  return new Function('db', 'PLANS', 'ORDERS', 'absentNull', 'settleFrozen', m[0] + '\nreturn lostWhy;');
}
async function whyOf(src, coll, doc) {
  const f = mkWhy(src); if (!f) return null;
  const db = { collection: () => ({ doc: () => ({ get: () => doc ? Promise.resolve({ data: doc }) : Promise.reject({ errCode: -502005 }) }) }) };
  return f(db, 'plans', 'orders', () => null, o => o.__frozen === true)(coll, 'x');
}
(async function () {
  console.log('【d1645】没改成的单说原因');
  const cur = F.rd(API), base = F.baseText(API);
  const cases = [['orders', { voided: true }, '已作废'], ['orders', { __frozen: true }, '已封账'], ['orders', { saleSettleStatus: 'settled' }, '已销售结算'], ['plans', { status: 'canceled' }, '已作废'], ['orders', {}, '刚被改过']];
  for (const [c, d, w] of cases) F.ok(await whyOf(cur, c, d) === w, '修后 ' + c + ' ' + JSON.stringify(d) + ' → ' + w);
  F.ok(await whyOf(base, 'orders', { voided: true }) === null, '修前红：c0400557 没有 lostWhy');
  F.ok(/changedWhy: lostW/.test(cur.slice(cur.indexOf('async function actMergeCustName'), cur.indexOf('async function actTransferSalesOwner'))) && /changedWhy: lostW/.test(cur.slice(cur.indexOf('async function actTransferSalesOwner'), cur.indexOf('async function actTransferSalesOwner') + 4000)), '合并、转交两个动作都回 changedWhy');
  // 撤修：lostWhy 一律回「刚被改过」→ 原因对不上
  const und = cur.replace("if (d.voided === true) return '已作废';", "if (false) return '已作废';");
  F.ok(und !== cur && await whyOf(und, 'orders', { voided: true }) !== '已作废', '撤修红：lostWhy 不认作废');
  // 页面
  const R = { changedWhy: [{ code: 'CK20261004-021', why: '已作废' }], changedMeanwhile: ['CK20261004-021'], orders: 6, plans: 3, skipped: 2 };
  const stubs = (r) => ({ 'utils/api.js': { call: () => Promise.resolve([]), alert() {} }, 'utils/submitFlow.js': { submitFlow: () => Promise.resolve(r) }, 'utils/role.js': { guardPage: () => true }, 'unitStock.js': { lite: () => false }, 'utils/custname.js': { whoLabel: (n) => n } });
  async function pageRows(rel, r, setup) {
    const cfg = F.loadPage(rel, stubs(r)); const p = F.inst(cfg); setup(p); p.confirm(); await F.tick(); await F.tick(); return p.data.res && p.data.res.cm;
  }
  const mrows = await pageRows(MJ, R, p => { p.setData({ pv: { from: 'a', to: 'b' }, reason: 'x', n: 1 }); });
  F.ok(mrows && mrows[0].code === 'CK20261004-021' && mrows[0].tx === '已作废，没改', '合并页：「CK20261004-021　已作废，没改」　' + JSON.stringify(mrows));
  const trows = await pageRows(TJ, { changedWhy: [{ code: 'CK20261004-019', why: '已封账' }], orders: 11, plans: 5 }, p => { p.setData({ froms: [{ uid: 'A' }], live: [{ uid: 'B' }], fi: 0, ti: 0, reason: 'x', pv: { orders: [], plans: [] } }); });
  F.ok(trows && trows[0].tx === '已封账，没转', '转交页：「CK20261004-019　已封账，没转」　' + JSON.stringify(trows));
  const old = await pageRows(MJ, { changedMeanwhile: ['CK-OLD'], orders: 0, plans: 0, skipped: 0 }, p => { p.setData({ pv: { from: 'a', to: 'b' }, reason: 'x', n: 1 }); });
  F.ok(old && old[0].tx === '没改', '老服务端只回单号：只写「没改」，不编原因');
  const mt = F.rd('miniprogram/pages/opsfix/merge.js');
  const btnGood = w => /\.btn\.off\{\s*opacity:\.4/.test(w) && !/\.btn\.off\{[^}]*gradient/.test(w);
  F.ok(btnGood(F.rd(MW)), '禁用按钮：opacity .4，不再是渐变');
  F.ok(!btnGood(F.baseText(MW)), '修前红：c0400557 是渐变');
  F.ok(!btnGood(F.rd(MW).replace(/\.btn\.off\{[^}]*\}/, '.btn.off{ background:linear-gradient(180deg,#BAB5AD,#A39E96); box-shadow:none; }')), '撤修红：改回渐变');
  F.done('d1645');
})().catch(e => { console.error(e); process.exit(2); });
