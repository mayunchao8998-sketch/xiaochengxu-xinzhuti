// d258 · 同步线云端部分：S6 dailyExportMail（没配邮件也要传、每批独立目录不同名覆盖、manifest 最后写、水位跟上传不跟邮件）+ S5 三桶
// 依据：规格-S3S4S6（第六轮改稿）、规格-S5S7 §八、演练断言-同步线代码部分 §二、§三、§四；设计 09-24 草稿，给代码抄进 lab/
// 读法：nodemailer 用假桩（lab 里没装），能让「发信成功 / 发信失败」两种情况都可控；uploadFile 包一层记下每次上传的路径
// TODO（代码定名后改）：manifest 文件名 manifest.json、exportId 形状 exp-YYYYMMDD-HHMM-rN-hash8、S5 导出五列列名
// 草稿：现在跑会红——先红后绿
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const Module = require('module');
// ── nodemailer 假桩 ──
const mails = [];
let mailFail = false;
const FAKE_MAILER = { createTransport: () => ({ sendMail: async o => { if (mailFail) throw new Error('SMTP 连不上（演练）'); mails.push(o); return { messageId: 'lab' }; } }) };
const _load = Module._load;
// jszip 同样没装：给个最小假桩（凭证包内容本演练不看，只看上传路径和水位）
function FakeZip() { this.files = {}; }
FakeZip.prototype.file = function (n, c) { this.files[n] = c; return this; };
FakeZip.prototype.generateAsync = async function () { return Buffer.from('zip'); };
Module._load = function (req) { if (req === 'nodemailer') return FAKE_MAILER; if (req === 'jszip') return FakeZip; return _load.apply(this, arguments); };
const { load, S, as } = require('./load');
const SDK = require('wx-server-sdk');
const ups = [];
const _up = SDK.uploadFile;
SDK.uploadFile = async o => { ups.push(String(o && o.cloudPath || '')); return _up(o); };
const mail = load('cloudfunctions/dailyExportMail/index.js');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('k', 'keeper'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.orders = [{ _id: 'O1', mode: 'in', code: 'SJTH-T-1', date: today, voided: false, items: [{ spec: 'Φ12×12', pieces: 10, weight: 20 }], logs: [] }];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.customer_stock_ledger = []; S.customer_stock_jobs = [];
  S.__openid = '';   // 定时触发器调用：没有 OPENID
  ups.length = 0; mails.length = 0; mailFail = false;
}
const setMail = on => { if (on) Object.assign(process.env, { MAIL_TO: 'lab@example.com', SMTP_HOST: 'smtp.lab', SMTP_USER: 'u', SMTP_PASS: 'p' }); else ['MAIL_TO', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'].forEach(k => delete process.env[k]); };
(async () => {
  console.log('\n【d258】同步线云端');

  console.log('\nS6 上传先于发信');
  seed(); setMail(false);
  let r = await mail.main({});
  ok(ups.length > 0, '没配邮件（MAIL_TO / SMTP 都没有）：照样上传文件（现在 ' + ups.length + ' 个）');
  ok(ups.some(p => /manifest\.json$/.test(p)), '没配邮件：manifest 也写了');

  console.log('\nS6 每批独立目录、不同名覆盖');
  seed(); setMail(true);
  // 2026-10-11 审核：截至时刻精确到分钟，下面两次导出若正好跨过整分就不是「同一截至时刻」，这条会偶发红（全量里撞到过一次）。
  // 这两次之间把时钟定住；期望不变，产品代码不动。拨快一分钟可稳定复现原来的红。
  const _RD = Date, _t0 = _RD.now();
  global.Date = class extends _RD { constructor(...x) { if (x.length) super(...x); else super(_t0); } static now() { return _t0; } };
  await mail.main({}); const first = ups.slice();
  // 2026-09-24 云会话代码抄进：规格 §九「同一截至时刻、内容哈希也相同才跳过」——两次之间内容有变化（多一张单）才是「重导」；完全一样的另核
  ups.length = 0;
  let r0 = await mail.main({}); const same = ups.slice();
  global.Date = _RD;
  ok(same.length === 0 && (r0.notes || []).some(n => /完全相同/.test(n)), '同一截至时刻、内容完全相同：不重复上传（notes 记一句）');
  S.orders.push({ _id: 'O2', mode: 'out', code: 'SJTH-T-2', date: today, voided: false, items: [{ spec: 'Φ12×12', pieces: 5, weight: 10 }], logs: [] });
  ups.length = 0;
  await mail.main({}); const second = ups.slice();
  const dirOf = p => p.replace(/\/[^/]+$/, '');
  ok(first.length > 0 && first.every(p => /^exports\/\d{6}\/exp-[^/]+\//.test(p)), '上传路径是 exports/YYYYMM/{exportId}/…（现在：' + (first[0] || '无') + '）');
  ok(first.length > 0 && second.length > 0 && dirOf(first[0]) !== dirOf(second[0]), '同一天重导：第二批是另一个目录，不覆盖第一批');
  ok(first.length > 0 && /manifest\.json$/.test(first[first.length - 1]), 'manifest 最后写（提交标记）');

  console.log('\nS6 水位跟上传不跟邮件');
  seed(); setMail(true); mailFail = true;
  let threw = null;
  try { r = await mail.main({}); } catch (e) { threw = e; }
  ok(!threw, '发信失败：云函数不抛（规格：发信失败只在 notes 记一句）（现在：' + (threw ? '抛了「' + threw.message + '」' : '没抛') + '）');
  ok(ups.length > 0, '发信失败：文件照样上传了');
  const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/dailyExportMail/index.js'), 'utf8');
  const iSend = src.indexOf('sendMail('), iCommit = src.indexOf('evCommit()');
  ok(iCommit > 0 && iSend > 0 && iCommit < iSend, '静态：凭证水位（evCommit）在发信之前推进，不跟着「邮件发出」（现在 commit 在第 ' + src.slice(0, iCommit).split('\n').length + ' 行、发信在第 ' + src.slice(0, iSend).split('\n').length + ' 行）');

  console.log('\nS5 三个互斥桶（导出和页面同一个函数）');
  seed();
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: 'Φ20×12', pieces: 240, weight: 96 }];
  const job = (id, st, w) => ({ _id: id, code: 'KH-' + id, customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: st, truck: 'T' + id, rows: [{ spec: 'Φ20×12', pieces: 30, weight: w }], wenxiBills: [], logs: [] });
  S.customer_stock_jobs = [job('e', 'keeper_export', 12), job('w', 'wenxi_pending', 5), job('c', 'keeper_confirm', 3)];
  as('o-g'); r = await api.main({ action: 'custStockList' });
  const b = (r.ok && r.data && r.data.balance) || [];
  const row = Array.isArray(b) ? (b.find(x => x.spec === 'Φ20×12') || {}) : (b['Φ20×12'] || {});
  ok(Number(row.book) === 96 && Number(row.reserved) === 12 && Number(row.inTransit) === 8 && Number(row.frozen || 0) === 0 && Number(row.avail) === 76,
    '页面：账面 96、待执行占用 12、已导出在途 8、冻结 0、可用 76（' + JSON.stringify(row) + '）');
  // 一车从占用转在途，可用不再额外下降
  S.customer_stock_jobs[0].status = 'wenxi_pending';
  as('o-g'); r = await api.main({ action: 'custStockList' });
  const b2 = (r.ok && r.data && r.data.balance) || [];
  const row2 = Array.isArray(b2) ? (b2.find(x => x.spec === 'Φ20×12') || {}) : (b2['Φ20×12'] || {});
  ok(Number(row2.avail) === Number(row.avail) && Number(row.avail) === 76, '一车从占用转在途：可用不再额外下降（' + row.avail + ' → ' + row2.avail + '）');
  const exSrc = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/dailyExportMail/index.js'), 'utf8') + fs.readdirSync(path.join(__dirname, '..', 'cloudfunctions/dailyExportMail')).filter(f => /\.js$/.test(f)).map(f => fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/dailyExportMail', f), 'utf8')).join('\n');
  ok(/inTransit/.test(exSrc) && /reserved/.test(exSrc) && /frozen/.test(exSrc), '导出：客户存货带 balance / available / reserved / inTransit / frozen 五列（静态先核有没有）');

  setMail(false);
  Module._load = _load; SDK.uploadFile = _up;
  console.log(bad ? '\n❌ d258 有 ' + bad + ' 处不对' : '\n✅ d258 全部通过');
  process.exit(bad ? 1 : 0);
})();
