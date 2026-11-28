// d956 · 2026-10-04 A16：每日导出加单位寄存货数量表（整体任务书定稿 ⑩-10；寄存货第八版 §2.5 第 7 条、§6.2 E1/E2、X1/X2）
// 单位 × 规格；账面、已批占用、在途、冻结、可用（件、吨分列）；核对中可用写「核对中」；不带金额成本；只读不写；
// 在办单游标分页去重，合计对不上标「导出时点不一致，次日复核」；只进批次目录、不进邮件附件（邮件隔离未验前不开）
// 变异：环境变量 D956_MUT=1 去掉 mailSkip（应进邮件附件 → 红）；D956_MUT=2 去掉核对中判断（→ 红）
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const Module = require('module');
const _load = Module._load;
const SENT = [];
const FAKE_MAILER = { createTransport: () => ({ sendMail: async o => { SENT.push(o); return { messageId: 'lab' }; } }) };
function FakeZip() { this.files = {}; }
FakeZip.prototype.file = function (n, c) { this.files[n] = c; return this; };
FakeZip.prototype.generateAsync = async function () { return Buffer.from('zip'); };
Module._load = function (req) { if (req === 'nodemailer') return FAKE_MAILER; if (req === 'jszip') return FakeZip; return _load.apply(this, arguments); };
const XLSX = require('xlsx');
const { load, S } = require('./load');
const MUT = process.env.D956_MUT || '';
const mail = load('cloudfunctions/dailyExportMail/index.js', MUT === '1' ? { drop: ['rowCount: us.count, mailSkip: true'] } : undefined);
const core = load('cloudfunctions/dailyExportMail/exportCore.js', MUT === '2' ? { drop: ["held ? '核对中' : Math.max(0, bp - rp - tp - fp), held ? '核对中' : t3(Math.max(0, bm - rm - tm - fm))"] } : undefined);
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U1 = 'FAKE_甲单位', U2 = 'FAKE_乙单位', SP = 'Φ20×12', SP2 = 'Φ25×12';
const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const bal = (unit, specKey, spec, x) => Object.assign({ _id: 'usb_' + unit + '_' + specKey, unit, specKey, spec, bookPieces: 0, book: 0, reservedPieces: 0, reserved: 0, inTransitPieces: 0, inTransit: 0, frozenPieces: 0, frozen: 0, ver: 3, heldBy: [] }, x);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = []; S.plans = []; S.orders = []; S.customer_stock_ledger = []; S.customer_stock_jobs = [];
  S.diff_cases = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.exports = [];
  S.unit_stock_bal = [
    bal(U1, 'k20', SP, { bookPieces: 100, book: 40, reservedPieces: 10, reserved: 4, inTransitPieces: 20, inTransit: 8, frozenPieces: 5, frozen: 2 }),
    bal(U1, 'k25', SP2, { bookPieces: 50, book: 30.5, heldBy: ['ud_FAKE_1'] }),
    bal(U2, 'k20', SP, { bookPieces: 30, book: 12, reservedPieces: 6, reserved: 2.4 }),
    bal(U2, 'k25', SP2, {})];
  S.unit_stock_jobs = [
    { _id: 'uj_a1', unit: U1, direction: 'out', status: 'keeper_export', approvedRows: [{ spec: SP, specKey: 'k20', pieces: 10, weight: 4, lineId: 'L1' }] },
    { _id: 'uj_a2', unit: U1, direction: 'out', status: 'wenxi_pending', exported: true, approvedRows: [{ spec: SP, specKey: 'k20', pieces: 20, weight: 8, lineId: 'L2' }], residualRows: [{ spec: SP, specKey: 'k20', pieces: 20, weight: 8, lineId: 'L2' }] },
    { _id: 'uj_b1', unit: U2, direction: 'out', status: 'keeper_export', approvedRows: [{ spec: SP, specKey: 'k20', pieces: 5, weight: 2, lineId: 'L3' }] },
    { _id: 'uj_c1', unit: U1, direction: 'in', status: 'keeper_confirm', rows: [{ spec: SP, specKey: 'k20', pieces: 99, weight: 99, lineId: 'L4' }] }];
  S.__openid = ''; S.__uploads = [];
  process.env.MAIL_TO = 'FAKE_to@lab.test'; process.env.SMTP_HOST = 'FAKE_smtp'; process.env.SMTP_USER = 'FAKE_user'; process.env.SMTP_PASS = 'FAKE_pass';
  SENT.length = 0;
}
const ups = () => S.__uploads || [];
const manifestOf = () => { const m = ups().filter(u => /manifest\.json$/.test(u.path)).pop(); return m ? JSON.parse(Buffer.from(m.content).toString()) : null; };
const aoaOf = buf => { const wb = XLSX.read(buf, { type: 'buffer' }); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); };

(async () => {
  console.log('\n【d956】A16 每日导出加单位寄存货数量表' + (MUT ? '（变异 ' + MUT + '）' : ''));

  console.log('\n一 · 表头与数字');
  seed();
  const snap = JSON.stringify({ b: S.unit_stock_bal, j: S.unit_stock_jobs });
  const r0 = await core.buildUnitStockBook('2026-10-04T18:00:00+08:00');
  const a = aoaOf(r0.buf), h = a[2] || [];
  ok(h.join() === '单位,规格,账面（件）,账面（吨）,已批占用（件）,已批占用（吨）,在途（件）,在途（吨）,冻结（件）,冻结（吨）,可用（件）,可用（吨）,备注,截至', '列：单位、规格、账面 / 已批占用 / 在途 / 冻结 / 可用（件、吨分列）、备注、截至');
  const row = (u, sp) => a.find(x => x[0] === u && x[1] === sp) || [];
  const r1 = row(U1, SP);
  ok(r1[2] === 100 && r1[3] === 40 && r1[4] === 10 && r1[5] === 4 && r1[6] === 20 && r1[7] === 8 && r1[8] === 5 && r1[9] === 2 && r1[10] === 65 && r1[11] === 26 && r1[12] === '', '甲单位 Φ20：账面 100/40、占用 10/4、在途 20/8、冻结 5/2、可用 65/26，备注空（' + r1.join('|') + '）');
  const r2 = row(U1, SP2);
  ok(r2[2] === 50 && r2[3] === 30.5 && r2[10] === '核对中' && r2[11] === '核对中', '核对中的规格可用写「核对中」，账面照出（' + r2.join('|') + '）');
  const r3 = row(U2, SP);
  ok(r3[4] === 6 && r3[12] === '导出时点不一致，次日复核' && r3[10] === 24, '乙单位在办单合计 5 件和 bal 已批占用 6 件对不上：只标「导出时点不一致，次日复核」，数字照 bal（' + r3.join('|') + '）');
  ok(!a.some(x => x[0] === U2 && x[1] === SP2), '全零的规格不出行');
  ok(r0.count === 3 && a.slice(3).every(x => x[13] === '2026-10-04T18:00:00+08:00'), '三行、同一截至时刻');
  ok(!/金额|成本|单价|资金|price|amount|cost|money|fund|prepay|limit|profit|margin/i.test(JSON.stringify(a)), '不带金额、成本、资金字样');
  ok(JSON.stringify({ b: S.unit_stock_bal, j: S.unit_stock_jobs }) === snap && !S.unit_stock_diffs && !S.unit_stock_ledger, '只读：结存、在办单一个字没改，没开差异、没写流水');

  console.log('\n二 · 在办单游标分页、去重（X1）');
  seed();
  S.unit_stock_bal = [bal(U1, 'k20', SP, { bookPieces: 300, book: 300, reservedPieces: 150, reserved: 150 })];
  S.unit_stock_jobs = [];
  for (let i = 0; i < 150; i++) S.unit_stock_jobs.push({ _id: 'uj_p' + String(i).padStart(3, '0'), unit: U1, direction: 'out', status: 'keeper_export', approvedRows: [{ spec: SP, specKey: 'k20', pieces: 1, weight: 1, lineId: 'L' + i }] });
  const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/dailyExportMail/exportCore.js'), 'utf8');
  const body = src.slice(src.indexOf('async function buildUnitStockBook'), src.indexOf('const FLOW_HIDDEN'));
  const r4 = await core.buildUnitStockBook('2026-10-04T18:00:00+08:00');
  const p = aoaOf(r4.buf).find(x => x[0] === U1) || [];
  ok(p[4] === 150 && p[12] === '', '150 张在办单翻两页（每页 100）合计 150，和 bal 对上，不误标（' + p.join('|') + '）');
  ok(/limit\(100\)/.test(body) && /_\.gt\(last\)/.test(body) && !/\.skip\(/.test(body), '游标分页：_id > lastId、limit(100)、不用 skip');
  ok(!/\.(add|update|set|remove)\(/.test(body.replace(/\/\/[^\n]*/g, '')), '函数里没有任何写操作');

  console.log('\n三 · 进批次目录、不进邮件附件');
  seed();
  const r = await mail.main({ Type: 'Timer' });
  const m = manifestOf() || {};
  const uf = (m.files || []).find(f => f.kind === 'unitstock');
  ok(r.ok && !!uf && /单位寄存货/.test(uf.path), 'manifest 里有单位寄存货这份（' + (uf && uf.path) + '）');
  const att = SENT.length ? (SENT[0].attachments || []).map(x => x.filename) : null;
  ok(Array.isArray(att) && !att.some(n => /单位寄存货/.test(n)), '发了信，附件里没有单位寄存货表（' + JSON.stringify(att) + '）');
  ok(!SENT.length || !/单位寄存货/.test(String(SENT[0].text || '') + String(SENT[0].html || '')), '正文也不带这份的链接');

  console.log('\n四 · 读失败不出这张表、写进批次说明');
  seed();
  S.__missing = ['unit_stock_bal'];
  const rr = await mail.main({ Type: 'Timer' });
  const mm = manifestOf() || {};
  ok(rr.ok !== undefined && !(mm.files || []).some(f => f.kind === 'unitstock') && /单位寄存货表没导出/.test(JSON.stringify(mm) + JSON.stringify(rr)), '结存读不出：这次不出表，批次说明写「单位寄存货表没导出」');
  S.__missing = [];

  Module._load = _load;
  ['MAIL_TO', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'].forEach(k => delete process.env[k]);
  console.log('\n' + (bad ? '❌ d956 有 ' + bad + ' 处不对' : '✅ d956 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
