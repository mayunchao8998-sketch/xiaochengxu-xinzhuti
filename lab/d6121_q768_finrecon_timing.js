// d6121 · 问768：提货页财务对账单（finrecon）很慢——导出链路加分步计时（只打 console.log）。
//   a 服务端 finrecon 路径：计时日志步骤齐全、格式「[问768计时] 步骤名 毫秒」
//   b 非 finrecon 的 type（jtoutbill、salebill、outbill、flow）一条 [问768计时] 都不打
//   c 返回结果与不开计时一致：同一批数据，对照 git 基线（bb353195f，未加计时）的 export/index.js，ok/fileName/rows 与表内容逐格相同
//   d 前端 xls.js：问768 改完后前端计时已去掉（不含 console.log），showLoading 文案与基线一致，真跑一遍没有计时输出、界面调用与基线一致
//   a5 计时收进调试开关：不设 EXPORT_TIMING=1 时 finrecon 一条计时都不打（默认关）
//   变异（子进程改一刀）：M1 服务端计时撤成空操作 → a 红；M2 计时对所有 type 都打 → b 红；M3 计时顺手改了取数结果 → c 红；
//                         M4 前端混进计时 console.log → d 红；M5 前端混进 showToast → d 红；M6 计时开关撤掉（默认就打）→ a5 红
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module'), cp = require('child_process'), assert = require('assert');
const MUT = process.env.D6121_MUT ? JSON.parse(process.env.D6121_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(MUT.file)) return s;
    const t = String(s);
    if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
    const u = t.split(MUT.from).join(MUT.to);
    return enc ? u : Buffer.from(u);
  };
}
const { stub, ROOT, S } = require('./load');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const EXP = path.join(ROOT, 'cloudfunctions/export/index.js');
const BASE_REV = 'bb353195f';   // 加计时之前的提交（问768 开工时的 m1107-q700 HEAD）

function loadEx(src) {
  const file = EXP;
  const m = new Module(file, null);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([path.join(__dirname, 'node_modules')]);
  const STUBS = { 'adm-zip': function () {}, jszip: {}, 'iconv-lite': { decode: x => String(x) } };
  const req = id => (id === 'wx-server-sdk' ? stub : Object.prototype.hasOwnProperty.call(STUBS, id) ? STUBS[id] : m.require(id));
  vm.runInThisContext(Module.wrap(src || fs.readFileSync(file, 'utf8')), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports;
}
const U = (id, oid, role, x) => Object.assign({ _id: id, _openid: oid, name: 'FAKE_' + id, role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('sa', 'o-FAKE_sa', 'sales', { orgUnit: '贸易分公司' }), U('bt', 'o-FAKE_bt', 'boss', { orgUnit: '公司领导' })];
  S.prices = [{ _id: 'p1', date: '2026-09-01', spread: 0, items: [{ diameter: 16, category: '螺纹钢', mill: 3500, price: 3500 }, { diameter: 20, category: '螺纹钢', mill: 3520, price: 3520 }] }];
  S.orders = [
    { _id: 'IN1', mode: 'in', code: 'RK-1', date: '2026-09-02', party: 'FAKE_供应商', items: [{ spec: 'Φ16×9000', weight: 5, pieces: 1, costPrice: 3000, costAmount: 15000, settled: true }] },
    { _id: 'IN2', mode: 'in', code: 'RK-2', date: '2026-09-04', party: 'FAKE_供应商', items: [{ spec: 'Φ16×9000', weight: 50, pieces: 5, costPrice: 3100, costAmount: 155000, settled: true }, { spec: 'Φ20×9000', weight: 20, pieces: 2, costPrice: 3200, costAmount: 64000, settled: true }] },
    { _id: 'E1', mode: 'out', code: 'CK-E1', saleCode: 'XS-E1', date: '2026-09-10', orgUnit: '贸易分公司', party: 'FAKE_客户', customerName: 'FAKE_客户', salesOpenid: 'o-FAKE_sa',
      payStatus: 'unpaid', saleSettled: true, saleSettleStatus: 'settled', items: [{ spec: 'Φ16×9000', weight: 12, pieces: 2, salePrice: 4000, saleAmount: 48000 }, { spec: 'Φ20×9000', weight: 3, pieces: 1, salePrice: 4100, saleAmount: 12300 }] }
  ];
  S.__uploads = [];
}
const STEPS = ['用户校验', 'loadPeople', '订单读取', 'loadPrices', 'fetchByMode(in)', 'fetchByMode(out)', 'finReconSplit(batchLots)', 'sheet生成', 'writeXlsx+withFreeze', 'cloud.uploadFile', 'logExport', 'main总耗时'];
async function run(ex, ev, oid) {
  seed(); stub.__setOpenid(oid || 'o-FAKE_sa');
  const logs = [], ol = console.log;
  console.log = function () { const s = Array.prototype.join.call(arguments, ' '); if (s.indexOf('[问768计时]') >= 0) logs.push(s); else ol.apply(console, arguments); };
  let r; try { r = await ex.main(ev); } catch (e) { r = { ok: false, msg: '抛错：' + e.message }; } finally { console.log = ol; }
  return { r: r, logs: logs, up: (S.__uploads || []).slice() };
}
function aoaOf(buf) {
  const X = require(path.join(__dirname, 'node_modules/xlsx-js-style'));
  const wb = X.read(buf, { type: 'buffer' });
  return wb.SheetNames.map(nm => [nm, X.utils.sheet_to_json(wb.Sheets[nm], { header: 1, defval: null })]);
}

(async () => {
  console.log('s 服务端 export');
  const ex = loadEx();
  process.env.EXPORT_TIMING = '1';   // 调试开关打开才有计时（默认关见 a5）
  const A = await run(ex, { type: 'finrecon', orderId: 'E1' });
  ok(A.r && A.r.ok === true, 'a0 finrecon 在桩下导出成功（' + JSON.stringify(A.r).slice(0, 80) + '）');
  const fmt = A.logs.every(l => /^\[问768计时\] \S+ \d+$/.test(l));
  ok(A.logs.length > 0 && fmt, 'a1 每条日志都是「[问768计时] 步骤名 毫秒」格式（' + A.logs.length + ' 条）');
  const names = A.logs.map(l => l.replace(/^\[问768计时\] /, '').replace(/ \d+$/, ''));
  const miss = STEPS.filter(s => names.indexOf(s) < 0);
  ok(miss.length === 0, 'a2 步骤齐全（' + STEPS.length + ' 步）' + (miss.length ? '，缺：' + miss.join('、') : ''));
  const idx = STEPS.map(s => names.indexOf(s));
  // 问768 并行化后：用户校验第一；名录、报价、停写闸与归属校验同时在途，完成先后不定；订单读取与入库／出库流水现已并行在途（完成先后不定，问1305-137 重钉），都先于拆分；之后一路串行到 main总耗时（最后一条）
  const at = nm => names.indexOf(nm);
  const tail = ['finReconSplit(batchLots)', 'sheet生成', 'writeXlsx+withFreeze', 'cloud.uploadFile', 'logExport', 'main总耗时'].map(at);
  ok(at('用户校验') === 0 && at('订单读取') < tail[0] && Math.max(at('fetchByMode(in)'), at('fetchByMode(out)')) < tail[0]
    && tail.every((v, i) => i === 0 || v > tail[i - 1]) && at('main总耗时') === names.length - 1, 'a3 用户校验第一，订单读取与流水读取并行都先于拆分，之后串行到 main总耗时最后一条');
  const ms = A.logs.map(l => Number(l.split(' ').pop()));
  ok(ms.every(v => isFinite(v) && v >= 0) && ms[ms.length - 1] >= Math.max.apply(null, ms.slice(0, -1)), 'a4 毫秒都是非负整数，总耗时不小于任何单步');

  delete process.env.EXPORT_TIMING;
  const A5 = await run(ex, { type: 'finrecon', orderId: 'E1' });
  ok(A5.r && A5.r.ok === true && A5.logs.length === 0, 'a5 默认（不设 EXPORT_TIMING）finrecon 导出成功且一条计时都不打（日志 ' + A5.logs.length + ' 条）');
  process.env.EXPORT_TIMING = '1';
  for (const t of ['jtoutbill', 'salebill', 'outbill', 'flow']) {
    const B = await run(ex, { type: t, orderId: 'E1', start: '2026-09-01', end: '2026-09-30' });
    ok(B.logs.length === 0, 'b ' + t + ' 不打 [问768计时]（结果 ' + (B.r && B.r.ok) + '，日志 ' + B.logs.length + ' 条）');
  }
  const Bd = await run(ex, { type: 'finrecon', orderId: 'NOPE' });
  ok(Bd.r.ok === false && Bd.logs.every(l => /^\[问768计时\] /.test(l)), 'b5 finrecon 被拒（无此单）时照旧拒、不抛错');

  // c 对照基线
  let baseSrc = null;
  try { baseSrc = cp.execFileSync('git', ['-C', ROOT, 'show', BASE_REV + ':cloudfunctions/export/index.js'], { encoding: 'utf8', maxBuffer: 64 << 20 }); } catch (e) { baseSrc = null; }
  ok(!!baseSrc && baseSrc.indexOf('问768计时') < 0, 'c0 基线版（' + BASE_REV + '）取到且不含计时');
  // 问1184-03：orgunits.unitNoMoney 已随去钱死代码删除（两单位都带钱，原恒返回 false）；基线旧版源码里的调用换成恒 false，行为同删前
  if (baseSrc) baseSrc = baseSrc.split("require('./orgunits.js').unitNoMoney(").join('(function () { return false; })(');
  if (baseSrc) {
    const exB = loadEx(baseSrc);
    for (const [lab, ev, oid] of [['业务经理导 E1', { type: 'finrecon', orderId: 'E1' }, 'o-FAKE_sa'], ['公司领导导 E1', { type: 'finrecon', orderId: 'E1' }, 'o-FAKE_bt'], ['无此单', { type: 'finrecon', orderId: 'NOPE' }, 'o-FAKE_sa']]) {
      const x = await run(exB, ev, oid), y = await run(ex, ev, oid);
      // 问1184-03 分诊：基线版（bb353195f）早于问1166（不显「待核」，缺项印「—」）和文件名带账本「山晋」，两处是后来用户令的演进、与计时无关；比对前把基线侧也按现行写法归一，其余字段、内容仍须逐格相同
      const normN = v => String(v == null ? '' : v).split('-山晋-').join('-');
      if (x.r && x.r.fileName) x.r.fileName = normN(x.r.fileName); if (y.r && y.r.fileName) y.r.fileName = normN(y.r.fileName);
      const normA = a => JSON.parse(JSON.stringify(a).split('"待核"').join('"—"').replace(/行待核，未计入/g, '行无价，未计入'));
      let same = true;
      try { assert.deepStrictEqual({ ok: x.r.ok, fileName: x.r.fileName, rows: x.r.rows, msg: x.r.msg }, { ok: y.r.ok, fileName: y.r.fileName, rows: y.r.rows, msg: y.r.msg }); assert.deepStrictEqual(Object.keys(x.r).sort(), Object.keys(y.r).filter(k => k !== 'url').sort()); if (y.r.ok) assert.strictEqual(typeof y.r.url, 'string'); } catch (e) { same = false; }   // 问768：成功时多一个字符串 url（临时链接），其余键与基线一致
      let sameBody = x.up.length === y.up.length;
      if (sameBody && x.up.length) { try { assert.deepStrictEqual(normA(aoaOf(x.up[0].content)), normA(aoaOf(y.up[0].content))); } catch (e) { sameBody = false; } }
      ok(same && sameBody && x.logs.length === 0, 'c ' + lab + '：返回字段与表内容同基线一致（上传 ' + y.up.length + ' 份）；基线无计时日志');
    }
  }

  console.log('f 前端 xls.js');
  const xsrc = fs.readFileSync(path.join(ROOT, 'miniprogram/utils/xls.js'), 'utf8');
  const tlines = xsrc.split('\n').filter(l => /问768计时|\btk\(|console\.log/.test(l));
  ok(tlines.length === 0, 'd1 前端不留计时／console.log（' + tlines.length + ' 行）');
  let baseX = ''; try { baseX = cp.execFileSync('git', ['-C', ROOT, 'show', BASE_REV + ':miniprogram/utils/xls.js'], { encoding: 'utf8' }); } catch (e) {}
  const titles = s => (s.match(/showLoading\(\{ title: '[^']*'/g) || []).join('|');
  const uiCalls = s => (s.match(/wx\.(showToast|showModal|showLoading|hideLoading|showActionSheet)|modal\(/g) || []).join('|');
  ok(baseX && titles(xsrc) === titles(baseX) && uiCalls(xsrc).split('|').sort().join('|') === uiCalls(baseX).split('|').sort().join('|'), 'd3 showLoading 文案与全部界面调用同基线（' + titles(xsrc) + '）');
  // 真跑一遍
  const mod = { exports: {} }, file = path.join(ROOT, 'miniprogram/utils/xls.js');
  const ui = [], flog = [];
  const wxs = { showLoading: o => ui.push('showLoading:' + o.title), hideLoading: () => ui.push('hide'), showToast: () => ui.push('toast'), showModal: () => ui.push('modal'),
    env: { USER_DATA_PATH: '/tmp/u' }, getFileSystemManager: () => ({ copyFileSync: () => {} }),
    cloud: { callFunction: async () => ({ result: { ok: true, fileID: 'cloud://x', fileName: 'a.xlsx' } }), downloadFile: async () => ({ tempFilePath: '/tmp/t' }) },
    openDocument: o => setTimeout(() => o.success({}), 1) };
  const req = id => id === './dlfile.js' ? require(path.join(ROOT, 'miniprogram/utils/dlfile.js')) : id === './user.js' ? { getName: () => 'FAKE' } : id === './api.js' ? { modal: () => ui.push('modal') } : require(id);
  const fsrc = (MUT && MUT.file === 'miniprogram/utils/xls.js') ? fs.readFileSync(file, 'utf8') : xsrc;   // 变异时 readFileSync 已被改过
  const ol = console.log; console.log = function () { const s = Array.prototype.join.call(arguments, ' '); if (s.indexOf('[问768计时]') >= 0) flog.push(s); else ol.apply(console, arguments); };
  try {
    const run2 = vm.runInThisContext('(function(module,exports,require,wx){' + fsrc + '\n})', { filename: file });
    global.wx = wxs;   // 问870 后 xls.js 经 dlfile.js 下载，dlfile 读全局 wx
    run2(mod, mod.exports, req, wxs);
    await mod.exports.exportXls({ type: 'finrecon' });
  } finally { console.log = ol; }
  const fn = flog.map(l => l.replace(/^\[问768计时\] /, '').replace(/ \d+$/, ''));
  const FS = ['callFunction往返', 'downloadFile', 'copyFileSync', 'openDocument', '总耗时'];
  ok(flog.length === 0, 'd4 真跑一遍：前端没有计时输出（' + flog.length + ' 条）');
  ok(ui.join('|') === 'showLoading:生成中|showLoading:下载中|hide', 'd5 真跑界面调用与基线一致，没多出任何提示（' + ui.join('|') + '）');

  if (!MUT) {
    const E = 'cloudfunctions/export/index.js', X = 'miniprogram/utils/xls.js';
    const muts = [
      ['M1 服务端计时撤成空操作', { file: E, from: "const _tk = function (s, a) { if (!_T) return;", to: "const _tk = function (s, a) { return;" }],
      ['M2 计时对所有 type 都打', { file: E, from: "&& !!event && event.type === 'finrecon'", to: "&& !!event" }],
      ['M3 计时包装顺手改了结果', { file: E, from: "tk(label(args)); return r;", to: "tk(label(args)); return r.slice(1);" }],
      ['M4 前端混进计时 console.log', { file: X, from: "    wx.hideLoading();\n", to: "    wx.hideLoading(); console.log('[问768计时] x 1');\n" }],
      ['M5 前端混进 showToast', { file: X, from: "    wx.hideLoading();\n", to: "    wx.hideLoading(); wx.showToast({ title: '慢' });\n" }],
      ['M6 计时开关撤掉（默认就打）', { file: E, from: "process.env.EXPORT_TIMING === '1' && !!event", to: "!!event" }]
    ];
    for (const [name, m] of muts) {
      const c = cp.spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', process.execPath, __filename], { env: Object.assign({}, process.env, { D6121_MUT: JSON.stringify(m) }), encoding: 'utf8' });
      const red = c.status !== 0 && c.status !== 3 && /❌/.test(c.stdout || '');
      ok(red, '变异 ' + name + ' → ' + (red ? '变红（' + ((c.stdout.match(/❌ [a-z]\d?[a-z0-9]*(?= )/g) || []).join(' ')) + '）' : '没变红 status=' + c.status + ' ' + String(c.stdout).slice(-200)));
    }
  }
  console.log(bad ? '❌ d6121 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d6121 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('💥', e && e.stack); process.exit(1); });
