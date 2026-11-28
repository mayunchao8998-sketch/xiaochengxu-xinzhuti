// -*- coding: utf-8 -*-
// d7390 · 问1004-81：dailyExportMail 离线演练入口（日报邮件三本账）
//   入口：假 nodemailer 收信、假 SMTP／MAIL_TO／REPORT_TO 只在本进程里设，线上环境变量不动；定时触发＝OPENID 为空，直调 main。
//   验：昨天自营、集采、本部各有进出库，经营日报（第二封）只算自营——吨数＝手算、正文不出现集采、本部的单号；
//       反证：把自营那笔拿掉，日报进出吨数归零（证明数确实来自自营单，不是写死）。
//   没验到：真 SMTP 送达、线上环境变量取值、真云存储。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const Module = require('module');
const _load = Module._load;
const SENT = [];
const FAKE_MAILER = { createTransport: () => ({ sendMail: async (m) => { SENT.push(m); return {}; } }) };
function FakeZip() { this.files = {}; }
FakeZip.prototype.file = function (n, c) { this.files[n] = c; return this; };
FakeZip.prototype.generateAsync = async function () { return Buffer.from('zip'); };
Module._load = function (req) { if (req === 'nodemailer') return FAKE_MAILER; if (req === 'jszip') return FakeZip; return _load.apply(this, arguments); };
const { load, S } = require('./load');
const mail = load('cloudfunctions/dailyExportMail/index.js');
const err0 = console.error; console.error = function () {};
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const yest = new Date(Date.parse(today + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
const JC = '集采', HQ = '本部';
const it = (w, sale) => [{ spec: 'Φ12×12', pieces: Math.round(w * 10), weight: w, saleAmount: sale || 0, price: 3000, lineId: 'l' + Math.random().toString(16).slice(2, 14) }];
function seed(withOwn) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = []; S.plans = []; S.customer_stock_ledger = []; S.customer_stock_jobs = []; S.diff_cases = []; S.requests = [];
  S.counters = []; S.oplogs = []; S.reqResults = []; S.exports = [];
  S.__openid = ''; S.__uploads = []; S.__throwOn = null; S.__missing = null; S.__throwNth = null; S.__addThrowOn = null;
  const o = [];
  if (withOwn) {
    o.push({ _id: 'OWN-IN', mode: 'in', code: 'RK-OWN-1', date: yest, voided: false, items: it(10), logs: [] });
    o.push({ _id: 'OWN-OUT', mode: 'out', wxStatus: 'done', code: 'CK-OWN-1', date: yest, voided: false, items: it(4, 20000), logs: [] });
  }
  o.push({ _id: 'JC-IN', mode: 'in', code: 'RK-JC-7777', date: yest, voided: false, stockOwner: JC, items: it(7), logs: [] });
  o.push({ _id: 'JC-OUT', mode: 'out', wxStatus: 'done', code: 'CK-JC-7777', date: yest, voided: false, stockOwner: JC, items: it(3, 99999), logs: [] });
  o.push({ _id: 'HQ-IN', mode: 'in', code: 'RK-HQ-8888', date: yest, voided: false, stockOwner: HQ, items: it(5), logs: [] });
  o.push({ _id: 'HQ-OUT', mode: 'out', wxStatus: 'done', code: 'CK-HQ-8888', date: yest, voided: false, stockOwner: HQ, items: it(2, 88888), logs: [] });
  S.orders = o;
  SENT.length = 0;
  process.env.MAIL_TO = 'lab@x'; process.env.REPORT_TO = 'boss@x'; process.env.SMTP_HOST = 'h'; process.env.SMTP_USER = 'u'; process.env.SMTP_PASS = 'p';
}
(async () => {
  console.log('【d7390】dailyExportMail 离线入口：日报邮件三本账');
  seed(true);
  const r = await mail.main({ Type: 'Timer' });
  ok(r && r.ok === true && r.mailed === true, '定时触发直调 main：发信成功（' + JSON.stringify(r && r.notes) + '）');
  ok(SENT.length === 2, '两封：对账邮件＋经营日报（实得 ' + SENT.length + ' 封）');
  const rep = r && r.report;
  ok(rep && rep.day === today && rep.inn.tons === 10 && rep.out.tons === 4 && rep.out.sale === 20000, '日报统计昨天，进 10 吨、出 4 吨＝自营手算、销售额 20000，不含集采 7／3、本部 5／2（实得 ' + JSON.stringify(rep && { inn: rep.inn, out: rep.out }) + '）');
  const all = SENT.map(m => String(m.subject || '') + '\n' + String(m.text || '') + '\n' + String(m.html || '')).join('\n');
  ok(!/RK-JC-7777|CK-JC-7777|RK-HQ-8888|CK-HQ-8888|99999|88888/.test(all), '两封正文都不出现集采、本部的单号与金额');
  console.log('\n反证：拿掉自营那两笔');
  seed(false);
  const r2 = await mail.main({ Type: 'Timer' });
  ok(r2 && r2.report && r2.report.inn.tons === 0 && r2.report.out.tons === 0 && r2.report.out.sale === 0, '只剩集采、本部单：日报进出吨数归零（实得 ' + JSON.stringify(r2 && r2.report && { inn: r2.report.inn, out: r2.report.out }) + '）');
  console.log('  · 没验到：真 SMTP 送达、线上环境变量取值、真云存储（离线假桩）');
  console.error = err0;
  console.log('\n' + (bad ? 'd7390 失败 ' + bad + ' 项' : 'd7390 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
