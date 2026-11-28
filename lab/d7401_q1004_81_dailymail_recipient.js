// -*- coding: utf-8 -*-
// d7401 · 问1004-81 dailyExportMail 离线演练：收件人取值 + 收件人→账本映射（补 d7355 的「疑似①②」，把只读判定改成可断言）
//   入口：cloudfunctions/dailyExportMail/index.js main（定时触发）；收件人取值 :288 MAIL_TO（toAll 逐个去空格）、sendBossReport REPORT_TO（:400，没配发 MAIL_TO、标题待审，配了发领导抄 MAIL_TO）
//   做法：假 nodemailer 截 sendMail 参数，三套环境变量各跑一次（每次清当天发信标记）；不真发信
//   断言：S1 MAIL_TO 没配＝一封不发、notes 记「没配邮件」；S2 只配 MAIL_TO＝流水表信 to 是逐个去空格的 MAIL_TO、日报标「待审」发 MAIL_TO、无抄送；
//        S3 配了 REPORT_TO＝日报 to 领导、cc MAIL_TO（夹具令数字自检全过）；
//        S4 事件参数夹带 to／MAIL_TO／REPORT_TO＝一律忽略，收件人只认环境变量；S5 映射：每一封（不论收件人是谁）整串只含自营账、无他家哨兵与合计，收件人只能是环境变量里的地址
//   反证（D7401_MUT，只在 lab 内改读入的源码文本，不落盘）：M1＝MAIL_TO 可被事件参数顶替；M2＝日报不抄送 MAIL_TO；M3＝MAIL_TO 没配时兜底写死地址；M4＝收件人不去空格；M5＝日报草稿不打「待审」；M6＝撤 exportCore.js:290 自营收口（他家哨兵进邮件）
//   现状＝现绿（18 项）；反证结果：M1～M6 均转红（M1 3 项、M2 1、M3 1、M4 1、M5 1、M6 3）
//   夹具说明：日报自检要过才走「发领导」，故造 CONFIG.fundLimit 与出库单 totalSale＝逐行
//   没验到：线上 MAIL_TO／REPORT_TO 真值；真发信（只截 sendMail 参数）
'use strict';
const MUT = Number(process.env.D7401_MUT || 0);
const IX = 'cloudfunctions/dailyExportMail/index.js', EC = 'cloudfunctions/dailyExportMail/exportCore.js';
const M1 = [IX, "const to = process.env.MAIL_TO || '';", "const to = event.to || process.env.MAIL_TO || '';"];
const M2 = [IX, "cc: toBoss ? to : undefined,", "cc: undefined,"];
const M3 = [IX, "const to = process.env.MAIL_TO || '';", "const to = process.env.MAIL_TO || 'fallback@lab.x';"];
const M4 = [IX, "return x.trim(); })", "return x; })"];
const M5 = [IX, "const why = !bossTo ? '【待审·未发给领导】'", "const why = !bossTo ? ''"];
const M6 = [EC, 'orders = orders.filter(function (o) { return !(o && o.stockOwner); });', 'orders = orders.filter(function (o) { return true; });'];
const C = require('./d7351_q1004_39_common');
C.installMut({ 1: [M1], 2: [M2], 3: [M3], 4: [M4], 5: [M5], 6: [M6] }, MUT);
const Module = require('module');
const SENTMAIL = [];
const FAKE_MAILER = { createTransport: () => ({ sendMail: async m => { SENTMAIL.push(m); return { messageId: 'lab' }; } }) };
function FakeZip() { this.files = {}; }
FakeZip.prototype.file = function (n, c) { this.files[n] = c; return this; };
FakeZip.prototype.generateAsync = async function () { return Buffer.from('zip'); };
const _load = Module._load;
Module._load = function (req) { if (req === 'nodemailer') return FAKE_MAILER; if (req === 'jszip') return FakeZip; return _load.apply(this, arguments); };
const { L, S, seen, ok, finish, XLSX } = C;
const SDK = require('wx-server-sdk');
SDK.downloadFile = async () => ({ fileContent: Buffer.from('img') });
const mail = L.load('cloudfunctions/dailyExportMail/index.js');
const yday = () => new Date(Date.now() + 8 * 3600e3 - 86400e3).toISOString().slice(0, 10);
function seed() {
  C.seed();
  const add = [];
  S.orders.filter(o => /^[io]ZZ/.test(String(o._id))).forEach(o => { const c = JSON.parse(JSON.stringify(o)); add.push(Object.assign(c, { _id: 'y' + o._id, code: 'Y' + o.code, date: yday(), createTime: new Date(yday() + 'T09:00:00+08:00') })); });
  S.orders = S.orders.concat(add);
  S.customer_stock_ledger = []; S.customer_stock_jobs = []; S.diff_cases = []; S.exports = []; S.requests = []; S.counters = [];
  S.__openid = ''; S.__uploads = [];
  // 让日报数字自检全过（额度够、单头合计＝逐行），日报才会走「发领导＋抄送」那条路
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1e12 }];
  S.orders.filter(o => o.mode === 'out').forEach(o => { o.totalSale = (o.items || []).reduce((a, it) => a + Number(it.salePrice || 0) * Number(it.weight || 0), 0); });
}
function xlsxBufStr(buf) { try { const wb = XLSX.read(buf, { type: 'buffer' }); return wb.SheetNames.map(n => n + JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }))).join('\n'); } catch (e) { return ''; } }
function mailStr(m) {
  let s = [m.subject, m.text, m.html].join('\n');
  (m.attachments || []).forEach(a => { s += '\n' + a.filename + '\n' + xlsxBufStr(a.content); });
  String(m.text || '').replace(/\[FILE:(\w+):([^\]]+)\]\n([A-Za-z0-9+\/=]+)\n\[\/FILE\]/g, (_, ty, nm, b) => { s += '\n' + xlsxBufStr(Buffer.from(b, 'base64')); });
  return s;
}
async function run(env, ev) {
  ['MAIL_TO', 'REPORT_TO'].forEach(k => delete process.env[k]);
  Object.assign(process.env, { SMTP_HOST: 'h', SMTP_USER: 'u', SMTP_PASS: 'p' }, env);
  S.exports = []; SENTMAIL.length = 0; S.__openid = '';
  const r = await mail.main(ev || {});
  return { r, mails: SENTMAIL.slice() };
}
const flowOf = ms => ms.find(m => /流水表/.test(m.subject || '')), repOf = ms => ms.find(m => /经营日报/.test(m.subject || ''));
const ALLOWED = ['a@lab.x', 'b@lab.x', 'boss@lab.x'];
(async () => {
  console.log('\n【d7401】问1004-81 dailyExportMail 收件人取值与账本映射' + (MUT ? '（反证 M' + MUT + '）' : ''));
  seed();
  // S1
  const s1 = await run({});
  ok(s1.mails.length === 0 && s1.r && s1.r.ok && !s1.r.mailed && (s1.r.notes || []).some(n => /没配邮件/.test(n)), 'S1 MAIL_TO 没配＝不发信、notes 记「没配邮件」（实发 ' + s1.mails.length + ' 封）');
  // S2
  const s2 = await run({ MAIL_TO: 'a@lab.x, b@lab.x' });
  const f2 = flowOf(s2.mails), p2 = repOf(s2.mails);
  ok(f2 && f2.to === 'a@lab.x,b@lab.x', 'S2 流水表信收件人＝MAIL_TO 逐个去空格（实 ' + (f2 && f2.to) + '）');
  ok(p2 && /待审/.test(p2.subject) && !p2.cc && String(p2.to).split(',').every(x => ['a@lab.x', 'b@lab.x'].indexOf(x.trim()) >= 0), 'S2 日报：REPORT_TO 没配＝只发 MAIL_TO、标题待审、无抄送（实 ' + (p2 && p2.to + '／' + p2.subject.slice(0, 12) + '／cc=' + p2.cc) + '）');
  // S3
  const s3 = await run({ MAIL_TO: 'a@lab.x, b@lab.x', REPORT_TO: 'boss@lab.x' });
  const p3 = repOf(s3.mails);
  const toBoss = p3 && p3.to === 'boss@lab.x';
  ok(p3 && toBoss && String(p3.cc || '').split(',').map(x => x.trim()).sort().join() === 'a@lab.x,b@lab.x', 'S3 日报：REPORT_TO 配了＝发领导、抄送 MAIL_TO 逐个（实 to=' + (p3 && p3.to) + '／cc=' + (p3 && p3.cc) + '）');
  ok(toBoss, 'S3 夹具有效：自检全过时日报真走「发领导」（实 to=' + (p3 && p3.to) + '）');
  // S4 事件参数夹带
  const s4 = await run({ MAIL_TO: 'a@lab.x', REPORT_TO: 'boss@lab.x' }, { to: 'evil@lab.x', MAIL_TO: 'evil@lab.x', REPORT_TO: 'evil@lab.x', bossTo: 'evil@lab.x' });
  ok(s4.mails.length >= 2 && s4.mails.every(m => !/evil/.test([m.to, m.cc, m.bcc].join(','))), 'S4 事件参数夹带的收件人被忽略（实 ' + s4.mails.map(m => m.to).join('｜') + '）');
  // S5 映射：所有套环境下每封整串只含自营
  const all = [].concat(s2.mails, s3.mails, s4.mails);
  all.forEach((m, i) => {
    const bad = seen(mailStr(m)).filter(v => v !== '自营');
    ok(!bad.length, 'S5 第 ' + (i + 1) + ' 封（→' + m.to + '）整串只含自营账（漏：' + bad.join('＋') + '）');
    const tos = [m.to, m.cc].filter(Boolean).join(',').split(',').map(x => x.trim()).filter(Boolean);
    ok(tos.every(x => ALLOWED.indexOf(x) >= 0), 'S5 第 ' + (i + 1) + ' 封收件人 ' + tos.join('、') + ' 都在环境变量里');
  });
  finish('d7401');
})();
