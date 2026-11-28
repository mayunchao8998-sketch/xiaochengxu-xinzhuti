'use strict';
// -*- coding: utf-8 -*-
// d6003 · 问701 导出 xlsx 公式注入防护：任何文本格以 = + - @ 开头，落盘前补前导单引号（export 云函数 writeXlsx ＋ settle/iobill.js setCell）
//   ① export 流水表／库存台账：客户名、对方、车号等被写成 =、+、-、@ 开头的恶意文本，导出文件里每个文本格都不以这四个字符开头，原文以「'」开头保留
//   ② 正常文本、数字格不受影响（数字仍是数字，不被改成文本）
//   ③ 出入库单（settle/iobill.js buildBook）：抬头、仓库、制单人、客户、车号同样补单引号
//   反证：D6003_MUT=序号 撤掉某条修复整条重跑，必须红；无参数运行时逐个子进程跑一遍
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6003_q701_xlsx_formula.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';
const XLSX = require('xlsx-js-style');
const AdmZip = require('adm-zip');
const L = require('./load');
const { stub, S, as } = L;

const MUTS = [
  ['M1 export 落盘不补单引号', 'export', [["const nv = safeCellText(c.v);", "const nv = c.v;"]]],
  ['M2 export 只防 = 开头', 'export', [["/^[=+\\-@]/.test(v) ? \"'\" + v : v; }\nfunction writeXlsx", "/^[=]/.test(v) ? \"'\" + v : v; }\nfunction writeXlsx"]]],
  ['M3 iobill 单格不补单引号', 'iobill', [["esc(safeText(val))", "esc(val)"]]],
  ['M4 iobill 只防 = 开头', 'iobill', [["return /^[=+\\-@]/.test(x) ? \"'\" + x : x; }", "return /^[=]/.test(x) ? \"'\" + x : x; }"]]]
];
const MI = process.env.D6003_MUT === undefined ? -1 : Number(process.env.D6003_MUT);
const repl = f => (MI >= 0 && MUTS[MI][1] === f) ? MUTS[MI][2].map(x => ({ from: x[0], to: x[1] })) : [];
let bad = 0;
const ok = (c, m) => { if (MI >= 0) { if (!c) { console.log('  ❌ ' + m); bad++; } } else { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; } };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const U = {
  b: { _id: 'b', _openid: 'o-b', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }
};
const EVIL = { cust: '=HYPERLINK("http://x.test","点我")', party: '+SUM(1+1)', truck: '@SUM(1)', sup: '-2+3', ok: '客户甲' };
const SPEC = 'Φ16×9000';

(async () => {
  if (MI < 0) console.log('\n【d6003】问701 导出 xlsx 公式注入防护：= + - @ 开头的文本补前导单引号');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [Object.assign({}, U.b)];
  const T0 = new Date(Date.now() - 3600000);
  S.orders = [
    { _id: 'i1', code: 'RK-X1', mode: 'in', voided: false, date: sh(-3), party: EVIL.sup, truck: EVIL.truck, createTime: T0, totalWeight: 1, totalPieces: 7, settleStatus: 'settled', items: [{ spec: SPEC, weight: 1, pieces: 7, settled: true, costPrice: 3122, costAmount: 3122 }] },
    { _id: 'o1', code: 'TH-X1', mode: 'out', voided: false, date: sh(-1), party: EVIL.party, customerName: EVIL.cust, truck: EVIL.truck, salesOpenid: 'o-b', salesManager: EVIL.ok, orgUnit: '公司领导', createTime: T0, totalWeight: 1, totalPieces: 7,
      exported: true, payStatus: 'paid', items: [{ spec: SPEC, weight: 1, pieces: 7, salePrice: 4321, saleAmount: 4321 }], wenxiBills: [], logs: [] }
  ];
  ['plans', 'requests', 'counters', 'oplogs', 'exports', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'customer_stock_jobs', 'notices', 'uc_week_snap', 'weekly_reports', 'prices'].forEach(k => { S[k] = []; });
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  S.config = [{ _id: 'subscribe' }];
  const exFn = L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF], replace: repl('export') });
  const files = {};
  stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };

  // ① ② export
  for (const [nm, ev] of [['出入库流水表', { type: 'flow', start: sh(-30), end: today }], ['库存台账', { type: 'ledger', start: sh(-30), end: today }]]) {
    as(U.b._openid);
    const r = await exFn.main(ev);
    ok(r && r.ok === true, '① ' + nm + ' 导出成功　' + ((r && r.msg) || ''));
    if (!(r && r.ok)) continue;
    const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' });
    const strs = [], nums = [];
    wb.SheetNames.forEach(n => { const ws = wb.Sheets[n]; Object.keys(ws).forEach(k => { if (k.charAt(0) === '!') return; const c = ws[k]; if (c.t === 's') strs.push(String(c.v)); else if (c.t === 'n') nums.push(c); }); });
    const bad1 = strs.filter(v => /^[=+\-@]/.test(v));
    ok(bad1.length === 0, '① ' + nm + '：没有任何文本格以 = + - @ 开头' + (bad1.length ? '（命中：' + bad1.slice(0, 3).join(' ‖ ') + '）' : '（文本格 ' + strs.length + ' 个）'));
    if (nm === '出入库流水表') {
      ok(strs.indexOf("'" + EVIL.truck) >= 0 && strs.indexOf("'" + EVIL.sup) >= 0 && strs.indexOf("'" + EVIL.party) >= 0, '① 流水表：车号「@SUM(1)」、对方「-2+3」「+SUM(1+1)」原文保留、前面补了单引号');
      ok(strs.indexOf('RK-X1') >= 0 && strs.indexOf('TH-X1') >= 0, '② 正常文本（单号 RK-X1、TH-X1）没被改动');
    }
    ok(nums.length > 0 && nums.every(c => typeof c.v === 'number'), '② ' + nm + '：数字格仍是数字（' + nums.length + ' 个）');
  }

  // ③ iobill
  const IOB = L.load('cloudfunctions/settle/iobill.js', { replace: repl('iobill') });
  const tpl = fs.readFileSync(path.join(L.ROOT, 'cloudfunctions/settle/iobill-tpl.xlsx'));
  const sheetsXml = b => { const z = new AdmZip(b); return z.getEntries().filter(e => /^xl\/worksheets\/sheet\d+\.xml$/.test(e.entryName)).map(e => e.getData().toString('utf8')).join('\n'); };
  const mk = (o, it) => Object.assign({ date: '2026-11-01', party: '建龙', truck: '晋A00001' }, o, { _id: 'X1' });
  const it0 = { spec: 'Φ16×9000', weight: 1, pieces: 7, heat: '+HEAT', truck: '@TRUCK' };
  const inV = { inRows: [{ key: 'X1#0', o: mk({ party: EVIL.cust }), it: it0, idx: 0, date: '2026-11-01', code: 'RK-X1', w: 1000, p: 3000, note: EVIL.sup }] };
  const xi = sheetsXml(IOB.buildBook(tpl, 'in', inV, { owner: '山晋', warehouse: '闻喜', maker: '张', dates: ['2026-11-01'] }).buf);
  const txt = x => (x.match(/<t [^>]*>([^<]*)<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
  const ti = txt(xi);
  ok(ti.length > 0 && !ti.some(v => /^[=+\-@]/.test(v)), '③ 入库单：没有任何文本格以 = + - @ 开头（文本格 ' + ti.length + ' 个）' + (ti.filter(v => /^[=+\-@]/.test(v)).slice(0, 2).join(' ‖ ')));
  ok(ti.indexOf("'" + EVIL.cust) >= 0 && ti.indexOf("'+HEAT") >= 0 && ti.indexOf("'@TRUCK") >= 0 && ti.indexOf("'" + EVIL.sup) >= 0, '③ 入库单：供货方、炉批号、车号、备注原文保留、前面补了单引号');
  ok(ti.some(v => v.indexOf('2026-11-01') >= 0) && ti.some(v => v.indexOf('闻喜') >= 0), '② 入库单：正常文本（日期、仓库名）没被改动');
  const outV = { outs: [{ o: mk({ party: '客户甲' }), it: it0, idx: 0, m: 1000, price: 3000, lot: { it: { heat: '=LOT' }, date: '2026-11-01', code: 'RK-X1' } }] };
  const to = txt(sheetsXml(IOB.buildBook(tpl, 'out', outV, { owner: '山晋', dates: [] }).buf));
  ok(to.length > 0 && !to.some(v => /^[=+\-@]/.test(v)) && to.indexOf("'+HEAT") >= 0 && to.indexOf("'@TRUCK") >= 0, '③ 出库单：炉批号、车号补了单引号，没有任何文本格以 = + - @ 开头（文本格 ' + to.length + ' 个）');
  ok(typeof IOB.safeText === 'function' && IOB.safeText('客户甲') === '客户甲' && IOB.safeText(12.5) === '12.5' && IOB.safeText('=1') === "'=1" && IOB.safeText('@a') === "'@a" && IOB.safeText('+1') === "'+1" && IOB.safeText('-1') === "'-1", '② safeText：普通文本、数字原样，四种开头都补单引号');
  ok(/<f>SUM\(M5:M14\)<\/f>/.test(xi) && /<f>M5\*N5<\/f>/.test(xi), '② 入库单：本来的公式格（=SUM 合计、金额公式）仍是公式，不被当文本加单引号');

  if (MI >= 0 || process.env.D6003_ONLY) { console.log(bad ? '❌ d6003 有 ' + bad + ' 处不对' : '✅ d6003 全部通过'); process.exit(bad ? 1 : 0); }
  for (let i = 0; i < MUTS.length; i++) {
    const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D6003_MUT: String(i) }), encoding: 'utf8', timeout: 120000 });
    const why = String(x.stdout || '').split('\n').filter(s => /❌/.test(s))[0] || String(x.stderr || '').split('\n').filter(Boolean)[0] || '';
    ok(x.status !== 0 && /❌/.test(String(x.stdout || '')), '反证 ' + MUTS[i][0] + '：变红（退出码 ' + x.status + '）' + (why ? '　' + why.trim().slice(0, 80) : ''));
  }
  console.log(bad ? '❌ d6003 有 ' + bad + ' 处不对' : '✅ d6003 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
