// d2228 · 2026-10-16 X11 导出抬头主体：山西建投物资贸易有限公司 → 山晋国际贸易（海南）有限公司
//   流水表标题、到货通知单「客户名称」列取 ORG 常量；入库单抬头「山晋国际 · 闻喜库」（闻喜库）不动
// 撤修反证：D2228_REVERT=1 把三处常量换回原文再跑，必须红
const fs = require('fs'), path = require('path'), Module = require('module');
const REVERT = process.env.D2228_REVERT === '1';
const NEW = '山晋国际贸易（海南）有限公司', OLD = '山西建投物资贸易有限公司';
const UNDO = [['cloudfunctions/export/index.js', "const ORG = '" + NEW + "';", "const ORG = '" + OLD + "';"],
  ['cloudfunctions/dailyExportMail/mailbook.js', "/有限公司$/.test(k); })[0] || '';", "/有限公司$/.test(k); })[0] && '" + OLD + "' || '';"]];   // 问1226-02：日报邮件抬头改取账本表（mailbook），新主体名在那里
if (REVERT) {
  const hit = f => { const fp = String(f).replace(/\\/g, '/'); return UNDO.filter(u => fp.endsWith(u[0])); };
  const swap = (t, us) => { for (const u of us) { if (t.indexOf(u[1]) < 0) { console.log('撤修锚点没找到：' + u[0]); process.exit(3); } t = t.split(u[1]).join(u[2]); } return t; };
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) { const s = orig.apply(fs, arguments), us = typeof f === 'string' ? hit(f) : []; if (!us.length) return s; const t = swap(String(s), us); return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t); };
  const js = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) { const us = hit(filename); if (!us.length) return js(mod, filename); mod._compile(swap(orig.call(fs, filename, 'utf8'), us), filename); };
}
const C = require('./d1870_common');
const { U, seed, sheet, ok, sh, today } = C;
(async () => {
  seed();
  const R = path.join(__dirname, '..');
  const fl = await sheet('b', { type: 'flow', start: sh(-30), end: today });
  ok('1', !fl.err && fl.rows[0][0].indexOf(NEW) === 0 && fl.txt.indexOf(OLD) < 0, '流水表标题抬头是新主体（' + (fl.rows && fl.rows[0][0]) + '）');
  const ar = await sheet('b', { type: 'arrival', start: sh(-30), end: today });
  ok('2', !ar.err && ar.txt.indexOf(NEW) >= 0 && ar.txt.indexOf(OLD) < 0, '到货通知单「客户名称」列＝新主体');
  { const f = 'cloudfunctions/export/index.js', s = fs.readFileSync(path.join(R, f), 'utf8');
    ok('3', s.indexOf("const ORG = '" + NEW + "';") >= 0, f + ' 的 ORG 常量是新主体'); }
  // 问1226-02：日报邮件两个文件不再手写 ORG，抬头统一取 mailbook 账本表；自营账抬头必须是新主体，两文件源码里不得留旧名
  ok('3', require('../cloudfunctions/dailyExportMail/mailbook.js').BOOKS.self.org === NEW, 'dailyExportMail 账本表自营抬头是新主体');
  for (const f of ['cloudfunctions/dailyExportMail/exportCore.js', 'cloudfunctions/dailyExportMail/arrivalList.js']) {
    const s = fs.readFileSync(path.join(R, f), 'utf8');
    ok('3', s.split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n').indexOf(OLD) < 0 && /MB\.get\(\)\.org/.test(s), f + ' 抬头取账本表、不留旧主体名');
  }
  const ib = await sheet('b', { type: 'inbill', start: sh(-30), end: today });
  ok('4', !ib.err && ib.txt.indexOf('山晋国际 · 闻喜库入库明细') >= 0 && ib.txt.indexOf(NEW) < 0, '入库单抬头「山晋国际 · 闻喜库入库明细」没动');
  const src = fs.readFileSync(path.join(R, 'cloudfunctions/export/index.js'), 'utf8');
  ok('4', /BILL_TITLE_ORG = '山晋国际';/.test(src), 'BILL_TITLE_ORG 仍是「山晋国际」');
  console.log(C.bad() ? 'd2228 ❌ ' + C.bad() + ' 项不过' + (REVERT ? '（撤修模式）' : '') : 'd2228 ✅ 全过' + (REVERT ? '（撤修模式，不该全过）' : ''));
  process.exit(C.bad() ? 1 : 0);
})().catch(e => { console.log('抛错 ' + e.stack); process.exit(2); });
