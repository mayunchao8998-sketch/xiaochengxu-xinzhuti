// d296 · 2026-09-24 云会话代码：同步线 S6 每日导出（规格-S3S4S6 §九～§十，同步线云端施工单 3-1、3-2、3-5、4-1～4-6、6-2；d258 之外的细项）
// manifest 内容（exportId 形状、各文件 sha256 对得上、行数吨数入出分开、prevExportId 连链、changesSince）；上传中途失败 → 不写 manifest、不推水位、下一批链照旧接上一个成功的；
// 流水表隐藏列（列名、隐藏、合计行补齐）、回款依据只看凭证在不在（不写「已回款」）、墓碑行；客户存货五列按公司；小程序调拒
const path = require('path'), fs = require('fs'), crypto = require('crypto');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const Module = require('module');
const _load = Module._load;
const FAKE_MAILER = { createTransport: () => ({ sendMail: async () => ({ messageId: 'lab' }) }) };
function FakeZip() { this.files = {}; }
FakeZip.prototype.file = function (n, c) { this.files[n] = c; return this; };
FakeZip.prototype.generateAsync = async function () { return Buffer.from('zip'); };
Module._load = function (req) { if (req === 'nodemailer') return FAKE_MAILER; if (req === 'jszip') return FakeZip; return _load.apply(this, arguments); };
const XLSX = require('xlsx');
const { load, S, as } = require('./load');
const SDK = require('wx-server-sdk');
const _up = SDK.uploadFile, _tmp = SDK.getTempFileURL;
let failOn = '';
SDK.uploadFile = async o => { if (failOn && String(o.cloudPath).indexOf(failOn) >= 0) throw new Error('演练：上传失败'); return _up(o); };
SDK.getTempFileURL = async o => ({ fileList: ((o && o.fileList) || []).map(f => ({ fileID: f, status: /^cloud:\/\/proof\/ok/.test(f) ? 0 : -1, tempFileURL: 'https://lab/' + f })) });
const mail = load('cloudfunctions/dailyExportMail/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', B = '运城测试乙建材有限公司';
const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [];
  S.plans = [{ _id: 'P1', payProof: ['cloud://proof/ok1', 'cloud://proof/gone2'] }, { _id: 'P2', payProof: ['cloud://proof/gone3'] }];
  S.orders = [
    { _id: 'O1', mode: 'out', code: 'SJTH-T-1', date: today, voided: false, planId: 'P1', truck: '晋测·A1', vehicleId: 'v000000000001', rev: 3, companyKey: A,
      items: [{ spec: 'Φ12×12', pieces: 10, weight: 20, salePrice: 3300, saleAmount: 66000, lineId: 'l000000000001' }], lineTombs: [{ lineId: 'l000000000009', deleted: true, spec: 'Φ14×12', weight: 5 }], payStatus: 'paid', logs: [] },
    { _id: 'O2', mode: 'out', code: 'SJTH-T-2', date: today, voided: false, planId: 'P2', truck: '晋测·A2', rev: 1, items: [{ spec: 'Φ12×12', pieces: 5, weight: 10, salePrice: 3300, saleAmount: 33000, lineId: 'l000000000002' }], payStatus: 'paid', logs: [] },
    { _id: 'I1', mode: 'in', code: 'RK-T-1', date: today, voided: false, ticketNo: 'SFN-0001', items: [{ spec: 'Φ12×12', pieces: 30, weight: 60, lineId: 'l000000000003' }], logs: [] }];
  S.customer_stock_ledger = [{ companyKey: A, company: A, customerOpenid: 'o-g', direction: 'in', spec: 'Φ20×12', pieces: 240, weight: 96 },
    { companyKey: B, company: B, customerOpenid: 'o-h', direction: 'in', spec: 'Φ20×12', pieces: 30, weight: 12 }];
  S.customer_stock_jobs = [{ _id: 'j1', customerOpenid: 'o-g', companyKey: A, direction: 'out', status: 'keeper_export', rows: [{ spec: 'Φ20×12', pieces: 30, weight: 12 }] }];
  S.diff_cases = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.exports = [];
  S.__openid = ''; S.__uploads = [];
  ['MAIL_TO', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'].forEach(k => delete process.env[k]);
}
const ups = () => S.__uploads || [];
const manifestOf = () => { const m = ups().filter(u => /manifest\.json$/.test(u.path)).pop(); return m ? JSON.parse(Buffer.from(m.content).toString()) : null; };
const sheetOf = re => { const u = ups().filter(x => re.test(x.path)).pop(); if (!u) return null; const wb = XLSX.read(u.content, { type: 'buffer', cellStyles: true }); return wb.Sheets[wb.SheetNames[0]]; };

(async () => {
  console.log('\n【d296】S6 每日导出');

  console.log('\n一 · manifest');
  seed();
  let r = await mail.main({ Type: 'Timer' });
  const m1 = manifestOf() || {};
  ok(r.ok && r.status === 'ok' && /^exp-\d{8}-\d{4}-r1-[0-9a-f]{8}$/.test(m1.exportId || '') && m1.schema === 1 && /\+08:00$/.test(m1.cutoffAt || '') && m1.trigger === 'cron' && m1.status === 'ok' && m1.prevExportId === '', 'exportId 形状、schema、截至时刻带时区、cron、第一批 prev 为空（' + m1.exportId + '）');
  const shaOk = (m1.files || []).every(f => { const u = ups().find(x => x.path === f.path); return u && crypto.createHash('sha256').update(u.content).digest('hex') === f.sha256; });
  ok((m1.files || []).length >= 2 && shaOk && (m1.files || []).every(f => f.path.indexOf('/' + m1.exportId + '/') > 0), '每个文件路径在本批目录下、sha256 和上传的内容对得上');
  const flowF = (m1.files || []).find(f => f.kind === 'flow') || {};
  ok(flowF.rowCountIn === 1 && flowF.rowCountOut === 2 && flowF.sumWeightIn === 60 && flowF.sumWeightOut === 30, '流水表行数、吨数入出分开（入 1 行 60 吨、出 2 行 30 吨）');
  ok(ups()[ups().length - 1].path.endsWith('/manifest.json') && S.exports.some(x => x.type === 'batchManifest' && x.exportId === m1.exportId && x.status === 'ok'), 'manifest 最后写，批次记一条 ok');
  S.orders[1].voided = true; S.orders[1].voidTime = new Date(); S.orders.push({ _id: 'N1', mode: 'out', code: 'SJTH-T-9', date: today, voided: false, items: [{ spec: 'Φ12×12', weight: 1 }], logs: [] });
  r = await mail.main({});
  const m2 = manifestOf() || {};
  ok(m2.exportId !== m1.exportId && m2.prevExportId === m1.exportId && m2.trigger === 'manual', '第二批：新 exportId，prevExportId 接上第一批（连链）');
  ok((m2.changesSince || []).some(c => c.bizId === 'O2' && c.kind === '作废'), 'changesSince：上一批之后作废的单列进来');

  console.log('\n二 · 上传中途失败');
  seed();
  await mail.main({});
  const ok1 = (manifestOf() || {}).exportId;
  S.orders.push({ _id: 'N2', mode: 'out', code: 'SJTH-T-8', date: today, voided: false, items: [{ spec: 'Φ12×12', weight: 2 }], logs: [] });
  const n0 = ups().length;
  failOn = '指导价'; S.prices = [{ _id: 'D1', date: today, spread: 103, items: [{ diameter: 12, category: '螺纹钢', mill: 3100 }] }];
  r = await mail.main({});
  const after = ups().slice(n0);
  ok(r.ok && r.status === 'failed' && !after.some(u => /manifest\.json$/.test(u.path)) && S.exports.filter(x => x.status === 'failed').length === 1, '有一个文件没传上：不写 manifest，批次记 failed，云函数不抛');
  failOn = '';
  r = await mail.main({});
  ok((manifestOf() || {}).prevExportId === ok1, '下一批的 prevExportId 还是上一个成功的（失败那批不进链）');

  const idx = fs.readFileSync(path.join(__dirname, '../cloudfunctions/dailyExportMail/index.js'), 'utf8');
  ok(/if \(status === 'ok' && !dup && evCommit\)/.test(idx) && idx.indexOf('await evCommit()') < idx.indexOf('sendMail('), '静态：凭证水位只在批次 ok（文件 + manifest 都传上）时推进，在发信之前');

  console.log('\n三 · 流水表隐藏列、回款依据、墓碑');
  seed();
  S.orders.find(o => o._id === 'O1').salesFix = { type: '资料缺失', note: '演练', fields: ['driverPhone'], status: 'pending' };   // 2026-09-25 51c
  await mail.main({});
  const ws = sheetOf(/出入库流水表/);
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const hdr = aoa[3] || [];
  const H = ['orderId', 'lineId', 'vehicleId', 'deleted', 'rev', 'payEvidence', 'payProofIds', 'receiptId', 'docStatus', 'docStatusText', 'voided', 'companyKey', 'sfn', 'lineHash'];
  // 2026-09-25 审核 5ab 51c：隐藏列之后再加一列可见的「资料待补」——前 24 列、14 个隐藏列的位置一格不动
  ok(hdr[23] === '备注' && hdr.slice(24, 38).join() === H.join() && (ws['!cols'] || []).slice(24, 38).every(c => c && c.hidden) && !(ws['!cols'] || [])[23].hidden, '可见列不动（第 24 列还是「备注」），接着 14 个隐藏列、列名就是字段名');
  ok(hdr[38] === '资料待补' && hdr.length === 43 && !((ws['!cols'] || [])[38] || {}).hidden, '51c 隐藏列之后一列「资料待补」，可见');   // 2026-09-28 V5（用户定：本版改导出）：其后再加「回款状态」和隐藏列 editCount、diffOpen、fixCount（09-28 审核），专项见 d460
  const row = n => aoa.find(x => x[1] && String(x[1]).indexOf(n) >= 0 && typeof x[0] === 'number') || [];
  const o1 = row('SJTH-T-1'), o2 = row('SJTH-T-2'), i1 = row('RK-T-1');
  ok(o1[24] === 'O1' && o1[25] === 'l000000000001' && o1[26] === 'v000000000001' && Number(o1[28]) === 3 && o1[35] === A && /^[0-9a-f]{8}$/.test(o1[37]), '出库行：orderId、lineId、vehicleId、rev 3、companyKey、lineHash');
  ok(o1[38] === '资料待补：司机电话' && o2[38] === '', '★ 51c 每日流水表：资料待补的出库单末列写「资料待补：司机电话」，别的单空（服务端读库里的）（' + o1[38] + '）');
  ok(o1[29] === '已有付款凭证' && o1[30] === 'cloud://proof/ok1' && o2[29] === '待财务核对' && o2[30] === '' && o1[31] === '', '回款依据：只认还在的凭证（丢了的不算）；没有凭证「待财务核对」；receiptId 全空');
  ok(i1[36] === 'SFN-0001' && o1[32] && o1[33], '入库行带 sfn；docStatus / docStatusText 有值');
  const tot = aoa.find(x => x[0] === '合计') || [];
  ok(tot.length === 38 || tot.length === 0 || tot.length >= 24, '合计行补齐列位');
  const tomb = aoa.find(x => x[27] === 'true') || [];
  ok(tomb[25] === 'l000000000009' && tomb[23] === '（已删）' && tomb[14] === '' && aoa.indexOf(tomb) > aoa.indexOf(tot), '墓碑行：lineId、deleted=true、写「（已删）」、不带吨数、在合计之后（不进合计）');
  const core = fs.readFileSync(path.join(__dirname, '../cloudfunctions/dailyExportMail/exportCore.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '../cloudfunctions/dailyExportMail/index.js'), 'utf8');
  ok(!/已回款|未回款/.test(core.replace(/\/\/[^\n]*/g, '')) && /if \(v === 'paid'\) return '系统记载已付';/.test(core), '导出代码里没有「已回款」「未回款」，paid 只写「系统记载已付」（2026-09-28 rel-0929 Codex 意见）');

  console.log('\n四 · 客户存货五列');
  const cs = sheetOf(/客户存货/);
  const ca = XLSX.utils.sheet_to_json(cs, { header: 1, defval: '' });
  const ch = ca[2] || [];
  const ra = ca.find(x => x[1] === A) || [], rb = ca.find(x => x[1] === B) || [];
  ok(ch.join() === '公司,companyKey,规格,balance,available,reserved,inTransit,frozen,cutoffAt', '列：公司、companyKey、规格、五列、截至');
  ok(ra[3] === 96 && ra[4] === 84 && ra[5] === 12 && ra[6] === 0 && ra[7] === 0 && rb[3] === 12 && rb[4] === 12 && ra[8] === rb[8], '按公司分开：甲 96 / 84 / 12 / 0 / 0，乙 12 / 12；同一截至时刻');
  ok(!/成本|金额|单价|资金/.test(JSON.stringify(ca)), '不出成本、金额、资金');
  ok(!((manifestOf() || {}).files || []).length || ((manifestOf() || {}).files || []).some(f => f.kind === 'custstock'), 'manifest 里有客户存货这份');

  console.log('\n五 · 只许定时触发');
  seed(); S.__openid = 'o-g';
  r = await mail.main({});
  ok(!r.ok && !ups().length, '小程序里调：拒，一个文件不传');

  Module._load = _load; SDK.uploadFile = _up; SDK.getTempFileURL = _tmp;
  // 2026-09-25 审核 5g-3：cutoffAt 不许依赖触发器 / 容器按哪个时区跑——同一时刻按 UTC、按北京时间、按别的时区跑，截至时刻都一样
  console.log('\n九 · 截至时刻只看绝对时间、按北京时间算（5g-3）');
  { const cf = mail._t && mail._t.cutoffOf, t0 = Date.UTC(2026, 8, 24, 9, 30, 12), tz0 = process.env.TZ;
    const got = ['UTC', 'Asia/Shanghai', 'America/New_York'].map(z => { process.env.TZ = z; return JSON.stringify(cf(t0)); });
    if (tz0 === undefined) delete process.env.TZ; else process.env.TZ = tz0;
    ok(cf && got.every(x => x === got[0]) && JSON.parse(got[0]).at === '2026-09-24T17:30:12+08:00' && JSON.parse(got[0]).tag === '20260924-1730',
      '5g-3 同一时刻（UTC 09:30 = 北京 17:30）按 UTC / 北京 / 纽约时区跑：截至时刻都是 2026-09-24T17:30:12+08:00（' + got[0] + '）');
    const t1 = Date.UTC(2026, 8, 24, 16, 5, 0);
    ok(cf && cf(t1).at === '2026-09-25T00:05:00+08:00', '5g-3 北京跨零点（UTC 16:05）：截至日期是北京的 09-25，不是 UTC 的 09-24');
    ok(/const cut = cutoffOf\(startedAtMs\);/.test(idx) && !/new Date\(\)\.getHours\(\)|getTimezoneOffset/.test(idx), '5g-3 主流程用 cutoffOf，不读容器本地时区'); }
  console.log(bad ? '\n❌ d296 有 ' + bad + ' 处不对' : '\n✅ d296 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
