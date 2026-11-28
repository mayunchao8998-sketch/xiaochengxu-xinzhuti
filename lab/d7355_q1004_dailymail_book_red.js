// -*- coding: utf-8 -*-
// d7355 · 问1004-39 dailyMail（每日定时邮件）账本隔离：cloudfunctions/dailyExportMail/index.js:66 main（定时触发，无身份）、:149 MAIL_TO、:261 REPORT_TO、:174 附件、:177-:200 正文 base64 内嵌块；
//   取数收口：exportCore.js:290（流水表）、pickupList.js:45（提货单）、arrivalList.js:94（到货通知单）、brief.js:32（经营日报）；api 侧只有 api/opsboard.js:14/:75（运维健康，读 mailMark 的 sentAt／bizDate，无业务数）
//   入口性质（只读判定）：dailyMail 是定时器，没有「逐收件人生成」这回事——一次生成一份自营口径的文件和正文，按 MAIL_TO（逗号分隔，全员同一份）发出，第二封日报发 REPORT_TO（没配发给 MAIL_TO）。
//     不对 bookAll 开放（无身份、无 openid；有 OPENID 直接拒），所以「杨晓锋档正向对照」不适用；正向对照改为：自营哨兵必须真出现在邮件产出里（非空转），撤收口后他家哨兵必须进来（证明夹具有效）。
//   哨兵：自营 1111.111、集采 7777.777、本部 8888.888 吨，合计 17777.776；记号 ZZS／ZZJ／ZZH、规格、车牌同判；另给每家造了前一天（日报统计日）的进出单，让日报也带数
//   断言：A 邮件（标题、正文、html、附件 xlsx、正文内嵌 base64 的 xlsx）整串不含集采、本部哨兵和合计；B 自营哨兵真出现在流水表和日报里；C 有 OPENID 调用被拒、不发信；
//        D 每封邮件的收件人都只是环境变量里配的那几个（只读判定，疑似项另打印，不计失败）
//   疑似（不计失败，打印）：①收件人取固定环境变量 MAIL_TO／REPORT_TO，代码里没有「收件人→账本」映射，配了谁就收同一份自营账（线上取值没验到）；②批次目录里的 custstock／unitstock（mailSkip，不进邮件）含三家数量，给 Mac 对账用
//   反证（D7355_MUT，只在 lab 内改读入的源码文本，不落盘）：M1＝撤 exportCore.js:290；M2＝撤 pickupList.js:45；M3＝撤 arrivalList.js:94；M4＝撤 brief.js:32；M5＝M1～M4 全撤
//   现状＝现绿（9 项）：他家与合计哨兵不出现在两封邮件的标题、正文、附件、内嵌块里；自营哨兵真出现。没有红项，只有两条疑似（收件人环境变量，线上值没验到）。
//   反证结果：M1 转红 1 项（流水表邮件漏集采＋本部）、M2 转红 1、M3 转红 1（二者都是流水表邮件的附件带出他家）、M4 转红 2（日报漏合计、自营哨兵消失）、M5 转红 3。五种撤法均转红。
//   没验到：MAIL_TO／REPORT_TO 线上值；真发信（只截 sendMail 参数）；批次目录里 custstock／unitstock 夹具造数下为空，未能验其内容；凭证 zip 为桩；dailyExportMail 的 finrecon 分支（exportCore.js:1586）本邮件不走，已由 d7354 管。
'use strict';
const MUT = Number(process.env.D7355_MUT || 0);
const EC = 'cloudfunctions/dailyExportMail/exportCore.js', PL = 'cloudfunctions/dailyExportMail/pickupList.js', AL = 'cloudfunctions/dailyExportMail/arrivalList.js', BR = 'cloudfunctions/dailyExportMail/brief.js';
const F = 'return !(o && o.stockOwner); });';
const M1 = [EC, 'orders = orders.filter(function (o) { ' + F, 'orders = orders.filter(function (o) { return true; });'];
const M2 = [PL, '.filter(function (o) { ' + F, '.filter(function (o) { return true; });'];
const M3 = [AL, '.filter(function (o) { ' + F, '.filter(function (o) { return true; });'];
const M4 = [BR, 'orders = (orders || []).filter(function (o) { ' + F, 'orders = (orders || []).filter(function (o) { return true; });'];
const C = require('./d7351_q1004_39_common');
C.installMut({ 1: [M1], 2: [M2], 3: [M3], 4: [M4], 5: [M1, M2, M3, M4] }, MUT);
const Module = require('module');
const SENTMAIL = [];
const FAKE_MAILER = { createTransport: () => ({ sendMail: async m => { SENTMAIL.push(m); return { messageId: 'lab' }; } }) };
function FakeZip() { this.files = {}; }
FakeZip.prototype.file = function (n, c) { this.files[n] = c; return this; };
FakeZip.prototype.generateAsync = async function () { return Buffer.from('zip'); };
const _load = Module._load;
Module._load = function (req) { if (req === 'nodemailer') return FAKE_MAILER; if (req === 'jszip') return FakeZip; return _load.apply(this, arguments); };
const { L, S, as, J, H, SENT, TOTAL, NM, TOK, seed: seed0, seen, ok, finish, files, XLSX } = C;
const SDK = require('wx-server-sdk');
SDK.downloadFile = async () => ({ fileContent: Buffer.from('img') });
const mail = L.load('cloudfunctions/dailyExportMail/index.js');
const yday = () => new Date(Date.now() + 8 * 3600e3 - 86400e3).toISOString().slice(0, 10);
function seed() {
  seed0();
  const add = [];
  S.orders.filter(o => /^[io]ZZ/.test(String(o._id))).forEach(o => {
    const t = o._id.slice(1), c = JSON.parse(JSON.stringify(o));
    add.push(Object.assign(c, { _id: 'y' + o._id, code: 'Y' + o.code, date: yday(), createTime: new Date(yday() + 'T09:00:00+08:00') }));
  });
  S.orders = S.orders.concat(add);
  S.customer_stock_ledger = []; S.customer_stock_jobs = []; S.diff_cases = []; S.exports = []; S.requests = []; S.counters = [];
  S.__openid = ''; S.__uploads = [];
}
function xlsxBufStr(buf) {
  try { const wb = XLSX.read(buf, { type: 'buffer' }); return wb.SheetNames.map(n => n + JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }))).join('\n'); } catch (e) { return ''; }
}
function mailStr(m) {
  let s = [m.subject, m.text, m.html].join('\n');
  (m.attachments || []).forEach(a => { s += '\n' + a.filename + '\n' + xlsxBufStr(a.content); });
  // 正文里 [FILE:type:name]\nbase64\n[/FILE] 内嵌块，解开 xlsx 再判
  String(m.text || '').replace(/\[FILE:(\w+):([^\]]+)\]\n([A-Za-z0-9+\/=]+)\n\[\/FILE\]/g, (_, ty, nm, b) => { s += '\n[内嵌 ' + ty + ' ' + nm + ']\n' + xlsxBufStr(Buffer.from(b, 'base64')); });
  return s;
}
(async () => {
  console.log('\n【d7355】问1004-39 dailyMail 账本隔离' + (MUT ? '（反证 M' + MUT + '）' : ''));
  seed();
  Object.assign(process.env, { SMTP_HOST: 'h', SMTP_USER: 'u', SMTP_PASS: 'p', MAIL_TO: 'a@lab.x, b@lab.x', REPORT_TO: 'boss@lab.x' });
  // C 有 OPENID 的调用：拒、不发信
  S.__openid = 'o-yx';
  const rx = await mail.main({});
  ok(rx && rx.ok === false && !SENTMAIL.length, 'C 带 OPENID（小程序直调）被拒、不发信');
  S.__openid = '';
  const r = await mail.main({});
  ok(r && r.ok && r.mailed, '夹具有效：定时调用成功并发信（' + JSON.stringify({ ok: r && r.ok, mailed: r && r.mailed, notes: r && r.notes }).slice(0, 160) + '）');
  ok(SENTMAIL.length >= 2, '发出两封：对账邮件＋经营日报（实际 ' + SENTMAIL.length + ' 封）');
  const flowMail = SENTMAIL.find(m => /流水表/.test(m.subject || '')), repMail = SENTMAIL.find(m => /经营日报/.test(m.subject || ''));
  // A 每封整串不含他家与合计
  SENTMAIL.forEach((m, i) => {
    const s = mailStr(m), sv = seen(s);
    const bad = sv.filter(v => v !== '自营');
    ok(!bad.length, 'A 第 ' + (i + 1) + ' 封（' + String(m.subject).slice(0, 14) + '→' + m.to + '）整串不含他家与合计（漏：' + bad.join('＋') + '）');
  });
  // B 自营哨兵真出现
  ok(flowMail && seen(mailStr(flowMail)).indexOf('自营') >= 0, 'B 流水表邮件里真出现自营哨兵（出' + JSON.stringify(flowMail ? seen(mailStr(flowMail)) : []) + '）');
  ok(repMail && /1111\.111|1,111\.111/.test(mailStr(repMail)), 'B 日报里真出现自营哨兵 1111.111（非空转）');
  // D 收件人只是环境变量里的
  const allowed = ['a@lab.x', 'b@lab.x', 'boss@lab.x'];
  SENTMAIL.forEach((m, i) => { const tos = String(m.to).split(',').map(x => x.trim()); ok(tos.every(x => allowed.indexOf(x) >= 0), 'D 第 ' + (i + 1) + ' 封收件人 ' + m.to + ' 都在环境变量里'); });
  // 批次目录里 mailSkip 文件（不进邮件）
  const bat = Object.keys(files).filter(k => /客户存货|单位寄存货/.test(k));
  const batSeen = {}; bat.forEach(k => { batSeen[k.split('/').pop()] = seen(xlsxBufStr(files[k])); });
  console.log('  ℹ 批次目录 mailSkip 文件（不进邮件）：' + JSON.stringify(batSeen));
  // 疑似
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'cloudfunctions/dailyExportMail/index.js'), 'utf8');
  console.log('  ⚠ 疑似①：收件人取固定环境变量（MAIL_TO ' + (/process\.env\.MAIL_TO/.test(src) ? '有' : '无') + '、REPORT_TO ' + (/process\.env\.REPORT_TO/.test(src) ? '有' : '无') + '），无「收件人→账本」映射，全员收同一份自营账；线上值没验到');
  console.log('  ⚠ 疑似②：第二封日报 REPORT_TO 没配则发给 MAIL_TO（待审稿），配了发领导抄 MAIL_TO；收件人是谁线上值没验到');
  finish('d7355');
})();
