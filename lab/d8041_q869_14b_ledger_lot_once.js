// d8041 · 问869-14 补（b）：库管（无金额岗位）台账——批次行剩余吨不再写进「期末结存」，单开「该批剩余（吨）」列；纵向求和不翻倍。
//   a 库管台账表头有「该批剩余（吨）」，批次行的「期末结存（吨）」为空
//   b 「期末结存（吨）」列纵向求和（规格行）＝合计行；「该批剩余（吨）」纵向求和＝在库总吨，不与期末结存混加
//   c 领导台账不出该列、批次行照旧（有价在库列承载）
//   d 数据行列数＝表头列数
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d8041_q869_14b_ledger_lot_once.js
// 反证：D8041_REVERT=1 把批次行换回「写进期末结存」，必须红。
const C = require('./d1870_common');
const { seed, ok, U, as } = C;
const XLSX = require('xlsx-js-style');
const L = require('./load');
const REVERT = process.env.D8041_REVERT === '1';
const ex = REVERT
  ? L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF], replace: [
      { from: "'', '', '', '',   // 问869-14：批次行不写「期末结存」", to: "'', '', '', noMoney ? n3(L.leftMilli / 1000) : '',   // 问869-14：批次行不写「期末结存」" }] })
  : C.exFn;
const store = {}, up0 = L.stub.uploadFile;
L.stub.uploadFile = async (o) => { store[o.cloudPath] = o.fileContent; return up0(o); };
(async () => {
  console.log('\n【d8041】问869-14b 库管台账批次剩余吨不与期末结存重复');
  const call = async (who, ev) => { as(U[who]._openid); try { return await ex.main(ev); } catch (e) { return { ok: false, msg: '抛错：' + e.message }; } };
  const aoaOf = (r) => { const wb = XLSX.read(store[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' }); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); };
  const range = { start: C.sh(-30), end: C.today };
  const num = v => (v === '' || v === undefined) ? 0 : Number(v);
  const get = async who => { seed(); const r = await call(who, Object.assign({ type: 'ledger' }, range)); if (!r.ok) return null; const a = aoaOf(r), hi = a.findIndex(x => x.indexOf('规格') >= 0); return { a, hi, head: a[hi], body: a.slice(hi + 1) }; };
  const k = await get('k'), b = await get('b');
  if (!k || !b) { ok('a0', false, '导出失败'); return C.done('d8041'); }
  const ce = k.head.indexOf('期末结存（吨）'), cl = k.head.indexOf('该批剩余（吨）'), cs = k.head.indexOf('规格');
  ok('a1', cl >= 0 && ce >= 0, '库管台账表头有「该批剩余（吨）」与「期末结存（吨）」');
  const isLot = x => /^　?第\d+批/.test(String(x[cs]).trim());
  const lots = k.body.filter(isLot), specs = k.body.filter(x => !isLot(x) && x[0] !== '' && x[0] !== '合计' && String(x[cs]) !== '');
  ok('a2', lots.length > 0 && lots.every(x => x[ce] === ''), '库管批次行（' + lots.length + ' 行）的「期末结存」全为空');
  const tot = k.body.find(x => x[0] === '合计');
  const sumE = specs.reduce((s, x) => s + num(x[ce]), 0), sumL = lots.reduce((s, x) => s + num(x[cl]), 0);
  ok('b1', tot && Math.abs(sumE - num(tot[ce])) < 0.0015, '期末结存纵向求和 ' + sumE.toFixed(3) + ' ＝ 合计行 ' + (tot && tot[ce]));
  ok('b2', lots.length > 0 && sumL > 0 && lots.every(x => x[cl] !== ''), '「该批剩余（吨）」批次行都有数，合计 ' + sumL.toFixed(3) + ' 吨');
  ok('b3', specs.every(x => x[cl] === '') && (!tot || tot[cl] === ''), '规格行、合计行的「该批剩余」为空（不与期末结存混加）');
  ok('c1', b.head.indexOf('该批剩余（吨）') < 0 && b.head.indexOf('有价在库（吨）') >= 0, '领导台账不出「该批剩余」，「有价在库（吨）」照在');
  ok('d1', k.body.filter(x => x.some(v => v !== '')).every(x => x.length === k.head.length), '库管台账数据行列数＝表头列数 ' + k.head.length);
  C.done('d8041');
})();
