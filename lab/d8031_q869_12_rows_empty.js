// d8031 · 问869-12：文件卡「行数」＝数据行（不含标题、表头、合计、注）；流水、台账一行数据都没有＝不上传，回「这段时间没有数据」。
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d8031_q869_12_rows_empty.js
// 反证：D8031_REVERT=1 把修法在内存里换回原文再跑，必须红。
const C = require('./d1870_common');
const { seed, ok, U, as, S } = C;
const XLSX = require('xlsx-js-style');
const L = require('./load');
const REVERT = process.env.D8031_REVERT === '1';
const ex = REVERT
  ? L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF], replace: [
      { from: "if (dataN === 0 && (type === 'ledger' || type === 'flow')) return", to: "if (false) return" },
      { from: "let rowsN = dataN;", to: "let rowsN = null;" }] })
  : C.exFn;
const store = {}, up0 = L.stub.uploadFile;
L.stub.uploadFile = async (o) => { store[o.cloudPath] = o.fileContent; return up0(o); };
(async () => {
  console.log('\n【d8031】问869-12 行数口径与空表');
  const call = async (who, ev) => { as(U[who]._openid); try { return await ex.main(ev); } catch (e) { return { ok: false, msg: '抛错：' + e.message }; } };
  const rowsIn = (r) => {
    const wb = XLSX.read(store[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' });
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  };
  // 数据行：表头之后、第一个空行之前、非「合计」行
  const dataN = (aoa, headKey) => { const hi = aoa.findIndex(r => r.indexOf(headKey) >= 0); let n = 0; for (let i = hi + 1; i < aoa.length; i++) { if (aoa[i].every(v => v === '')) break; if (/^合计/.test(String(aoa[i][0]))) continue; n++; } return n; };
  seed();
  const R = { start: C.sh(-30), end: C.today };
  let r = await call('b', Object.assign({ type: 'flow' }, R));
  ok('a1', r.ok && r.rows >= 3, '流水：有数据，rows 有值（' + r.rows + '）');
  const aoaF = r.ok ? rowsIn(r) : [];
  ok('a2', r.ok && r.rows === dataN(aoaF, '单据编号'), '流水 rows＝数据行数 ' + dataN(aoaF, '单据编号') + '（不含标题、表头、合计、注；实得 ' + r.rows + '）');
  r = await call('b', Object.assign({ type: 'ledger' }, R));
  const aoaL = r.ok ? rowsIn(r) : [];
  ok('a3', r.ok && r.rows === dataN(aoaL, '规格'), '台账 rows＝数据行数 ' + dataN(aoaL, '规格') + '（规格行＋批次行，不含合计；实得 ' + r.rows + '）');
  // 空表
  const E = { start: '2001-01-01', end: '2001-01-31' };
  const n0 = Object.keys(store).length;
  r = await call('b', Object.assign({ type: 'flow' }, E));
  ok('b1', r.ok === false && r.msg === '这段时间没有数据' && !r.fileID, '流水空期间：不出文件，回「' + r.msg + '」');
  r = await call('b', Object.assign({ type: 'ledger' }, E));
  ok('b2', r.ok === false && r.msg === '这段时间没有数据' && !r.fileID, '台账空期间：不出文件，回「' + r.msg + '」');
  ok('b3', Object.keys(store).length === n0, '空表没有上传（文件数不变 ' + n0 + '）');
  r = await call('s', Object.assign({ type: 'flow', spec: 'Φ99×9000' }, R));
  ok('b4', r.ok === false && r.msg === '这段时间没有数据', '筛选后没行：同样不出文件');
  // 厂边库列表表（问869-10 另案）与 unitrecon 不受影响：listx 空表照旧出文件
  r = await call('b', { type: 'listx', kind: 'inventory', start: E.start, end: E.end });
  ok('c1', r.ok !== false || !/这段时间没有数据/.test(String(r.msg)), '厂边库列表不套这条（问869-10 另案）');
  C.done('d8031');
})();
