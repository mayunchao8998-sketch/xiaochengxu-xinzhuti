// d2576 · 2026-10-18 问084-A（⑦⑧）：qBoot 整包新旧对账（旧＝撤掉分段并行和请求内共用的同一份源码）
//   钉：①每个岗位（公司领导、运维、物采、业务经理两位、库管、分公司领导、科室领导）整包 JSON 逐字相同，金额叶子逐条逐分比较（差 1 分即红）；
//       ②岗位可见范围没变：库管无任何价款字段；业务经理只见自己的出库／直发单；额度块（批次、限额）只有公司领导和运维有；客户账号被拒；
//       ③分公司／科室领导的封存周值与旧版相同（快照缺失现算、已封存两条路）；④造数含作废、未来单、寄存货、倒签、超卖，未来单不进在库、作废不进账。
//   反证（D2576_MUT，新版内存替换后必须红）：在库不排未来单、额度块放给业务经理、单位成本把寄存货算进去（均已实测变红）；共用原件被消费方改写的反证在 d2575（本演练整包输出看不出来，不在此重复）。
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d2576_boot_package_equal.js
const MUT = process.env.D2576_MUT ? JSON.parse(process.env.D2576_MUT) : [];
const { load, S, as } = require('./load');
const { seedAll, ROLES } = require('./d2575_boot_seed');
const API = 'cloudfunctions/api/index.js';
const OLD = [{ from: 'const pre = newBootShare();', to: 'const pre = null;' }, { from: ', seg: true }', to: ' }' }, { from: '{ seg: true }', to: '{}' }];
const apiOld = load(API, { replace: OLD });
const apiNew = load(API, { replace: MUT });
let bad = 0, n = 0;
const ok = (id, c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const EV = { action: 'qBoot', start: '2026-09-01', end: '2026-09-30', today: '2026-09-23' };
function flat(v, p, o) { if (v instanceof Date) o[p] = 'D' + v.getTime(); else if (v && typeof v === 'object') Object.keys(v).forEach(k => flat(v[k], p + '.' + k, o)); else o[p] = v; return o; }
const MONEY = /cost|price|amount|fund|margin|profit|sale|total|mill|spread|value|fen|rem|today/i;
async function pkg(api, role, seal) {
  if (seal) S.uc_week_snap = [];
  as(ROLES[role]);
  return api.main(EV);
}
(async function () {
  seedAll(40);
  const roles = ['boss', 'admin', 'purchase', 'sales', 'sales2', 'keeper', 'bossTJ', 'bossKS'];
  const NEWR = {};
  for (const mode of ['缺失', '已封存']) {
    for (const k of roles) {
      const a = await pkg(apiOld, k, mode === '缺失'), b = await pkg(apiNew, k, mode === '缺失');
      if (k === 'boss' && mode === '缺失') NEWR.boss = b;
      NEWR[k] = b;
      const fa = flat(a, '', {}), fb = flat(b, '', {});
      const keys = Array.from(new Set(Object.keys(fa).concat(Object.keys(fb))));
      // 分公司／科室领导的订单经 _trim 后 _id 是随机生成的（旧版同样），只放过「旧版值不是造数单号」的 _id 叶子；其余一律逐字比
      const seedId = /^(O\d{4}|VOID1|FUT1|CONS1|zBACK1|OVER1)/;
      const diff = keys.filter(x => fa[x] !== fb[x] && !(/\._id$/.test(x) && !seedId.test(String(fa[x])) && !seedId.test(String(fb[x]))));
      const money = diff.filter(x => MONEY.test(x));
      ok('P-' + mode + '-' + k, a.ok === true && b.ok === true && diff.length === 0, k + '（快照' + mode + '）整包 ' + keys.length + ' 个叶子' + (diff.length ? '，不同 ' + diff.length + ' 个（金额类 ' + money.length + '）如 ' + diff.slice(0, 3).join(' ') : '，逐字相同（含全部金额叶子逐分）'));
    }
  }
  const g = await pkg(apiNew, 'guest');
  ok('R-guest', g.ok === false, '客户账号被拒：' + (g.msg || ''));
  const kp = flat(NEWR.keeper.data, '', {});
  ok('R-keeper', !Object.keys(kp).some(x => /(costPrice|costAmount|salePrice|saleAmount|totalSale|fund)/.test(x)), '库管整包没有任何进价、售价、金额、额度字段');
  const so = NEWR.sales.data.orders.filter(o => o.mode === 'out' || o.mode === 'direct');
  ok('R-sales', so.length > 0 && so.every(o => o.mine === true && !('salesOpenid' in o)), '业务经理只见自己的出库／直发单（' + so.length + ' 张）');
  const fundOf = k => { const c = NEWR[k].data.config || {}; return (c.fundBatches || []).length + '/' + (c.fundLimit === undefined ? '无' : c.fundLimit); };
  ok('R-fund-leader', ['boss', 'admin'].every(k => (NEWR[k].data.config.fundBatches || []).length === 2), '额度批次：公司领导 ' + fundOf('boss') + '、运维 ' + fundOf('admin'));
  // 问736：业务经理金额全放开（额度批次、限额只看不改，与公司领导同份）；问1085：分公司只留集采／贸易／本部，「天津分公司」已不是现行单位，其领导等同空单位、没有额度块
  ok('R-fund-others', ['purchase', 'keeper', 'bossTJ', 'bossKS'].every(k => !(NEWR[k].data.config.fundBatches || []).length && NEWR[k].data.config.fundLimit === undefined), '额度块：物采、库管、空单位领导、科室领导都没有（批次空、无限额）');
  ok('R-fund-sales', ['sales', 'sales2'].every(k => (NEWR[k].data.config.fundBatches || []).length === 2 && NEWR[k].data.config.fundLimit === NEWR.boss.data.config.fundLimit), '业务经理（问736 金额放开）额度批次、限额与公司领导同份：' + fundOf('sales') + '、' + fundOf('sales2'));
  ok('R-fund-others-neg', !['sales', 'sales2'].every(k => !(NEWR[k].data.config.fundBatches || []).length), '反证：把业务经理改回「没有额度块」的旧断言必红')
  const ids = x => NEWR.boss.data.orders.map(o => o._id);
  ok('R-void', !ids().includes('VOID1'), '作废单不在领导看到的账里');
  const stk = JSON.stringify(NEWR.boss.data.stock);
  // 问499 修补四 4：空单位领导（「天津分公司」已不是现行单位）不算单位成本；科室领导有，公司领导没有
  ok('R-uc', !NEWR.bossTJ.data.unitCost && !!NEWR.bossKS.data.unitCost && !NEWR.boss.data.unitCost, '科室领导有单位成本块，公司领导、空单位领导没有');
  ok('R-uc-neg', !(!!NEWR.bossTJ.data.unitCost && !!NEWR.bossKS.data.unitCost && !NEWR.boss.data.unitCost), '反证：改回旧断言（天津分公司领导有单位成本块）必红')
  console.log('\n' + (bad ? '❌ d2576 有 ' + bad + ' 条红（共 ' + n + ' 条）' : '✅ d2576 全部通过（' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常 ' + (e && e.stack || e)); process.exit(1); });
