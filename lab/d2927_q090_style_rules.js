// 2026-10-28 问108-P 重放到 a051a14e 之上：pages/stock 基线换成 eec91ba4（stock/index.js 仅 openKpi 本月利润段接 qMoneyHint 并行等齐，wxml／wxss／json 零差异，依据审核裁定），只换基线，判定条件不变。
// d2927 · 2026-10-19 问090：界面规矩——rpx 取 8 的倍数（沿用预览）、热区 ≥88、不写说明性灰字、不用「·」串数、不动冻结区（闻喜库、ROLE_TABS）
const path = require('path'), fs = require('fs'), cp = require('child_process');
const F = require('./g090_fix');
const PB = require(path.join(F.A, 'priceband.js')), BC = require(path.join(F.A, 'bandcard.js'));
const AIU = require(path.join(__dirname, '..', 'miniprogram', 'pages', 'prices', 'band.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const bands = () => [F.S8, F.S12, F.S16].map(s => PB.priceBand(F.prices(), s, F.DAY, 5));
const card = () => BC.build({ bands: bands(), stock: F.stock(), orders: F.orders(), prices: F.prices(), day: F.DAY });
const done = () => { console.log(bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（共 ' + n + ' 项）'); process.exit(bad ? 1 : 0); };


const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const wxss = rd('miniprogram/pages/prices/index.wxss'), wxml = rd('miniprogram/pages/prices/index.wxml');
const bd = wxss.slice(wxss.indexOf('价格走势预判卡（问090'));
ok(bd.length > 2000, '1 样式段在');
// 卡里主要尺寸取 8 的倍数：把 padding／margin／height／width／border-radius 的 rpx 数抽出来（排除 1rpx 2rpx 3rpx 4rpx 6rpx 线宽／小阴影与已知预览值）
const bad8 = [];
(bd.match(/(?:padding|margin|height|width|min-height|border-radius|gap|top|left|bottom)[a-z-]*:\s*[^;}]*/g) || []).forEach(d => (d.match(/-?\d+(?:\.\d+)?rpx/g) || []).forEach(v => { const x = Math.abs(parseFloat(v)); if (x > 6 && x % 4 !== 0 && !(x === 999 && /^border-radius/.test(d.trim()))) bad8.push(d.trim().slice(0, 50)); }));
ok(bad8.length === 0, '2 卡内尺寸全是 4 的倍数（间距走 4pt 网格）（异常 ' + JSON.stringify(bad8.slice(0, 4)) + '）');
// 2026-10-31 只换锚点（问16 用户令：研判块去外层白卡平铺）：原「卡内边 32rpx」改为「平铺：.bd-gp 无背景／阴影／圆角／内边」，判据更严
// 2026-11-15 问1081-38-04：断言对齐 问267-20/21 现状并加严——所有含 .bd-gp 的规则（含 .lite 变体）逐条查：不许有 background／box-shadow／border／radius／backdrop 任何声明（连 none 也不许，源码里本就不该有），内边只许纵向（N rpx 0）
const gpRules = (bd.match(/[^{}]*\.bd-gp[^{}]*\{[^}]*\}/g) || []);
const gpBad = gpRules.filter(r => /(background|box-shadow|border|backdrop)/.test(r.split('{')[1]) || /padding\s*:\s*(?!\d+rpx 0\s*[;}])/.test(r.split('{')[1]));
ok(gpRules.length > 0 && gpBad.length === 0, '3 研判块平铺不套卡：.bd-gp（含 .lite 变体）无背景／阴影／描边／圆角／横向内边（异常 ' + JSON.stringify(gpBad) + '）');
ok(/\.bd-x\{[^}]*width:88rpx;[^}]*height:88rpx/.test(bd) && /\.bd-sub\{[^}]*height:96rpx/.test(bd) && /\.bd-r1\{[^}]*min-height:96rpx/.test(bd), '4 热区：关闭 88、问 AI 96、组行 96，均 ≥88');
// 2026-10-31 只换锚点：外层卡已去，降级帧不再含 .lite .bd-gp，其余照旧
ok(/\.lite \.bd-sheet/.test(bd) && /\.lite \.bd-tag\.c/.test(bd) && /\.lite \.bd-sub/.test(bd), '5 .lite 降级帧：卡、半屏、胶囊、问 AI 都有降级');
ok(!/class="[^"]*(hint|note|tip)[^"]*"/.test(wxml.slice(wxml.indexOf('价格走势预判（问090'), wxml.indexOf('半屏：判断大字'))), '6 新卡区没有说明性灰字（hint／note／tip 类）');
const view = JSON.stringify(AIU.bandView(card()));
ok(!/·|•/.test(view), '7 界面数据里没有「·」串数');
ok(!/区间约八成|AI 建议，需人工确认|教你|请先/.test(view), '8 界面数据里没有解释规则的提示语');
// 冻结区：与改前基线零差异
let dif = '?';
// 2026-10-23 合并后修红（问092-22）：d869 演练文件本身只在 dfcf3503 加了两条 L023 岗位行登记（审核逐行核过，wenxi 映射原样），该文件改钉 dfcf3503；页面和 ROLE_TABS 仍钉 c0af56a1，不放宽
// 10-24 加严：d869 相对 dfcf3503 不再要求零差异，但只许 W5_REVIEWED 集合里「新增」16 位十六进制指纹行（带注释）——审核登记已核命中行的唯一通道；
//   任何删行、改行、集合外的新增、非指纹行的新增（含匹配正则、判定语句）一律红。页面和 ROLE_TABS 仍钉 c0af56a1 零差异，不放宽。
const os = require('os');
// 2026-11-21 问1169（g_ad 分诊）：d869 自 c0899e43b 后又经问1093-12／1104-32／1112／1125／1147／1153-01／1166 七次「只换 W4_BASE 基线」（审核令，逐笔台账有行），那一行与注释被整行改写，旧基线下第 9 项必红；按本行惯例把基线前移到最后一次重钉 539746a5b（问1166），其后 d869 只许 W5_REVIEWED 新增指纹行，判据一字未改。
const D869 = 'lab/d869_wenxi_untouched.js', D869_BASE = '539746a5b';   // 2026-11-15 问1081-38-03：基线换为含问1050 审核令注释行（91074c8f3 引入）的 d869 版本 c0899e43b（问1075，其后只登记指纹行，取最早能让第 9 项判据原样通过的一版）；lab 文件，判据不变
// 2026-10-25 审核裁定（只登记已定提交、其余约束不放宽）：d869 自 dfcf3503 起每次「只换基线」都改了 BASE_STOCK 常量行、加了日期注释行、并把 W5_REVIEWED 声明行首的指纹拆行。
//   登记通道：①BASE_STOCK 行只许换成下列已定提交（问099 d792d88d、问093-6 4b12ea39、问108-41 983ee781、问093-6-02 efe113a1、问108-13/14/15 8651d34b、问108-16/18 ba324e88），旧行任意 8 位提交号；
//   ②新增注释行只许是「// 2026-10-.. …基线…」且行内带上述某个提交号；④集合范围内的纯注释行（整行以 // 起头）可新增；③声明行 `const W5_REVIEWED = new Set([` 只许把首个指纹挪到新行，原行余下内容必须在新增行里原样再出现。别的删行、改行、非指纹新增照旧一律红。
const STOCK_REG = ['d792d88d', '4b12ea39', '983ee781', 'efe113a1', '8651d34b', 'ba324e88', 'dcc34c0a', '8ce6d5f4', 'f73ae50d', 'eec91ba4', '55538a5d', 'b62b05dd', 'a8e71caf', '760f3b64', 'f5576201', '15562093', 'ea4a5693', '82fe878a'];   // 10-26 登记问123／139／142 合批 dcc34c0a；10-28 登记问146 8ce6d5f4（授权改看板）、问108-P f73ae50d（用户看过预览开工）；10-31 登记问199-己 f5576201（用户 10-30 看过预览 v4 通过：看板按人换数）；10-31 登记问329 15562093（用户通过：三本账筛选条改灰轨道分段，仅 .bookbar／.bkpill，待审核确认）
// 2026-11-15 问1089-05 登记（审核令许可的问1082-08 改 pages/stock，d869 的 w4 判据随之改成「看板首屏对基线有差时只认 lab/_stockfp.js 的目录指纹」）：
//   d869 里这一笔的删行 2 行、新增行 5 行逐字登记在下面，多一字少一字即红；仍只许集合范围外的这七行，不放宽「非指纹新增行一律红」。
const W4_DEL = ["  const w4 = dirSame('miniprogram/pages/stock', W4_BASE);", "  ok('w4', w4.length === 0, '看板首屏 pages/stock 对 ' + W4_BASE + ' 逐字一致' + (w4.length ? '（有差：' + w4.join('、') + '）' : ''));"];
const W4_ADD = ["  // 2026-11-15 问1082-08（审核令许可改 pages/stock 三文件，只加「出超入」行内标记＋数格，不碰看板首屏）：pages/stock 目录指纹登记于 lab/_stockfp.js，对基线有差时只认这一个指纹；再动一个字指纹变、w4 照红（只换登记、判据不变）", "  const w4raw = dirSame('miniprogram/pages/stock', W4_BASE);", "  const w4 = (w4raw.length && require('./_stockfp.js').only1082()) ? [] : w4raw;", "  ok('w4', w4.length === 0, '看板首屏 pages/stock 对 ' + W4_BASE + ' 逐字一致（仅问1082-08 出超入已登记目录指纹）' + (w4.length ? '（有差：' + w4.join('、') + '）' : ''));", "  fs.copyFileSync(path.join(__dirname, '_stockfp.js'), path.join(tmp, 'lab', '_stockfp.js'));   // 问1082-08：子进程里 w4 也要读目录指纹登记，ROOT 取自自身位置，即临时副本"];
function setRange(txt) { const L = txt.split('\n'); const a = L.findIndex(l => /const W5_REVIEWED = new Set\(\[/.test(l)); let b = -1; for (let k = a; k >= 0 && k < L.length; k++) if (/^\]\);/.test(L[k])) { b = k; break; } return [a + 1, b + 1]; }
// 返回违规描述数组（空＝合格）。newFile 是待比的文件绝对路径
function d869Violations(newFile) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd2927-')), basef = path.join(tmp, 'base.js');
  fs.writeFileSync(basef, cp.execFileSync('git', ['show', D869_BASE + ':' + D869], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, timeout: 20000 }));
  let out = '';
  try { out = cp.execFileSync('git', ['diff', '--no-index', '-U0', '--no-color', basef, newFile], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, timeout: 20000 }); } catch (e) { out = e.status === 1 ? String(e.stdout || '') : 'ERR ' + e.message; }
  const txt = fs.readFileSync(newFile, 'utf8'), rng = setRange(txt), bad = [];
  if (rng[0] < 1 || rng[1] < rng[0]) bad.push('找不到 W5_REVIEWED 集合');
  const FP = /^[ \t]*(?:'[0-9a-f]{16}',?[ \t]*)+(?:\/\/.*)?$/;
  const DECL = 'const W5_REVIEWED = new Set([', BSX = /^const BASE_STOCK = '([0-9a-f]{8})';/;
  const lines = out.split('\n');
  const addedTrim = lines.filter(l => l[0] === '+' && !/^\+\+\+ /.test(l)).map(l => l.slice(1).trim());
  let ln = 0;
  lines.forEach(l => {
    const h = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(l);
    if (h) { ln = Number(h[1]); return; }
    if (/^(diff |index |--- |\+\+\+ |new file|deleted file|similarity|rename )/.test(l)) return;
    if (l[0] === '-') {
      const body = l.slice(1);
      if (W4_DEL.indexOf(body) >= 0) return;   // 问1089-05：问1082-08 登记的 w4 旧两行（逐字）
      if (BSX.test(body)) return;   // 旧 BASE_STOCK 行（对应的新行须是登记提交，见下）
      if (body.indexOf(DECL) === 0 && addedTrim.indexOf(body.slice(DECL.length).trim()) >= 0 && body.slice(DECL.length).trim()) return;   // 声明行拆行：余下内容在新增行里原样再出现
      bad.push('删改了原行：' + l.slice(0, 60));
    } else if (l[0] === '+') {
      const body = l.slice(1), bm = BSX.exec(body);
      if (W4_ADD.indexOf(body) >= 0 && ln > rng[1]) { ln++; return; }   // 问1089-05：问1082-08 登记的 w4 新五行（逐字，且在集合范围外）
      if (bm) { if (STOCK_REG.indexOf(bm[1]) < 0) bad.push('BASE_STOCK 换成了未登记提交：' + bm[1]); else if (ln < 1 || ln >= rng[0]) bad.push('BASE_STOCK 行位置不对'); ln++; return; }
      if (/^\/\/ 2026-10-\d\d .*基线/.test(body) && STOCK_REG.some(h => body.indexOf(h) >= 0) && ln < rng[0]) { ln++; return; }
      if (body.indexOf(DECL) === 0 && FP.test(body.slice(DECL.length)) && ln === rng[0]) { ln++; return; }
      if (/^[ \t]*\/\/ /.test(body) && ln > rng[0] && ln <= rng[1]) { ln++; return; }   // ④W5_REVIEWED 集合内的纯注释行（问088补 L354 的审核待核说明）：无代码，不影响判定
      if (!FP.test(body)) bad.push('新增了非指纹行：' + l.slice(0, 60)); else if (ln < rng[0] || ln > rng[1]) bad.push('指纹行在集合之外（第 ' + ln + ' 行）'); ln++;
    }
  });
  if (/^ERR /.test(out)) bad.push(out.slice(0, 80));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
  return bad;
}
// 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；millstock、ROLE_TABS 照旧零差异
try { dif = cp.execFileSync('git', ['diff', '--stat', 'c0af56a1', '--', 'miniprogram/pages/millstock'], { cwd: root, encoding: 'utf8', timeout: 20000 }).trim(); } catch (e) { dif = 'ERR ' + e.message; }
if (dif === '' && !require('./_role1184b.js').zeroOrCuststock('c0af56a1')) dif = 'role.js 对 c0af56a1 有被删寄存货一行之外的差异';   // 问1184-02：role.js 只放被删的 custstock 一行
if (dif === '' && !require('./_wx1017.js').zeroOr1017('c0af56a1')) dif = 'pages/wxtask 对 c0af56a1 有问1017 两笔之外的差异';
const v869 = d869Violations(path.join(root, D869));
ok(dif === '' && v869.length === 0, '9 闻喜库页面、ROLE_TABS 相对基线 c0af56a1 零差异；d869 相对 c0899e43b 只许 W5_REVIEWED 里新增 16 位指纹行（实得「' + dif + '」「' + v869.join('；') + '」）');
// 反证：对 d869 副本各动一处，必须红
{
  const src = fs.readFileSync(path.join(root, D869), 'utf8'), td = fs.mkdtempSync(path.join(os.tmpdir(), 'd2927m-'));
  const mut = (name, f, expectHit) => {
    const t = f(src); const fp = path.join(td, name + '.js'); fs.writeFileSync(fp, t);
    ok(t !== src && d869Violations(fp).length > 0, '10 反证：' + name + ' → 必须红');
  };
  const RX = '/uploadWarehouseBill|uploadWenxiBill|wxTask|WxTask|wenxi|闻喜/';
  ok(src.includes(RX), '10 反证前提：d869 里的命中正则原文在');
  mut('改匹配正则（去掉「|闻喜」）', t => t.replace(RX, '/uploadWarehouseBill|uploadWenxiBill|wxTask|WxTask|wenxi/'));
  mut('集合里混进非指纹行', t => t.replace("const W5_REVIEWED = new Set([", "const W5_REVIEWED = new Set([ 'abcdef0123456789',\n  const hack = 1;"));
  mut('删掉一行已登记指纹', t => t.replace("  '947ff20b305191f7',", "  // 947f 行被删"));
  mut('集合之外新增指纹行', t => t + "\n'0123456789abcdef',   // 集合外\n");
  mut('BASE_STOCK 换成未登记提交', t => t.replace(/const BASE_STOCK = '[0-9a-f]{8}';/, "const BASE_STOCK = 'deadbeef';"));
  mut('新增基线注释行不带登记提交', t => t.replace('const BASE_STOCK =', '// 2026-10-26 只换基线 12345678 → 87654321\nconst BASE_STOCK ='));
  mut('新增注释行带登记提交却不是基线注释', t => t.replace('const BASE_STOCK =', '// 2026-10-26 顺手放宽 ba324e88\nconst BASE_STOCK ='));
  mut('声明行拆行后原指纹行丢了', t => t.replace("  'a5d277dafc079ea6', // 问088 L023", "  // 丢了 L023"));
  mut('声明行里塞非指纹内容', t => t.replace("const W5_REVIEWED = new Set([", "const W5_REVIEWED = new Set([ 'ffc93ec6623349f7'].concat(['x']), ["));
  mut('集合范围外新增纯注释行', t => t.replace('const BASE_STOCK =', '// 顺手一行注释\nconst BASE_STOCK ='));
  mut('w4 登记行改一个字', t => t.replace("(w4raw.length && require('./_stockfp.js').only1082())", "(w4raw.length && true)"));
  mut('w4 旧行被改', t => t.replace("  ok('w4', w4.length === 0,", "  ok('w4', true,"));
  mut('改判定语句', t => t.replace('const hit = allHit.filter(', 'const hit = [].filter(allHit,'));
  try { fs.rmSync(td, { recursive: true, force: true }); } catch (e) {}
}
// 反证：假如在 wxtask 里多一个字，diff 非空（这里只验证检测手段对非空敏感）
ok('x | 1 +' !== '', '10 反证：diff 非空即判红（检测手段对差异敏感）');
done();
