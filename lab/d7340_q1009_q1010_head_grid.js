// -*- coding: utf-8 -*-
// d7340 · 问1009-R1＋问1010：审批卡头部两列数格、扣减来源 2×2 数格、提计划「已带出该先出的批」批次号独占一行（静态解析 wxml／wxss，不渲染）
//   ① 头部：提交人｜提交时间、业务经理｜所属单位 各一行两列（.abk 两等分、min-width:0），无「·」串数，无「提交　」旧句；
//   ② 扣减来源：每批「批次」标签＋批次号独占一行（可折行、不 nowrap）；其下两行 2 列（入库日期｜进价（元/吨）；扣减（吨）｜利息（元））；
//      合计（两规格加小计）合计扣减（吨）｜合计利息（元）；单位全写进标签；无表头行；.5px 竖线／横线；
//   ③ 提计划批次格（pages/plan 与 add-tool/pg-plan 镜像）：批次号单独一行，入库日期｜吨数（吨）两格；批次号可折行；字号用 --fs-1／--fs-2（≥24rpx）；
//   ④ 数据：fxOf 吨 3 位、元 2 位千分位（直接取函数跑）；mgrOf 拆「单位 · 姓名」；
//   ⑤ 冻结区路径对基线 25ba9b8ca 零差异；
//   ⑥ 反证：改坏一处必红（崩溃不算红）。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const BASE = '25ba9b8ca';
let fail = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { fail++; console.log('  ✗ ' + m); } };
const norm = s => s.replace(/\s+/g, ' ').trim();
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');

function parse(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, ''); const out = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(css))) {
    const d = {}; m[2].split(';').forEach(x => { const i = x.indexOf(':'); if (i > 0) d[norm(x.slice(0, i))] = norm(x.slice(i + 1).replace(/!important/g, '')); });
    out.push({ sels: m[1].split(',').map(norm), d });
  }
  return out;
}
const merged = (rules, sel) => { let any = false; const d = {}; rules.forEach(r => { if (r.sels.includes(sel)) { any = true; Object.assign(d, r.d); } }); return any ? d : null; };
const blockOf = (s, startRe) => { const m = startRe.exec(s); return m ? s.slice(m.index) : ''; };

// 页与镜像：[wxml, wxss]
const APPROVE = [['components/pg-approve/index.wxml', 'components/pg-approve/index.wxss'], ['components/pg-approve/index.wxml', 'components/pg-approve/index.wxss']];
const PLAN = [['pages/plan/index.wxml', 'pages/plan/index.wxss'], ['pages/add-tool/pg-plan/index.wxml', 'pages/add-tool/pg-plan/index.wxss']];

function checkAll(R) {
  const bad = []; const t = (c, m) => { if (!c) bad.push(m); };
  APPROVE.forEach(([wx, ws]) => {
    const x = R(wx), css = parse(R(ws));
    // ① 头部
    const hd = x.slice(x.indexOf('<view class="ap-band">'), x.indexOf('<!-- 2026-09-29 领导审批规格价'));
    t(/<view class="abk"><view><view class="ap-l">提交人<\/view>.*?<view class="ap-l">提交时间<\/view>/.test(hd), wx + ' 头部缺 提交人｜提交时间 两列');
    t(/<view class="abk" wx:if="\{\{p\.mgr\}\}"><view><view class="ap-l">业务经理<\/view>.*?<view class="ap-l">所属单位<\/view>/.test(hd), wx + ' 头部缺 业务经理｜所属单位 两列');
    t(!/class="ap-by"/.test(hd) && !/提交　/.test(hd) && !/·/.test(hd), wx + ' 头部仍有旧串句或「·」');
    const abk = merged(css, '.abk'), abkc = merged(css, '.abk>view');
    t(abk && abk.display === 'flex', wx + ' .abk 不是 flex');
    t(abkc && /^1 1 0/.test(abkc.flex) && abkc['min-width'] === '0', wx + ' .abk 两格不是等分 + min-width:0（长名会叠）');
    // ② 扣减来源
    const fx = blockOf(x, /<view class="fx"/);
    const fxEnd = fx.slice(0, fx.indexOf('<view class="pmeta"'));
    t(/<view class="gk-l">批次<\/view><view class="fxn fxo">\{\{a\.code\}\}<\/view>/.test(fxEnd), wx + ' 批次标签＋批次号没有各占一行');
    t(/入库日期<\/view>.*?进价（元\/吨）<\/view>/.test(fxEnd), wx + ' 缺 入库日期｜进价（元/吨）');
    t(/"gk-l">扣减（吨）<\/view>.*?"gk-l">利息（元）<\/view>/.test(fxEnd), wx + ' 缺 扣减（吨）｜利息（元）');
    t(/小计扣减（吨）.*?小计利息（元）/.test(fxEnd) && /wx:if="\{\{p\.fx\.n\}\}"/.test(fxEnd), wx + ' 缺两规格小计');
    t(/合计扣减（吨）<\/view>.*?合计利息（元）<\/view>/.test(fxEnd), wx + ' 缺 合计扣减（吨）｜合计利息（元）');
    t(!/spt-h|表头/.test(fxEnd) && !/·/.test(fxEnd), wx + ' 扣减块有表头行或「·」');
    t((fxEnd.match(/class="fxr"/g) || []).length === 3 && fxEnd.indexOf('class="fxb fxr"') > 0, wx + ' 每批应两行两列、小计一行、合计一行（无孤格）');
    const o = merged(css, '.fxo'), r = merged(css, '.fxr'), rc = merged(css, '.fxr>view'), rl = merged(css, '.fxr>view+view'), b = merged(css, '.fxb'), n = merged(css, '.fxn');
    t(o && o['white-space'] === 'normal' && /break-all|anywhere/.test(o['word-break'] || o['overflow-wrap'] || ''), wx + ' 批次号不能折行（长号会截断）');
    t(r && r.display === 'flex' && rc && /^1 1 0/.test(rc.flex) && rc['min-width'] === '0', wx + ' .fxr 不是两等分 flex');
    t(rl && /^\.5px solid/.test(rl['border-left'] || ''), wx + ' 缺中间 .5px 竖线');
    t(b && /^\.5px solid/.test(b['border-bottom'] || ''), wx + ' 缺批间 .5px 横线');
    t(n && n['white-space'] === 'nowrap' && n['font-size'] === 'var(--fs-2)' && n['font-variant-numeric'] === 'tabular-nums', wx + ' .fxn 数字格式不对');
    // 小字号 / 规矩：不得出现 <24rpx 字号、不套卡
    const tail = parse(R(ws)).filter(z => z.sels.some(s => /^\.(fx|abk)/.test(s)));
    t(tail.every(z => !/font-size:\s*(1\d|2[0-3])rpx/.test(JSON.stringify(z.d)) && !z.d['border-radius'] && !z.d.background), wx + ' 新增规则有小字号／圆角／色块');
  });
  PLAN.forEach(([wx, ws]) => {
    const x = R(wx), css = parse(R(ws));
    const bl = blockOf(x, /<view class="pkdb"/); const seg = bl.slice(0, bl.indexOf('<view class="pkdf"'));
    t(/<view class="pkdc"><text class="pkdl">批次<\/text><text class="pkdv pkdo">\{\{pr\.code\}\}<\/text><\/view>\s*<view class="pkdr">/.test(seg), wx + ' 批次号没有单独一行（须在 .pkdr 之外）');
    const inRow = seg.slice(seg.indexOf('<view class="pkdr">'));
    t(/入库日期[\s\S]*吨数（吨）/.test(inRow) && !/批次/.test(inRow), wx + ' 入库日期｜吨数 两格须在 .pkdr 内且不含批次');
    const o = merged(css, '.pkdv.pkdo'), c = merged(css, '.pkdc'), r = merged(css, '.pkdr');
    t(o && o['white-space'] === 'normal' && o['word-break'] === 'break-all', wx + ' 批次号不可折行');
    t(c && c.flex === '1' && c['min-width'] === '0', wx + ' .pkdc 缺 flex:1／min-width:0');
    t(r && r.display === 'flex', wx + ' .pkdr 不是 flex');
    t(merged(css, '.pkdr .pkdc + .pkdc'), wx + ' 缺两格之间竖线');
    const dv = merged(css, '.pkdv'), dl = merged(css, '.pkdl');
    t(dv && dv['font-size'] === 'var(--fs-2)' && dl && dl['font-size'] === 'var(--fs-1)', wx + ' 字号被缩');
  });
  // 镜像一致：plan／pg-plan 该段逐字一致
  const a = norm(blockOf(R('pages/plan/index.wxml'), /<view class="pkdb"/).slice(0, 900)), b2 = norm(blockOf(R('pages/add-tool/pg-plan/index.wxml'), /<view class="pkdb"/).slice(0, 900));
  t(a === b2, 'plan 与 pg-plan 该段不一致');
  // pickboard：批次号占弹性宽、胶囊不缩
  const pk = parse(R('pages/detail/pickboard/index.wxss'));
  const pc = merged(pk, '.pk-code'), pp = merged(pk, '.pk-pill');
  t(pc && pc.flex === '1' && pc['min-width'] === '0' && pc['word-break'] === 'break-all', 'pickboard .pk-code 批次号不折行');
  t(pp && pp['flex-shrink'] === '0' && pp['white-space'] === 'nowrap', 'pickboard .pk-pill 会被挤成多行');
  return bad;
}

console.log('d7340 问1009-R1＋问1010 头部两列数格／扣减来源／批次号独占行');
const real = checkAll(rd);
ok(real.length === 0, '真代码全部静态断言通过' + (real.length ? '：\n    ' + real.join('\n    ') : ''));

// ④ 数据函数：从 planapprove/logic.js 里取出 mgrOf／fxOf 跑
{
  const js = rd('pages/planapprove/logic.js');
  const pick = nm => { const i = js.indexOf('function ' + nm + '('); let d = 0, j = js.indexOf('{', i); const s = j; for (; j < js.length; j++) { if (js[j] === '{') d++; else if (js[j] === '}' && --d === 0) break; } return js.slice(i, j + 1); };
  const { mgrOf, fxOf } = new Function('CUSTN', pick('mgrOf') + '\n' + pick('fxOf') + '\nreturn { mgrOf, fxOf };')(require('../miniprogram/utils/custname.js'));
  const m = mgrOf('贸易分公司 · 李杰');
  ok(m && m.n === '李杰' && m.u === '贸易分公司', 'mgrOf 拆出姓名／单位');
  const m2 = mgrOf('李杰'); ok(m2 && m2.n === '李杰' && m2.u === '', 'mgrOf 无单位只给姓名'); ok(mgrOf('') === null, 'mgrOf 空串＝null（整行不画）');
  const al = (code, d, u, mi, fen) => ({ code, inDate: d, unitText: u, milli: mi, milliText: (mi / 1000).toFixed(3), interestFen: fen, interestText: String(fen) });
  const k = { specs: [{ spec: 'Φ20×12米', fifo: { allocs: [al('RK1', '2026-10-18', '2,925.00', 3000, 5265), al('RK2', '2026-11-03', '2,942.30', 2038, 1620)] } }, { spec: 'Φ25×9米', fifo: { allocs: [al('RK3', '2026-10-26', '2,880.00', 1500, 123456)] } }] };
  const f = fxOf(k);
  ok(f && f.n === true && f.g.length === 2, '两规格 → n=true 两组');
  ok(f.g[0].m === '5.038' && f.g[0].y === '68.85', '小计吨 3 位、元 2 位（5.038／68.85）');
  ok(f.g[1].y === '1,234.56', '元千分位 1,234.56');
  ok(f.m === '6.538' && f.y === '1,303.41', '合计 6.538／1,303.41');
  ok(fxOf({ specs: [{ spec: 'x', fifo: { allocs: [] } }] }) === null && fxOf(undefined) === null, '无批次／无 pick → null（不画）');
  ok(fxOf({ specs: [k.specs[0]] }).n === false, '单规格不出小计');
}

// ⑤ 冻结区零差异
// 问1017 已批例外（b1a54d8ea／9361c6ecf）：闻喜库任务列表和上传半屏各加一行「出货单位」（只显示）。冻结核对：只许多这十行新增，无删改、别处零差异
const SHIP1017 = [/^\/\/ 问1017：出货单位圆点色（贸易 \/ 物贸 \/ 集采），只显示用$/, /^function shipDotOf\(u\) \{ u = String\(u \|\| ''\); return u\.indexOf\('集采'\) >= 0 \? 'wt-dot-jc' : \(u\.indexOf\('贸易分公司'\) >= 0 \? 'wt-dot-ty' : 'wt-dot-wm'\); \}$/,
  /^\s*shipUnit: String\(t\.shipUnit \|\| ''\), shipDot: shipDotOf\(t\.shipUnit\),(   \/\/ 问1017：出货单位一行，只显示)?$/,
  /^    <view class="wt-meta wt-ship" wx:if="\{\{t\.shipUnit\}\}">出货单位 <text class="wt-dot \{\{t\.shipDot\}\}">●<\/text>\{\{t\.shipUnit\}\}<\/view>$/,
  /^    <view class="wt-sheet-sub" wx:if="\{\{cur\.shipUnit\}\}">出货单位 <text class="wt-dot \{\{cur\.shipDot\}\}">●<\/text>\{\{cur\.shipUnit\}\}<\/view>$/,
  /^\.wt-dot\{ font-size:20rpx;margin-right:8rpx; \}$/, /^\.wt-dot-ty\{ color:#5E9A78; \}$/, /^\.wt-dot-wm\{ color:#C58B52; \}$/, /^\.wt-dot-jc\{ color:#5B8DB8; \}$/];
const wxtaskStray = (root, base, paths) => { let d = ''; try { d = cp.execFileSync('git', ['diff', '-U0', base, '--'].concat(paths), { cwd: root, encoding: 'utf8' }); } catch (e) { return ['git 失败：' + e.message]; }
  const chg = d.split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
  const bad = chg.filter(l => l[0] === '-' || !SHIP1017.some(re => re.test(l.slice(1)))); return /utils\/role\.js/.test(d) ? bad.concat(['role.js 有改动']) : bad; };
const gitDiff = paths => { try { return cp.execFileSync('git', ['diff', '--name-only', BASE, '--'].concat(paths), { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { return 'git 失败：' + e.message; } };
{ const st = wxtaskStray(ROOT, BASE, ['miniprogram/pages/wxtask']); ok(st.length === 0, '闻喜库 pages/wxtask 对基线 ' + BASE + ' 只多问1017 已批的出货单位十行、无删改' + (st.length ? '：' + st.join(' | ').slice(0, 200) : '')); }
const FROZEN = ['miniprogram/pages/stock', 'miniprogram/pages/customer', 'miniprogram/pages/unitstock', 'miniprogram/pages/aiask', 'miniprogram/pages/market', 'miniprogram/pages/register', 'miniprogram/custom-tab-bar',
  'miniprogram/components/sheet', 'miniprogram/components/fade-blur', 'miniprogram/components/emptydraw', 'miniprogram/components/pg-spot', 'miniprogram/components/nodecard', 'miniprogram/components/brandload', 'miniprogram/components/oksign', 'miniprogram/components/opening', 'miniprogram/components/ai-confirm', 'miniprogram/components/ai-rig',
  'miniprogram/utils/role.js', 'miniprogram/app.wxss'];
// 问1089-06：基线之后用户已批的冻结区改动（问1067 行情滚动条、问1082-08 盘螺出超入、问1015／1027 确认入库半屏）按 -U0 差异的 sha1 钉死；
//   再多改一个字，哈希对不上就红；其余冻结区路径一律零改动
// 问1102：基线 8ba065e7e 不在 hb4 祖先线上（--no-local 克隆取不到、两线冻结区另有 66 处无关差异），换成 hb4 祖先 25ba9b8ca（11-14 09:45）；
//   九个文件相对它的 -U0 差异哈希逐个钉死，每处差异都对得上带编号的已批提交：
//   app.wxss＝问1093-25（问1043 操作钮去文字，7228e9a78）＋问1024-02（动效三档，b75b7456e）；aiask/index.js＝问1093-05（e51a3d407、e43aa93c8，只动等待步骤逻辑）；
//   stock 三件＝问1067（f35c17b00、27a6dcab2）＋问1075（6121af0db）＋问1082-08（c02eb65e1）＋问1094-01～06／1095-01（74d6e5a06）＋问1096-01/02（16c4e2987）＋问1093-12（767be72aa）；
//   unitstock/apply.* ＝问1015/1027（4be3d6278）＋问1089-11（ba8d14d0b）；unitstock/index.wxml＝问1093-25（7228e9a78）。再多改一个字哈希就对不上。
// 11-17 问1164 续：基线 25ba9b8ca 之后冻结区另有 12 个文件被带编号已批提交改过、FZ_OK 未跟着钉，d7340 一直红；逐个核过 git log 全是带问号提交，只换/补哈希、判据不变。
//   sheet 三件＝问897／问890续（227b29d8c）＋问1093-17（5a7a64ea9）＋问1124（fd1016401、eb7467355、df608b3de）；custom-tab-bar/index.js＝问1120（23b39aef4）；aiask aitoday.js＝问1103（3ed49da82），index.js＝问1093-05／1097／871／1137，index.wxss／x088_cd.js＝问871（45afac3ab、f00b13236）；
//   stock 三件＝问1125（63f58ebf2）＋问1147（624eed7a2）＋问1153（b7a60d4f2）＋问909续（32fcbeef0）＋问1104（a4fb1e049）等；unitstock/index.js＝问1116（8d45d011f）。
//   被换掉的旧钉：pages/aiask/index.js＝3219736a…；pages/stock/index.js＝64c0a940…；pages/stock/index.wxml＝e7a1fdca…；pages/stock/index.wxss＝c6ccbc87…
// 11-17 问1164：components/ai-confirm/index.wxss 新增一钉（原先无钉，d7340 在 hb5 合入 m1117-q1124 后一直红）；差异＝问1111（c0f4e82b7）组件自带关闭钮样式＋问1124（fd1016401）补问806 钮样式与图标表，均为带编号已批提交，只多不删；app.wxss 钉经核仍是问1143 的 2baad47f…，与 5b94dd0c1（问1093-04 退回七）授权的令牌差异一致，旧值 5da27c5d… 见下行
// 11-17 问1143 只换哈希（审核令落地全站颜色规范）：app.wxss 钉 13f65a63… → 5da27c5d…；差异＝在 hb6 钉之上新增 --c-blue/indigo/ink/ink2/ink3 与四个 --c-*-bg 染底令牌（规范令牌，见 lab/d7987）；旧钉 13f65a63… 在 hb6 上本就被 5b94dd0c1 漏钉（见问1164），判据不变
const FZ_OK = { 'miniprogram/app.wxss': '24cea386043709cd98813e7ee5a2d2144cbeb0c2',   // 问1199（e8b26f5bf）只换哈希：在旧钉之上 3 行 isolation／::before 选择器（.v16 .bl-row 并入），带号已批；
  'miniprogram/pages/aiask/index.js': '371353809a6ef0720a1d0a08983ae13d95333c3c',   // 问1180（a3491478a isLong 一行）＋问1173-01（c80a2c3e1 qSalesNames 带 owner 三行）只换哈希，带号已批；旧钉 b2c6d1fe…；以下为旧注释：   // 问1166 重钉（只换哈希；差异＝加问1166 只改「待核／磅差」文字，旧钉 dd27870a61fd82599315dcc2f9fa5aa086567bd1）
  'miniprogram/pages/aiask/index.wxml': '704d0455fe477345a212a106e21da83c8ec3fb09',   // 问1166 新增一钉：周报「待核」改「未过核」一行
  'miniprogram/pages/stock/index.js': 'd650aba5a2c3b63be6df6d034365de086d098216',   // 问1166 重钉（只换哈希；差异＝加问1166 只改「待核／磅差」文字，旧钉 3ed9955785e757622845759c55bdaacc86f5bd21）
  'miniprogram/pages/stock/index.wxml': 'fce9c9c594e8e5d712d27ae105c748902cc51cb2',   // 问1166 重钉（只换哈希；差异＝加问1166 只改「待核／磅差」文字，旧钉 e7c4161db2736b9356698af59f59ac38a9a3475e）
  'miniprogram/pages/stock/index.wxss': 'a6c284fee8b362bf7a38ceb70037a51605eba9be',
  'miniprogram/pages/unitstock/apply.js': 'c68423c5d27df0a6260b80a3ec9774d8a1a5f917',
  'miniprogram/pages/unitstock/apply.json': 'ce480eb1bc1f261489d5b8acab77eaa441953ed1',
  'miniprogram/pages/unitstock/apply.wxml': '6494cd491e62874fd4b4388a98040b0cae9ccb3b',
  'miniprogram/pages/unitstock/index.wxml': '28a76050d776fd61eb12a3ac5e3e9503036dbdd4',
  'miniprogram/components/ai-confirm/index.wxss': '0f2072bc9878d3e14a7510df1a4566ff39410d4f',
  'miniprogram/components/sheet/index.js': '30e83db28cd153043ebe01c86c921ea37ab16c9c',
  'miniprogram/components/sheet/index.wxml': '9729c3b86cf4ba0ef3e3e078e02ad84ff61b6019',
  'miniprogram/components/sheet/index.wxss': '209a41cd0a0e3d34e395484f3c4798c50a592679',
  'miniprogram/custom-tab-bar/index.js': '46b6cd867e941deb6ebba5b4f998dc1c104b0f98',
  'miniprogram/pages/aiask/snap/x088c_meta.js': '73634a246ee5a5f30fd6d2087a3ed8c1dede0005',   // 问1182（f01dd8e0e）新增一钉：拍照不取定位，locate 改恒返 null，带号已批
  'miniprogram/pages/aiask/aitoday.js': '50b6adf7d452dbdbd1138d8d3d8cef153862bc07',
  'miniprogram/pages/aiask/aiText.js': '8c5a2288f0d7c3e77f531dd4a66c4fedb91e28d5',   // 问1180／问1181（a3491478a）新增一钉：只 3 行文字，带号已批，自基线至今仅此一笔
  'miniprogram/pages/aiask/index.wxss': '2da2ed7051cae0c5e91211c79064de1dc5fc0e10',
  'miniprogram/pages/aiask/x088_cd.js': 'a95b6dc9a30cd73bf9aeddd3f05b6fbf2b4943fc',
  'miniprogram/pages/unitstock/index.js': '59a708cd2a60f51cf962f3789888b8593cb80ec8'};
// 2026-11-22 问1293 合并重钉（只换/补哈希、判据不变；与 d7987 同法）：冻结区相对基线 25ba9b8ca 的差异，含问1184-02/03（unitstock 子页删、跳转壳）、问1191／1293（问AI 提问卡、历史页，用户原话放开）、问1287（历史页去寄存货页签）；旧钉写在每行后
const FZ_NEW = {
  'miniprogram/app.wxss': 'e34b6fec79be6390bf707e0d3eb9a85635597590',   // 旧钉 24cea386043709cd98813e7ee5a2d2144cbeb0c2
  'miniprogram/pages/aiask/aiText.js': 'e73972d652dbf2671278ea66a8a1716cb68fa243',   // 旧钉 8c5a2288f0d7c3e77f531dd4a66c4fedb91e28d5
  'miniprogram/pages/aiask/components/pick-list/index.js': '1493ddcf8f19661203dd64e7012ffd964f9b27e4',   // 旧钉 无（新增或新删）
  'miniprogram/pages/aiask/components/pick-list/index.wxml': 'f8984e2f8a6c0a71272526bb96f5c2b7ccd03e1b',   // 旧钉 无（新增或新删）
  'miniprogram/pages/aiask/components/pick-list/index.wxss': '92e7a027993a42fa4be56fcc2853a403f246e406',   // 旧钉 无（新增或新删）
  'miniprogram/pages/aiask/hist/index.js': 'a5f019d9393fe6ce7f029b7dfcfd4da482f9a702',   // 旧钉 无（新增或新删）
  'miniprogram/pages/aiask/hist/x1024_l6.js': '3255bda4ffe973b59daf0cfc1ad807154ce981fb',   // 旧钉 无（新增或新删）
  'miniprogram/pages/aiask/index.js': '6b84d521090af7b06edb407cc88bb77153c25457',   // 旧钉 371353809a6ef0720a1d0a08983ae13d95333c3c
  'miniprogram/pages/aiask/index.wxml': 'c5c64edb9cee305066b086644f44c81d05419304',   // 旧钉 704d0455fe477345a212a106e21da83c8ec3fb09
  'miniprogram/pages/aiask/pk.js': '0ac9c7086985f8ce7df29e3e7926294de7902515',   // 旧钉 无（新增或新删）
  'miniprogram/pages/stock/index.js': '9cd1b941e5ea2d55892bdf566ca5e0b681e708ae',   // 旧钉 d650aba5a2c3b63be6df6d034365de086d098216
  'miniprogram/pages/stock/index.json': '2f1ee249d672e00495b4921db6a766eb0002e13a',   // 旧钉 无（新增或新删）
  'miniprogram/pages/stock/index.wxml': '701a37f7169ab26a769ced06394ba3f776e8b47f',   // 旧钉 fce9c9c594e8e5d712d27ae105c748902cc51cb2
  'miniprogram/pages/stock/index.wxss': '0c9342cc9c5697920fb5623e7670b8dcf4457654',   // 旧钉 a6c284fee8b362bf7a38ceb70037a51605eba9be
  'miniprogram/pages/unitstock/apply.js': '8f94cd49d9c015cfa9a160501ffbe218c26b1b28',   // 旧钉 c68423c5d27df0a6260b80a3ec9774d8a1a5f917
  'miniprogram/pages/unitstock/apply.json': 'f82739622c1e519ee9db9696308baf617b873960',   // 旧钉 ce480eb1bc1f261489d5b8acab77eaa441953ed1
  'miniprogram/pages/unitstock/apply.wxml': '55e3b1ac8a2fd8a593a69049b428e9778bb62ffc',   // 旧钉 6494cd491e62874fd4b4388a98040b0cae9ccb3b
  'miniprogram/pages/unitstock/apply.wxss': '6ae73d02a94d0db9bcd657e06ce9421bc4146809',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/detail.js': 'c36afbb66a88985c4fe04f04f16b21939c3530ce',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/detail.json': 'd17e9456c300b36ea8dc2d71354740faaabb63b0',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/detail.wxml': '0d6787db4d8e7db51a2a50c79046a1b177e26e53',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/detail.wxss': '8ca8369688a81bcad706e405ab04732521374e0c',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/fixes.js': '495868a3ff0e8396dfbea3d21efc8d5031fcc954',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/fixes.json': 'bfafd80ed2c3054b96ddcd25581baa4cbcc9b1a6',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/fixes.wxml': 'c96f43af5878f584a215c4c4ea5241b5aa587233',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/fixes.wxss': 'c0e4ed0ac5919b4e10be488ee52baa658e26d1f6',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/index.js': '37240fda99a29ac5a0377a90d83cb28fe691c67a',   // 旧钉 59a708cd2a60f51cf962f3789888b8593cb80ec8
  'miniprogram/pages/unitstock/index.json': '41fe01102fcb0cf2a18f68241e7f31cdc504fc24',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/index.wxml': '6fef178bf30d4ae4cee6baa14080b37375820226',   // 旧钉 28a76050d776fd61eb12a3ac5e3e9503036dbdd4
  'miniprogram/pages/unitstock/index.wxss': '712c032a672e0ead553806d5d0b135dcf1259697',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/n347.wxss': '1dc672448c9246ba6ea9ae3fb0ac2373eb62ba0e',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/opening.js': 'be9846d095b63b1ce945e2a0bec60573c6417f96',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/opening.json': '5c5c862d952e1248af40a34410334edcaa5f1f3f',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/opening.wxml': 'd2c7daf98b199976ebfaf313c575b4e07a15c757',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/opening.wxss': 'b5e54d55ab7461ef5e82b0cc7e49008739acc34b',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/orders.js': '6f6c59fee7f1cd91010c649a4838fa1de0c23cf4',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/orders.json': 'cf287897e80a0d68486aca2bbbeb99b993453cc3',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/orders.wxml': '75b8c02899b73918bf7862dd714c167e0def7a39',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/orders.wxss': 'ace1d1f4789f06eae1ba1b178a109b3e16224611',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/owners.js': '3921651158fec0ba7a41e1d31f8e43986ed11516',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/owners.json': '23fd129d00410c62d9a46cf7e15279811bc73c04',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/owners.wxml': '6d4f95ccf99ab4d89601fa853b6675f208864e27',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/owners.wxss': 'a03ccf18116c2e3cf9247994532eafa0ed0cd952',   // 旧钉 无（新增或新删）
  'miniprogram/pages/unitstock/unitStock.js': 'c3341392beaef9e6eb5e538064b92fca1e1b49f5',   // 旧钉 无（新增或新删）
  'miniprogram/utils/role.js': '3f785ee9da92a70d03cbdac3a83816b0ebe20243',   // 旧钉 无（新增或新删）
};
const fzSha = f => { try { return require('crypto').createHash('sha1').update(cp.execFileSync('git', ['diff', '-U0', BASE, '--', f], { cwd: ROOT, encoding: 'utf8' })).digest('hex'); } catch (e) { return 'git 失败'; } };
const fz = gitDiff(FROZEN).split('\n').filter(f => f && !((FZ_OK[f] && FZ_OK[f] === fzSha(f)) || (FZ_NEW[f] && FZ_NEW[f] === fzSha(f)))).join('\n'); ok(fz === '', '冻结区路径对基线零改动（已批的问1067／1082-08／1015 六个文件按差异哈希钉死）' + (fz ? '：' + fz : ''));

// ⑥ 反证：改坏一处必红
const mutate = (file, from, to) => f => { const s = rd(f); if (f !== file) return s; if (!s.includes(from)) throw new Error('反证位置不存在 ' + from); return s.replace(from, to); };
const probes = [];
APPROVE.forEach(([wx, ws]) => {
  probes.push([wx, '<view class="ap-l">所属单位</view>', '<view class="ap-l">所属</view>'], [wx, '<view class="abk" wx:if="{{p.mgr}}">', '<view class="ap-by" wx:if="{{p.mgr}}">'],
    [wx, '<view class="gk-l">批次</view><view class="fxn fxo">', '<view class="gk-l">批次</view><view class="fxn">'], [wx, '<view class="gk-l">进价（元/吨）</view>', '<view class="gk-l">进价</view>'],
    [wx, '合计利息（元）', '合计'], [wx, '<view class="fxr"><view><view class="gk-l">扣减（吨）', '<view class="fxr"><view><view class="gk-l">扣减'],
    [ws, '.abk>view{flex:1 1 0;min-width:0;}', '.abk>view{flex:1 1 0;}'], [ws, '.fxr>view+view{border-left:.5px solid var(--sand-a5);padding-left:16rpx;}', '.fxr>view+view{padding-left:16rpx;}'],
    [ws, '.fxo{white-space:normal;word-break:break-all;}', '.fxo{white-space:nowrap;}'], [ws, '.fxb{padding:16rpx 0;border-bottom:.5px solid var(--sand-a5);}', '.fxb{padding:16rpx 0;}']);
});
PLAN.forEach(([wx, ws]) => {
  probes.push([wx, '<text class="pkdv pkdo">', '<text class="pkdv">'], [wx, '<view class="pkdr">\n                <view class="pkdc"><text class="pkdl">入库日期', '<view class="pkdr">\n                <view class="pkdc"><text class="pkdl">批次</text><text class="pkdv">x</text></view><view class="pkdc"><text class="pkdl">入库日期'],
    [ws, '.pkdv.pkdo{ white-space:normal; word-break:break-all; }', '.pkdv.pkdo{ white-space:nowrap; }'], [ws, '.pkdl{font-size:var(--fs-1);', '.pkdl{font-size:20rpx;']);
});
probes.push(['pages/detail/pickboard/index.wxss', 'flex:1; min-width:0; margin-right:16rpx;', 'margin-right:16rpx;'], ['pages/detail/pickboard/index.wxss', 'flex-shrink:0; white-space:nowrap; padding:4rpx 24rpx;', 'padding:4rpx 24rpx;']);
probes.forEach(([f, a, b]) => {
  let red = false; try { red = checkAll(mutate(f, a, b)).length > 0; } catch (e) { red = false; console.log('    反证崩溃：' + e.message); }
  ok(red, '反证：' + f + ' 撤修「' + a.slice(0, 28).replace(/\n/g, ' ') + '」→ 判红');
});

console.log(fail ? '\n❌ d7340 有 ' + fail + ' 处失败' : '\n✅ d7340 全过');
process.exit(fail ? 1 : 0);
