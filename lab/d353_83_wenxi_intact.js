// d353 · 2026-09-27 代码：第 83 条 §四 闻喜库不受影响（规格-83 §五 5）
// 三项全关与全开各从同一起点跑一遍闻喜库那 8 个动作（查任务、扫码定位、查库存、查结果、上传凭证、申请重传、撤回重传、转核实），
// 回话和库的变化逐条一致；开着时生成的合并件（两车同一份文件、已在闻喜库）关着照常扫码、逐车上传；
// 代码判据：gateOpen( 调用处恰 8 处（api 7：A、A 的 multiCarOpen、B② 分派处、B② 第二道、C 分派处、C 函数内、C'；export 1：B①，另带多车数组拒 1 处），闻喜库动作一处不碰
const fs = require('fs'), path = require('path');
const H = require('./h83_common');
const { S, A, seed, setGate, call, exp, say } = H;
const ok = H.mkOk();
const AC = 'KH-CK-20260927-021';
const job = seq => ({ _id: 'cs' + seq, code: AC + '-' + seq, applyCode: AC, applyId: 'csa_y', carSeq: seq, carTotal: 2, customerOpenid: 'o-g', companyKey: A, company: A,
  direction: 'out', status: 'keeper_export', truck: '晋测A00' + (10 + seq), driver: '司机' + seq, driverPhone: '1380000001' + seq, rev: 2,
  rows: [{ spec: H.SPEC, pieces: 10, weight: 26.03, lineId: 'l' + seq }], alloc: [], wenxiBills: [], logs: [] });
const UP = (id, rid) => ({ action: 'uploadWenxiBill', id: 'cs_' + id, reqId: rid, pieces: [{ spec: H.SPEC, pieces: 10 }], bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'] });
// 归一：时间、随机码（scene 24 位十六进制、桩的随机 _id、文件名里的时间戳）换成占位，只比业务内容
// 2026-09-27 审核（口径审查员实测约四次红一次）：同一时刻导出的两车，列表同时间先后不定；reqResults 等编号是随机的——
// 比之前每个数组按「归一后的样子」排序（先把时间、随机码换成占位，再排），顺序不同、内容相同就算一致
const scrub = t => t.replace(/"\d{4}-\d{2}-\d{2}T[^"]*"/g, '"T"').replace(/[a-f0-9]{24}/g, 'H').replace(/id[a-z0-9]{6,10}/g, 'ID').replace(/\d{13}/g, 'N').replace(/"at(Ms)?":\d+/g, '"at":0').replace(/"noticeCode":"[0-9A-F]{8}"/g, '"noticeCode":"C"').replace(/"code":"[0-9A-F]{8}"/g, '"code":"C"').replace(/"r[0-9a-zA-Z]{8,64}"/g, '"R"');
const flat = v => scrub(JSON.stringify(v, (k, x) => x instanceof Date ? 'T' : x));
const canon = v => Array.isArray(v) ? v.map(canon).sort((a, b) => { const x = flat(a), y = flat(b); return x < y ? -1 : x > y ? 1 : 0; })
  : (v && typeof v === 'object' && !(v instanceof Date)) ? Object.keys(v).reduce((o, k) => { o[k] = canon(v[k]); return o; }, {}) : v;
const norm = v => flat(canon(v));
const COLS = ['customer_stock_jobs', 'customer_stock_ledger', 'reqResults', 'reqVerify', 'oplogs', 'counters'];
async function run(g) {
  seed('open');
  S.customer_stock_jobs = [job(1), job(2)];
  // 开着时生成合并件、一次转两车（历史合并件）
  await exp('o-k', { type: 'custstocknotice', jobId: 'cs1' });
  await call('o-k', { action: 'exportCustStock', id: 'cs1' });
  setGate(g);
  const scene = S.customer_stock_jobs[0].qrScene;
  const out = [];
  const step = async (name, who, ev) => { const r = await call(who, ev); out.push([name, r && r.ok, r && (r.ok ? r.data : r.msg)]); return r; };
  await step('qWenxiTasks', 'o-w', { action: 'qWenxiTasks' });
  await step('qWenxiLocate', 'o-w', { action: 'qWenxiLocate', scene: scene });
  await step('qWenxiStock', 'o-w', { action: 'qWenxiStock' });
  await step('uploadWenxiBill car1', 'o-w', UP('cs1', 'r83wx00000000000000000000001'));
  await step('qReqResult', 'o-w', { action: 'qReqResult', id: 'r83wx00000000000000000000001' });
  await step('uploadWenxiBill car2', 'o-w', UP('cs2', 'r83wx00000000000000000000002'));
  await step('keeperConfirm car1', 'o-k', { action: 'confirmCustStock', id: 'cs1' });
  await step('applyRetake', 'o-w', { action: 'applyRetake', id: 'cs_cs2', truck: S.customer_stock_jobs[1].truck, reason: '照片糊了' });
  await step('cancelRetake', 'o-w', { action: 'cancelRetake', id: 'cs_cs2', truck: S.customer_stock_jobs[1].truck });
  await step('reqVerifyOpen', 'o-w', { action: 'reqVerifyOpen', id: 'r83wx00000000000000000000009' });
  const db = {}; COLS.forEach(c => { db[c] = S[c]; });
  return { out: out, db: db };
}
(async () => {
  console.log('\n【d353】83 闻喜库照常');
  const cl = await run('closed');
  const op = await run('open');
  const st = x => x.out.map(s => s[0] + ':' + (s[1] ? 'ok' : s[2])).join(' | ');
  ok(cl.out.filter(s => /^(qWenxi|upload|qReqResult|keeperConfirm)/.test(s[0])).every(s => s[1]), '（前提）关着时查任务、扫码、查库存、两车上传、查结果、库管确认都办成（' + st(cl) + '）');
  ok(norm(cl.out) === norm(op.out), '★ WX-1 三项全关 / 全开：10 步回话逐条一致');
  ok(norm(cl.db) === norm(op.db), '★ WX-2 三项全关 / 全开：客户存货、台账、reqResults、核实、日志、计数器最后一模一样');
  COLS.forEach(c => { const a = norm(cl.db[c]), b = norm(op.db[c]); if (a !== b) { let i = 0; while (a[i] === b[i]) i++; console.log('     差：' + c + ' 关…' + a.slice(Math.max(0, i - 80), i + 80) + '\n          开…' + b.slice(Math.max(0, i - 80), i + 80)); } });
  if (norm(cl.out) !== norm(op.out)) cl.out.forEach((s, i) => { if (norm(s) !== norm(op.out[i])) console.log('     差：' + s[0] + ' 关=' + norm(s).slice(0, 160) + ' 开=' + norm(op.out[i]).slice(0, 160)); });
  // 代码判据：gateOpen 调用处、闻喜库动作不碰
  const API = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8'), EX = fs.readFileSync(path.join(__dirname, '../cloudfunctions/export/index.js'), 'utf8');
  const calls = src => src.split('\n').filter(l => /gateOpen\(/.test(l) && !/^\s*\/\//.test(l) && !/function gateOpen/.test(l));
  const ca = calls(API), ce = calls(EX);
  // 2026-09-27 T5：加 custOut（api 2 处、export 1 处）、retake（api 1 处）
  ok(ca.length === 10 && ce.length === 3, 'WX-3 gateOpen( 调用处：api ' + ca.length + ' 处、export ' + ce.length + ' 处（应 10 / 3）');
  const keys = ca.concat(ce).map(l => (l.match(/gateOpen\('(\w+)'\)/) || [])[1]);
  ok(keys.every(k => ['multiCar', 'mergeNotice', 'repairLedger', 'custOut', 'retake'].indexOf(k) >= 0), 'WX-4 每处只读五项之一（' + keys.join('、') + '）');
  const WX = ((/\nconst WENXI_ALLOW = \[([\s\S]*?)\];/.exec(API) || [])[1] || '').match(/'(\w+)'/g).map(x => x.slice(1, -1));
  ok(WX.length >= 8 && WX.every(a => ['submitCustStock', 'repairCustLedger', 'exportCustStock', 'setWriteOpen'].indexOf(a) < 0), 'WX-5 WENXI_ALLOW（' + WX.length + ' 个）与三个被挡动作、setWriteOpen 交集为空');
  const body = name => { const i = API.indexOf('async function ' + name + '('); return i < 0 ? '' : API.slice(i, API.indexOf('\nasync function ', i + 10)); };
  ok(['actExportNoticeV2', 'actQWenxiLocate', 'actUploadWenxiBill', 'actQWenxiTasks'].every(n => body(n) && !/gateOpen|writeGate/.test(body(n))), 'WX-6 导出新版、扫码定位、上传、任务列表的函数体里没有开关判断');
  ok(/const ENTRY_PAUSABLE = /.test(API) && !/ENTRY_PAUSABLE[^\n]*(multiCar|mergeNotice|repairLedger)/.test(API), 'WX-7 entry 开关、ENTRY_PAUSABLE 没掺进三项');
  ok.end('d353');
})().catch(e => { console.error(e); process.exit(1); });
