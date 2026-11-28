// d1463 · E8 路 · Codex 0001（efc77d44）甲① 要求补的反例：差分／稀疏周精度、跨单位订单、换单位取快照
//   出处：~/Desktop/Codex/信箱/给审核/20261010-0001-Codex-本版三块功能完善度只读复核.md 第 26 行
//        「补差分/稀疏周、跨单位订单、换单位缓存反例；本轮不称绝不可能推算单批价」
//   【限定，照 cloudfunctions/api/ucweek.js:4 原话】不宣称绝不可推：相邻两周快照相减仍能推算周级平均成本；
//        全库库存吨照常下发时，稀疏周仍可能推算某批成本。本演练只验：钱取整（千元／10 元）、不下发逐批逐单、
//        别单位订单价不进本单位快照、换单位后取到的是新单位自己的快照。「取整」只是把推算变粗，不是不可推。
//   反证（子进程内存改一刀，不落盘）：M1 取快照不按单位 → t4 红；M2 千元取整去掉 → t1 红；M3 10 元取整去掉 → t1 红
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D1463_MUT ? JSON.parse(process.env.D1463_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(MUT.file)) return s;
    const t = String(s);
    if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
    const u = t.split(MUT.from).join(MUT.to);
    return enc ? u : Buffer.from(u);
  };
}
const { load, S, as } = require('./load');
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const sh = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const dow = d => new Date(Date.parse(d + 'T00:00:00Z')).getUTCDay();
const mon = sh(today, -((dow(today) + 6) % 7)), lm = sh(mon, -7), ls = sh(mon, -1);
const E = '贸易分公司', T = '集采分公司';
const CT = new Date('2026-09-01T00:00:00Z');
const U = {
  bE: { _id: 'bE', _openid: 'o-bE', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  sE: { _id: 'sE', _openid: 'o-sE', name: '贸易业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E }
};
const inn = (id, date, w, c) => ({ _id: id, code: 'RK-' + id, mode: 'in', voided: false, date, party: '建龙供应商甲', truck: '晋M12345', createTime: CT,
  items: [{ spec: 'Φ16×9000', weight: w, pieces: 1, settled: true, costPrice: c, costAmount: Math.round(w * c * 100) / 100, truck: '晋M12345' }] });
const out = (id, date, unit, w, sp) => ({ _id: id, code: 'SJTH-' + id, mode: 'out', wbConfirmed: true, voided: false, date, party: '客户' + id, customerName: '客户' + id, truck: '晋A' + id,
  salesOpenid: 'o-sE', orgUnit: unit, exported: true, payStatus: 'paid', wenxiBills: [], logs: [], createTime: CT,
  items: [{ spec: 'Φ16×9000', weight: w, pieces: 1, salePrice: sp, saleAmount: Math.round(w * sp * 100) / 100, truck: '晋A' + id }] });
function seed(tjPrice) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  S.orders = [Object.assign(inn('iT', sh(lm, -2), 50, 3500), { stockOwner: T }), inn('i1', sh(lm, -3), 100.123, 3011.37), inn('i2', sh(lm, 1), 50.456, 3607.71),
    out('oE', sh(lm, 3), E, 60.5, 4011.11), Object.assign(out('oT', sh(lm, 4), T, 10, tjPrice || 4000), { stockOwner: T })];   // 问1085 后贸易分公司领导（无 bookAll）看自营账整本，别单位只能是货主＝集采的寄存单
  S.prices = [{ _id: 'p1', date: sh(lm, -30), spread: 0, items: [{ diameter: 16, category: '螺纹钢', mill: 4100, price: 4100 }], createTime: CT }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'uc_week_snap'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const api = load('cloudfunctions/api/index.js');
const call = async (who, a, d) => { as(U[who]._openid); return await api.main(Object.assign({ action: a }, d || {})); };
const nums = (o, out) => { out = out || []; if (typeof o === 'number') out.push(o); else if (o && typeof o === 'object') Object.keys(o).forEach(k => nums(o[k], out)); return out; };

async function main() {
  console.log('t1 稀疏周：钱只取整到千元（均价 10 元），不是到分的真数');
  seed();
  const v = ((await call('bE', 'qUnitWeek')) || {}).data || {};
  const exactIn = Math.round(50.456 * 3607.71 * 100) / 100;   // 上周只进了这一批：真值 182,034.xx
  ok('t1a', v.win && v.win.inAmt % 1000 === 0 && v.win.inAmt !== exactIn && Math.abs(v.win.inAmt - exactIn) <= 500, '上周只进一批，采购额 ' + (v.win && v.win.inAmt) + '≠到分真值 ' + exactIn + '，误差≤500');
  ok('t1b', v.fifo && v.fifo.cogs % 1000 === 0 && v.fifo.okSale % 1000 === 0, 'FIFO 成本、销售都是千元整数（' + (v.fifo && [v.fifo.cogs, v.fifo.okSale]) + '）');
  const av = nums(v.avg);
  ok('t1c', av.length > 0 && av.every(x => x % 10 === 0) && av.indexOf(3607.71) < 0 && av.indexOf(3011.37) < 0, '均价都是 10 元整数、没有到分原价（' + av + '）');
  console.log('t2 不下发逐批逐单');
  const txt = JSON.stringify(v);
  ok('t2', !/RK-|SJTH-|建龙|晋A|晋M|客户o|"items"|"costPrice"|"batches"|"fb"|"used"/.test(txt) && !/3011\.37|3607\.71|4011\.11/.test(txt), '没有单号、供应商、车牌、逐行、分批、到分原价');
  console.log('t3 跨单位订单：别单位的价不进本单位快照');
  const keep = { w: v.win && v.win.inAmt, s: v.fifo && v.fifo.okSale, c: v.fifo && v.fifo.cogs };
  seed(4999.99);
  const v3 = ((await call('bE', 'qUnitWeek')) || {}).data || {};
  ok('t3a', v3.fifo && v3.fifo.okSale === keep.s && v3.fifo.cogs === keep.c && v3.win.inAmt === keep.w, '集采那张出库改价 4000→4999.99，贸易快照 销售/成本/采购额不变（' + [v3.fifo && v3.fifo.okSale, keep.s] + '）');
  ok('t3b', JSON.stringify(v3).indexOf(T) < 0 && JSON.stringify(v3).indexOf('4999') < 0, '快照里没有别单位名、别单位价');
  console.log('t4 换单位：同一账号改单位后取到新单位自己的快照，不是旧单位缓存');
  seed();
  const a = ((await call('bE', 'qUnitWeek')) || {}).data || {};
  S.users.find(u => u._id === 'bE').orgUnit = T;
  const b = ((await call('bE', 'qUnitWeek')) || {}).data || {};
  const units = (S.uc_week_snap || []).map(x => x.unit).sort();
  ok('t4a', a.ready && b.ready && a.fifo.okSale !== b.fifo.okSale && b.fifo.okSale === 40000, '换到集采后销售 ' + (b.fifo && b.fifo.okSale) + '＝集采自己的 40,000，不是贸易的 ' + (a.fifo && a.fifo.okSale));
  ok('t4b', units.length === 2 && units[0] !== units[1] && units.indexOf(E) >= 0 && units.indexOf(T) >= 0, '库里两个单位各一份快照（' + units + '）');
  console.log('限定（ucweek.js:4）：不宣称绝不可推——相邻两周快照相减仍能推周级平均成本；稀疏周仍可能推某批成本。以上只验取整与不下发逐批。');
}
const CASES = [
  { id: 'M1', file: 'cloudfunctions/api/index.js', from: "where({ unit: unit, weekFrom: week[0] }).orderBy('ver'", to: "where({ weekFrom: week[0] }).orderBy('ver'", want: ['t4a'] },
  { id: 'M2', file: 'cloudfunctions/api/index.js', from: "const k1 = function (n) { return Math.round((Number(n) || 0) / 1000) * 1000; };", to: "const k1 = function (n) { return Number(n) || 0; };", want: ['t1a'] },
  { id: 'M3', file: 'cloudfunctions/api/index.js', from: "const t10 = function (n) { return Math.round((Number(n) || 0) / 10) * 10; };", to: "const t10 = function (n) { return Number(n) || 0; };", want: ['t1c'] }
];
if (process.env.D1463_CHILD) {
  main().then(() => { console.log('RES ' + JSON.stringify(R)); process.exit(0); }, e => { console.log('ERR ' + e.message); process.exit(2); });
} else {
  main().then(() => {
    console.log('\n反证');
    for (const c of CASES) {
      const o = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D1463_CHILD: '1', D1463_MUT: JSON.stringify(c) }), encoding: 'utf8' });
      const m = /RES (.*)/.exec(o.stdout || '');
      const res = m ? JSON.parse(m[1]) : null;
      const red = !!res && c.want.every(k => res[k] === false);
      console.log((red ? '  ✅ ' : '  ❌ ') + c.id + ' → ' + c.want.join('、') + ' 红' + (res ? '' : '（子进程没跑完：' + String(o.stdout).slice(-200) + '）'));
      if (!red) bad++;
    }
    console.log(bad ? '\n❌ d1463 有 ' + bad + ' 处不对' : '\n✅ d1463 全部通过');
    process.exit(bad ? 1 : 0);
  }, e => { console.log('ERR ' + (e && e.stack)); process.exit(2); });
}
