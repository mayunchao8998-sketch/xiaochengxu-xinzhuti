// -*- coding: utf-8 -*-
// d6520 · 2026-11-09 问839：一键导出运营报告四档（上周／上月／本月至今／自选）在「上周有待核」「本周刚开头无业务」时都必须能导。
// 手写判据：api 桩走真周报 serve＋reportExt（同 api/index.js qWeeklyReport 块）；夹具按真实时钟排：上周内一笔盘螺磅差超限的出库（待核），本周一天业务也没有。
//   每档都要：ok、上传 1 份、文件里出现待核说明（上周）；数据正确性门（缺 summary、缺 ext.ver）照旧要拒；旧 api 不下发 ext.ver 时要给出明确的「线上接口版本过旧」而不是笼统一句。
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
const Module = require('module'); Module._initPaths();
const L0 = require('./load');
const _res = Module._resolveFilename;
Module._resolveFilename = function (r, ...a) { return r === 'xlsx-js-style' ? path.join(__dirname, 'stubs/xlsx-js-style.js') : _res.call(this, r, ...a); };
const SDK = require('wx-server-sdk');
const { load, S, as } = L0;
const W = require('../cloudfunctions/api/weeklyreport');
let curW = W;
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, x || {});
const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const add = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 86400e3).toISOString().slice(0, 10);
const wd = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7, mon = add(today, -wd), lw0 = add(mon, -7);
const src = rows => { const s = r => ({ complete: true, stable: true, rows: r }); return { orders: s(rows), prices: s([]), plans: s([]), users: s([{ _id: 'ma', _openid: 'sa', role: 'sales', status: 'active' }]), millstock: s([{ _id: 'CONFIG', fundBatches: [{ id: 'f', date: add(today, -90), amount: 20000000 }] }]) }; };
const it = (w, amt) => ({ spec: '盘螺Φ8', weight: w, saleAmount: amt, settled: true, costPrice: 3000, costAmount: w * 3000 });
const orders = [
  { _id: 'i1', code: 'IN-A', mode: 'in', date: add(lw0, -20), items: [it(20)] },
  { _id: 'o0', code: 'OUT-0', mode: 'out', wxStatus: 'done', date: add(lw0, -9), orgUnit: '集采分公司', salesOpenid: 'sa', payStatus: 'unpaid', items: [it(5, 16000)] },
  { _id: 'o1', code: 'OUT-1', mode: 'out', wxStatus: 'done', date: add(lw0, 2), orgUnit: '集采分公司', salesOpenid: 'sa', payStatus: 'unpaid', items: [it(10, 33000)] },
  { _id: 'o9', code: 'SJTH-X-005', mode: 'out', wxStatus: 'done', date: add(lw0, 5), orgUnit: '集采分公司', salesOpenid: 'sa', payStatus: 'unpaid', items: [it(12, 40000)] }   // 超出库存 → 待核
];
let SRC = src(orders), dropExt = false;
SDK.callFunction = async o => {
  if (o.name !== 'api') return { result: { ok: true, data: { ready: false } } };
  const ev = o.data, me = S.users.find(u => u._openid === S.__openid) || {};
  const rep = await curW.serve(me, ev, { today, asOfMs: Date.now(), approvalHours: W.APPROVAL_HOURS, readSnapshot: async () => null, loadSources: async () => SRC });
  if (ev.reportExt === true && rep.ready && !dropExt) {
    const unit = me.role === 'boss' && me.orgUnit === '集采分公司';
    rep.ext = W.reportExt({ sources: SRC, period: ev.period, today, inScope: unit ? x => x.orgUnit === me.orgUnit : undefined });
  }
  return { result: { ok: true, data: JSON.parse(JSON.stringify(rep)) } };
};
const unzipText = buf => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd6520-')), z = path.join(dir, 'a.docx'); fs.writeFileSync(z, buf);
  const t = cp.execFileSync('python3', ['-I', '-c', 'import zipfile,sys,re;z=zipfile.ZipFile(sys.argv[1]);print(re.sub(r"<[^>]+>","|",z.read("word/document.xml").decode()))', z]).toString();
  fs.rmSync(dir, { recursive: true, force: true }); return t;
};
(async () => {
  console.log('\n【d6520】一键导出运营报告四档');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('bt', 'boss', { orgUnit: '公司领导' }), U('bb', 'boss', { orgUnit: '集采分公司' }), U('a', 'admin'), U('bg', 'boss', { orgUnit: '电商分公司' })];
  S.exports = []; S.oplogs = []; S.exportLogs = []; S.__uploads = []; S.switches = [{ _id: 'formalReport', open: true }];
  const ex = load('cloudfunctions/export/index.js', { drop: [L0.FORMAL_OFF] });
  const run = async (who, p) => { as(who); S.__uploads.length = 0; return ex.main({ type: 'oprreport', period: p }); };
  const kinds = [['上周（有待核）', { kind: 'lastWeek' }], ['上月', { kind: 'lastMonth' }], ['本月至今', { kind: 'month' }], ['自选（含今天）', { kind: 'custom', start: add(today, -5), end: today }]];
  for (const who of ['o-bt', 'o-a']) for (const [nm, p] of kinds) {
    const r = await run(who, p);
    ok(r.ok === true && S.__uploads.length === 1, who + ' ' + nm + ' 能导：' + (r.ok ? r.fileName : r.msg));
    if (r.ok && p.kind === 'lastWeek') { const t = unzipText(S.__uploads[0].content); // 问1166（问1184-03 改新口径）：全站不显待核；超出库存的 2 吨按最后一批进价照计，销量 22 吨、成本 6.600 万（22×3000）；另修夹具：出库单补 wxStatus:'done'（问1081-05 起未填的出库不计）
    ok(!/待核/.test(t) && /本期销量22\.000吨/.test(t) && /销售成本（万元）\|*\s*6\.600/.test(t.replace(/\|+/g, ' ')) && /销售成本（万元） 6\.600/.test(t.replace(/\|+/g, ' ')), who + ' 上周文件里不再写待核，超出库存的吨数照计（销量 22 吨、成本 6.600 万）'); }
  }
  { const r = await run('o-bb', { kind: 'month' }); ok(r.ok === true && S.__uploads.length === 1, '单位领导 本月至今 能导'); }
  // 问1081-34：周报闸白名单，已撤的电商分公司领导导运营报告必拒、零上传
  for (const [nm, p] of [['本月至今', { kind: 'month' }], ['上周', { kind: 'lastWeek' }]]) { const r = await run('o-bg', p); ok(r.ok === false && S.__uploads.length === 0, '已撤的电商分公司领导 ' + nm + ' → 拒、零上传：' + r.msg); }
  { const r = await run('o-bb', { kind: 'lastWeek' }); ok(r.ok === false && S.__uploads.length === 0 && /封存/.test(r.msg || ''), '单位领导 上周未封存（周一 02:15 前）→ 拒、零上传，话术点明等封存：' + r.msg); }
  // 数据正确性门照旧：api 不下发 ext → 拒，且话术点明是线上接口没更新，不是笼统「数据暂不可用」
  dropExt = true;
  let r = await run('o-bt', { kind: 'lastWeek' });
  ok(r.ok === false && S.__uploads.length === 0 && /接口|更新/.test(r.msg || ''), '旧 api 不下发 ext.ver → 拒、零上传，话术点明接口未更新：' + r.msg);
  dropExt = false;
  // 本周刚开头无业务也能导（自选只含今天）
  r = await run('o-bt', { kind: 'custom', start: today, end: today });
  ok(r.ok === true && S.__uploads.length === 1, '自选只含今天（本期无业务）能导：' + (r.ok ? r.fileName : r.msg));
  // 问1081-34 变异反证：撤掉周报闸的白名单判据，已撤的电商分公司领导就该导得出来（拒绝确实来自周报闸，不是导出侧别的闸）
  {
    const wp = path.join(__dirname, '../cloudfunctions/api/weeklyreport.js'), txt = fs.readFileSync(wp, 'utf8'), anchor = '!OU.REG_UNITS.includes(OU.canonUnit(a.orgUnit))';
    ok(txt.split(anchor).length === 2, '变异锚点在周报闸源码里恰好 1 处');
    const m = new Module(wp, module); m.filename = wp; m.paths = Module._nodeModulePaths(path.dirname(wp));
    m._compile(txt.replace(anchor, 'false'), wp); curW = m.exports;
    const r = await run('o-bg', { kind: 'month' });
    ok(r.ok === true && S.__uploads.length === 1, '反证：撤周报闸白名单后，已撤的电商分公司领导导得出（可见上面的拒绝来自周报闸）：' + (r.ok ? r.fileName : r.msg));
    curW = W;
  }
  console.log('d6520：通过 ' + (n - bad) + '、失败 ' + bad); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
