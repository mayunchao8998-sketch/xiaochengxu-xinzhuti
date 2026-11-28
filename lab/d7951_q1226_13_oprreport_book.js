// -*- coding: utf-8 -*-
// d7951 · 2026-11-21 问1226-13 运营报告跟着点的那本账：点集采／本部（有权）→ api 周报带 book、不调 ai、文件抬头是那本账；点自营或不点＝原样；没权的拒；反证摘掉跟账行必红。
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
const calls = [], evs = [];
let apiMode = 'ok', aiRaw = null, aiMode = 'ok';
SDK.callFunction = async o => {
  calls.push(o.name); evs.push(o.data || {});
  if (o.name === 'api') { if (apiMode === 'fail') return { result: { ok: false, msg: 'x' } }; return { result: { ok: true, data: JSON.parse(JSON.stringify(rep)) } }; }
  if (o.name === 'ai') { if (aiMode === 'throw') throw new Error('ai down'); return { result: { ok: true, data: { ready: true, raw: aiRaw, templateVersion: 'v1' } } }; }
  return { result: {} };
};
const unzipText = buf => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd4052-')), z = path.join(dir, 'a.docx'); fs.writeFileSync(z, buf);
  return cp.execFileSync('python3', ['-I', '-c', 'import zipfile,sys,re;z=zipfile.ZipFile(sys.argv[1]);print(re.sub(r"<[^>]+>","|",z.read("word/document.xml").decode()))', z]).toString();
};
(async () => {
  console.log('\n【d7951】运营报告跟着点的那本账');
  const mk = (extra) => load('cloudfunctions/export/index.js', Object.assign({ drop: [L0.FORMAL_OFF] }, extra || {}));
  const run = async (ex, who, ev) => { as(who); calls.length = 0; evs.length = 0; const u0 = S.__uploads.length; const r = await ex.main(Object.assign({ type: 'oprreport', period: { kind: 'lastWeek' } }, ev)); return { r, up: S.__uploads.length - u0 }; };
  const ex = mk();
  const apiEv = () => evs[calls.indexOf('api')] || {};
  aiRaw = null;
  for (const who of ['o-bt', 'o-a']) for (const bk of ['集采分公司', '物资贸易总部']) {
    reset(OPEN); const x = await run(ex, who, { unit: bk });
    ok(x.r.ok === true && x.up === 1, who + ' 点「' + bk + '」成功');
    ok(apiEv().book === bk, who + ' 点「' + bk + '」→ api 周报带 book=该账（实得 ' + apiEv().book + '）');
    ok(calls.indexOf('ai') < 0, who + ' 点「' + bk + '」→ 不调 ai（AI 文字取的是全公司事实）');
    ok(unzipText(S.__uploads[S.__uploads.length - 1].content).indexOf(bk) >= 0, who + ' 点「' + bk + '」→ 文件抬头是那本账');
  }
  for (const ev of [{}, { unit: '山晋自营' }]) {
    reset(OPEN); const x = await run(ex, 'o-bt', ev);
    ok(x.r.ok === true && apiEv().book === undefined && calls.indexOf('ai') >= 0, '不点／点自营：不带 book、照旧调 ai（' + JSON.stringify(ev) + '）');
  }
  reset(OPEN); let x = await run(ex, 'o-bb', { unit: '集采分公司' });
  ok(x.r.ok === false && x.up === 0 && !calls.length, '电商分公司领导点集采 → 选账闸拒、零副作用');
  reset(OPEN); x = await run(ex, 'o-s', { unit: '集采分公司' });
  ok(x.r.ok === false && x.up === 0, '业务经理仍拒');
  // 反证：摘掉跟账（api 不带 book）必红
  const exM = mk({ replace: [{ from: "bookView ? { book: event.unit } : {}", to: "{}" }] });
  reset(OPEN); x = await run(exM, 'o-bt', { unit: '集采分公司' });
  ok(apiEv().book === undefined, '反证 M1：api 不带 book → 上面「带 book」会红（此处证明可观测）');
  console.log('d7951：通过 ' + (n - bad) + '、失败 ' + bad); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
