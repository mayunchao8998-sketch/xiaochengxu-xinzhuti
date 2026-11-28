// d454 · 2026-09-28 代码：V4 存疑 5（第十二轮；Codex 云测试）dailyExportMail 凭证水位、批次修订号
// ① 水位读报错：不退回 3 天前重发，凭证这批不发、流水表照发，水位不动；头一回（没有水位 / 集合没建）照旧取 3 天
// ② 水位写报错：notes 里有「凭证水位没写上」（原来 writeMark 自己吞了，这句永远出不来）
// ③ 同一截至时刻两批并发：修订号先占位，r1、r2 各一个，不撞号；占位写报错本批标失败、不上传、不发信
// ④ 发信当天占标记（exports 里 mailsent-北京日期）：同一天重跑不再发、两个实例并发只发一封；标记读报错 / 写报错不发、报错进日志；发信失败标记删掉、再跑能发；第二天照发
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const Module = require('module');
const _load = Module._load;
const SENT = []; let mailThrow = 0;
const FAKE_MAILER = { createTransport: () => ({ sendMail: async (m) => { if (/流水表/.test(m.subject || '') && mailThrow > 0) { mailThrow--; throw new Error('smtp timeout (lab)'); } SENT.push(m.subject || ''); return { messageId: 'lab' }; } }) };
const flowMails = () => SENT.filter(x => /流水表/.test(x)).length;
const ERRS = []; const err0 = console.error; console.error = function () { ERRS.push(Array.from(arguments).map(String).join(' ')); };
function FakeZip() { this.files = {}; }
FakeZip.prototype.file = function (n, c) { this.files[n] = c; return this; };
FakeZip.prototype.generateAsync = async function () { return Buffer.from('zip'); };
Module._load = function (req) { if (req === 'nodemailer') return FAKE_MAILER; if (req === 'jszip') return FakeZip; return _load.apply(this, arguments); };
const { load, S } = require('./load');
const SDK = require('wx-server-sdk');
SDK.downloadFile = async () => ({ fileContent: Buffer.from('img') });
const mail = load('cloudfunctions/dailyExportMail/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const H = 3600e3;
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = []; S.plans = [];
  S.orders = [{ _id: 'I1', mode: 'in', code: 'RK-T-1', date: today, voided: false, ticketNo: 'SFN-0001', photos: ['cloud://proof/p1.jpg'], verifyTime: new Date(Date.now() - H),
    items: [{ spec: 'Φ12×12', pieces: 30, weight: 60, lineId: 'l000000000003' }], logs: [] }];
  S.customer_stock_ledger = []; S.customer_stock_jobs = [];
  S.diff_cases = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.exports = [];
  S.__openid = ''; S.__uploads = []; S.__throwOn = null; S.__missing = null; S.__throwNth = null; S.__addThrowOn = null;
  ['MAIL_TO', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'].forEach(k => delete process.env[k]);
  SENT.length = 0; ERRS.length = 0; mailThrow = 0;
}
const evUp = () => (S.__uploads || []).some(u => /凭证-\d{8}\.zip$/.test(u.path));
const flowUp = () => (S.__uploads || []).some(u => /\.xlsx$/.test(u.path));
const mailEnv = () => { process.env.MAIL_TO = 'lab@x'; process.env.SMTP_HOST = 'h'; process.env.SMTP_USER = 'u'; process.env.SMTP_PASS = 'p'; };
const markAt = () => { const m = (S.counters || []).find(x => x._id === 'dailyEvidenceMark'); return m ? new Date(m.at).getTime() : 0; };

(async () => {
  console.log('\n【d454】存疑 5 · 凭证水位、批次修订号');

  console.log('\n① 水位读');
  seed(); const old = Date.now() - 0.5 * H; S.counters = [{ _id: 'dailyEvidenceMark', at: new Date(old) }];
  let r = await mail.main({});
  ok(r.ok && !evUp() && markAt() === old, '水位在、凭证早于水位：不发凭证，水位不动（照旧）');
  seed(); S.counters = [{ _id: 'dailyEvidenceMark', at: new Date(old) }]; S.__throwOn = { counters: 'database request timeout' };
  r = await mail.main({}); S.__throwOn = null;
  ok(r.ok && r.status === 'ok' && !evUp() && flowUp(), '水位读报错：不退回 3 天前重发凭证，流水表照发');
  ok((r.notes || []).indexOf('凭证打包失败') >= 0 && markAt() === old, '水位读报错：notes 记「凭证打包失败」，水位不动');
  seed();
  r = await mail.main({});
  ok(r.ok && evUp() && markAt() > 0, '头一回没有水位：照旧往前 3 天，凭证发出、水位推上');
  seed(); S.__missing = ['counters'];
  r = await mail.main({}); S.__missing = null;
  ok(r.ok && evUp(), 'counters 集合还没建（-502005）：当头一回，凭证照发');

  console.log('\n② 水位写');
  seed(); const push0 = S.counters.push; S.counters.push = function () { throw Object.assign(new Error('database request timeout (lab)'), { errCode: -501001 }); };
  r = await mail.main({});
  S.counters.push = push0;
  ok(r.ok && evUp() && (r.notes || []).indexOf('凭证水位没写上') >= 0, '水位写报错：notes 有「凭证水位没写上」');
  ok(markAt() === 0, '水位写报错：水位确实没落');

  console.log('\n③ 批次修订号');
  seed(); const now0 = Date.now; const FIX = now0(); Date.now = () => FIX;
  const [a, b] = await Promise.all([mail.main({}), mail.main({})]);
  Date.now = now0;
  const rv = [a.exportId, b.exportId].map(x => (/-r(\d+)-/.exec(x || '') || [])[1]).sort().join(',');
  ok(a.ok && b.ok && a.exportId !== b.exportId && rv === '1,2', '同一截至时刻两批并发：修订号 r1、r2 各一个（' + a.exportId + ' / ' + b.exportId + '）');
  const man = S.exports.filter(x => x.type === 'batchManifest');
  // 问1300 起三家各一本账（自营／cs 集采／hq 本部）：每次导出每本账各一条批次记录、各一条占位；两批并发＝每本账 r1、r2 各一，共 6 条，exportId 全不同
  const bkOf = x => /^exp-(cs|hq)-/.test(String(x.exportId)) ? RegExp.$1 : 'self';
  const perBk = k => man.filter(x => bkOf(x) === k).length;
  ok(man.length === 6 && new Set(man.map(x => x.exportId)).size === 6 && perBk('self') === 2 && perBk('cs') === 2 && perBk('hq') === 2 && S.exports.filter(x => x.type === 'revisionLock').length === 6, '两批并发：三本账各两条批次记录 exportId 全不同，占位共六条');
  seed(); Date.now = () => FIX;
  S.exports = [{ _id: 'exprev-' + ((a.exportId || '').split('-r')[0].slice(4)) + '-r1', type: 'revisionLock' }];
  r = await mail.main({}); Date.now = now0;
  ok(r.ok && /-r2-/.test(r.exportId || ''), 'r1 已被别的批次占着（还没写批次记录）：本批顺到 r2（' + r.exportId + '）');
  seed(); S.__addThrowOn = { exports: 'database request timeout (lab)' }; mailEnv();
  r = await mail.main({}); S.__addThrowOn = null;
  ok(r.ok && r.status === 'failed' && !r.mailed && flowMails() === 0 && (r.notes || []).indexOf('批次修订号没占上，本批标失败') >= 0 && !flowUp(), '占位写报错（不是撞号）：本批标失败、没上传、没发信');
  ok(markAt() === 0 && ERRS.some(x => /修订号没占上/.test(x)), '占位写报错：凭证水位不推，报错进日志');
  seed(); mailEnv();
  r = await mail.main({});
  ok(r.ok && r.status === 'ok' && r.mailed && flowMails() === 1, '反证：正常一批照发信（1 封）');

  console.log('\n④ 发信当天只发一封');
  const MARK = 'mailsent-' + today;
  const mk = () => S.exports.find(x => x._id === MARK);
  seed(); mailEnv();
  const r1 = await mail.main({});
  Date.now = () => now0() + 90e3;   // 同一天过一分半再跑（不同截至时刻）
  const r2 = await mail.main({});
  Date.now = now0;
  ok(r1.mailed && !r2.mailed && flowMails() === 1, '同一天重跑：第一次发、第二次不发，一共 ' + flowMails() + ' 封');
  ok((r2.notes || []).some(x => /^今天这封已经发过/.test(x)) && mk() && mk().status === 'sent', '重跑：notes 记「今天这封已经发过」，标记是 sent');
  seed(); mailEnv();
  const [c1, c2] = await Promise.all([mail.main({}), mail.main({})]);
  ok([c1, c2].filter(x => x.mailed).length === 1 && flowMails() === 1, '两个实例同时跑：只发一封（' + flowMails() + ' 封）');
  ok([c1, c2].some(x => (x.notes || []).some(n => /^今天这封(别的实例正在发|已经发过)/.test(n))), '并发：没发的那个 notes 写明原因');
  seed(); mailEnv(); S.__throwNth = { col: 'exports', when: w => w && w._id === MARK };
  r = await mail.main({});
  ok(!r.mailed && flowMails() === 0 && (r.notes || []).indexOf('发信标记读不出，本次没发信') >= 0, '发信标记读报错：不发，notes 记「发信标记读不出」');
  ok(ERRS.some(x => /发信标记读失败/.test(x)) && !mk(), '标记读报错：报错进日志，没占标记');
  seed(); mailEnv(); const xpush0 = S.exports.push; S.exports.push = function (d) { if (d && d.type === 'mailMark') throw Object.assign(new Error('database request timeout (lab)'), { errCode: -501001 }); return xpush0.apply(this, arguments); };
  r = await mail.main({}); S.exports.push = xpush0;
  ok(!r.mailed && flowMails() === 0 && (r.notes || []).indexOf('发信标记没写上，本次没发信') >= 0, '发信标记写报错（不是撞号）：不发，notes 记「发信标记没写上」');
  ok(ERRS.some(x => /发信标记没写上/.test(x)) && r.status === 'ok' && flowUp(), '标记写报错：报错进日志；文件照传（只是不发信）');
  seed(); mailEnv(); mailThrow = 1;
  r = await mail.main({});
  ok(!r.mailed && !mk() && (r.notes || []).some(x => /^发信失败/.test(x)), '发信失败：当天标记删掉');
  Date.now = () => now0() + 90e3;
  r = await mail.main({});
  Date.now = now0;
  ok(r.mailed && flowMails() === 1, '发信失败后再跑：照发（' + flowMails() + ' 封）');
  seed(); mailEnv();
  await mail.main({});
  Date.now = () => now0() + 24 * H;
  r = await mail.main({});
  Date.now = now0;
  ok(r.mailed && flowMails() === 2, '反证：第二天照发（两天共 ' + flowMails() + ' 封）');

  console.error = err0;
  console.log('\n' + (bad ? '❌ d454 失败 ' + bad + ' 项' : '✅ d454 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
