// d1170～d1174 共用：收发存装订状态列（2026-10-10 用户「加装订状态列」）。假数据全带 FAKE_。
const fs = require('fs');
const { load, stub, S, as } = require('./load');
const XLSX = require('./node_modules/xlsx-js-style');
const { seed } = require('./d1170_sfc_binder_seed');
const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const EX = 'cloudfunctions/export/index.js';
const DROP_COL = "      await sfcBinderCol(calc.rows);   // 装订状态列（最后一列）\n";   // 撤修用：去掉这一行＝没有装订状态取数
async function gen(who, s, e, opts) {
  const fn = load(EX, opts && opts.drop ? { drop: opts.drop } : undefined);
  as(who || 'o-k');
  const r = await fn.main({ type: 'sfc', start: s, end: e });
  if (!r.ok) return { r };
  const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')]);
  return { r, ws: wb.Sheets[wb.SheetNames[0]], buf: files[String(r.fileID).replace('cloud://lab/', '')] };
}
const mkOk = () => { let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; }; ok.bad = () => bad; return ok; };
const colS = ws => Object.keys(ws).filter(k => /^U\d+$/.test(k) && k !== 'U4').map(k => ({ addr: k, v: ws[k].v })).filter(x => x.v !== '');
module.exports = { gen, mkOk, colS, seed, S, as, stub, XLSX, DROP_COL, load, fs, path: require('path') };
