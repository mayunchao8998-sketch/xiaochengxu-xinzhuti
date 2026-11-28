// d740 · 2026-10-04 审核补核（Codex 第 5 件之一）：任务书乙节 C8/C9「完整性与事件顺序」——dailyExportMail 一条线
// 一  changesSince：e1 上一批「取数之后、写完之前」作废的老单，下一批照列（起点是上一批 startedAtMs，不是 generatedAtMs）；
//     e2 某一批 changesSince 没算出来：manifest 标 changesSinceOk=false，下一批起点不前移，那段时间的作废照列（修前漏）
// 二  邮件「改过」提醒：n1 改过的单多于 200 张、老月份的单最近被改，照报那个月（修前按 date 倒序取 200 张漏掉）；n2 统计失败正文明说、notes 记
// 三  读满上限（演练把上限缩小：report / prices 翻页 skip>200、提货单 / 到货单 2 页）：到顶整页照出、多一条显式失败进 notes，不静默截断
// 四  凭证 ZIP：z1 一张都没取到（下载全失败）记「凭证打包失败」、水位不动（修前回 null、只字不提）；z2 部分没进包 notes / manifest 记张数、水位停在没发的那张之前；z3 全是空文件照旧不报错
// 反证：子进程里改源码（D740_PATCH），对应条必须红
// 用法：node lab/d740_c8c9_integrity.js        （D740_CHILD=1 不跑反证）
const path = require('path'), fs = require('fs'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const Module = require('module');
const _load = Module._load;
const SENT = [];
const FAKE_MAILER = { createTransport: () => ({ sendMail: async (m) => { SENT.push({ subject: m.subject || '', text: m.text || '' }); return { messageId: 'lab' }; } }) };
function FakeZip() { this.files = {}; }
FakeZip.prototype.file = function (n, c) { this.files[n] = c; return this; };
FakeZip.prototype.generateAsync = async function () { return Buffer.from('zip:' + Object.keys(this.files).join('|')); };
Module._load = function (req) { if (req === 'nodemailer') return FAKE_MAILER; if (req === 'jszip') return FakeZip; return _load.apply(this, arguments); };

// 源码改写：EXTRA 是演练自己的接线（缩翻页上限；原文不在就跳过——修前、修后两版都能跑），D740_PATCH 是反证（原文必须在）
const PS = process.env.D740_PATCH ? JSON.parse(process.env.D740_PATCH) : [];
const DIR = '[\\\\/]cloudfunctions[\\\\/]dailyExportMail[\\\\/]';
const MAIL_RE = DIR + 'index\\.js$', EVI_RE = DIR + 'evidence\\.js$', REP_RE = DIR + 'report\\.js$', PRI_RE = DIR + 'prices\\.js$', PK_RE = DIR + 'pickupList\\.js$', AR_RE = DIR + 'arrivalList\\.js$';
const EXTRA = [[REP_RE, 'if (skip > 20000)', 'if (skip > 200)'], [PRI_RE, 'if (skip > 20000)', 'if (skip > 200)'],
  [PK_RE, 'i < 50; i++', 'i < 2; i++'], [PK_RE, 'if (i >= 50) {', 'if (i >= 2) {'], [AR_RE, 'i < 50; i++', 'i < 2; i++'], [AR_RE, 'if (i >= 50) {', 'if (i >= 2) {']];
const rd = fs.readFileSync;
fs.readFileSync = function (f) {
  const s = rd.apply(fs, arguments);
  let t = null;
  PS.forEach(function (P) {
    if (new RegExp(P[0]).test(String(f))) { t = t === null ? String(s) : t; if (t.indexOf(P[1]) < 0) throw new Error('反证找不到原文：' + P[1]); t = t.split(P[1]).join(P[2]); }
  });
  EXTRA.forEach(function (P) {
    if (new RegExp(P[0]).test(String(f))) { t = t === null ? String(s) : t; t = t.split(P[1]).join(P[2]); }
  });
  return t === null ? s : t;
};

const { load, S } = require('./load');
const SDK = require('wx-server-sdk');
let dl = async () => ({ fileContent: Buffer.from('img') });
SDK.downloadFile = async (o) => dl(o);
const mail = load('cloudfunctions/dailyExportMail/index.js');
const RP = load('cloudfunctions/dailyExportMail/report.js');
const CHILD = process.env.D740_CHILD === '1';
let bad = 0, n = 0;
const ok = (id, c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const ERRS = []; const err0 = console.error; console.error = function () { ERRS.push(Array.from(arguments).map(String).join(' ')); };
const H = 3600e3, DAY = 86400e3;
const today = new Date(Date.now() + 8 * H).toISOString().slice(0, 10);
const pad = i => String(i).padStart(4, '0');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let seq = 0;
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = []; S.plans = []; S.orders = []; S.prices = [];
  S.customer_stock_ledger = []; S.customer_stock_jobs = [];
  S.diff_cases = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.exports = [];
  S.__openid = ''; S.__uploads = []; S.__throwOn = null; S.__missing = null; S.__throwNth = null;
  ['MAIL_TO', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'REPORT_TO'].forEach(k => delete process.env[k]);
  SENT.length = 0; ERRS.length = 0;
  dl = async () => ({ fileContent: Buffer.from('img') });
}
const mailEnv = () => { process.env.MAIL_TO = 'lab@x'; process.env.SMTP_HOST = 'h'; process.env.SMTP_USER = 'u'; process.env.SMTP_PASS = 'p'; };
const fresh = () => S.orders.push({ _id: 'T' + (++seq), mode: 'in', code: 'RK-T-' + seq, date: today, voided: false, items: [{ spec: 'Φ12×12', pieces: 1, weight: seq }], logs: [] });
const manifests = () => (S.__uploads || []).filter(u => /manifest\.json$/.test(u.path)).map(u => JSON.parse(Buffer.from(u.content).toString()));
const lastManifest = () => manifests().pop() || {};
const batches = () => (S.exports || []).filter(x => x.type === 'batchManifest');
const markAt = () => { const m = (S.counters || []).find(x => x._id === 'dailyEvidenceMark'); return m ? new Date(m.at).getTime() : 0; };
const isChQuery = w => { const j = JSON.stringify(w || {}); return j.indexOf('"voided":true') >= 0 && j.indexOf('"date"') >= 0 && j.indexOf('editCount') < 0; };
const isEdQuery = w => JSON.stringify(w || {}).indexOf('editCount') >= 0;
const run = async (ev) => { const r = await mail.main(ev || {}); await sleep(5); return r; };

(async () => {
  console.log('\n【d740】C8/C9 完整性与事件顺序（dailyExportMail）');

  console.log('\n一 · changesSince 事件顺序、没算出来不前移');
  seed();
  S.orders.push({ _id: 'OLD1', mode: 'out', code: 'SJTH-OLD-1', date: '2020-01-01', voided: false, items: [], logs: [] });
  fresh(); let r = await run({ Type: 'Timer' });
  {
    const b1 = batches()[0] || {}; const T = Number(b1.generatedAtMs || Date.now());
    b1.startedAtMs = T - 10000; if ('chSinceMs' in b1) b1.chSinceMs = T - 10000; b1.generatedAtMs = T;   // 上一批 10 秒前开始取数、T 写完
    S.orders[0].voided = true; S.orders[0].voidTime = new Date(T - 5000);                                    // 取数之后、写完之前作废
    fresh(); r = await run({});
    const m2 = lastManifest();
    ok('e1', r.status === 'ok' && (m2.changesSince || []).some(c => c.bizId === 'OLD1' && c.kind === '作废'), '上一批取数后、写完前作废的老单，下一批照列（' + JSON.stringify(m2.changesSince || []) + '）');
  }
  seed();
  S.orders.push({ _id: 'OLD2', mode: 'out', code: 'SJTH-OLD-2', date: '2020-01-01', voided: false, items: [], logs: [] });
  fresh(); await run({});
  S.orders[0].voided = true; S.orders[0].voidTime = new Date();   // 第 0 批之后作废
  await sleep(5);
  fresh(); S.__throwNth = { col: 'orders', skip: 0, when: isChQuery };
  r = await run({});
  const thrown = S.__throwNth === null; S.__throwNth = null;
  const m1 = lastManifest();
  ok('e2a', thrown && r.status === 'ok' && (r.notes || []).indexOf('changesSince 没算出来') >= 0 && m1.changesSinceOk === false, '第 1 批 changesSince 读失败：notes 记、manifest 标 changesSinceOk=false（' + JSON.stringify({ thrown: thrown, ok: m1.changesSinceOk }) + '）');
  fresh(); r = await run({});
  const m2b = lastManifest();
  ok('e2b', r.status === 'ok' && (m2b.changesSince || []).some(c => c.bizId === 'OLD2' && c.kind === '作废') && m2b.changesSinceOk === true, '第 2 批：起点没前移，第 0 批之后作废的单照列（' + JSON.stringify(m2b.changesSince || []) + '）');
  fresh(); r = await run({});
  ok('e2c', !(lastManifest().changesSince || []).some(c => c.bizId === 'OLD2'), '第 3 批：第 2 批算全了，起点前移，不再重复列');

  console.log('\n二 · 邮件「改过」提醒');
  seed(); mailEnv();
  for (let i = 0; i < 250; i++) S.orders.push({ _id: 'E' + pad(i), mode: 'direct', code: 'ZF-' + i, date: today, voided: false, editCount: 1, lastEdit: { at: new Date(Date.now() - 30 * DAY) }, items: [], logs: [] });
  S.orders.push({ _id: 'A0001', mode: 'direct', code: 'ZF-OLD', date: '2025-01-15', voided: false, editCount: 2, lastEdit: { at: new Date(Date.now() - DAY) }, items: [], logs: [] });
  r = await run({});
  let txt = ((SENT.find(m => /流水表/.test(m.subject)) || {}).text) || '';
  ok('n1', /近 7 天有单据被改过/.test(txt) && /2025-01 共 1 张/.test(txt), '改过的单 251 张、老月份那张昨天被改：正文报「2025-01 共 1 张」（' + ((txt.match(/[^\n]*单经审批后改过[^\n]*/) || [''])[0].slice(0, 40) || '没有这一段') + '）');
  seed(); mailEnv();
  S.orders.push({ _id: 'A0002', mode: 'direct', code: 'ZF-OLD2', date: '2025-02-15', voided: false, editCount: 1, lastEdit: { at: new Date(Date.now() - DAY) }, items: [], logs: [] });
  S.__throwNth = { col: 'orders', skip: 0, when: isEdQuery };
  r = await run({}); S.__throwNth = null;
  txt = ((SENT.find(m => /流水表/.test(m.subject)) || {}).text) || '';
  ok('n2', /没统计出来/.test(txt) && (r.notes || []).indexOf('改过提醒没统计出来') >= 0, '「改过」统计读失败：正文明说没统计出来、notes 记（不当没人改过）');

  console.log('\n三 · 读满上限：整页到顶照出、多一条显式失败（上限缩小验边界）');
  const bulk = (N, mode, date) => { for (let i = 0; i < N; i++) S.orders.push({ _id: mode + pad(i), mode: mode, code: mode + i, date: date, voided: false, items: [], logs: [] }); };
  for (const N of [300, 301]) {
    seed(); bulk(N, 'direct', '2020-01-01');
    let err = null; try { await RP.buildDailyReport(today); } catch (e) { err = e; }
    if (N === 300) ok('r300', !err, 'report.loadAll：300 条（满 3 页、探一条为空）照出（' + (err ? err.message : 'ok') + '）');
    else ok('r301', !!err, 'report.loadAll：301 条抛错，不按 300 条出日报（' + (err ? err.message : '没抛') + '）');
    mailEnv(); r = await run({});
    const has = (r.notes || []).some(x => /^经营日报没发/.test(x));
    ok(N === 300 ? 'rm300' : 'rm301', N === 300 ? !has && r.report && !r.report.error : has, '主流程 ' + N + ' 条：' + (N === 300 ? '日报照发' : 'notes 记「经营日报没发」') + '（' + (r.notes || []).join('；') + '）');
  }
  for (const N of [300, 301]) {
    seed(); for (let i = 0; i < N; i++) S.prices.push({ _id: 'p' + pad(i), date: '2020-01-01', items: [] });
    r = await run({});
    const has = (r.notes || []).indexOf('指导价没导出') >= 0;
    ok('p' + N, N === 300 ? !has : has, '指导价 ' + N + ' 期：' + (N === 300 ? '照导' : '记「指导价没导出」') + '（' + (r.notes || []).join('；') + '）');
  }
  for (const [mode, note, id] of [['out', '提货单与凭证清单没导出', 'k'], ['in', '到货通知单没导出', 'a']]) {
    for (const N of [200, 201]) {
      seed(); bulk(N, mode, today);
      r = await run({});
      const has = (r.notes || []).indexOf(note) >= 0;
      ok(id + N, N === 200 ? !has : has, (mode === 'out' ? '提货单' : '到货通知单') + ' ' + N + ' 张：' + (N === 200 ? '照导' : '记「' + note + '」') + '（' + ((r.notes || []).join('；') || '无') + '）');
    }
  }

  console.log('\n四 · 凭证 ZIP 完整性');
  const vt = Date.now() - H;
  const evOrder = photos => ({ _id: 'V1', mode: 'in', code: 'RK-V-1', date: today, voided: false, ticketNo: 'SFN-0009', photos: photos, verifyTime: new Date(vt), items: [], logs: [] });
  const evUp = () => (S.__uploads || []).filter(u => /凭证-\d{8}\.zip$/.test(u.path));
  seed(); S.orders.push(evOrder(['cloud://proof/bad1.jpg', 'cloud://proof/bad2.jpg']));
  dl = async () => { throw new Error('download timeout (lab)'); };
  r = await run({});
  ok('z1', (r.notes || []).indexOf('凭证打包失败') >= 0 && !evUp().length && markAt() === 0 && r.status === 'ok', '两张都没下载下来：notes 记「凭证打包失败」、不出包、水位不动、流水表照出（' + ((r.notes || []).join('；') || '无') + '）');
  seed(); S.orders.push(evOrder(['cloud://proof/ok1.jpg', 'cloud://proof/bad2.jpg']));
  dl = async (o) => { if (/bad/.test(o.fileID)) throw new Error('download timeout (lab)'); return { fileContent: Buffer.from('img') }; };
  r = await run({});
  // 问1300：邮件导出一本账一份 batchManifest，凭证 ZIP 只在自营那份里，不再取最后一份（问1305-138 重钉）
  const evF = (manifests().map(m => (m.files || []).find(f => f.kind === 'evidence')).filter(Boolean).pop()) || {};
  ok('z2', evUp().length === 1 && evF.rowCount === 1 && evF.skipped === 1 && (r.notes || []).indexOf('凭证 1 张这次没进包') >= 0, '一张进包一张没下下来：manifest 记 rowCount 1、skipped 1，notes 记「凭证 1 张这次没进包」（' + JSON.stringify({ rowCount: evF.rowCount, skipped: evF.skipped }) + '）');
  ok('z2m', markAt() > 0 && markAt() < vt, '水位停在没发那张之前（明天两张都再试，不漏）');
  seed(); S.orders.push(evOrder(['cloud://proof/e1.jpg']));
  dl = async () => ({ fileContent: Buffer.alloc(0) });
  r = await run({});
  ok('z3', (r.notes || []).indexOf('凭证打包失败') < 0 && !evUp().length, '只有空文件：照旧不出包、不报失败（空文件不重试的取舍不变）');

  if (!CHILD) {
    console.log('\n反证（子进程里改源码，必须红）');
    const idx = rd.call(fs, path.join(__dirname, '../cloudfunctions/dailyExportMail/index.js'), 'utf8');
    const a = idx.indexOf('      const edW = '), b = idx.indexOf('      const recent = (ed.data');
    const OLD_ED = "      const ed = await _db.collection('orders')\n        .where({ voided: _cmd.neq(true), editCount: _cmd.gt(0) })\n        .field({ date: true, code: true, editCount: true, lastEdit: true })\n        .orderBy('date', 'desc').limit(200).get();\n";
    const CASES = [
      ['M1 changesSince 没算出来起点照样前移', ['e2b'], [[MAIL_RE, 'chSinceMs: chOk ? startedAtMs : chFrom,', 'chSinceMs: startedAtMs,']]],
      ['M2 起点改回上一批写完时刻', ['e1'], [[MAIL_RE, 'const since = chFrom;', 'const since = prevOk ? Number(prevOk.generatedAtMs || 0) : 0;']]],
      ['M3 改过提醒回 date 倒序取 200', ['n1'], a > 0 && b > a ? [[MAIL_RE, idx.slice(a, b), OLD_ED]] : [[MAIL_RE, '找不到原文占位', '']]],
      ['M4 改过统计失败吞掉', ['n2'], [[MAIL_RE, "      editedNote = '\\n\\n（近 7 天改过的单这次没统计出来，不代表没人改过，详情见云函数日志。）';", ''], [MAIL_RE, "      notes.push('改过提醒没统计出来');\n", '']]],
      ['M5 report.loadAll 到顶不探', ['r301', 'rm301'], [[REP_RE, "      if ((p1.data || []).length) throw new Error(coll + ' 超过 ' + skip + ' 条没读全');\n", '']]],
      ['M6 日报失败不进 notes', ['rm301'], [[MAIL_RE, "      if (report && report.error) notes.push(", '      if (0) notes.push(']]],
      ['M7 指导价到顶不探', ['p301'], [[PRI_RE, "      if ((p1.data || []).length) throw new Error('指导价超过 ' + skip + ' 条没读全');\n", '']]],
      ['M8 提货单到顶不探', ['k201'], [[PK_RE, "      if ((p1.data || []).length) throw new Error('超过 ' + skip + ' 张单没读全');\n", '']]],
      ['M9 到货单到顶不探', ['a201'], [[AR_RE, "      if ((p1.data || []).length) throw new Error('超过 ' + skip + ' 张单没读全');\n", '']]],
      ['M10 凭证一张没取到回 null', ['z1'], [[EVI_RE, "  if (!count && firstMiss !== Infinity) throw new Error(", '  if (0) throw new Error(']]],
      ['M11 凭证部分没进包不记', ['z2'], [[MAIL_RE, "      if (ev.skipped.length) notes.push(", '      if (0) notes.push(']]],
      ['M12 凭证水位越过没发那张', ['z2m'], [[EVI_RE, 'const mark = Math.min(high, firstMiss === Infinity ? high : firstMiss - 1);', 'const mark = high;']]],
    ];
    for (const [name, want, p] of CASES) {
      const o = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D740_CHILD: '1', D740_PATCH: JSON.stringify(p) }), encoding: 'utf8', maxBuffer: 64 << 20 });
      const red = ((o.stdout || '').match(/❌ (\S+)/g) || []).map(s => s.slice(2));
      const hit = want.every(id => red.indexOf(id) >= 0);
      ok(name.split(' ')[0], o.status !== 0 && hit, name + ' → 红 ' + (red.join(',') || ('rc=' + o.status + ' ' + (o.stderr || '').slice(-300))) + (hit ? '' : '（应红 ' + want.join(',') + '）'));
    }
  }
  console.log(bad === 0 ? '\n✅ d740 全部通过（' + n + ' 条）' : ('\n❌ d740 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { err0(e); process.exit(2); });
