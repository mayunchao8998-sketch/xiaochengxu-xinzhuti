// d8103 · 问1305-02：日报邮件凭证包只属自营账本——集采／本部那封信不带山晋自营凭证，也不动凭证水位；自营那封照发、水位照推。
// 反证 D8103_MUT=1 去掉账本闸，必须红。
// （底子取自 d454 的假邮件／假压缩／假库）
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
const MUT = process.env.D8103_MUT === '1';
const mail = load('cloudfunctions/dailyExportMail/index.js', MUT ? { replace: [{ from: "bookCfg.key === 'self' ? await buildEvidenceZip(start) : null", to: 'await buildEvidenceZip(start)' }] } : undefined);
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
  console.log('\n【d8103】问1305-02 · 凭证包只属自营账本');
  for (const book of ['cs', 'hq']) {
    seed();
    const r = await mail.main({ book });
    ok(r.ok && flowUp(), book + '账本：流水表照发（' + JSON.stringify(r).slice(0, 80) + '）');
    ok(!evUp(), book + '账本：不带山晋自营凭证包');
    ok(markAt() === 0, book + '账本：不动凭证水位（水位仍无）');
  }
  seed();
  let r = await mail.main({ book: 'self' });
  ok(r.ok && evUp() && markAt() > 0, '自营账本：凭证包照发、水位照推');
  seed();
  await mail.main({ book: 'cs' });
  S.__uploads = [];
  r = await mail.main({ book: 'self' });
  ok(r.ok && evUp(), '先跑集采再跑自营：自营凭证没被抢走水位，照发');
  console.log(bad ? '❌ d8103 有 ' + bad + ' 处不对' : '✅ d8103 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
