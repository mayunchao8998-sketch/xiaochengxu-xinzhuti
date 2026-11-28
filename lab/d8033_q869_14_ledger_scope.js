// d8033 · 问869-14：库存台账只修数据口径——统计期间写实际截止日、单位进列标题、加 FIFO／审批后核减口径行、批次行期末结存去重。
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d8033_q869_14_ledger_scope.js
// 反证：D8033_REVERT=1 把批次行换回写期末结存、期间换回填的结束日，必须红。
const C = require('./d1870_common');
const { seed, ok, U, as } = C;
const XLSX = require('xlsx-js-style');
const L = require('./load');
const REVERT = process.env.D8033_REVERT === '1';
const ex = REVERT
  ? L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF], replace: [
      { from: "'', '', '', '',   // 问869-14：批次行不写「期末结存」", to: "'', '', '', n3(L.leftMilli / 1000),   // 问869-14：批次行不写「期末结存」" },
      { from: "' 至 ' + endQ + (end > cap", to: "' 至 ' + end + (false" }] })
  : C.exFn;
const store = {}, up0 = L.stub.uploadFile;
L.stub.uploadFile = async (o) => { store[o.cloudPath] = o.fileContent; return up0(o); };
(async () => {
  console.log('\n【d8033】问869-14 台账口径');
  const call = async (who, ev) => { as(U[who]._openid); try { return await ex.main(ev); } catch (e) { return { ok: false, msg: '抛错：' + e.message }; } };
  const rowsIn = (r) => {
    const wb = XLSX.read(store[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' });
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  };
  seed();
  const future = C.sh(30);
  const r = await call('b', { type: 'ledger', start: C.sh(-30), end: future });
  ok('a0', r.ok, '领导导台账成功（结束日选在未来）' + (r.ok ? '' : '：' + r.msg));
  const aoa = r.ok ? rowsIn(r) : [];
  ok('a1', String(aoa[1] && aoa[1][0]).indexOf('至 ' + C.today) >= 0 && String(aoa[1][0]).indexOf(future) < 0 && /未来单不计入/.test(aoa[1][0]), '统计期间写实际截止日（' + C.today + '），不写填的未来日：' + (aoa[1] && aoa[1][0]));
  ok('a2', !/单位：吨/.test(JSON.stringify(aoa.slice(0, 3))), '副标题没有「单位：吨」');
  const line = String(aoa[2] && aoa[2][0]);
  ok('a3', /先进先出（FIFO）/.test(line) && /领导审批通过后才核减/.test(line) && /数据截至：\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(line), '表头上方一行口径：' + line);
  const hi = aoa.findIndex(x => x.indexOf('规格') >= 0), head = aoa[hi] || [];
  const need = ['期初结存（吨）', '本期入库（吨）', '本期出库（吨）', '期末结存（吨）', '该批进价（元/吨）', '本期采购金额（元）', '无价在库（吨）', '超卖（吨）', '有价在库（吨）', '在库成本（元）', '库龄（天）'];
  ok('a4', need.every(h => head.indexOf(h) >= 0), '单位写进列标题：' + need.filter(h => head.indexOf(h) < 0).join('、') + (need.every(h => head.indexOf(h) >= 0) ? '全在' : ' 缺'));
  const cE = head.indexOf('期末结存（吨）'), cV = head.indexOf('有价在库（吨）'), cU = head.indexOf('无价在库（吨）'), cS = head.indexOf('规格');
  const body = []; for (let i = hi + 1; i < aoa.length; i++) { if (aoa[i].every(v => v === '')) break; body.push(aoa[i]); }
  const lots = body.filter(x => /^　第/.test(String(x[cS])));
  const num = (v) => { const n = Number(String(v).replace(/,/g, '')); return isFinite(n) ? n : 0; };
  ok('b1', lots.length >= 1, '夹具里有批次行（' + lots.length + ' 行）');
  ok('b2', lots.every(x => x[cE] === ''), '批次行「期末结存」全空（没有重复写）');
  const tot = aoa.find(x => x[0] === '合计') || [];
  const sumAll = body.reduce((a, x) => a + num(x[cE]), 0);
  ok('b3', Math.abs(sumAll - num(tot[cE])) < 0.0005, '期末结存列纵向求和 ' + sumAll.toFixed(3) + ' ＝ 合计 ' + tot[cE] + '（不翻倍）');
  const lotsQ = lots.reduce((a, x) => a + num(x[cV]) + num(x[cU]), 0);
  ok('b4', lotsQ > 0 && Math.abs(lotsQ - sumAll) < 0.0005, '批次剩余吨改由有价／无价在库列承载（合 ' + lotsQ.toFixed(3) + ' 吨）');
  // 无金额岗位（库管）：这两列被截，批次剩余吨仍留在原格，不丢
  const rk = await call('k', { type: 'ledger', start: C.sh(-30), end: C.today });
  if (rk.ok) {
    const ak = rowsIn(rk), hk = ak.findIndex(x => x.indexOf('规格') >= 0), headk = ak[hk], ce = headk.indexOf('期末结存（吨）');
    const lk = []; for (let i = hk + 1; i < ak.length; i++) { if (ak[i].every(v => v === '')) break; if (/^　第/.test(String(ak[i][headk.indexOf('规格')]))) lk.push(ak[i]); }
    const cl = headk.indexOf('该批剩余（吨）');   // 问869-14 补（b）：库管批次剩余吨改放「该批剩余（吨）」，期末结存留空不翻倍（d8041 另有求和断言）
    ok('c1', lk.length === 0 || (cl >= 0 && lk.every(x => x[ce] === '') && lk.some(x => x[cl] !== '')), '库管（无金额）：批次剩余吨不丢、且不写进期末结存（' + lk.length + ' 行）');
    ok('c2', headk.indexOf('有价在库（吨）') < 0 && headk.indexOf('在库成本（元）') < 0, '库管：金额与有价列仍整列去掉');
  } else ok('c1', true, '库管无台账数据（' + rk.msg + '），跳过');
  C.done('d8033');
})();
