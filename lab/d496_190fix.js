// d496 · 2026-10-03 190补（审核「8e87bc6 核后意见」必改 1～5）
// 1 计划闸结存读失败（原串超 1000 组）回「暂时办不了」，不裸抛
// 2 闻喜库看库存显示串固定取同键最早入库的原串；行序同 bbfdfa3（按显示串字典序）
// 3 规格键为空的行不丢：按原串单列；看板「已锁」rawShape 与 bbfdfa3 同种子逐字相同
// 4 库管确认实发：同键多行先合计再比原单（只记不拦）
// 5 tools/spec_variant_scan.js：= + - @ 开头的格加 '；--out 等于输入文件拒
// 对照：bbfdfa3 快照（lab/_tmp/d496_bbfdfa3，git archive）同种子跑闻喜库看库存、看板已锁，逐字比。
// 6 193 尾巴（2）规格键去 \u0000、（3）闻喜库看库存 tooMany 回暂时办不了
// 反证（子进程，内存里改源码）：M1～M11 各红对应条。
// 用法：node lab/d496_190fix.js        （D496_CHILD=1 不跑反证和快照）
const path = require('path'), fs = require('fs'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
if (process.env.D496_PATCH) {   // 反证：只在内存里改源码；[文件名正则, 原文, 改成]，可多组
  const PS = JSON.parse(process.env.D496_PATCH), rd = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = rd.apply(fs, arguments);
    let t = null;
    PS.forEach(function (P) {
      if (new RegExp(P[0]).test(String(f))) { t = t === null ? String(s) : t; if (t.indexOf(P[1]) < 0) throw new Error('反证找不到原文：' + P[1]); t = t.split(P[1]).join(P[2]); }
    });
    return t === null ? s : t;
  };
}
const OLD = !!process.env.D496_OLD, CHILD = !!process.env.D496_CHILD || OLD;
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, skip = 0;
const fails = [];
const ok = (id, c, m) => { if (OLD) return; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) { bad++; fails.push(id); } };
const call = async (who, ev) => { as(who); return api.main(ev); };

function base() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'w', _openid: 'o-w', name: '闻喜', role: 'wenxi', status: 'active', phoneVerified: true },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
  S.orders = []; S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = [];
}
// 对照种子：无异写，含键为空的脏串（空串、空白、mm）与正常规格；锁货计划也带空串、空白、mm
function seedCmp() {
  base();
  S.orders = [
    { _id: 'c1', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ16×12000', weight: 30, pieces: 12 }] },
    { _id: 'c2', mode: 'in', date: '2026-09-02', items: [{ spec: '', weight: 4, pieces: 2 }] },
    { _id: 'c3', mode: 'in', date: '2026-09-03', items: [{ spec: '  ', weight: 3, pieces: 1 }] },
    { _id: 'c4', mode: 'in', date: '2026-09-04', items: [{ spec: 'mm', weight: 2, pieces: 1 }] },
    { _id: 'c5', mode: 'in', date: '2026-09-05', items: [{ spec: 'Φ12×9000', weight: 8, pieces: 5 }] },
    { _id: 'c6', mode: 'out', date: '2026-09-06', items: [{ spec: 'Φ16×12000', weight: 5, pieces: 2 }] }];
  S.plans = [
    { _id: 'p1', schemeCode: 'JH1', mode: 'lock', status: 'locked', customerName: '演练客户', companyKey: '演练客户', rows: [{ spec: 'Φ16×12000', weight: 6, pieces: 2 }], createTime: new Date() },
    { _id: 'p2', schemeCode: 'JH2', mode: 'lock', status: 'locked', customerName: '演练客户', companyKey: '演练客户', rows: [{ spec: '', weight: 1, pieces: 1 }, { spec: '  ', weight: 1, pieces: 1 }, { spec: 'mm', weight: 0.5, pieces: 0 }], createTime: new Date() }];
}
async function dumpCmp() {
  seedCmp();
  const w = await call('o-w', { action: 'qWenxiStock' });
  const bt = await call('o-b', { action: 'qBoot', start: '2026-09-01', end: '2026-10-03' });
  return { wenxi: w.ok ? w.data : ('FAIL ' + w.msg), locked: bt.ok ? (bt.data.locked || null) : ('FAIL ' + bt.msg) };
}

(async () => {
  if (OLD) { console.log('OLD ' + JSON.stringify(await dumpCmp())); process.exit(0); }
  console.log('\n【d496】190补');

  // ── 1 计划闸：原串超 1000 组 ──
  base();
  for (let i = 0; i < 1001; i++) S.orders.push({ _id: 'm' + i, mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ' + (100 + i) + '×12000', weight: 1 }] });
  S.orders.push({ _id: 'm20', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ20×12000', weight: 100 }] });
  const n0 = S.plans.length;
  let r1, thrown = '';
  try {
    r1 = await call('o-s', { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-10-03',
      trucks: [{ truckNo: '晋A00001', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: [{ cat: '螺纹钢', spec: 'Φ20×12000', weight: 10, quotePrice: 3300 }] }] });
  } catch (e) { thrown = String(e && e.message); }
  ok('A1', !thrown && r1 && r1.ok === false && r1.msg === '暂时办不了，请稍后再试' && S.plans.length === n0,
    '原串 1002 组提计划：回「暂时办不了」、不建计划（' + (thrown || JSON.stringify(r1 && r1.msg)) + '）');
  // 同一份样本 999 组以内照常放行（闸本身没坏）
  S.orders = S.orders.filter(o => !/^m(\d+)$/.test(o._id) || Number(o._id.slice(1)) < 990);
  const r1b = await call('o-s', { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-10-03',
    trucks: [{ truckNo: '晋A00002', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: [{ cat: '螺纹钢', spec: 'Φ20×12000', weight: 10, quotePrice: 3300 }] }] });
  ok('A2', r1b.ok, '991 组照常提交（' + (r1b.msg || 'ok') + '）');
  const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  const body = src.slice(src.indexOf('async function planStockBlockMsg('), src.indexOf('async function planStockBlockMsg(') + 900);
  ok('A3', /try \{ left = await stockLeftBySpec\(owner\); \} catch \(err\) \{[^}]*return CS_DOWN_MSG; \}/.test(body), 'planStockBlockMsg 里结存读包在 try 里、失败回 CS_DOWN_MSG（8 个调用处都拿字符串当拦截话）');

  // ── 2 闻喜库显示串：最早入库的原串 ──
  base();
  S.orders = [
    { _id: 'e1', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ22×9000', weight: 5, pieces: 2 }] },
    { _id: 'e2', mode: 'in', date: '2026-09-02', items: [{ spec: 'Ф22х9000', weight: 50, pieces: 20 }] },
    { _id: 'e3', mode: 'out', date: '2026-08-20', items: [{ spec: 'Φ22x9000', weight: 1, pieces: 0 }] },   // 只出不入、日期更早：不当显示串
    { _id: 'e4', mode: 'in', date: '2026-09-03', items: [{ spec: 'Φ14×9000', weight: 7, pieces: 3 }] },
    { _id: 'e5', mode: 'in', date: '2026-09-03', items: [{ spec: 'Φ28×12000', weight: 9, pieces: 2 }] }];
  const w1 = await call('o-w', { action: 'qWenxiStock' });
  const r22 = (w1.data || []).filter(x => /22/.test(x.spec));
  ok('B1', w1.ok && r22.length === 1 && r22[0].spec === 'Φ22×9000' && r22[0].weight === 54, '同键三种写法合一行 54 吨，显示最早入库的 Φ22×9000（不是吨数最大的 Ф22х9000，也不是只出库的写法）（' + JSON.stringify(r22) + '）');
  S.orders.push({ _id: 'e6', mode: 'in', date: '2026-09-10', items: [{ spec: 'Ф22х9000', weight: 100, pieces: 40 }] });
  const w2 = await call('o-w', { action: 'qWenxiStock' });
  const r22b = (w2.data || []).filter(x => /22/.test(x.spec));
  ok('B2', r22b.length === 1 && r22b[0].spec === 'Φ22×9000' && r22b[0].weight === 154, '后写法再入 100 吨：显示串不换（' + JSON.stringify(r22b) + '）');
  const sp = (w2.data || []).map(x => x.spec), sorted = sp.slice().sort((a, b) => a < b ? -1 : 1);
  ok('B3', JSON.stringify(sp) === JSON.stringify(sorted), '行序按显示串字典序（同 bbfdfa3 的 sort）：' + sp.join(' / '));
  const g1 = await call('o-g', { action: 'qGuestStock' });
  const gg = ((g1.data && g1.data.specs) || []).filter(x => /22/.test(x.spec));
  ok('B4', g1.ok && gg.length === 1 && gg[0].spec === 'Ф22х9000', '客户现货不在本件范围：仍显示吨数最大的写法（' + JSON.stringify(gg) + '）');

  // ── 3 键为空的行 ──
  seedCmp();
  const w3 = await call('o-w', { action: 'qWenxiStock' });
  const s3 = (w3.data || []).map(x => JSON.stringify(x.spec) + ':' + x.weight);
  ok('C1', w3.ok && s3.indexOf('"":4') >= 0 && s3.indexOf('"  ":3') >= 0 && s3.indexOf('"mm":2') >= 0, '闻喜库看库存：空串、空白、mm 各自一行按原串列出，不丢（' + s3.join(' ') + '）');
  const g3 = await call('o-g', { action: 'qGuestStock' });
  const gs3 = ((g3.data && g3.data.specs) || []).map(x => JSON.stringify(x.spec) + ':' + x.left);
  ok('C2', g3.ok && gs3.indexOf('"  ":2') >= 0 && gs3.indexOf('"mm":1.5') >= 0 && gs3.indexOf('"":4') >= 0, '客户现货：脏串各一行、占用按原串扣上（空白 3−1、mm 2−0.5；空串占用照旧版不计）（' + gs3.join(' ') + '）');
  const SA = require('../cloudfunctions/api/stockagg.js');
  ok('C3', SA.key('') !== SA.key('  ') && SA.key('  ') !== SA.key('mm') && SA.key('Φ20×12000') === SA.key('Ф20х12000'), '空键按原串各成一键，正常规格仍合并');
  // 不是 git 仓库（或没有 bbfdfa3）时 C4、C5 明确跳过，单独计（同 d490，审核 674bcad 核后意见 3）
  const GIT = (() => { try { cp.execSync('git rev-parse --verify -q bbfdfa3^{commit}', { cwd: path.join(__dirname, '..'), stdio: 'ignore' }); return true; } catch (e) { return false; } })();
  if (!CHILD && !GIT) { skip += 2; console.log('  ⏭  C4、C5 需 git（本目录不是仓库或没有 bbfdfa3），跳过'); }
  if (!CHILD && GIT) {
    const snap = path.join(__dirname, '_tmp', 'd496_bbfdfa3');
    let oldD = null, why = '';
    try {
      if (!fs.existsSync(path.join(snap, 'lab', 'load.js'))) {
        fs.mkdirSync(snap, { recursive: true });
        cp.execSync('git archive bbfdfa3 cloudfunctions shared lab/load.js | tar -x -C ' + JSON.stringify(snap), { cwd: path.join(__dirname, '..'), maxBuffer: 256 << 20 });
        fs.symlinkSync(path.join(__dirname, 'node_modules'), path.join(snap, 'lab', 'node_modules'));
      }
      fs.copyFileSync(__filename, path.join(snap, 'lab', 'd496_olddump.js'));
      const o = cp.spawnSync(process.execPath, [path.join(snap, 'lab', 'd496_olddump.js')], { env: Object.assign({}, process.env, { D496_OLD: '1', D496_PATCH: '' }), encoding: 'utf8', maxBuffer: 64 << 20 });
      const m = /OLD (.*)/.exec(o.stdout || ''); oldD = m ? m[1] : null; if (!m) why = (o.stderr || '').slice(-300);
    } catch (e) { why = e.message; }
    const nowD = JSON.stringify(await dumpCmp());
    const o1 = oldD && JSON.parse(oldD), n1 = JSON.parse(nowD);
    ok('C4', !!o1 && JSON.stringify(o1.locked) === JSON.stringify(n1.locked) && n1.locked && Object.keys(n1.locked).length === 3,
      '看板已锁（rawShape）与 bbfdfa3 同种子逐字相同（空串丢、空白和 mm 按原串留）' + (o1 && JSON.stringify(o1.locked) === JSON.stringify(n1.locked) ? '：' + JSON.stringify(n1.locked) : '（bbfdfa3：' + (o1 ? JSON.stringify(o1.locked) : why) + '；现在：' + JSON.stringify(n1.locked) + '）'));
    ok('C5', !!o1 && JSON.stringify(o1.wenxi) === JSON.stringify(n1.wenxi), '闻喜库看库存（无异写样本，含脏串）与 bbfdfa3 逐字相同（行、显示串、行序、件数）' + (o1 && JSON.stringify(o1.wenxi) === JSON.stringify(n1.wenxi) ? '' : '（bbfdfa3：' + (o1 ? JSON.stringify(o1.wenxi) : why) + '；现在：' + JSON.stringify(n1.wenxi) + '）'));
  }

  // ── 4 库管确认：同键两行 ──
  base();
  S.orders = [
    { _id: 'k0', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ20×12000', weight: 16, pieces: 6 }] },
    { _id: 'k1', mode: 'out', date: '2026-09-05', code: 'SJCK-1', truck: '晋A12345', party: '演练客户', wxStatus: 'uploaded',
      items: [{ cat: '螺纹钢', spec: 'Φ20×12000', weight: 10, pieces: 4 }, { cat: '螺纹钢', spec: 'Ф20х12000', weight: 5, pieces: 2 }], totalWeight: 15,
      warehouseBills: [{ at: new Date(), truck: '晋A12345', rows: [{ spec: 'Φ20×12000', weight: 10, pieces: 4 }, { spec: 'Ф20х12000', weight: 5, pieces: 2 }] }] }];
  // 结存 16 − 15 = 1；实发 12 + 7 = 19，按键多 4 吨 > 1 → 要记「库存对不上」；逐行比（12−15、7−15）都不多，旧写法会漏
  const rk = await call('o-k', { action: 'keeperConfirmBill', id: 'k1', rows: [{ spec: 'Φ20×12000', weight: 12, pieces: 5 }, { spec: 'Ф20х12000', weight: 7, pieces: 3 }] });
  const ko = S.orders.find(o => o._id === 'k1') || {};
  const al = (ko.actualAlerts || []).join('；');
  ok('D1', rk.ok && ko.wbConfirmed === true && /库存对不上：Φ20×12000 多发 4\.000 吨，现货只剩 1\.000 吨/.test(al), '同键两行合计多发 4 吨：照实确认、记「库存对不上」（' + (rk.msg || al) + '）');
  // 合计不多：不记
  base();
  S.orders = [
    { _id: 'k0', mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ20×12000', weight: 16, pieces: 6 }] },
    { _id: 'k2', mode: 'out', date: '2026-09-05', code: 'SJCK-2', truck: '晋A12345', party: '演练客户', wxStatus: 'uploaded',
      items: [{ cat: '螺纹钢', spec: 'Φ20×12000', weight: 10, pieces: 4 }, { cat: '螺纹钢', spec: 'Ф20х12000', weight: 5, pieces: 2 }], totalWeight: 15,
      warehouseBills: [{ at: new Date(), truck: '晋A12345', rows: [{ spec: 'Φ20×12000', weight: 10, pieces: 4 }, { spec: 'Ф20х12000', weight: 5, pieces: 2 }] }] }];
  const rk2 = await call('o-k', { action: 'keeperConfirmBill', id: 'k2', rows: [{ spec: 'Φ20×12000', weight: 9, pieces: 4 }, { spec: 'Ф20х12000', weight: 6.5, pieces: 3 }] });
  const ko2 = S.orders.find(o => o._id === 'k2') || {};
  ok('D2', rk2.ok && ko2.wbConfirmed === true && !/库存对不上/.test((ko2.actualAlerts || []).join('')), '同键合计 15.5、只多 0.5 ≤ 结存 1：不记库存对不上（' + JSON.stringify(ko2.actualAlerts || []) + '）');

  // ── 5 spec_variant_scan ──
  const SV = require('../tools/spec_variant_scan.js');
  const cc = SV.csvCell;
  ok('E1', cc('=1+1') === "'=1+1" && cc('+A') === "'+A" && cc('-x') === "'-x" && cc('@SUM(A1)') === "'@SUM(A1)" && cc('Φ20') === 'Φ20' && cc(-5) === '-5' && cc('=a,b') === '"\'=a,b"',
    '= + - @ 开头的串前加 \'，数字原样，带逗号的照旧加引号');
  const tdir = path.join(__dirname, '_tmp', 'd496_scan'); fs.mkdirSync(tdir, { recursive: true });
  const fo = path.join(tdir, 'orders.json'), fp = path.join(tdir, 'plans.json');
  fs.writeFileSync(fo, JSON.stringify([{ mode: 'in', items: [{ spec: '=HYPERLINK("x")', weight: 1 }, { spec: '=HYPERLINK("x") ', weight: 1 }] }]));
  fs.writeFileSync(fp, '[]');
  const before = fs.readFileSync(fo, 'utf8');
  // 反证时子进程里同样挂改源码的钩子（工具是独立进程跑的）
  const SVF = path.join(__dirname, '..', 'tools', 'spec_variant_scan.js');
  const HOOK = "const fs=require('fs'),M=require('module'),PS=JSON.parse(process.env.D496_PATCH||'[]');" +
    "const L=M._extensions['.js'];M._extensions['.js']=function(m,f){let t=fs.readFileSync(f,'utf8');PS.forEach(P=>{if(new RegExp(P[0]).test(f)){if(t.indexOf(P[1])<0)throw new Error('反证找不到原文：'+P[1]);t=t.split(P[1]).join(P[2]);}});if(PS.some(P=>new RegExp(P[0]).test(f))){m._compile(t,f);return;}return L(m,f);};" +
    "process.argv.splice(1,0," + JSON.stringify(SVF) + ");M.runMain();";
  const run = (out, extra) => cp.spawnSync(process.execPath, ['-e', HOOK, '--', '--orders', fo, '--plans', fp, '--out', out].concat(extra || []), { encoding: 'utf8' });
  const x1 = run(fo), x2 = run(path.join(tdir, '.', '..', 'd496_scan', 'plans.json'));
  try { fs.unlinkSync(path.join(tdir, 'ln.json')); } catch (e) { /* 没有 */ }
  fs.symlinkSync(fo, path.join(tdir, 'ln.json'));
  const x3 = run(path.join(tdir, 'ln.json'));
  ok('E2', x1.status === 1 && x2.status === 1 && x3.status === 1 && fs.readFileSync(fo, 'utf8') === before && fs.readFileSync(fp, 'utf8') === '[]',
    '--out 等于输入（原路径、绕路写法、符号链接）都拒、输入没被覆盖（rc ' + [x1.status, x2.status, x3.status] + '）');
  const outCsv = path.join(tdir, 'out.csv');
  const reset = () => { fs.writeFileSync(fo, before); fs.writeFileSync(fp, '[]'); };   // 各段先恢复输入，反证里前一段冲坏输入也不连带后段
  const rd = f => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return null; } };
  reset();
  try { fs.unlinkSync(outCsv); } catch (e) { /* 没有 */ }   // 193 尾巴（1）起目标已存在要 --force，先清掉上一轮的
  const x4 = run(outCsv);
  const csv = fs.existsSync(outCsv) ? fs.readFileSync(outCsv, 'utf8') : '';
  ok('E3', x4.status === 3 && /\n[^\n]*,"'=HYPERLINK\(""x""\)"/.test(csv) && !/\n=|,=/.test(csv), '正常输出：公式样原串前加 \' 再写（rc ' + x4.status + '）');
  // 2026-10-03 193 尾巴（1）（审核 86ee033 核后意见）：硬链接、大小写异写 realpath 认不出——目标已存在不带 --force 拒；带 --force 按 dev＋ino 比，同一个文件照拒；写用 wx
  reset();
  const hl = path.join(tdir, 'hl.json');
  try { fs.unlinkSync(hl); } catch (e) { /* 没有 */ }
  fs.linkSync(fo, hl);
  const x5 = run(hl), x6 = run(hl, ['--force']);
  ok('E4', x5.status === 1 && x6.status === 1 && /同一个/.test(x6.stdout) && fs.readFileSync(fo, 'utf8') === before,
    '--out 是输入的硬链接：不带 --force 拒（已存在）、带 --force 也拒（同 dev＋ino），输入没被覆盖（rc ' + [x5.status, x6.status] + '）');
  const up = path.join(tdir, 'ORDERS.JSON');
  if (fs.existsSync(up)) {
    const x7 = run(up), x8 = run(up, ['--force']);
    ok('E5', x7.status === 1 && x8.status === 1 && /同一个/.test(x8.stdout) && fs.readFileSync(fo, 'utf8') === before,
      '--out 大小写异写（本盘不分大小写）：两种都拒、输入没被覆盖（rc ' + [x7.status, x8.status] + '）');
  } else { console.log('  ⏭  E5 本盘分大小写，大小写异写不是同一个文件，跳过'); skip++; }
  reset();
  try { fs.unlinkSync(outCsv); } catch (e) { /* 没有 */ }
  const x0 = run(outCsv), keep = rd(outCsv);
  const x9 = run(outCsv);
  fs.writeFileSync(outCsv, 'old');
  const x10 = run(outCsv), still = rd(outCsv);
  const x11 = run(outCsv, ['--force']), now = rd(outCsv);
  ok('E6', x0.status === 3 && keep !== null && x9.status === 1 && /已存在/.test(x9.stdout) && x10.status === 1 && still === 'old' && x11.status === 3 && now === keep,
    '目标已存在（不是输入）：不带 --force 拒、原内容不动；带 --force 才重写（rc ' + [x9.status, x10.status, x11.status] + '）');

  // ── 6 193 尾巴（2）（3）（审核 86ee033 核后意见）──
  // （2）规格键先去掉 \u0000：带 NUL 的脏串和去掉后的串同一键；两份 stockagg 逐字同
  const SAI = require('../cloudfunctions/ai/stockagg.js');
  ok('F1', SA.key('\u0000Φ20×12000') === SA.key('Φ20×12000') && SA.key('\u0000ab') === SA.key('ab') && SA.key('\u0000') === SA.key('') && SA.key('a\u0000b') === SA.key('ab') && SAI.key('\u0000ab') === SAI.key('ab') &&
    fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/stockagg.js'), 'utf8') === fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/stockagg.js'), 'utf8'),
    '带 \\u0000 的串与去掉后的串同一键（正常规格、空键都一样），api/ai 两份 stockagg 逐字同');
  base();
  S.orders = [{ _id: 'n1', mode: 'in', date: '2026-09-01', items: [{ spec: 'ab', weight: 3, pieces: 1 }] }, { _id: 'n2', mode: 'in', date: '2026-09-02', items: [{ spec: '\u0000ab', weight: 2, pieces: 1 }] }];
  const wn = await call('o-w', { action: 'qWenxiStock' });
  ok('F2', wn.ok && wn.data.length === 1 && wn.data[0].weight === 5 && wn.data[0].spec === 'ab', '闻喜库看库存：ab 与 \\u0000ab 合一行 5 吨，显示最早入库的 ab（' + JSON.stringify(wn.data || wn.msg) + '）');
  // （3）闻喜库看库存：原串超 1000 组（tooMany）回「暂时办不了」，不抛系统原话
  base();
  for (let i = 0; i < 1001; i++) S.orders.push({ _id: 'q' + i, mode: 'in', date: '2026-09-01', items: [{ spec: 'Φ' + (100 + i) + '×12000', weight: 1 }] });
  let wt, wthrown = '';
  try { wt = await call('o-w', { action: 'qWenxiStock' }); } catch (e) { wthrown = String(e && e.message); }
  ok('F3', !wthrown && wt && wt.ok === false && wt.msg === '暂时办不了，请稍后再试' && !('data' in wt), '原串 1001 组：闻喜库看库存回「暂时办不了」、不带数据（' + (wthrown || JSON.stringify(wt)) + '）');
  S.orders = S.orders.filter(o => Number(o._id.slice(1)) < 999);
  const wt2 = await call('o-w', { action: 'qWenxiStock' });
  ok('F4', wt2.ok && wt2.data.length === 999, '999 组照常回（' + (wt2.ok ? wt2.data.length + ' 行' : wt2.msg) + '）');

  if (!process.env.D496_CHILD) {
    console.log('\n反证（内存里改源码，必须红）');
    const API = '[\\\\/]cloudfunctions[\\\\/]api[\\\\/]index\\.js$', SAG = '[\\\\/]stockagg\\.js$', SV2 = '[\\\\/]spec_variant_scan\\.js$';
    const CASES = [
      ['M1 计划闸结存读不接', ['A1', 'A3'], [[API, "try { left = await stockLeftBySpec(owner); } catch (err) { console.error('[190补] 结存没读全', err && err.message); return CS_DOWN_MSG; }", 'left = await stockLeftBySpec(owner);']]],
      ['M2 闻喜库显示串回到吨数最大', ['B1', 'B2'], [[API, "String(r.first !== undefined ? r.first : (r._id || ''))", "String(r._id || '')"]]],
      ['M3 空键又丢', ['C1', 'C3'], [[SAG, 'return specKey(raw) || (RAW + raw); }', 'return specKey(raw); }'], [SAG, "    const raw = String(x._id || ''), k = key(raw);   // 190补 3", "    const raw = String(x._id || ''), k = key(raw); if (!k) return;   // 190补 3"]]],
      ['M4 占用空串不丢（与旧版不一致）', ['C2'], [[SAG, '    if (!raw) return;   // 190补 3', '    if (false) return;   // 190补 3']]],
      ['M5 实发逐行比', ['D1'], [[API, 'newBy[K] += Number(it.weight || 0);', 'newBy[K] = Math.max(newBy[K], Number(it.weight || 0));']]],
      ['M6 csv 不防公式', ['E1', 'E3'], [[SV2, `if (/^[=+\\-@]/.test(s)) s = "'" + s; `, '']]],
      ['M7 --out 不查', ['E2', 'E4', 'E6'], [[SV2, 'if (same(fout, fo) || same(fout, fp) || sameIno(so, stat(fo)) || sameIno(so, stat(fp))) {', 'if (false) {'], [SV2, 'if (so && !force) {', 'if (false) {']]],
      ['M8 --force 不比 dev＋ino', ['E4'], [[SV2, ' || sameIno(so, stat(fo)) || sameIno(so, stat(fp))', '']]],
      ['M9 已存在不拦', ['E6'], [[SV2, 'if (so && !force) {', 'if (false) {']]],
      ['M10 键不去 NUL', ['F1', 'F2'], [[SAG, ".replace(/\\u0000/g, '')", '']]],
      ['M11 闻喜库看库存结存读不接', ['F3'], [[API, "try { list = await SA.stockBySpec(db); } catch (err) { console.error('[193尾巴] 闻喜库结存没读全', err && err.message); return fail(CS_DOWN_MSG); }", 'list = await SA.stockBySpec(db);']]]
    ];
    CASES.forEach(([name, want, p]) => {
      const o = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D496_CHILD: '1', D496_PATCH: JSON.stringify(p) }), encoding: 'utf8', maxBuffer: 64 << 20 });
      const red = ((o.stdout || '').match(/❌ (\S+)/g) || []).map(s => s.slice(2));
      const hit = want.every(id => red.indexOf(id) >= 0);
      ok(name.split(' ')[0], o.status !== 0 && hit, name + ' → 红 ' + (red.join(',') || ('rc=' + o.status + ' ' + (o.stderr || '').slice(-200))) + (hit ? '' : '（应红 ' + want.join(',') + '）'));
    });
  }
  console.log((bad ? '\n❌ d496 有 ' + bad + ' 条没过：' + fails.join(',') : '\n✅ d496 全部通过') + (skip ? '（跳过 ' + skip + ' 项，见上 ⏭）' : ''));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
