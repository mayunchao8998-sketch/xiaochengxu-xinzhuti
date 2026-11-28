// 2026-10-29 问108-P4 补齐（问155-02）：pages/stock 基线 eec91ba4 → a8e71caf（本月利润半屏 kx* 样式／wxml 半屏块／js 数格，看板首屏 wxml 与 a051a14e 零差异、wxtask／role.js 零差异，见 d3842／d3855），只换基线，判定条件不变。
// 2026-10-04 待办 T10（返修八）
// AI 贸易 T10 · F01 冻结比对（手册 04 §3 F01）：看板 stock/**、闻喜库 wxtask/**、role.js（ROLE_TABS）、app.json tabBar 不得变。
// 新机制：F01c 相对 bbfdfa3 的净差必须为零、基线 json 与冻结区不得同提交改；F01d 对独立基线 freeze-list-baseline.json 比对；F01e 用 bbfdfa3 旧 utils 与现 price/kpi/fundbatch 跑同一固定样本逐项比对。
// 确需重录基线：审核点头后 `FREEZE_REWRITE=<提交号> node lab/aitrade/freeze.test.js --write`，并在改动清单写明；runall 不可达，不能为变绿悄悄重录。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cp = require('child_process');
require('../_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const os = require('os');
const FL = require('./freeze_list');
const REPO = path.join(__dirname, '..', '..');
const BASE_SHA = 'bbfdfa3';   // 冻结起点：AI 贸易实施前的最后一个审核放行提交
const ROOT = path.join(__dirname, '..', '..', 'miniprogram');
const BASE = path.join(__dirname, 'freeze-baseline.json');
const cases = [];
const T = (id, name, fn) => cases.push({ id: id, name: name, fn: fn });
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
function walk(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); }
function snapshot(read) {
  read = read || (f => fs.readFileSync(f));
  const out = {};
  ['pages/stock', 'pages/wxtask'].forEach(d => walk(path.join(ROOT, d)).sort().forEach(f => { out[path.relative(ROOT, f)] = sha(read(f)); }));
  out['utils/role.js'] = sha(read(path.join(ROOT, 'utils/role.js')));
  const app = JSON.parse(String(read(path.join(ROOT, 'app.json'))));
  out['app.json#tabBar'] = sha(JSON.stringify(app.tabBar || null));
  return out;
}
function diff(a, b) { const ks = new Set(Object.keys(a).concat(Object.keys(b))); return [...ks].filter(k => a[k] !== b[k]).sort(); }

T('F01', '冻结比对：stock/**、wxtask/**、role.js、tabBar 与基线零差异；篡改任一处必红', async ck => {
  const base = JSON.parse(fs.readFileSync(BASE, 'utf8'));
  ck(Object.keys(base).length >= 10, '基线存在且不是空的（' + Object.keys(base).length + ' 项）');
  const d = diff(base, snapshot());
  ck(d.length === 0, '与基线零差异' + (d.length ? '，差异：' + d.join('、') : ''));
  // 反证：内存里改一个字节、删一个文件、改 tabBar，比对必须发现（不动真工作区）
  const tamper = (match, fn) => snapshot(f => { const b = fs.readFileSync(f); return match(f) ? fn(b) : b; });
  ck(diff(base, tamper(f => /pages\/stock\/index\.js$/.test(f), b => Buffer.concat([b, Buffer.from(' ')]))).indexOf('pages/stock/index.js') >= 0, '反证：看板 index.js 多一个空格 → 被发现');
  ck(diff(base, tamper(f => /pages\/wxtask\/index\.wxml$/.test(f), b => Buffer.from(String(b).replace(/<view/, '<view '))) ).indexOf('pages/wxtask/index.wxml') >= 0, '反证：闻喜库页面改一个字 → 被发现');
  ck(diff(base, tamper(f => /utils\/role\.js$/.test(f), b => Buffer.from(String(b).replace('ROLE_TABS', 'ROLE_TABS2')))).indexOf('utils/role.js') >= 0, '反证：role.js 改 ROLE_TABS → 被发现');
  ck(diff(base, tamper(f => /app\.json$/.test(f), b => { const j = JSON.parse(String(b)); j.tabBar = Object.assign({}, j.tabBar, { color: '#000001' }); return Buffer.from(JSON.stringify(j)); })).indexOf('app.json#tabBar') >= 0, '反证：tabBar 改色 → 被发现');
});

// ── 返修八 4：基线不许「同一提交里改代码又重录」。冻结文件自 BASE_SHA 起有改，且改动不在审核放行的白名单提交里 → 红
const git = a => cp.execFileSync('git', ['-c', 'core.quotepath=off'].concat(a), { cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
// 返修九 1：其余冻结文件各锁到自己已放行的提交号；本表本身的改动必须在改动清单单列，由审核看 diff（checkShort／fixLA105／fixliang0904 目录在 git 里无已跟踪文件，无法锁，写明不覆盖）
// wint 第六节 5（10-05）：permtable 4c655a7→6b1e6149（额度收口，用户 10-04 定）；go.js 6e24577→534df6b4（wint 合 wr1，内容来自已审 ws e37bb64、wr1 97335c46）；两者相对新提交净差为零
// 2026-10-11 审核放行：permtable 6b1e6149→35704c95（2aa29404 额度运维看和改都放开，用户 10-11 定「改」「运维必须看到额度」；35704c95 只改该处注释），相对 35704c95 净差为零
// 2026-10-25 审核：LOCKS 的 stview.js 放行提交 12d225b → b251b3d5，只换基线，判定不变。依据：b251b3d5（问113-A，用户 10-25 夜「全部开工」令）只把 stview.js 两处界面文案的「·」改为全角空格（共 2 行），stview 不在 CLAUDE.md 冻结区，审核裁定保留；b251b3d5..HEAD 的 stview.js 净差为零。go.js 534df6b4 等其余四项不动（go.js 已被红基线 C 组退回原样）。
// 2026-10-29 问155-01 LOCKS 的 state12.js 放行提交 cf5207f → 642a9635（判定不变）：cf5207f..642a9635 动该文件的只有 cf35cb5b（隔离审查三项：salesOpenid 不再下发前端，rejected 分支改认 hasSales，仅 1 行），642a9635 本身未改它；其后至 HEAD 净差为零。
//   freeze-locks-baseline.json 同步用 FREEZE_REWRITE=642a9635 --write 重录。
// 2026-11-03 问495（Fable 裁、审核点头）只换基线，判定不变：stock 放行提交 cc0fbd85 → 07847c9f，go.js 534df6b4 → 9acaa111，state12.js 642a9635 → f21565fe。之间动这几处的都是用户令下已审已合的提交（问199/335/353/358/416/426 等，见 git log cc0fbd85..HEAD -- 这三处）；wxtask、role.js、tabBar 钉点不动，且仍对原放行提交零差异。三份基线 json 用 FREEZE_REWRITE=07847c9f --write 重录（只在 lab/ 内）。
const LOCKS = { 'miniprogram/utils/permtable.js': '35704c95', 'miniprogram/utils/go.js': '9acaa111', 'miniprogram/utils/slot.js': '9cc2d5f', 'miniprogram/utils/state12.js': 'f21565fe', 'miniprogram/utils/stview.js': 'b251b3d5' };
const LOCKS_BASE = path.join(__dirname, 'freeze-locks-baseline.json');   // 返修十 1：LOCKS 的键与提交号录进独立基线，改 LOCKS 必须走 FREEZE_REWRITE 重录
// wint 第六节 5（10-05）：F01c 净差按路径各用各的放行提交——stock 看板 fbf98515（d900 扫光，首屏 wxml 结构不变）、role.js c301a33c（库管页签 5→4，用户 10-04 定）、闻喜库 wxtask 仍 bbfdfa3
// 10-10 FZ：stock 放行提交挪到 b19f818b（含 ab20de66 首屏四幕，用户 10-04 放行；b19f818b 看板本月毛利统一 FIFO，用户 10-09 定）
// 2026-10-10 B路 审核只换基线，判定不变：stock 放行提交 b19f818b → 8d0f80e4，freeze-baseline.json／freeze-list-baseline.json 同步重录到 8d0f80e4 的看板版本。
//   依据：b19f818b..8d0f80e4 之间 pages/stock/ 只有 K 路 f2719f1d（index.js 均价数字，用户放行的均价）与 Pe 路 f7eddf33（index.wxss 动效 P102 K3／P104 K5／P105 K6／P107 K8，用户 10-04 放开看板动效）；
//   wxml 零改动。K 路稍后还会改看板对账行，审核合并时再换一次。重录只在 lab/ 内，未碰冻结区（没有提交同时改基线和冻结区）。
// 2026-10-10 审核合并 K＋B：stock 基线 8d0f80e4 → 306fa549（K-4 看板对账行文字节点与 index.js 拼句，Codex 0003 §一 K-4），判定不变。
// 2026-10-11 终审复核 P1-X1/X2：stock 基线 306fa549 → 4b0b1c3f（pages/stock/index.js 加「来源有误→待核」分支、待核收入负数按绝对值判定；wxml／wxss 零差异），判定不变。
// 2026-10-11 真机反馈：只换基线 4b0b1c3f → b274fe9d（pages/stock/index.wxml 乔家、平遥三处图 src 由 .webp 改 .png 并去 webp 属性，真机不渲染本地 webp；结构、wxss、js 零差异）
// 2026-10-11 用户令：只换基线 b274fe9d → e77c7454（用户 10-11 令删看板涨跌胶囊（wxml 3 行＋wxss 死样式），pages/stock 其余零差异；freeze-baseline.json／freeze-list-baseline.json 用 FREEZE_REWRITE=e77c7454 --write 重录，仅 stock/index.wxml、index.wxss 两项变）
// 2026-10-17 审核：stock 放行提交 c4d42546 → e1f22abc；c4d42546..HEAD 动 pages/stock 的六个提交都是已定的：56fc9646、748b8901（用户令）、60f4c53a（R14 白屏）、eac6b153（加载提速）、bf76075c（d186 测算加价重画）、e1f22abc（d720 死样式）；
//   e1f22abc..HEAD 的 pages/stock 零差异；freeze-baseline.json／freeze-list-baseline.json 用 FREEZE_REWRITE=e1f22abc --write 重录（只在 lab/ 内）
// 2026-10-25 审核：stock 放行提交 e1f22abc → ba324e88，只换基线，判定不变。e1f22abc..ba324e88 动 pages/stock 的提交都是已定的：问099 d792d88d（规格结存零库存不显示）、问093-6 6db513b0（用价对账展开区）、问108-41 983ee781（用价对账开关改服务端 fundSee）、问093-6-02 efe113a1（展开区间距与库龄）、问108-13/14/15 8651d34b（Fable 按用户 10-24 令裁 C）、问108-16/18 ba324e88（用户「通过，按编号开工」）；
//   ba324e88..HEAD 的 pages/stock 零差异；闻喜库 wxtask、role.js、app.json tabBar 对各自放行提交仍零差异（换基线前已用 git diff 证实）。freeze-baseline.json／freeze-list-baseline.json／freeze-locks-baseline.json 用 FREEZE_REWRITE=ba324e88 --write 重录，该提交只在 lab/ 内、不碰 miniprogram。
// 2026-10-26 只换基线 ba324e88 → dcc34c0a（与 b5989ab6 同批）：ba324e88..HEAD 动 pages/stock 的只有 511f9ef9（问123 未结算四格单位进标签、列宽核算）与 dcc34c0a（问139 盘螺件数记 0、遮罩 .kmask 透明），均为已登记改动；wxtask、role.js 对各自放行提交仍零差异。freeze-baseline.json／freeze-list-baseline.json 用 FREEZE_REWRITE=dcc34c0a --write 重录（只在 lab/ 内），判定不变。
// 2026-10-28 问150 只换基线 dcc34c0a → f73ae50d：之间动 pages/stock 的只有 8ce6d5f4（问146 万元精简，授权改看板）与 f73ae50d（问108-P 资金卡六格半屏与本月利润半屏，用户令）；f73ae50d..HEAD 的 pages/stock 零差异；三份基线 json 用 FREEZE_REWRITE=f73ae50d --write 重录，判据不变。
// 2026-10-29 问108-P 只换基线 f73ae50d → eec91ba4（判定不变，不放宽）：f73ae50d..eec91ba4 动 pages/stock 的只有 9043bf07（本月利润半屏混元一句接 qMoneyHint）与 eec91ba4（orders3 与 qMoneyHint 并行等齐、混元句非空优先），
//   均已审、只改 pages/stock/index.js，wxml／wxss／json 零差异，看板首屏结构未动；闻喜库 wxtask、role.js 钉点不动。freeze-baseline.json／freeze-list-baseline.json 用 FREEZE_REWRITE=eec91ba4 --write 重录（只在 lab/ 内）。
// 2026-10-29 只换基线 → 760f3b64（用户令看板未结算四格居中，只改 pages/stock/index.wxss 的 .ust 四条样式，wxml 零差异）；760f3b64..HEAD 冻结区零差异；三份基线 json 用 FREEZE_REWRITE=760f3b64 --write 重录（只在 lab/ 内），判据不变。
// 2026-10-30 只换基线 → cc0fbd85（10-30 用户令：寄存货进智能体（问200-10）；集采分公司关于资金的任何东西不再显示、本部留着带钱（只动 cloudfunctions/aitrade 与 lab，miniprogram 零差异））；cc0fbd85..HEAD 冻结区零差异；三份基线 json 用 FREEZE_REWRITE=cc0fbd85 --write 重录（只在 lab/ 内），判据不变，自营路径任何改动仍使守卫变红。
const NET_BASES = { 'miniprogram/pages/stock': '07847c9f', 'miniprogram/pages/wxtask': BASE_SHA, 'miniprogram/utils/role.js': 'c301a33c' };
const FROZEN = ['miniprogram/pages/stock', 'miniprogram/pages/wxtask', 'miniprogram/utils/role.js', 'miniprogram/app.json'].concat(Object.keys(LOCKS));
T('F01c', '基线防绕过：冻结区相对基线提交净改动为零（tabBar 不变）；基线文件改动不得与冻结区改动同提交', async ck => {
  let net, tabOld, tabNew;
  try {
    net = Object.keys(NET_BASES).reduce((a, p) => a.concat(git(['diff', '--name-only', NET_BASES[p], 'HEAD', '--', p]).split('\n').filter(Boolean)), []);
    tabOld = JSON.stringify(JSON.parse(git(['show', BASE_SHA + ':miniprogram/app.json'])).tabBar); tabNew = JSON.stringify(JSON.parse(git(['show', 'HEAD:miniprogram/app.json'])).tabBar);
  } catch (e) { ck(false, '读不到 git 历史：' + e.message.slice(0, 80)); return; }
  const netNotAnc = Object.keys(NET_BASES).filter(k => { try { cp.execFileSync('git', ['merge-base', '--is-ancestor', NET_BASES[k], 'HEAD'], { cwd: REPO }); return false; } catch (e) { return true; } });
  ck(netNotAnc.length === 0, '看板/闻喜库页面/role.js 各自放行提交都是 HEAD 的祖先' + (netNotAnc.length ? '：' + netNotAnc.join('、') : ''));
  ck(net.length === 0, '看板/闻喜库页面/role.js 相对各自放行提交（' + Object.keys(NET_BASES).map(k => k.replace('miniprogram/', '') + '@' + NET_BASES[k]).join('，') + '）净改动为零（HEAD）' + (net.length ? '；有改：' + net.join('、') : ''));
  ck(tabOld === tabNew, 'app.json 的 tabBar 相对 ' + BASE_SHA + ' 不变（HEAD）');
  let lockBase = null; try { lockBase = JSON.parse(fs.readFileSync(LOCKS_BASE, 'utf8')); } catch (e) { /* 读不到按红 */ }
  ck(lockBase && Object.keys(lockBase).length >= 5 && JSON.stringify(Object.keys(lockBase).sort()) === JSON.stringify(Object.keys(LOCKS).sort()) && Object.keys(LOCKS).every(k => lockBase[k] === LOCKS[k]), 'LOCKS 与独立基线逐项相等且不少于 5 项');
  const notAnc = Object.keys(LOCKS).filter(k => { try { cp.execFileSync('git', ['merge-base', '--is-ancestor', LOCKS[k], 'HEAD'], { cwd: REPO }); return false; } catch (e) { return true; } });
  ck(notAnc.length === 0, '每个锁定提交都是 HEAD 的祖先' + (notAnc.length ? '：' + notAnc.join('、') : ''));
  const lockDiff = Object.keys(LOCKS).filter(f => git(['diff', '--name-only', LOCKS[f], 'HEAD', '--', f]).trim());
  ck(lockDiff.length === 0, '权限表等 5 个文件相对各自放行提交净改动为零' + (lockDiff.length ? '：' + lockDiff.join('、') : ''));
  const dirtyNet = git(['status', '--porcelain', '--'].concat(FROZEN)).trim();
  ck(!dirtyNet, '工作区冻结区没有未提交改动' + (dirtyNet ? '：' + dirtyNet.replace(/\n/g, '；').slice(0, 120) : ''));
  const touchBase = git(['log', '--format=%H', BASE_SHA + '..HEAD', '--', 'lab/aitrade/freeze-baseline.json', 'lab/aitrade/freeze-list-baseline.json', 'lab/aitrade/freeze-locks-baseline.json']).split('\n').filter(Boolean);
  // 2026-10-17 冻结区里 app.json 只冻 tabBar（基线键 app.json#tabBar）；25357a75 在 app.json 加了已定的 aiexam 分包、tabBar 未动，同时重录了基线，不算「改冻结区」。
  //   判定：别的冻结文件有改 → 算；app.json 有改且 tabBar 前后不等（或读不到前一版）→ 算；只有 app.json 且 tabBar 相同 → 不算。
  const tabOf = rev => { try { return JSON.stringify(JSON.parse(git(['show', rev + ':miniprogram/app.json'])).tabBar); } catch (e) { return null; } };
  const frozenTouched = (names, tabChanged) => names.some(n => n !== 'miniprogram/app.json') || (names.indexOf('miniprogram/app.json') >= 0 && tabChanged);
  const both = touchBase.filter(h => {
    const names = git(['diff-tree', '--no-commit-id', '--name-only', '-r', h, '--'].concat(FROZEN)).split('\n').filter(Boolean);
    return frozenTouched(names, tabOf(h + '^') === null || tabOf(h + '^') !== tabOf(h));
  });
  ck(frozenTouched(['miniprogram/pages/stock/index.js'], false) && frozenTouched(['miniprogram/pages/wxtask/index.wxml'], false) && frozenTouched(['miniprogram/utils/role.js'], false) && frozenTouched(['miniprogram/app.json'], true) && !frozenTouched(['miniprogram/app.json'], false) && !frozenTouched([], true), '反证：看板／闻喜库页面／role.js／权限表有改算改冻结区，app.json 改 tabBar 算，只改 app.json 其余内容不算');
  ck(both.length === 0, '没有提交同时改基线文件和冻结区' + (both.length ? '：' + both.map(h => h.slice(0, 7)).join('、') : ''));
  // 工作区：基线文件有未提交改动，且冻结区也有未提交改动 → 红
  const dirtyBase = git(['status', '--porcelain', '--', 'lab/aitrade/freeze-baseline.json', 'lab/aitrade/freeze-list-baseline.json', 'lab/aitrade/freeze-locks-baseline.json']).trim();
  const dirtyFrozen = git(['status', '--porcelain', '--'].concat(FROZEN)).trim();
  ck(!(dirtyBase && dirtyFrozen), '工作区没有同时改基线与冻结区');
  // 返修十 3：三个无法锁定的目录在 git 里没有已跟踪文件——断言它们保持为空（或不存在），将来有人往里放东西就红，逼着改成可锁
  const emptyDirs = ['checkShort', 'fixLA105', 'fixliang0904'].filter(d => { const dp = path.join(REPO, 'cloudfunctions', d); if (!fs.existsSync(dp)) return false; const walk = x => fs.readdirSync(x, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? walk(path.join(x, e.name)) : 1), 0); return walk(dp) > 0; });
  ck(emptyDirs.length === 0, 'checkShort／fixLA105／fixliang0904 保持为空或不存在' + (emptyDirs.length ? '：' + emptyDirs.join('、') : ''));
});

// ── 返修八 4：freeze_list.js 真接上——它覆盖的冻结文件（含 permtable/go/slot/state12/stview、checkShort/fixLA105/fixliang0904、role.js#ROLE_TABS）与基线比
const LIST_BASE = path.join(__dirname, 'freeze-list-baseline.json');
// 只比「冻结」项；api/ai/settle/export/dailyExportMail/shared 是在役业务代码，会被别的任务正常修改，不进硬基线
const LIST_KEEP = k => /^(cloudfunctions\/(checkShort|fixLA105|fixliang0904)\/|miniprogram\/utils\/(role|permtable|go|slot|state12|stview)\.js$|role\.js#ROLE_TABS$|app\.json#tabBar$|miniprogram\/pages\/(stock|wxtask)\/)/.test(k);
const pick = o => { const r = {}; Object.keys(o).filter(LIST_KEEP).forEach(k => { r[k] = o[k]; }); return r; };
T('F01d', 'freeze_list.js 清单（ROLE_TABS、permtable 等）与基线零差异；ROLE_TABS 改一个字必红', async ck => {
  const base = JSON.parse(fs.readFileSync(LIST_BASE, 'utf8'));
  const cur = pick(FL.list());
  ck(Object.keys(base).length >= 12 && base['role.js#ROLE_TABS'] && base['role.js#ROLE_TABS'] !== 'NOT_FOUND', '清单基线存在、含 ROLE_TABS（' + Object.keys(base).length + ' 项）');
  const d = diff(base, cur);
  ck(d.length === 0, '清单与基线零差异' + (d.length ? '，差异：' + d.join('、') : ''));
  const mut = Object.assign({}, cur, { 'role.js#ROLE_TABS': 'x' + cur['role.js#ROLE_TABS'] });
  ck(diff(base, mut).indexOf('role.js#ROLE_TABS') >= 0, '反证：ROLE_TABS 变 → 被发现');
});

// ── 返修八 5：看板固定样本输出比对。看板用 price.js / kpi.js / fundbatch.js；这三个自基线起有改（FIFO 并存、cents），
// 所以用同一份固定样本，分别跑基线提交的旧版与当前版，输出逐项相同；不一致只列差异，不许改基线了事。
function loadUtils(dir) {
  globalThis.wx = globalThis.wx || { cloud: { callFunction: async () => ({ result: {} }) }, getStorageSync: () => '', setStorageSync: () => {} };
  globalThis.getApp = globalThis.getApp || (() => ({ globalData: {} }));
  return { price: require(path.join(dir, 'price.js')), kpi: require(path.join(dir, 'kpi.js')), fund: require(path.join(dir, 'fundbatch.js')) };
}
const SAMPLE = {
  prices: [{ _id: 'p1', date: '2026-09-01', spread: 100, items: [{ diameter: 16, category: '螺纹钢', mill: 3100 }, { diameter: 12, category: '螺纹钢', mill: 3200 }] },
    { _id: 'p2', date: '2026-09-20', spread: 120, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }, { diameter: 12, category: '螺纹钢', mill: 3250 }] }],
  orders: [
    { _id: 'i1', code: 'IN1', date: '2026-09-02', mode: 'in', party: '甲厂', items: [{ spec: 'Φ16×9000', weight: 100, pieces: 200, settled: true, costAmount: 310000, costPrice: 3100 }, { spec: 'Φ12×9000', weight: 40, pieces: 100 }] },
    { _id: 'i2', code: 'IN2', date: '2026-09-21', mode: 'in', party: '乙厂', items: [{ spec: 'Φ16×9000', weight: 60, pieces: 120 }] },
    { _id: 'o1', code: 'OUT1', date: '2026-09-10', mode: 'out', party: '客一', items: [{ spec: 'Φ16×9000', weight: 30, pieces: 60, price: 3500, saleAmount: 105000 }] },
    { _id: 'o2', code: 'OUT2', date: '2026-09-25', mode: 'out', party: '客二', items: [{ spec: 'Φ16×9000', weight: 50, pieces: 100, price: 3600, saleAmount: 180000 }, { spec: 'Φ12×9000', weight: 10, pieces: 25, price: 3400, saleAmount: 34000 }] },
    { _id: 'd1', code: 'DIR1', date: '2026-09-12', mode: 'direct', party: '丙厂', items: [{ spec: 'Φ12×9000', weight: 20, pieces: 50, settled: true, costAmount: 64000 }] },
    { _id: 'c1', code: 'COR1', correctsCode: 'OUT1', date: '2026-09-26', mode: 'out', items: [{ spec: 'Φ16×9000', weight: -2, pieces: -4, saleAmount: -7000 }] },
    { _id: 'v1', code: 'VOID1', date: '2026-09-15', mode: 'in', voided: true, items: [{ spec: 'Φ16×9000', weight: 999, pieces: 9 }] }],
  batches: [{ id: 'b1', date: '2026-09-01', amount: 500000, note: '一' }, { id: 'b2', date: '2026-09-15', amount: 300000, note: '二' }]
};
function runBoard(U) {
  const ex = U.price.expandPrices(SAMPLE.prices), o = SAMPLE.orders;
  const out = {
    expand: ex,
    stockRemain: U.price.stockRemain(o, ex),
    fundUsed: U.price.fundUsed(o, ex),
    lineCosts: o.map(x => (x.items || []).map(it => U.price.lineCost(it, x.date, ex))),
    normSpec: o.map(x => (x.items || []).map(it => U.price.normSpec(it.spec))),
    monthKpi: U.kpi.monthKpi(o, ex, '2026-09-30'),
    periodKpi: U.kpi.periodKpi(o, ex, '2026-09-01', '2026-09-30'),
    alloc: U.fund.allocFundBatches(SAMPLE.batches, o, ex)
  };
  return JSON.parse(JSON.stringify(out));
}
function flat(v, pre, acc) { acc = acc || {}; if (v && typeof v === 'object') Object.keys(v).forEach(k => flat(v[k], pre + '.' + k, acc)); else acc[pre] = v; return acc; }
function near(x, y) { return typeof y === 'number' ? (typeof x === 'number' && Math.abs(x - y) < 0.005 + 1e-9) : JSON.stringify(x) === JSON.stringify(y); }
// 手算（固定样本，Φ16 起 3100 元/吨入 100 吨，9-21 入 60 吨 3180；OUT1 30 吨被 COR1 冲回 2 吨＝28 吨；Φ12 入 40 吨 3100）：
//  · 基线侧（bbfdfa3）出库成本＝全历史加权均价×吨：Φ16 均价 (310000+190800)/160=3130；Φ12 3100
//  · 现行 b19f818b：出库成本 先进先出（Φ16 先出最早 3100 的层）；库存成本 逐笔移动加权（price.movingPool，10-09 用户定）
function EXPECT_DIFF() {
  const e = {};
  const fifoOut = 28 * 3100 + 50 * 3100 + 10 * 3100;            // 272800：OUT1 28 吨、OUT2 Φ16 50 吨都落在 9-02 的 3100 层（剩 72 吨够出），Φ12 10 吨 3100
  const oldOut = (28 + 50) * 3130 + 10 * 3100;                   // 275140
  // 2026-10-11 期望过期（用户令「看板待核跟周报」，提交 6916ad92／0018d408）：看板直发改成引擎直发行，直发缺售价或缺进价的整行待核、移出成本和毛利。
  //   DIR1 直发 20 吨、已结算成本 64000、没有售价 → 整行待核：新口径直发成本 0、待核吨 20；基线侧仍计 64000。
  const direct = 20 * 3200;                                      // 64000，仅基线侧（DIR1 无售价，新口径整行待核不计）
  const sale = (30 * 3500 - 7000) + 180000 + 34000;              // 312000，未变（OUT1 被冲回 7000）
  const oldCost = oldOut + direct, fifoCost = fifoOut;           // 339140 ／ 272800（新口径直发成本 0，成本只剩先进先出出库）
  ['monthKpi', 'periodKpi'].forEach(p => {
    e['.' + p + '.cost'] = [oldCost, fifoCost];
    e['.' + p + '.gross'] = [sale - oldCost, sale - fifoCost];   // -27140 ／ 39200
    e['.' + p + '.rate'] = [(sale - oldCost) / sale * 100, (sale - fifoCost) / sale * 100];
    e['.' + p + '.outCost'] = [oldOut, fifoOut];
    e['.' + p + '.directCost'] = [direct, 0];                    // 基线侧该键实际值 64000；新口径 DIR1 整行待核，直发成本 0
    e['.' + p + '.noAvgW'] = [0, 20];                            // 基线侧该键实测为 0（基线无待核概念，恒 0）；新口径待核吨＝DIR1 的 20 吨
    e['.' + p + '.gSale'] = [undefined, sale];                   // 新增字段：可计毛利的收入＝okSale＋直发销售额；DIR1 虽待核但售价为 0，故仍等于全部销售额 312000
    e['.' + p + '.pendSale'] = [undefined, 0];
    e['.' + p + '.basis'] = [undefined, 'booking'];              // 2026-10-11 审核（终审修复后判据对齐）：P1-3 新增口径标记，引擎可靠时为 booking（订正 COR1 与原单 OUT1 同月，金额不变）
  });
  // 库存成本 Φ16：9-02 入 100 吨 310000；9-10 出 28 吨×3100=86800 → 72 吨 223200；9-21 入 60 吨 190800 → 132 吨 414000；9-25 出 50 吨 ×414000/132=156818.18 → 82 吨
  // 2026-10-11 期望过期（用户令「在库货值与库存均价改先进先出」，提交 b964684f／60a18f70）：
  //   原值 414000 - 50 * 414000 / 132 ＝ 257181.82（逐笔移动加权）；新值 先进先出剩余层：9-02 的 3100 层 100 吨被出 28＋50 吨剩 22 吨，加 9-21 的 3180 层 60 吨＝ 22×3100＋60×3180 ＝ 259000（82 吨）。旧值（基线侧）不变。
  e['.stockRemain.Φ16×9000.cost'] = [82 * 3130, 22 * 3100 + 60 * 3180];   // 256660 ／ 259000
  // 新增字段（逐笔移动加权那次改动 d1c7e392 加的）：样本里入库都有指导价（unpricedW 0）、出库都有池可扣（pendOutW 0）、
  // 订正 COR1 找得到原单 OUT1 且 2<30（corrPendW 0）、没有同日既入又出的规格（dayAssumedW 0）
  ['Φ16×9000', 'Φ12×9000'].forEach(k => ['unpricedW', 'pendOutW', 'corrPendW', 'dayAssumedW'].forEach(f => { e['.stockRemain.' + k + '.' + f] = [undefined, 0]; }));
  return e;
}
T('F01e', '看板固定样本输出：当前 price/kpi/fundbatch 对基线提交 bbfdfa3 逐项一致，仅允许手算清单内的口径差异', async ck => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'freeze-old-'));
  try {
    const tarf = path.join(tmp, 'u.tar');
    cp.execFileSync('git', ['archive', '-o', tarf, BASE_SHA, 'miniprogram/utils'], { cwd: REPO });
    cp.execFileSync('tar', ['-xf', tarf, '-C', tmp]);
    const oldOut = runBoard(loadUtils(path.join(tmp, 'miniprogram', 'utils')));
    const newOut = runBoard(loadUtils(path.join(REPO, 'miniprogram', 'utils')));
    const a = flat(oldOut, ''), b = flat(newOut, '');
    const ks = [...new Set(Object.keys(a).concat(Object.keys(b)))].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
    ck(Object.keys(a).length > 80, '样本跑出了足够多的输出项（' + Object.keys(a).length + '）');
    ck(oldOut.stockRemain && oldOut.monthKpi && oldOut.alloc && JSON.stringify(oldOut.alloc).length > 200 && oldOut.fundUsed > 0, '基线侧有真实结果，不是空对空');
    // 10-10 FZ：两项用户定的口径变更造成的差异，逐项手算（算式写在 EXPECT_DIFF），差异键集合必须与它完全相等、新值必须等于手算值；
    // 多一项、少一项、值不对都红；除此之外的输出仍须与基线逐项一致。
    const exp = EXPECT_DIFF(), expKeys = Object.keys(exp).sort();
    const extra = ks.filter(k => !(k in exp)), lack = expKeys.filter(k => ks.indexOf(k) < 0);
    ck(extra.length === 0 && lack.length === 0, '看板输出差异键集合等于手算清单（' + expKeys.length + ' 项）' + (extra.length ? '；多出：' + extra.join('、') : '') + (lack.length ? '；缺：' + lack.join('、') : ''));
    const wrong = expKeys.filter(k => !(JSON.stringify(a[k]) === JSON.stringify(exp[k][0]) && near(b[k], exp[k][1])));
    ck(wrong.length === 0, '差异项旧值等于基线手算、新值等于 FIFO／逐笔移动加权手算' + (wrong.length ? '；不符：' + wrong.map(k => k + ' 旧=' + JSON.stringify(a[k]) + ' 新=' + JSON.stringify(b[k]) + ' 手算=' + JSON.stringify(exp[k])).join('；') : ''));
    // 反证：改动样本里一个数，比对必须能分辨（防「两边永远相同」）
    const saved = SAMPLE.orders[2].items[0].weight; SAMPLE.orders[2].items[0].weight = 31;
    const moved = flat(runBoard(loadUtils(path.join(REPO, 'miniprogram', 'utils'))), '');
    SAMPLE.orders[2].items[0].weight = saved;
    ck(Object.keys(b).some(k => JSON.stringify(b[k]) !== JSON.stringify(moved[k])), '反证：样本改一吨，输出会变（比对不是恒等）');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

// ── 返修八 5：闻喜库原流程回归（只读，不改闻喜库）。wxtask 页面与云函数侧的闻喜库入口白名单、新服务对闻喜库全拒
T('F02', '闻喜库原流程回归：页面文件基线不变、角色表仍只有 wxtask 入口、新服务对闻喜库账号全拒', async ck => {
  const F = require('./fixtures');
  const base = JSON.parse(fs.readFileSync(BASE, 'utf8'));
  ck(Object.keys(base).filter(k => /^pages\/wxtask\//.test(k)).length >= 4, '基线里闻喜库页面文件齐（' + Object.keys(base).filter(k => /^pages\/wxtask\//.test(k)).length + ' 个）');
  const roleSrc = fs.readFileSync(path.join(ROOT, 'utils/role.js'), 'utf8');
  const m = /wenxi\s*:\s*\[([^\]]*)\]/.exec(roleSrc);
  ck(!!m && /wxtask/.test(m[1]) && !/aitrade/.test(m[1]), '角色表里闻喜库入口仍是 wxtask，不含 aitrade：' + (m && m[1].replace(/\s+/g, ' ').slice(0, 80)));
  F.fresh(); const before = F.snapBiz();
  const bad = [];
  for (const a of F.ALL_ACTIONS) { F.as('oT-W1'); const r = await F.call({ action: a, taskId: 'x', reqId: 'f02-' + a, bizKey: 'k' }); if (r && r.ok) bad.push(a); }
  ck(bad.length === 0, '闻喜库账号调新服务全部被拒' + (bad.length ? '；放行了：' + bad.join('、') : ''));
  ck(F.bizSame(before).length === 0, '业务集合零写入');
});
module.exports = { cases: cases };
// --write 只能人工在终端跑且必须带 FREEZE_REWRITE=审核放行的提交号；runall/d_aitrade_suite 不带，不可达
if (require.main === module && process.argv.indexOf('--write') > 0) {
  let real = false;
  try { const h = process.env.FREEZE_REWRITE || ''; real = /^[0-9a-f]{7,40}$/.test(h) && cp.execFileSync('git', ['cat-file', '-t', h], { cwd: REPO, encoding: 'utf8' }).trim() === 'commit'; } catch (e) { real = false; }
  if (!real) { console.error('拒绝重录：需 FREEZE_REWRITE=<git 中真实存在的审核放行提交号>'); process.exit(2); }
  fs.writeFileSync(BASE, JSON.stringify(snapshot(), null, 1) + '\n'); fs.writeFileSync(LIST_BASE, JSON.stringify(pick(FL.list()), null, 1) + '\n'); fs.writeFileSync(LOCKS_BASE, JSON.stringify(LOCKS, null, 1) + '\n'); console.log('已重录基线（放行 ' + process.env.FREEZE_REWRITE + '）');
}
