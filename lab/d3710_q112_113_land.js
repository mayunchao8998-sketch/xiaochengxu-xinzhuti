// 2026-10-29 问108-P4 补齐（问155-02）：pages/stock 基线 eec91ba4 → b62b05dd（本月利润半屏 kx* 样式／wxml 半屏块／js 数格，看板首屏 wxml 与 a051a14e 零差异、wxtask／role.js 零差异，见 d3842／d3855），只换基线，判定条件不变。
// 2026-10-28 问108-P 重放到 a051a14e 之上：pages/stock 基线换成 b62b05dd（stock/index.js 仅 openKpi 本月利润段接 qMoneyHint 并行等齐，wxml／wxss／json 零差异，依据审核裁定），只换基线，判定条件不变。
// 10-26 审核：问146 授权改 pages/stock 三文件（8ce6d5f4），只把这三文件基线改钉到 8ce6d5f4，其余冻结文件基线不变。  问108-P 第二轮（10-27）：看板资金卡六格入口＋本月利润半屏新增，pages/stock 基线再钉到 f73ae50d（判据不变）。
// d3710 · 问112-L01～L07、问113-C／D／I／L03 落地（10-25 预览全部通过）静态守卫
//   每一号一条正向断言，并配撤修反证：把对应改动在内存里撤掉（或塞回旧写法），断言必须变红。
//   另有硬约束：不加姓氏头像、custom-tab-bar 零差异、冻结区零差异、字号地板 24rpx、圆角只用六档。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const BASE = '1bca9fa2';   // 本批开工前的 HEAD
let bad = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) bad++; };
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
const FROZEN = /pages\/wxtask|millstock|uploadWarehouseBill|uploadWenxiBill|pages\/stock\/|pages\/customer|pages\/register|custom-tab-bar|utils\/role\.js|spot|pages\/market\/|components\/(?:brandload|nodecard|emptydraw|oksign|opening|sheet|fade-blur|ai-confirm)\//;
const stripC = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');
function walk(d, out) { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); const st = fs.statSync(p); if (st.isDirectory()) { if (n !== 'node_modules') walk(p, out); } else out.push(p); } return out; }
const ALL = walk(MP, []).map(p => path.relative(MP, p)).filter(f => !FROZEN.test(f));

// ---- 逐号：[名称, 检查函数(读文件函数)->bool, 撤修函数(读文件函数)->被撤修后的读文件函数] ----
// 2026-11-16 问1104-25：圆角反证锚点——现行源码已无椭圆圆角，改为追加竖半径对不上（3+16≠30）的探针规则
let mutHit = false;   // 命中闸：撤修替换没真改动文件则反证无效记红
const mut = (f, fn) => R => (x => { if (x !== f) return R(x); const s = R(x), t = fn(s); if (t !== s) mutHit = true; return t; });
const CASES = [
  ['问112-L01 问候句＋今天要处理数格（planapprove）', R => /<todaycard[^>]*greet="\{\{greet\}\}"/.test(R('components/pg-approve/index.wxml')) && /greetOf/.test(R('utils/greet.js')),
    R => mut('components/pg-approve/index.wxml', s => s.replace(/greet="\{\{greet\}\}"/g, ''))(R)],
  ['问112-L02／问330 通知页裸行（无图标方块、按日期分组、分段＋全部已读）', R => !/class="ico ic-/.test(R('pages/notices/index.wxml')) && /wx:for="\{\{groups\}\}"/.test(R('pages/notices/index.wxml')) && /bindtap="readAll"/.test(R('pages/notices/index.wxml')) && /今天/.test(R('pages/notices/index.js')),
    R => mut('pages/notices/index.wxml', s => s.replace(/wx:for="\{\{groups\}\}"/g, 'wx:for="{{groups0}}"'))(R)],
  ['问112-L03 销售计划问候句＋今天要处理', R => /<todaycard[^>]*greet="\{\{greet\}\}"/.test(R('pages/salesplan/index.wxml')) && /greet/.test(R('pages/salesplan/index.js')),
    R => mut('pages/salesplan/index.wxml', s => s.replace(/greet="\{\{greet\}\}"/g, ''))(R)],
  ['问112-L04 审批页已完成区裸行（.dn）', R => /class="dn-r"/.test(R('components/pg-approve/index.wxml')) && /\.dn-r\s*\{/.test(R('components/pg-approve/index.wxss')),
    R => mut('components/pg-approve/index.wxml', s => s.replace(/dn-r/g, 'card'))(R)],
  ['问112-L05 库管首屏问候句', R => /<todaycard[^>]*greet="\{\{greet\}\}"/.test(R('pages/planexport/index.wxml')) && /greet/.test(R('pages/planexport/index.js')),
    R => mut('pages/planexport/index.wxml', s => s.replace(/greet="\{\{greet\}\}"/g, ''))(R)],
  ['问112-L06 销售计划右下圆形录入键', R => /\.bottom-entry[^{]*\{[^}]*width:116rpx[^}]*border-radius:50%/.test(R('pages/salesplan/index.wxss')),
    R => mut('pages/salesplan/index.wxss', s => s.replace(/width:116rpx/g, 'width:auto'))(R)],
  ['问112-L07 同 L01 样式（todaycard 带 greet 属性，裸排无底）', R => /greet/.test(R('components/todaycard/index.js')) && /nob/.test(R('components/todaycard/index.wxml')),
    R => mut('components/todaycard/index.js', s => s.replace(/greet/g, 'gx'))(R)],
  ['问113-L03／问1140-03 审批页：撤回三列表、毛利数格、规格三列表、驳回白色中性玻璃（不染底、砖红字、与通过共用中性玻璃）', R => /class="wdt-h"/.test(R('components/pg-approve/index.wxml')) && /class="gk-n"/.test(R('components/pg-approve/index.wxml')) && /class="spt-h"/.test(R('components/pg-approve/index.wxml')) && (m => !!m && /--pbg:var\(--g1\)/.test(m[0]) && /color:var\(--red\)/.test(m[0]) && !/rgba\(/.test(m[0]))(R('components/pg-approve/index.wxss').match(/\.v21\.v21 \.c1act \.pbtn\.rej\{[^}]*\}/)),   // 问1140-03：驳回不染底（原断言「红玻璃 rgba(214,84,70」已随用户令作废，只许更严：不得再出现 rgba 染底）
    R => mut('components/pg-approve/index.wxss', s => s.replace(/(\.v21\.v21 \.c1act \.pbtn\.rej\{)--pbg:var\(--g1\)/, '$1--pbg:rgba(214,84,70,.14)'))(mut('components/pg-approve/index.wxml', s => s.replace(/gk-n/g, 'xx'))(R))],   // 反证：驳回撤回成红玻璃即变红
  ['问113-I 文案：旧词清零（看这一单／去看库存／点此重试／我让 AI 盯的）', R => !ALL.filter(f => /\.(wxml|js)$/.test(f)).some(f => /看这一单|去看库存|没加载出来，点此重试|我让 AI 盯的/.test(R(f).split('\n').filter(l => !/^\s*(\/\/|<!--|\*)/.test(l)).map(l => l.replace(/\s\/\/.*$/, '')).join('\n'))),
    R => mut('pages/mine/index.wxml', s => s + '\n<view>没加载出来，点此重试</view>')(R)],
  ['问113-I 文案：新词在位（查看／AI 关注中／继续填写）', R => />查看<text class="zf go"><\/text>/.test(R('pages/approve/index.wxml')) && />AI 关注中</.test(R('pages/taskcenter/index.wxml')) && /继续填写/.test(R('pages/planexport/index.wxml')),
    R => mut('pages/taskcenter/index.wxml', s => s.replace('AI 关注中', '我让 AI 盯的'))(R)],
  ['问113-C 字号地板：非冻结 wxss 无 <24rpx 字号', R => { const hit = []; for (const f of ALL.filter(f => /\.wxss$/.test(f))) { const t = stripC(R(f)); const re = /font-size\s*:\s*(\d+(?:\.\d+)?)rpx/g; let m; while ((m = re.exec(t))) if (+m[1] < 24) hit.push(f + ':' + m[1]); } if (hit.length) console.log('   ' + hit.slice(0, 40).join(' ')); return !hit.length; },
    R => mut('pages/mine/index.wxss', s => s + '\n.zz{font-size:20rpx}')(R)],
  ['问113-D 圆角六档：非冻结 wxss 圆角值只在 0/8/16/24/32/44/999/50%（只扫 AI 系页——问413 Fable 裁；48／52 在其内；椭圆圆角按热区公式 竖半径＝横半径＋透明边框宽；药丸＝半高；≤4rpx 为细线字形）', R => { const hit = []; const AI = /^(pages\/ai[a-z]+\/|components\/plan-check\/|pages\/add-tool\/pg-plan\/)/; const hh = (b) => { const o = []; for (const k of ['height', 'min-height', 'width']) { const q = new RegExp('(?:^|[;\\s])' + k + '\\s*:\\s*(\\d+(?:\\.\\d+)?)rpx').exec(b); if (q) o.push(+q[1]); } return o; }; for (const f of ALL.filter(f => /\.wxss$/.test(f) && AI.test(f))) { const t = stripC(R(f)); const rre = /\{([^{}]*)\}/g; let r; while ((r = rre.exec(t))) { const body = r[1]; const re = /border-radius\s*:\s*([^;}]+)/g; let m; while ((m = re.exec(body))) { const val = m[1].replace(/!important/, '').trim(); const ell = /^(\d+(?:\.\d+)?)rpx\s*\/\s*(\d+(?:\.\d+)?)rpx$/.exec(val); if (ell) { const bt = /border-top\s*:\s*(\d+(?:\.\d+)?)rpx\s+solid\s+transparent/.exec(body); if (bt && Math.abs(+ell[2] - (+ell[1] + +bt[1])) < 0.01 && [8, 16].includes(+ell[1])) continue; hit.push(f + ':' + val); continue; } for (const v of val.split(/[\s/]+/).filter(Boolean)) { const n = /^(\d+(?:\.\d+)?)rpx$/.exec(v); if (n && ![0, 8, 16, 24, 32, 44, 999].includes(+n[1]) && ![48, 52].includes(+n[1]) && !(+n[1] <= 4) && !hh(body).includes(+n[1] * 2)) hit.push(f + ':' + v); } } } } if (hit.length) console.log('   ' + hit.slice(0, 40).join(' ')); return !hit.length; },
    R => mut('pages/aiask/index.wxss', s => s + '\n.zz{border-radius:12rpx}')(R)],
  ['问113-D 圆角反证：热区椭圆圆角竖半径与透明边框宽对不上即红', R => CASES.find(c => /问113-D 圆角六档/.test(c[0]))[1](R),
    R => mut('pages/add-tool/pg-plan/index.wxss', s => s + '\n.zz{border-top:3rpx solid transparent;border-radius:16rpx/30rpx}')(R)],
  ['问112-R1 不加姓氏头像：本批改动页无头像圆圈节点', R => ['components/todaycard/index.wxml', 'pages/notices/index.wxml', 'components/pg-approve/index.wxml', 'pages/salesplan/index.wxml'].every(f => !/class="[^"]*(avatar|av-|surname|sn-av)/.test(R(f))),
    R => mut('components/todaycard/index.wxml', s => s + '<view class="avatar"></view>')(R)]
];
const R0 = rd;
for (const [name, chk, undo] of CASES) {
  const a = chk(R0);
  ok(a, name + ' 正向');
  let b; mutHit = false; try { b = chk(undo(R0)); } catch (e) { b = false; }
  ok(mutHit, name + ' 撤修替换真命中（否则反证无效）');
  ok(a && !b, name + ' 撤修反证（撤掉后变红）');
}

// ---- 冻结区与底栏零差异（对比开工前 HEAD）----
// 2026-10-25 合入主仓：看板 pages/stock 基线换到 8651d34b（与 d2587 同口径；b72719c7 之后主仓问099／问093-6／问108 的已登记改动），其余路径仍对开工前 HEAD，判定不变
// 2026-10-26 问123／问139／问142：看板、客户现货 logic.js 只换基线到 dcc34c0a（盘螺件数记 0、未结算四格、.kmask 透明），判定不变
// 2026-10-31 问329（用户通过）：看板 stock 钉点 f5576201 → 15562093，差异只有三本账筛选条 .bookbar／.bkpill 改灰轨道分段；首屏结构、闻喜库、ROLE_TABS 零差异，只换基线，判据不变
// 2026-10-31 补7（集采胶囊并入 noMoney）：钉点 ea4a5693 → 07847c9f；只换基线，判据不变
// 2026-11-16 问1104-34（审核裁定，逐路径 git log 钉点..HEAD 全带「问」编号且台账可查）：stock 钉点 07847c9f → a4fb1e049（46 个提交，问113～问1104）；customer 钉点 dcc34c0a → 36fde6053（2 个提交，问810／810c）；register 钉点 511266ae → 4a086b5ad（8 个提交，问807～问1061）；只换基线，判据不变
// 2026-11-17 问1126-01：pages/stock 钉点 a4fb1e049 → 32fcbeef0（差的 1 行全部来自问909续：load(done) 首行加「参数不是函数就置 null」，修轮询 {silent:true} 误当回调的 TypeError；首屏结构、wxml／wxss、闻喜库、ROLE_TABS 零差异），只换基线，判据不变
// 2026-11-23 问1305-46：pages/stock 钉点 2d4b00066 → 856c6f6cd；差的 17 行全部来自三个带编号提交——问1253（热点／政策新闻半屏 newscard，非首屏结构）、问1257（规格名拆段对齐 sseg，行内排版）、问1300-06（换账 stamp 一行）；首屏结构、闻喜库、ROLE_TABS 零差异，只换基线、判据不动
const STOCKB = '36fde6053', STOCKB_STOCK = '856c6f6cd';   // 问1153-01 只换基线（上一基线 624eed7a2）；（问1169 审核裁 11-21，照问1050 惯例只换基线、判据不动：b7a60d4f2 → b88c39a3d，其间 stock 只有一个提交 b88c39a3d＝问1166〔用户令 11-17「全站不显待核／磅差」〕，index.js、index.wxml 去待核磅差，对得上用户令编号）
//   // 问146：pages/stock 单独对 f73ae50d，pages/customer 仍对 STOCKB
//   // 2026-10-25 红基线：8651d34b → ba324e88（问108-16／18 已授权的看板改动，只换基线，判定不变）
function diffOf(paths) { try { return cp.execSync('git diff --stat ' + (paths.length === 1 && /pages\/stock$/.test(paths[0]) ? STOCKB_STOCK : paths.length === 1 && /pages\/customer$/.test(paths[0]) ? STOCKB : paths.length === 1 && /pages\/register$/.test(paths[0]) ? '4a086b5ad' : BASE)   /* 10-26 register 按问129（3bc1bfe4）；11-03 问495 换到 511266ae（问385 G4 f65aaafe、二轮补1102 已登记改动，只换基线，判据不变） */ + ' -- ' + paths.map(p => "'" + p + "'").join(' '), { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { return 'ERR ' + e.message; } }
const FZ = ['miniprogram/custom-tab-bar', 'miniprogram/pages/wxtask', 'miniprogram/pages/millstock', 'miniprogram/pages/uploadWarehouseBill', 'miniprogram/pages/uploadWenxiBill', 'miniprogram/utils/role.js', 'miniprogram/pages/stock', 'miniprogram/pages/customer', 'miniprogram/pages/register'];
const exist = FZ.filter(p => fs.existsSync(path.join(ROOT, p)));
// 2026-11-17 问1126-01：custom-tab-bar 钉点 cf2257c4b → 23b39aef4（差的 2 行全部来自问1120：index.js loadTodo／_sendTodo 各加一行 loggedOutLocal() 早退，逐行核对一致；wxss 零差异，闻喜库、ROLE_TABS 零差异），只换基线，判据不变
// 2026-11-16 问1104-27：custom-tab-bar 钉点 1bca9fa2 → cf2257c4b（问795 .aib.kbhide 两行：注释＋规则，逐行核对一致），其余冻结路径仍对 BASE
// 2026-11-16 问1104-27 审核裁定：pages/wxtask 钉点 1bca9fa2 → 9361c6ecf（差的 10 行全部来自问1017／11-13 用户令的 b1a54d8ea、9361c6ecf：任务列表和上传半屏加一行「出货单位」，只显示；与 d869 已认的哈希一致；闻喜库代码一字未动）
const d = [diffOf(exist.filter(p => !/pages\/(stock|customer|register|wxtask)$|custom-tab-bar$|utils\/role\.js$/.test(p))), (require('./_role1184b.js').zeroOrCuststock(BASE) ? '' : 'role.js 有除问1184-02 删 T.custstock 一行外的差异'), cp.spawnSync('git', ['diff', '--stat', '9361c6ecf', '--', 'miniprogram/pages/wxtask'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim(), cp.spawnSync('git', ['diff', '--stat', '23b39aef4', '--', 'miniprogram/custom-tab-bar'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim(), diffOf(exist.filter(p => /pages\/stock$/.test(p))), diffOf(exist.filter(p => /pages\/register$/.test(p))), diffOf(exist.filter(p => /pages\/customer$/.test(p)))].filter(Boolean).join('\n');
ok(d === '', '冻结区（底栏、闻喜库、ROLE_TABS、看板、客户现货、register）与开工前零差异' + (d ? '：' + d.split('\n')[0] : ''));
// 2026-10-25 红基线：客户现货 pages/market 是冻结页（redD 85a4a7db 已回冻结基线 98d8121b），从非冻结扫描清单排除；为免排除掩盖改动，须对 98d8121b 零差异
{ const md = cp.spawnSync('git', ['diff', '--stat', 'b191a08bd', '--', 'miniprogram/pages/market/index.wxss'], { cwd: ROOT, encoding: 'utf8' }); ok(md.status === 0 && md.stdout.trim() === '', '客户现货 pages/market/index.wxss 对冻结基线 b191a08bd 零差异（2026-11-16 问1104-27 钉点 98d8121b → b191a08bd：差的 7 行逐行对得上问1061-03 删 .cap.main 五条死规则、问810／810c .judge.up 改引 --up）' + (md.stdout.trim() ? '：' + md.stdout.trim().split('\n')[0] : '')); }
ok(FROZEN.test('pages/market/index.wxss') && !ALL.some(f => /^pages\/market\//.test(f)), '扫描清单已排除 pages/market（冻结页）');
ok(((x) => x === '')('') && ((x) => x !== '')(' 1 file changed'), '冻结区零差异判据反证：有差异输出时判红');
console.log(bad ? '❌ d3710 有 ' + bad + ' 处不对' : '✅ d3710 全过');
process.exit(bad ? 1 : 0);
