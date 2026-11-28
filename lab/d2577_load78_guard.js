// 问499 用户令改看板，审核 11-03 准重钉：pages/stock 钉点 82fe878a → b8412abe3（看板丙甲），只换基线，判据不变
// 2026-10-29 问108-P4 补齐（问155-02）：pages/stock 基线 eec91ba4 → b62b05dd（本月利润半屏 kx* 样式／wxml 半屏块／js 数格，看板首屏 wxml 与 a051a14e 零差异、wxtask／role.js 零差异，见 d3842／d3855），只换基线，判定条件不变。
// 2026-10-28 问108-P 重放到 a051a14e 之上：pages/stock 基线换成 b62b05dd（stock/index.js 仅 openKpi 本月利润段接 qMoneyHint 并行等齐，wxml／wxss／json 零差异，依据审核裁定），只换基线，判定条件不变。
// 10-26 审核：问146 授权改 pages/stock 三文件（8ce6d5f4），只把这三文件基线改钉到 8ce6d5f4，其余冻结文件基线不变。  问108-P 第二轮（10-27）：看板资金卡六格入口＋本月利润半屏新增，pages/stock 基线再钉到 f73ae50d（判据不变）。
// d2577 · 2026-10-18 问084-A 守卫：本件只改云函数，冻结区零差异；在库口径没被读法改动带偏
//   钉：①对起点 b72719c7，pages/wxtask、pages/stock、pages/millstock、utils/role.js 的文件内容逐个相同（含闻喜库、看板首屏、ROLE_TABS）；
//       ②本件改动的文件只有 cloudfunctions/api/index.js 和 lab 下新增演练（改动清单里不许出现 miniprogram 下任何文件）；
//       ③未来单不算在库：把 FUT1（九月三十日入库 77 吨）改到今天以前，在库入库吨数恰好多 77；改成更远的未来，在库不变；作废单改动对在库无影响；
//       ④闻喜库守卫 d869 另跑（本演练不替代）。
//   反证：把 pages/stock 某文件加一个空格的副本（临时目录）①必须红；把 miniprogram 下一个文件塞进改动清单，②必须红；把九月三十日改成今天以前的守卫写反（期望不变），③必须红。
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d2577_load78_guard.js
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.join(__dirname, '..');
const BASE = 'b72719c7';
const MUT = process.env.D2577_MUT || '';
let bad = 0, n = 0;
const ok = (id, c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const git = a => cp.execFileSync('git', ['-c', 'core.quotepath=false'].concat(a), { cwd: ROOT, maxBuffer: 1 << 28 }).toString();
const FROZEN = ['miniprogram/pages/wxtask', 'miniprogram/pages/stock', 'miniprogram/pages/millstock', 'miniprogram/utils/role.js'];
const files = git(['ls-tree', '-r', '--name-only', BASE].concat(FROZEN)).split('\n').filter(Boolean);
let tmpRoot = null;
if (MUT === 'space') {   // 反证：临时副本里给 pages/stock 一个文件加一个空格
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'd2577-'));
  files.forEach(f => { const t = path.join(tmpRoot, f); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.writeFileSync(t, fs.readFileSync(path.join(ROOT, f))); });
  const hit = files.find(f => /pages\/stock\/index\.wxml$/.test(f)); fs.appendFileSync(path.join(tmpRoot, hit), ' ');
}
const rootOf = tmpRoot || ROOT;
// 2026-10-25 问107-06 只换基线（判定条件不变）：pages/stock 的文件起点 b72719c7 → 4b12ea39（问099 d792d88d 规格结存零库存不显示＋问093-6 6db513b0 用价对账展开区，均为用户令，台账有号；b72719c7 与 e1f22abc 在 pages/stock 零差异）；闻喜库、millstock、role.js 仍对 b72719c7 逐字相同。
// 2026-10-25 审核裁定，只换基线（判定条件不变）：pages/stock 的文件起点 4b12ea39 → ba324e88（问093-6-02 efe113a1 用价对账间距与库龄、问108-41 983ee781 fundSee、问108-13/14/15 8651d34b Fable 按用户 10-24 令裁 C、问108-16/18 ba324e88 用户「通过，按编号开工」，均台账有号）；闻喜库、millstock、role.js 仍对 b72719c7 逐字相同（换基线前已证 4b12ea39 到 HEAD 零差异）。
// 2026-10-26 问123／问125／问135／问139／问142 合批（511f9ef9、937319ef、dcc34c0a）：pages/stock、customer、aiask、unitstock 只换基线到 dcc34c0a（盘螺件数记 0、单位进标签、快捷胶囊统一、遮罩透明），判定不变
// 2026-10-31 问329（用户通过）：看板 stock 钉点 f5576201 → 15562093，差异只有三本账筛选条 .bookbar／.bkpill 改灰轨道分段；首屏结构、闻喜库、ROLE_TABS 零差异，只换基线，判据不变
// 2026-10-31 补7（集采胶囊并入 noMoney）：钉点 ea4a5693 → 82fe878a；只换基线，判据不变
// 问583：重钉，pages/stock 钉点 b8412abe3 → 694f45689，因问548/549/550/564 用户点名改看板 stock 页（提交 0a989821d adaeb4d29 56035a3ff 694f45689），判据不变（逐字相同）；闻喜库、millstock、role.js 仍对 b72719c7
const baseOf = f => /^miniprogram\/pages\/stock\//.test(f) ? require('./_stock_pin.js').BASE : BASE;
// 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；其余照旧零差异
const wx1017 = require('./_wx1017.js').only1017(BASE);
const same = files.filter(f => { if (wx1017 && /^miniprogram\/pages\/wxtask\//.test(f)) return true; try { return fs.readFileSync(path.join(rootOf, f)).equals(cp.execFileSync('git', ['show', baseOf(f) + ':' + f], { cwd: ROOT, maxBuffer: 1 << 28 })); } catch (e) { return false; } });
const diffs = files.filter(f => same.indexOf(f) < 0);
ok('G1', files.length > 5 && diffs.length === 0, '冻结区 ' + files.length + ' 个文件对 ' + BASE + ' 逐字相同' + (diffs.length ? '，不同：' + diffs.slice(0, 3).join(' ') : ''));
let changed = git(['diff', '--name-only', BASE, '864456ec']).split('\n').filter(Boolean);
if (MUT === 'mp') changed = changed.concat(['miniprogram/pages/index/index.js']);
const bnd = changed.filter(f => f !== 'cloudfunctions/api/index.js' && !/^lab\/d25(7[3-7])_/.test(f));
ok('G2', changed.indexOf('cloudfunctions/api/index.js') >= 0 && bnd.length === 0, '本件改动清单 ' + changed.length + ' 个文件，只有云函数 api 和 d2573～d2577 演练' + (bnd.length ? '；越界：' + bnd.slice(0, 3).join(' ') : ''));
require('./clock_fixed');
const { load, S, as } = require('./load');
const { seedAll } = require('./d2575_boot_seed');
const api = load('cloudfunctions/api/index.js');
const EV = { action: 'qBoot', start: '2026-09-01', end: '2026-09-30', today: '2026-09-23' };
const inW = r => { const o = {}; r.data.stock.specAgg.forEach(x => { o[x._id] = x.inW; }); return JSON.stringify(o); };
async function stockWith(fn) { seedAll(40); if (fn) fn(); as('o-boss'); return inW(await api.main(EV)); }
(async function () {
  const base = await stockWith();
  const far = await stockWith(() => { S.orders.find(o => o._id === 'FUT1').date = '2026-12-31'; });
  const void1 = await stockWith(() => { S.orders.find(o => o._id === 'VOID1').items[0].weight = 5; });
  const past = await stockWith(() => { S.orders.find(o => o._id === 'FUT1').date = '2026-09-20'; });
  const pb = JSON.parse(base), pp = JSON.parse(past), pf = JSON.parse(far);
  const k = 'Φ16×9000';
  ok('G3', base === far && base === void1, '未来单（九月三十日、十二月三十一日）不进在库入库吨数；作废单改动无影响（' + k + ' 入库 ' + pb[k].toFixed(3) + ' 吨）');
  const want = MUT === 'flip' ? 0 : 77;
  ok('G4', Math.abs((pp[k] - pb[k]) - want) < 1e-9, '同一张单日期改到今天以前后，在库入库吨数多 ' + (pp[k] - pb[k]).toFixed(3) + ' 吨（期望 ' + want.toFixed(3) + '）');
  console.log('\n' + (bad ? '❌ d2577 有 ' + bad + ' 条红（共 ' + n + ' 条）' : '✅ d2577 全部通过（' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常 ' + (e && e.stack || e)); process.exit(1); });
