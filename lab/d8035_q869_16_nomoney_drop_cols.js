// d8035 · 问869-16：没有金额权限的岗位（库管）导台账、流水——含钱的列整列不出，不再留空列；有钱的岗位照旧。
//   a 台账：库管表头没有「该批进价」「本期采购金额」「在库成本」「有价在库」，仍有「无价在库（吨）」「期末结存（吨）」；领导整套都在
//   b 流水：库管表头没有 采购单价／采购金额／销售单价／销售金额，吨数、规格照在；领导整套都在
//   c 合并区：标题行照样横跨整表（删列后按保留列重映射，不整个丢掉）；列宽个数＝表头列数
//   d 数据行不错位：库管台账、流水的数据行列数＝表头列数，规格列下是规格
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d8035_q869_16_nomoney_drop_cols.js
// 反证：D8035_REVERT=1 把整列删除换回「库管留空列」，必须红。
const C = require('./d1870_common');
const { seed, ok, U, as } = C;
const XLSX = require('xlsx-js-style');
const L = require('./load');
const REVERT = process.env.D8035_REVERT === '1';
const ex = REVERT
  ? L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF], replace: [
      { from: "if (CSNM || (NOMONEY && isLF)) {", to: "if (CSNM) {" }] })
  : C.exFn;
const store = {}, up0 = L.stub.uploadFile;
L.stub.uploadFile = async (o) => { store[o.cloudPath] = o.fileContent; return up0(o); };
(async () => {
  console.log('\n【d8035】问869-16 无金额岗位整列不出');
  const call = async (who, ev) => { as(U[who]._openid); try { return await ex.main(ev); } catch (e) { return { ok: false, msg: '抛错：' + e.message }; } };
  const wsOf = (r) => { const wb = XLSX.read(store[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer', cellStyles: true }); return wb.Sheets[wb.SheetNames[0]]; };
  const aoaOf = (ws) => XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const range = { start: C.sh(-30), end: C.today };
  const MONEY_L = ['该批进价（元/吨）', '本期采购金额（元）', '在库成本（元）', '有价在库（吨）'];
  const MONEY_F = ['采购单价(元/吨)', '采购金额(元)', '销售单价(元/吨)', '销售金额(元)'];
  const out = {};
  for (const [tag, who] of [['k', 'k'], ['b', 'b']]) for (const type of ['ledger', 'flow']) {
    seed(); const r = await call(who, Object.assign({ type }, range));
    if (!r.ok) { ok('a0', false, who + ' 导 ' + type + ' 失败：' + r.msg); continue; }
    const ws = wsOf(r), aoa = aoaOf(ws), hi = aoa.findIndex(x => x.indexOf('规格') >= 0);
    out[tag + type] = { ws, aoa, hi, head: aoa[hi] };
  }
  const kl = out.kledger, bl = out.bledger, kf = out.kflow, bf = out.bflow;
  if (kl && bl) {
    ok('a1', MONEY_L.every(h => kl.head.indexOf(h) < 0), '库管台账：含钱的列整列没有（' + kl.head.join('｜') + '）');
    ok('a2', kl.head.indexOf('期末结存（吨）') >= 0 && kl.head.indexOf('无价在库（吨）') >= 0 && kl.head.indexOf('超卖（吨）') >= 0, '库管台账：吨数列都在，「无价在库（吨）」「超卖（吨）」不被误删');
    ok('a3', MONEY_L.every(h => bl.head.indexOf(h) >= 0), '领导台账：含钱的列整套都在（有钱的岗位不受影响）');
    ok('d1', kl.aoa.slice(kl.hi + 1).filter(x => x.some(v => v !== '')).every(x => x.length === kl.head.length), '库管台账：数据行列数＝表头列数 ' + kl.head.length);
    const ci = kl.head.indexOf('规格');
    ok('d2', kl.aoa.slice(kl.hi + 1).some(x => /^Φ/.test(String(x[ci]))), '库管台账：规格列下是规格，没有错位');
  }
  if (kf && bf) {
    ok('b1', MONEY_F.every(h => kf.head.indexOf(h) < 0), '库管流水：采购／销售单价、金额整列没有（' + kf.head.join('｜') + '）');
    ok('b2', kf.head.indexOf('理论重量(吨)') >= 0 && kf.head.indexOf('规格') >= 0, '库管流水：吨数、规格照在');
    ok('b3', MONEY_F.every(h => bf.head.indexOf(h) >= 0), '领导流水：含钱的列整套都在');
    ok('d3', kf.aoa.slice(kf.hi + 1).filter(x => x.some(v => v !== '')).every(x => x.length === kf.head.length), '库管流水：数据行列数＝表头列数 ' + kf.head.length);
  }
  for (const k of ['kledger', 'kflow']) if (out[k]) {
    const ws = out[k].ws, m = ws['!merges'] || [], w = out[k].head.length;
    ok('c1', m.some(x => x.s.r === 0 && x.s.c === 0 && x.e.c === w - 1), k + '：标题行合并横跨整表 ' + w + ' 列（得 ' + JSON.stringify(m.slice(0, 2)) + '）');
    ok('c2', Array.isArray(ws['!cols']) && ws['!cols'].length === w && ws['!cols'].every(Boolean), k + '：列宽个数＝表头列数（列宽 ' + (ws['!cols'] || []).length + ' 个／表头 ' + w + ' 列）');
  }
  // e 未知 type 落到流水分支也一样整列不出（隔离审查：不能靠 type 字面绕过）
  seed(); const rx = await call('k', Object.assign({ type: 'Flow' }, range));
  if (rx.ok) { const ax = aoaOf(wsOf(rx)), hx = (ax.find(x => x.indexOf('规格') >= 0) || []); ok('e1', MONEY_F.every(h => hx.indexOf(h) < 0), '库管传未知 type「Flow」：钱列照样整列不出（' + hx.length + ' 列）'); }
  else ok('e1', true, '库管传未知 type 被拒：' + rx.msg);
  C.done('d8035');
})();
