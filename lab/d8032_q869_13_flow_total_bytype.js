// d8032 · 问869-13：出入库流水合计按入库／出库／直发各一行，不混加。
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d8032_q869_13_flow_total_bytype.js
// 反证：D8032_REVERT=1 把分类型记账换回「全记到入库」（等于混加），必须红。
const C = require('./d1870_common');
const { seed, ok, U, as } = C;
const XLSX = require('xlsx-js-style');
const L = require('./load');
const REVERT = process.env.D8032_REVERT === '1';
const ex = REVERT
  ? L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF], replace: [
      { from: "const bm = byM[o.mode] || (byM[o.mode] = {", to: "const bm = byM['in'] || (byM['in'] = {" }] })
  : C.exFn;
const store = {}, up0 = L.stub.uploadFile;
L.stub.uploadFile = async (o) => { store[o.cloudPath] = o.fileContent; return up0(o); };
(async () => {
  console.log('\n【d8032】问869-13 流水合计分类型');
  const call = async (who, ev) => { as(U[who]._openid); try { return await ex.main(ev); } catch (e) { return { ok: false, msg: '抛错：' + e.message }; } };
  const rowsIn = (r) => {
    const wb = XLSX.read(store[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' });
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  };
  seed();
  const r = await call('b', { type: 'flow', start: C.sh(-30), end: C.today });
  ok('a0', r.ok, '领导导出流水成功' + (r.ok ? '' : '：' + r.msg));
  const aoa = r.ok ? rowsIn(r) : [];
  const hi = aoa.findIndex(x => x.indexOf('单据编号') >= 0);
  const head = aoa[hi] || [];
  const cT = head.indexOf('类型'), cW = head.indexOf('理论重量(吨)'), cP = head.indexOf('件数'), cB = head.indexOf('采购金额(元)'), cS = head.indexOf('销售金额(元)');
  const num = (v) => { const n = Number(String(v).replace(/,/g, '')); return isFinite(n) ? n : 0; };
  const body = []; for (let i = hi + 1; i < aoa.length; i++) { if (aoa[i].every(v => v === '')) break; body.push(aoa[i]); }
  const tots = aoa.filter(x => /^合计/.test(String(x[0])));
  const modes = ['入库', '出库', '直发'].filter(m => body.some(x => x[cT] === m));
  ok('a1', modes.length >= 2, '夹具里至少有两种类型（' + modes.join('、') + '）');
  ok('a2', !aoa.some(x => String(x[0]) === '合计'), '没有混加的单行「合计」');
  ok('a3', modes.every(m => tots.some(x => x[0] === '合计（' + m + '）')) && tots.length === modes.length, '每种类型各一行合计：' + tots.map(x => x[0]).join('、'));
  modes.forEach(m => {
    const t = tots.find(x => x[0] === '合计（' + m + '）') || [], rs = body.filter(x => x[cT] === m);
    const w = rs.reduce((a, x) => a + num(x[cW]), 0), p = rs.reduce((a, x) => a + num(x[cP]), 0);
    ok('b-' + m, Math.abs(num(t[cW]) - w) < 0.0005 && num(t[cP]) === p, m + '合计吨数 ' + t[cW] + '＝本类各行之和 ' + w.toFixed(3) + '，件数 ' + t[cP] + '＝' + p);
    const bs = rs.reduce((a, x) => a + num(x[cB]), 0), ss = rs.reduce((a, x) => a + num(x[cS]), 0);
    ok('c-' + m, (m === '出库' ? t[cB] === '' || num(t[cB]) === 0 : Math.abs(num(t[cB]) - bs) < 0.011) && (m === '入库' ? t[cS] === '' || num(t[cS]) === 0 : Math.abs(num(t[cS]) - ss) < 0.011), m + '合计金额各算各的：采购 ' + t[cB] + '、销售 ' + t[cS]);
  });
  const allW = body.reduce((a, x) => a + num(x[cW]), 0);
  ok('d1', tots.every(t => Math.abs(num(t[cW]) - allW) > 0.0005), '没有哪一行合计等于全部类型之和（' + allW.toFixed(3) + '）＝不混加');
  C.done('d8032');
})();
