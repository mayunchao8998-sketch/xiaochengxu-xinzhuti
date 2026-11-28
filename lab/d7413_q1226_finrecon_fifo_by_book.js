// -*- coding: utf-8 -*-
// d7413 · 问1226 主体：财务对账表（finrecon）的入库价按「本单所属账本」摊批，三本账不混池。
// 病：finReconRows 把全部账本的 in/out 一起喂 batchLots，不传 book；混着几本账时 bookOnly 只留自营，集采／本部订单的批永远对不上（待核）、
//     或被自营的批顶替。治：batchLots 带 book＝本单 stockOwner。export 与 dailyExportMail 镜像两份同改。
// 反证：D7413_MUT=1 把两份的 book 实参去掉（改前原样）→ 集采、本部两项必红。
// 没验到：真实线上数据。
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module');
require('./_tmpclean.js');
const { stub, ROOT, S } = require('./load');
const MUT = process.env.D7413_MUT === '1';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const J = '集采分公司', H = '物资贸易总部';
function loadT(file) {
  let src = fs.readFileSync(file, 'utf8');
  if (MUT) src = src.replace(", book: String(order.stockOwner || '') })", ' })');
  src += '\n;module.exports.__T = { finReconRows: finReconRows };';
  const m = new Module(file, null); m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([path.join(__dirname, 'node_modules')]);
  const req = id => (id === 'wx-server-sdk' ? stub : (id === 'jszip' || id === 'nodemailer') ? {} : m.require(id));
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports.__T;
}
const SP = 'Φ20×12000';
const IN = (id, o, p) => ({ _id: id, code: 'RK-' + id, mode: 'in', date: '2026-08-29', stockOwner: o, items: [{ spec: SP, weight: 50, settled: true, costPrice: p, costAmount: 50 * p }] });
const OUT = (o) => ({ _id: 'x' + (o || 'S'), code: 'XS-' + (o || 'S'), mode: 'out', wxStatus: 'done', date: '2026-09-25', stockOwner: o, saleSettleStatus: 'settled', items: [{ spec: SP, weight: 10, salePrice: 4000, pieces: 8 }] });
const ORDERS = () => [IN('s', '', 2900), IN('j', J, 3300), IN('h', H, 3400)];
(async () => {
  console.log('\n【d7413】问1226 finrecon 入库价按本单账本摊批' + (MUT ? '（反证：去掉 book）' : ''));
  for (const [label, rel] of [['export', 'cloudfunctions/export/index.js'], ['dailyExportMail 镜像', 'cloudfunctions/dailyExportMail/exportCore.js']]) {
    const EX = loadT(path.join(ROOT, rel));
    for (const [nm, own, want] of [['自营', '', 2900], ['集采', J, 3300], ['本部', H, 3400]]) {
      Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
      S.prices = []; S.orders = ORDERS().concat([OUT(own)]);
      const rows = await EX.finReconRows(OUT(own));
      ok(rows.length === 1 && rows[0].base === want, label + '·' + nm + '单入库价取本账批 ' + want + '（实得 ' + rows.map(r => r.base).join('/') + '）');
    }
  }
  if (bad) { console.log('\n❌ d7413 ' + bad + ' 项不过'); process.exit(1); }
  console.log('\n✅ d7413 全部通过');
})();
