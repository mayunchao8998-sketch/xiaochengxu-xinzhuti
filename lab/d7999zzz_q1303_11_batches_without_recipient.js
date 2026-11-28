// -*- coding: utf-8 -*-
// 问1303-11：导出批次与邮件解绑——没配集采、本部收件人，定时入口照样为三本账各出一份批次；
// 反证：把「没配收件人就跳过」加回去，本演练必须变红。
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
let bad = 0, total = 0;
const ok = (n, c) => { total++; if (!c) { bad++; console.log('  ❌', n); } else console.log('  ✅', n); };
const file = path.join(root, 'cloudfunctions/dailyExportMail/index.js');
const src = fs.readFileSync(file, 'utf8');
const load = (muts) => {
  let code = src;
  (muts || []).forEach(m => { if (code.indexOf(m[0]) < 0) throw new Error('反证锚点不在：' + m[0]); code = code.split(m[0]).join(m[1]); });
  code = code.replace('async function runBook(event) {', 'async function runBook(event) { if (global.__rb) return global.__rb(event);');
  const mod = { exports: {} };
  const stub = { init() {}, DYNAMIC_CURRENT_ENV: 1, getWXContext() { return {}; }, database() { return {}; } };
  const req = p => {
    if (p === 'wx-server-sdk') return stub;
    if (p === 'crypto') return require('crypto');
    if (p === './mailbook.js') return require(path.join(root, 'cloudfunctions/dailyExportMail/mailbook.js'));
    return new Proxy(function () {}, { get: () => () => ({}) });
  };
  new Function('require', 'module', 'exports', code)(req, mod, mod.exports);
  return mod.exports;
};
const run = async (muts) => {
  const ran = [];
  global.__rb = async (ev) => { ran.push(ev.book); return { ok: true }; };
  ['MAIL_TO', 'MAIL_TO_CS', 'MAIL_TO_HQ'].forEach(k => delete process.env[k]);
  const MB = require(path.join(root, 'cloudfunctions/dailyExportMail/mailbook.js'));
  Object.keys(MB.BOOKS).forEach(k => delete process.env[MB.BOOKS[k].toEnv]);
  const m = load(muts); await m.main({});
  return ran.slice().sort().join();
};
(async () => {
  const MB = require(path.join(root, 'cloudfunctions/dailyExportMail/mailbook.js'));
  const want = Object.keys(MB.BOOKS).sort().join();
  ok('三本账键恰为 self／cs／hq', want === 'cs,hq,self');
  ok('一个收件人都没配：三本账批次照出', (await run()) === want);
  let red = false;
  try { red = (await run([["    // 问1303-11：批次与邮件解绑", "    if (k !== 'self' && !process.env[MB.BOOKS[k].toEnv]) continue;\n    // 问1303-11：批次与邮件解绑"]])) !== want; } catch (e) { red = false; }
  ok('反证：加回「没配收件人就跳过」必须变红', red);
  console.log(bad ? '❌ 问1303-11 有 ' + bad + ' 处不对' : '✅ 问1303-11 全绿（' + total + ' 项）');
  process.exit(bad ? 1 : 0);
})();
