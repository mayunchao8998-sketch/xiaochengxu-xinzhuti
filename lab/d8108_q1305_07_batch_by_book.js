// d8108 · 问1305-07：日报批次里的「单位寄存货」只含本账本单位的行（集采信只有集采、本部信只有本部、自营信不含这两家），「客户存货」（山晋自营客户现货）只进自营批次。
// 反证 D8108_MUT=1 去掉账本过滤，必须红。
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
const MUT = process.env.D8108_MUT === '1';
const XLSX = require('xlsx-js-style');
const mail = load('cloudfunctions/dailyExportMail/index.js', MUT ? { replace: [{ from: "const BOOK_FILTER_ON = true;", to: "const BOOK_FILTER_ON = false;" }] } : undefined);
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


function seed2() {
  seed();
  S.customer_stock_ledger = [{ _id: 'L1', spec: 'Φ12×9000', company: 'FAKE客户甲', companyKey: 'CK1', weight: 10, pieces: 5, direction: 'in' }];
  S.unit_stock_bal = [
    { _id: 'B1', unit: '集采分公司', spec: 'Φ16×12000', specKey: 'k16', bookPieces: 10, book: 1.5 },
    { _id: 'B2', unit: '物资贸易总部', spec: 'Φ25×9000', specKey: 'k25', bookPieces: 20, book: 2.5 }];
  S.unit_stock_jobs = [];
}
const txtOf = re => { const u = (S.__uploads || []).find(x => re.test(x.path || '')); return u ? Buffer.from(u.content || '').toString('latin1') : null; };
const sheetTxt = re => { const u = (S.__uploads || []).filter(x => /\.xlsx$/.test(x.path || '')); return u.map(x => { try { const wb = XLSX.read(x.content, { type: 'buffer' }); return wb.SheetNames.map(n => JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 }))).join(''); } catch (e) { return ''; } }).join('\n'); };
(async () => {
  console.log('\n【d8108】问1305-07 · 单位寄存货／客户存货分账本' + (MUT ? '（反证）' : ''));
  for (const [book, mine, other] of [['cs', 'Φ16×12000', 'Φ25×9000'], ['hq', 'Φ25×9000', 'Φ16×12000'], ['self', '', '']]) {
    seed2();
    const r = await mail.main({ book });
    const t = sheetTxt();
    if (book === 'self') {
      ok(t.indexOf('Φ16×12000') < 0 && t.indexOf('Φ25×9000') < 0, '自营批次：单位寄存货不含集采、本部两家的行');
      ok(t.indexOf('FAKE客户甲') >= 0, '自营批次：客户存货照有');
    } else {
      ok(t.indexOf(mine) >= 0, book + ' 批次：本账本单位寄存货在');
      ok(t.indexOf(other) < 0, book + ' 批次：别家单位寄存货不在');
      ok(t.indexOf('FAKE客户甲') < 0, book + ' 批次：不带山晋自营客户存货');
    }
  }
  console.log(bad ? '❌ d8108 有 ' + bad + ' 处不对' : '✅ d8108 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
