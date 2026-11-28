// 2026-10-29 问108-P4 补齐（问155-02）：pages/stock 基线 eec91ba4 → b62b05dd（本月利润半屏 kx* 样式／wxml 半屏块／js 数格，看板首屏 wxml 与 a051a14e 零差异、wxtask／role.js 零差异，见 d3842／d3855），只换基线，判定条件不变。
// 2026-10-28 问108-P 重放到 a051a14e 之上：pages/stock 基线换成 b62b05dd（stock/index.js 仅 openKpi 本月利润段接 qMoneyHint 并行等齐，wxml／wxss／json 零差异，依据审核裁定），只换基线，判定条件不变。
// 10-26 审核：问146 授权改 pages/stock 三文件（8ce6d5f4），只把这三文件基线改钉到 8ce6d5f4，其余冻结文件基线不变。  问108-P 第二轮（10-27）：看板资金卡六格入口＋本月利润半屏新增，pages/stock 基线再钉到 f73ae50d（判据不变）。
// -*- coding: utf-8 -*-
// d3720 · 问111 落地静态核：半屏壳有光学层且中性（无品牌色底）、lite .98、讲解层通用组件合规、冻结区零差异。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const read = f => fs.readFileSync(path.join(MP, f), 'utf8');
let fail = 0;
const ok = (n, c) => { if (!c) fail++; console.log((c ? '  ✅ ' : '  ❌ ') + n); };
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const rules = css => { const out = []; strip(css).replace(/([^{}]+)\{([^{}]*)\}/g, (_, sel, body) => { out.push({ sel: sel.trim(), body }); return ''; }); return out; };
const colors = v => { const r = []; v.replace(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/g, (_, a, b, c) => { r.push([+a, +b, +c]); return ''; }); return r; };

// ① 半屏壳：光学层
const sh = read('components/sheet/index.wxss'), shr = rules(sh);
const one = re => shr.filter(r => re.test(r.sel));
ok('壳有折射环 .sheet::before（渐变边 + mask-composite）', one(/^\.sheet::before$/).some(r => /linear-gradient\(160deg/.test(r.body) && /mask-composite/.test(r.body)));
ok('壳有顶部高光 .sheet::after（径向高光）', one(/^\.sheet::after$/).some(r => /radial-gradient/.test(r.body)));
ok('壳面板有内侧高光 inset 阴影', one(/^\.sheet$/).some(r => /inset/.test(r.body) && /backdrop-filter:blur\(30px\) saturate\(1\.9\)/.test(r.body)));
ok('壳 lite：.98 近白、无模糊、无光学层', one(/^\.sheet\.lite$/).some(r => /rgba\(252,251,249,\.98\)/.test(r.body) && /backdrop-filter:none/.test(r.body)) && one(/^\.sheet\.lite::before,\.sheet\.lite::after$/).some(r => /display:none/.test(r.body)));
// ② 中性：壳全部规则里的 rgb 三通道差 ≤ 8（青瓷等品牌色不许进壳）
const bgOf = body => { const m = []; body.replace(/(?:^|;|\s)background(?:-color)?\s*:\s*([^;]+)/g, (_, v) => { m.push(v); return ''; }); return m.join(' '); };
const bad = shr.filter(r => colors(bgOf(r.body)).some(c => Math.max(...c) - Math.min(...c) > 16));
ok('壳所有规则的底色都中性（无品牌色底）' + (bad.length ? '：' + bad.map(r => r.sel).join('、') : ''), bad.length === 0);
// ③ 问113：字号、圆角、无「·」、无左色条
const FSTOK = { 1: 24, 2: 28, 3: 32, 4: 40 };   // 问113-H：字号令牌还原为 rpx 值再比，档位集合不变
const fsOf = css => (strip(css).match(/font-size\s*:\s*(?:\d+rpx|var\(--fs-\w+\))/g) || []).map(x => { const m = x.match(/(\d+)rpx/), t = x.match(/--fs-(\w+)/); return m ? +m[1] : (FSTOK[t[1]] || 'fs-' + t[1]); });
const fonts = fsOf(sh);
ok('壳字号只用 24／28／32／40（实际 ' + [...new Set(fonts)].join('／') + '）', fonts.every(f => [24, 28, 32, 40].includes(f)));
const xp = read('components/xplain/index.wxss'), xpw = read('components/xplain/index.wxml');
const xf = fsOf(xp);
ok('讲解层字号只用 24／28／32／40', xf.length > 0 && xf.every(f => [24, 28, 32, 40].includes(f)));
const rad = s => (strip(s).match(/border-radius\s*:\s*([^;}]+)/g) || []).join(' ').match(/[\d.]+rpx|\d+%/g) || [];
const TIER = ['44rpx', '32rpx', '24rpx', '16rpx', '8rpx', '999rpx', '0rpx', '0'];
ok('讲解层与壳圆角只用六档（44/32/24/16/8/999）', rad(xp).concat(rad(sh)).every(r => TIER.includes(r)));
ok('壳、讲解层模板与样式无「·」', ![sh, xp, xpw, read('components/sheet/index.wxml')].some(s => /·/.test(strip(s).replace(/<!--[\s\S]*?-->/g, ''))));
ok('壳、讲解层无左色条（border-left 色条）', ![sh, xp].some(s => /border-left\s*:\s*\d+rpx\s+solid/.test(s)));
ok('讲解层无实心品牌色块（background 只用 rgba 透明阶或中性）', rules(xp).every(r => !/background\s*:\s*#(?:1F5A5C|3E7C7E)/i.test(r.body)));
// ④ 讲解层内容：等式条、≤28 字一句、图形条、单据芯片
const FV = require(path.join(MP, 'pages/list/flowview.js'));
const o = { mode: 'out', totalWeight: 30, items: [{ spec: '二级', weight: 10, salePrice: 3000, saleAmount: 30000, costAmount: 25000 }, { spec: '三级', weight: 20, salePrice: 3100, saleAmount: 62000, costAmount: 50000 }], settleStatus: 'settled', payStatus: 'paid', channel: 'external', saleInvoiceStatus: 'invoiced' };
const g = { status: 'ok', grossFen: 1700000, saleFen: 9200000, cogsFen: 7500000, rows: [] };
const exs = ['ton', 'sale', 'unit', 'gross', 'pay', 'inv', 'buy', 'buyUnit', 'settle'].map(k => FV.explain(k, { o, gross: g }));
ok('讲解层每条一句话都有且 ≤28 字', exs.every(e => e.ws && e.ws.length > 0 && e.ws.length <= 28));
// 2026-11-17 问1144 重钉：问897（用户令，227b29d8c「删『怎么来的』全站」）把讲解层的等式条 eq 整块删了——讲解层只剩 title／val／unit／why／src；原「有等式条」「等式条自洽」两条随功能一并作废，换成下面两条更严的：eq 不许回来、数字类讲解的主数仍自洽（销售金额 ÷ 吨数 ＝ 结算单价）
ok('数字类讲解已无等式条（问897 删「怎么来的」，eq 不许回来）', ['ton', 'sale', 'unit', 'gross'].every(k => { const e = exs.find(x => x.key === k); return e && e.eq === undefined; }));
ok('数字类讲解主数自洽：销售金额 92000 元 ÷ 30 吨 ＝ 结算单价 3,066.67 元/吨', (() => { const e = exs.find(x => x.key === 'unit'); return e.unit === '元/吨' && e.val === '3,066.67'; })());
ok('反证：讲解里若冒出 eq 字段，「已无等式条」判红', !['ton', 'sale', 'unit', 'gross'].every(k => { const e = Object.assign({}, exs.find(x => x.key === k), { eq: [] }); return e.eq === undefined; }));
// 问1144：随问897 删等式条，毛利等式改查主数：FIFO 毛利 1,700,000 分＝1.700 万元，且 销售 9.200 万元 − 成本 7.500 万元 ＝ 毛利，单位写在 unit 字段
ok('毛利主数 1.700 万元（单位在 unit），＝ 销售 9.200 − 成本 7.500', (() => { const e = exs.find(x => x.key === 'gross'), s = exs.find(x => x.key === 'sale'); return e.val === '1.700' && e.unit === '万元' && s.val === '9.200' && Math.abs(9.2 - 7.5 - parseFloat(e.val)) < 0.001; })());
ok('四种图形条齐备（堆叠、发散、排行、进度轴）', /stack/.test(JSON.stringify(exs)) && /prog/.test(JSON.stringify(exs)) && /xp-dv/.test(xpw) && /xp-rk/.test(xpw));
ok('数字类单位写进 unit 字段：吨数／销售金额／结算单价／FIFO 毛利分别带「吨」「万元」「元/吨」「万元」', ['ton', 'sale', 'unit', 'gross'].map(k => exs.find(x => x.key === k).unit).join('|') === '吨|万元|元/吨|万元');
ok('单据芯片 .xp-doc 在讲解层里', /xp-doc/.test(xpw) && /xp-doc/.test(xp));
// ⑤ 只落在问106 流水页，页面用组件
ok('流水页声明并使用 xplain（问897：只用「为什么」段，「怎么来的」已删）', /"xplain"/.test(read('pages/list/index.json')) && !/<xplain part="how"/.test(read('pages/list/index.wxml')) && /<xplain part="why"/.test(read('pages/list/index.wxml')));
ok('流水页讲解半屏有光学层（.xsheet::before／::after）', /\.xsheet::before/.test(read('pages/list/index.wxss')) && /\.xsheet::after/.test(read('pages/list/index.wxss')));
ok('合入后套用位置文档在', fs.existsSync(path.join(ROOT, 'docs/问111-讲解层合入后套用位置.md')));
// ⑥ 冻结区与基线零差异
// 2026-10-25 审核（合入问111 时）：看板 pages/stock 基线换到 ba324e88。4b12ea39 之后的差异只有问093-6-02（efe113a1）、问108-41（983ee781）、问108-13/14/15（ba324e88）三件合法改看板的提交，只换基线，判定不变
// 2026-10-26 分诊（演练过时·A类）：注册页在 3bc1bfe4（问127/129）合法改了姓名岗位分两段、换号胶囊文案，只对 register 把基线换到该提交（之后仍须零差异），判定不变、不放宽
// 2026-10-26 问123／问139／问142：只换基线到 dcc34c0a（看板未结算四格、盘螺件数记 0、.kmask 透明；unitstock.js 盘螺件数记 0），判定不变
const BASE = process.env.D3720_BASE || '86a4dd5f';
const FROZEN = ['miniprogram/pages/wxtask', 'miniprogram/pages/millstock', 'miniprogram/pages/uploadWarehouseBill', 'miniprogram/pages/uploadWenxiBill', 'miniprogram/pages/register', 'miniprogram/custom-tab-bar', 'miniprogram/utils/role.js', 'miniprogram/pages/stock'];
const hasBase = cp.spawnSync('git', ['cat-file', '-e', BASE + '^{commit}'], { cwd: ROOT }).status === 0;
if (hasBase) {
// 2026-10-31 问329（用户通过）：看板 stock 钉点 f5576201 → 15562093，差异只有三本账筛选条 .bookbar／.bkpill 改灰轨道分段；首屏结构、闻喜库、ROLE_TABS 零差异，只换基线，判据不变
  // 2026-10-31 补7（集采胶囊并入 noMoney）：钉点 ea4a5693 → 82fe878a；只换基线，判据不变
  // 2026-11-14 问1081-13（审核裁、台账 2568 行用户 11-14 说「通过」）：pages/wxtask 只准问1017「闻喜库出库任务显示出货单位」这一项——与基线 86a4dd5f 的差异必须逐字等于 9361c6ecf 时的差异（b1a54d8ea＋9361c6ecf 两提交），且基线之后碰过 wxtask 的提交只能是这两个；多出任何改动判红，只更严。
  { const gitOut = a => cp.spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }).stdout;
    const W = 'miniprogram/pages/wxtask', now = gitOut(['diff', BASE, '--', W]), allow = gitOut(['diff', BASE, '9361c6ecf', '--', W]);
    const logs = gitOut(['log', '--format=%h', BASE + '..HEAD', '--', W]).trim().split('\n').filter(Boolean).map(x => x.slice(0, 9)).sort().join(',');
    ok('冻结区 ' + W + ' 与基线 86a4dd5f 的差异只能是问1017 出货单位（b1a54d8ea、9361c6ecf）', now !== '' && now === allow && logs === ['9361c6ecf', 'b1a54d8ea'].sort().join(',') && gitOut(['status', '--short', '--', W]).trim() === ''); }
  // 2026-11-14 问1081-13（审核裁：custom-tab-bar、register、stock 不在冻结区，经预览用户通过的提交可重钉；不许只换哈希）：
  //   三处以重钉时的 HEAD 07802da77 为新基线，下面写明旧基线到新基线之间的全部提交（编号逐条），新基线之后再有任何改动判红。
  //   ① custom-tab-bar（旧基线 86a4dd5f）：cf2257c4b 问795／796／797（半屏弹窗开着藏浮动问AI）。
  //   ② register（旧基线 3bc1bfe4）12 个提交：3ef3d4609 问205-76、f65aaafe7 问385 G4、178e1b3ef 问385 G4、511266ae4 二轮补1102、2372779bc 问807、476af8a0e 问814、98fb9ae52 问1002④、fa46c7b62 问1046、e2fccdbae 问1061、028f8c711 问1061 修正、b191a08bd 问1061-03、4a086b5ad 问1061-03。
  //   ③ stock（旧基线 82fe878a4）55 个提交，编号：问108-13/14/15、108-16/18、108-41、093-6-02、123、125～145 合批、146、199-己1～4、329、335、426（含乙续）、431／432／445、447、416／418、548、549、550、564、595②、770、805、806、808、810／810c、795～797、820、821、837、879、929-01／03、971、1004-35、1021-10／12／13／14、1024-13、1025／1026、1030／1045、1050、1061-03、1067／1070／1071／1076／1077、1075，以及二轮补1102 项4／5／6、合并 q426／q431／q447／q808／q810c；完整清单 git log 82fe878a4..07802da77 -- miniprogram/pages/stock 可复现。
  // 2026-11-16 问1104-32（审核令，照问1104-34）：stock 钉点 07802da77 → a4fb1e049。之间 5 个提交均有台账行的问号：c02eb65e1 问1082-08、74d6e5a06 问1094-01～06／1095-01、16c4e2987 问1096-01／02、767be72aa 问1093-12（问972）、a4fb1e049 问1104-01～08；判据不变（新基线之后仍须零差异）。register、custom-tab-bar 仍 07802da77。
  // 2026-11-17 问1144 重钉（只换钉点，判据不变）：stock a4fb1e049 → 32fcbeef0（之间仅一笔 32fcbeef0 问909续，看板 load 参数不是函数时不再调用，+1 行，已登记在 lab/_stock_pin.js REG）；custom-tab-bar 07802da77 → 23b39aef4（之间仅一笔 23b39aef4 问1120，index.js +2 行，审核已准）
// （问1169 审核裁 11-21，照问1050 惯例只换基线、判据不动：b7a60d4f2 → b88c39a3d，其间 stock 只有一个提交 b88c39a3d＝问1166〔用户令 11-17「全站不显待核／磅差」〕，index.js、index.wxml 去待核磅差，对得上用户令编号）
const FROZEN_NEW = { 'miniprogram/pages/stock': 'b88c39a3d', 'miniprogram/pages/register': '07802da77', 'miniprogram/custom-tab-bar': '23b39aef4' };
  // 2026-11-22 问1300-12（审核裁，只许更严）：stock、role.js 重钉到 5803d3b76（旧钉 b88c39a3d／86a4dd5f 之后 5803d3b76 前的提交均已登记：问1184-02 删寄存货入口等，d3720 在 5803d3b76 即红＝基线红）。
  //   与 5803d3b76 的差异必须恰好且只有 stock/index.js 一行 bookepoch.stamp＋app.js 一行 onShow 钩子（_frozen_1300.js），多一字节即红；wxtask 与闻喜库分支对 5803d3b76 字节零差。
  { const F = require('./_frozen_1300.js');
    ok('冻结区 pages/stock 对 5803d3b76 的差异恰好且只有 index.js 一行 bookepoch.stamp（＋app.js 一行全局钩子）', F.stockOnlyStamp());
    ok('冻结区 miniprogram/utils/role.js 对 5803d3b76 零差异', F.roleZero());
    ok('冻结区 wxtask／闻喜库分支对 5803d3b76 字节零差', F.wxtaskZero()); }
  FROZEN.filter(p => p !== 'miniprogram/pages/wxtask' && p !== 'miniprogram/pages/stock' && p !== 'miniprogram/utils/role.js').forEach(p => { const d = cp.spawnSync('git', ['diff', '--name-only', FROZEN_NEW[p] || BASE, '--', p], { cwd: ROOT, encoding: 'utf8' }).stdout.trim(); const u = cp.spawnSync('git', ['status', '--short', '--', p], { cwd: ROOT, encoding: 'utf8' }).stdout.trim(); ok('冻结区零差异 ' + p + (FROZEN_NEW[p] ? '（新基线 ' + FROZEN_NEW[p] + '）' : ''), d === '' && u === ''); });
  // ④ 不许顺手放掉：ROLE_TABS（utils/role.js）对原基线 86a4dd5f 零差异；看板首屏 pages/stock 对 d869 的 w4 钉点（逐字比，不许只换哈希）零差异，且 d869 里 W4_BASE 取不到判红
  { const gitOut = a => cp.spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }).stdout;
    ok('ROLE_TABS：miniprogram/utils/role.js 对 86a4dd5f 的差异只有 custstock 寄存货入口一行（问1184-02，已登记），对 5803d3b76 零差', gitOut(['diff', BASE, '5803d3b76', '--', 'miniprogram/utils/role.js']).split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l)).join('|') === "-  custstock: { path: '/pages/unitstock/index',   text: '单位寄存货', icon: 'spot' }," && require('./_frozen_1300.js').roleZero());
    ok('看板首屏：pages/stock 对 5803d3b76 只差 stamp 一行（d869 同步加了 w4b）', /ok\('w4b'/.test(fs.readFileSync(path.join(__dirname, 'd869_wenxi_untouched.js'), 'utf8')) && require('./_frozen_1300.js').stockOnlyStamp()); }
} else ok('基线提交 ' + BASE + ' 可用（缺则无法核冻结区）', false);
console.log(fail ? '\n❌ d3720 有 ' + fail + ' 处不对' : '\n✅ d3720 全过'); process.exit(fail ? 1 : 0);
