// -*- coding: utf-8 -*-
// d4052 · 2026-10-31 问205 运营报告导出闸：开关失败关闭、岗位与周期、单位版不调模型、AI 文字被核回退、取数失败、反证。
// 手写判据：开关只有 {open:true} 才放；业务经理／库管／采购／客户／闻喜库一律拒；单位领导只给 lastWeek／month 且 ai 零调用；
//   自选＞31 天、止日＞今天、起＞止、未知 kind 一律拒；AI 文字含裸数字或占位对不上 → 退回程序句、aiUsed=false；
//   被拒与取数失败零副作用（不上传、不写 exports）。
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
const Module = require('module'); Module._initPaths();
const L0 = require('./load');   // 先装 sdk 钩子
const _res = Module._resolveFilename;
Module._resolveFilename = function (r, ...a) { return r === 'xlsx-js-style' ? path.join(__dirname, 'stubs/xlsx-js-style.js') : _res.call(this, r, ...a); };
const SDK = require('wx-server-sdk');
const { load, S, as } = L0;
const W = require('../cloudfunctions/api/weeklyreport');
const { input } = require('./d600_weeklyreport_math.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, x || {});
const per = { kind: 'custom', start: '2026-09-01', end: '2026-09-30' };
const doc = W.build(Object.assign({}, input, { period: per }));
const ext = W.reportExt({ sources: input.sources, period: per, today: input.today });
const rep = Object.assign({}, doc, { snapshotStatus: 'preview_not_sealed', ext });
const reset = sw => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('bt', 'boss', { orgUnit: '公司领导' }), U('bb', 'boss', { orgUnit: '电商分公司' }), U('a', 'admin'), U('s', 'sales', { orgUnit: '电商分公司' }), U('k', 'keeper'), U('p', 'purchase'), U('g', 'guest'), U('w', 'wenxi')];
  S.exports = []; S.oplogs = []; S.exportLogs = []; S.__uploads = [];
  if (sw !== undefined) S.switches = sw;
};
const OPEN = [{ _id: 'formalReport', open: true }];
const calls = [];
let apiMode = 'ok', aiRaw = null, aiMode = 'ok';
SDK.callFunction = async o => {
  calls.push(o.name);
  if (o.name === 'api') { if (apiMode === 'fail') return { result: { ok: false, msg: 'x' } }; return { result: { ok: true, data: JSON.parse(JSON.stringify(rep)) } }; }
  if (o.name === 'ai') { if (aiMode === 'throw') throw new Error('ai down'); return { result: { ok: true, data: { ready: true, raw: aiRaw, templateVersion: 'v1' } } }; }
  return { result: {} };
};
const unzipText = buf => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd4052-')), z = path.join(dir, 'a.docx'); fs.writeFileSync(z, buf);
  return cp.execFileSync('python3', ['-I', '-c', 'import zipfile,sys,re;z=zipfile.ZipFile(sys.argv[1]);print(re.sub(r"<[^>]+>","|",z.read("word/document.xml").decode()))', z]).toString();
};
(async () => {
  console.log('\n【d4052】运营报告导出闸');
  const ex = load('cloudfunctions/export/index.js', { drop: [L0.FORMAL_OFF] });
  const run = async (who, ev) => { as(who); calls.length = 0; const u0 = S.__uploads.length, e0 = S.exports.length; const r = await ex.main(Object.assign({ type: 'oprreport' }, ev)); return { r, fx: S.__uploads.length !== u0 || S.exports.length !== e0 }; };
  const OFFMSG = '正式报告暂停导出';
  // 开关
  reset(); let x = await run('o-bt', { period: { kind: 'lastWeek' } });
  ok(x.r.ok === false && x.r.msg === OFFMSG && !x.fx && !calls.length, '1 无开关文档：公司领导也拒，零副作用、不取数');
  for (const sw of [{ _id: 'formalReport', open: false }, { _id: 'formalReport', open: 'true' }, { _id: 'formalReport', open: 1 }, { _id: 'formalReport' }]) {
    reset([sw]); x = await run('o-a', { period: { kind: 'month' } });
    ok(x.r.ok === false && x.r.msg === OFFMSG && !x.fx, '2 开关 ' + JSON.stringify(sw) + ' → 拒');
  }
  // 岗位
  reset(OPEN);
  for (const w of ['o-s', 'o-k', 'o-p', 'o-g', 'o-w']) { x = await run(w, { period: { kind: 'lastWeek' } }); ok(x.r.ok === false && !x.fx && !calls.length, '3 岗位 ' + w + ' 拒、零副作用、不取数'); }
  // 周期
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const add = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 86400e3).toISOString().slice(0, 10);
  const bads = [['未知 kind', { kind: 'week' }], ['自选超 31 天', { kind: 'custom', start: add(today, -40), end: today }], ['止日晚于今天', { kind: 'custom', start: today, end: add(today, 1) }], ['起晚于止', { kind: 'custom', start: today, end: add(today, -1) }], ['日期格式错', { kind: 'custom', start: '2026/09/01', end: today }], ['kind 非字符串', { kind: ['lastWeek'] }]];
  for (const [nm, p] of bads) { x = await run('o-bt', { period: p }); ok(x.r.ok === false && !x.fx && !calls.length, '4 ' + nm + ' 拒'); }
  x = await run('o-bb', { period: { kind: 'custom', start: add(today, -3), end: today } }); ok(x.r.ok === false && !x.fx, '5 单位领导不许自选');
  x = await run('o-bb', { period: { kind: 'lastMonth' } }); ok(x.r.ok === false && !x.fx, '6 单位领导不许上月');
  x = await run('o-bt', { period: { kind: 'lastWeek' }, dryRun: true }); ok(x.r.ok === true && x.r.dry === true && !x.fx && !calls.length, '7 dryRun 只问闸，不取数不上传');
  // 成功：公司版 + AI 好文字
  const OT = require('../cloudfunctions/export/oprtext.js'), f = OT.facts(doc, ext), prog = OT.program(f);
  aiRaw = { overall: OT.program(f).overall, problems: prog.problems.map(p => ({ id: p.id, text: p.t })), steps: prog.steps.map(p => ({ id: p.id, text: p.t })) };
  x = await run('o-bt', { period: { kind: 'custom', start: add(today, -5), end: today } });
  ok(x.r.ok === true && x.r.fileID && /-未封存\.docx$/.test(x.r.fileName) && S.__uploads.length === 1, '8 公司领导成功：上传 1 份、文件名带未封存：' + x.r.fileName);
  ok(calls.join() === 'api,ai', '8b 公司版调了 api 与 ai');
  const lg = S.exports[0] || {};
  ok(lg.type === 'oprreport' && lg.snapshotStatus === 'preview_not_sealed' && lg.templateVersion === 'v1' && lg.aiUsed === true && lg.sourceHash === String(rep.sourceHash) && lg.revision === null && /~/.test(lg.period || ''), '8c exports 记期间、快照状态、版本、aiUsed、sourceHash：' + JSON.stringify({ a: lg.aiUsed, p: lg.period, s: lg.snapshotStatus }));
  // AI 文字不合规 → 退回程序句
  aiRaw = { overall: '本期销量99吨，销售额{{slot:sale}}万元。', problems: [{ id: 'gross', text: '毛利下降12万元' }], steps: [] };
  reset(OPEN); x = await run('o-a', { period: { kind: 'lastWeek' } });
  const t1 = unzipText(S.__uploads[0].content);
  ok(x.r.ok === true && S.exports[0].aiUsed === false && t1.indexOf('99') < 0 && t1.indexOf('12万元') < 0, '9 AI 含裸数字／占位对不上 → 整段退回程序句，aiUsed=false，坏文字不进文件');
  aiMode = 'throw'; reset(OPEN); x = await run('o-a', { period: { kind: 'lastWeek' } }); ok(x.r.ok === true && S.exports[0].aiUsed === false, '10 ai 调用抛错 → 程序句照出'); aiMode = 'ok';
  // 单位领导：不调 ai
  reset(OPEN); x = await run('o-bb', { period: { kind: 'month' } });
  ok(x.r.ok === true && calls.join() === 'api' && S.exports[0].aiUsed === false, '11 单位领导成功且只调 api、不调 ai（不调模型）');
  const tU = unzipText(S.__uploads[0].content);
  ok(tU.indexOf('采购金额') < 0 && tU.indexOf('资金占用') < 0 && /电商分公司/.test(tU), '11b 单位版文件不含采购金额、资金占用');
  // 取数失败
  apiMode = 'fail'; reset(OPEN); x = await run('o-bt', { period: { kind: 'lastWeek' } }); ok(x.r.ok === false && !x.fx, '12 取数失败 → 拒，零副作用'); apiMode = 'ok';
  // 反证：摘掉 oprreport 开关行，原先被拒的应放行（证明上面的拒是这一行造成的）
  const exNo = load('cloudfunctions/export/index.js', { drop: [L0.FORMAL_OFF], replace: [{ from: "if (type === 'oprreport' && !formalOpen) return { ok: false, msg: '正式报告暂停导出' };", to: '' }] });
  reset(); as('o-bt'); const rr = await exNo.main({ type: 'oprreport', period: { kind: 'lastWeek' } });
  ok(rr.ok === true, '13 反证：摘掉开关行后无开关也放行（可见上面 1、2 的拒确实靠这一行）');
  console.log('d4052：通过 ' + (n - bad) + '、失败 ' + bad); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
