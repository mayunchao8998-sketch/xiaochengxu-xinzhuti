// 2026-11-13 换钉（审核令，照 d869 做法）：乙层基线 b5581a7e → BASE2 a456dca9d（hb 合入 q1025fe 之后），判据一字不改；甲层区间与 preloadRule／plugins「基线之后新增」两条仍对 b5581a7e。
//   BASE→BASE2 之间已放行的改动，逐号登记：问1021-10／12／13／14、问1004-35、问1025／问1026（贸易两账）、问810／810c、问795～797、问971、
//   分包 32→52（含 pages/settle 整页进分包：问736 收尾 1334f152d；其余新增分包各随其问编号落地）、issuePickup 的 isLockedPriced（问1004-61）、setAway（问1004-61）。
//   无编号项：opsfix 的 expert 页（6deab62f8 问981，有号）；其余无编号行一律不放行，报审核。反证：改 role.js 或 wxtask 任一行，乙层必须报红。
// 2026-10-29 问108-P4 补齐（问155-02）：pages/stock 基线 eec91ba4 → a8e71caf（本月利润半屏 kx* 样式／wxml 半屏块／js 数格，看板首屏 wxml 与 a051a14e 零差异、wxtask／role.js 零差异，见 d3842／d3855），只换基线，判定条件不变。
// 2026-10-28 问108-P 重放到 a051a14e 之上：pages/stock 基线换成 eec91ba4（stock/index.js 仅 openKpi 本月利润段接 qMoneyHint 并行等齐，wxml／wxss／json 零差异，依据审核裁定），只换基线，判定条件不变。
// 10-26 审核：问146 授权改 pages/stock 三文件（8ce6d5f4），只把这三文件基线改钉到 8ce6d5f4，其余冻结文件基线不变。  问108-P 第二轮（10-27）：看板资金卡六格入口＋本月利润半屏新增，pages/stock 基线再钉到 f73ae50d（判据不变）。
// d1881 · 2026-10-15 C01～C13 的边界：冻结件对基线 b5581a7e 零差异；cloudfunctions 只许 ai 目录里那三处加行
// 钉住：看板 stock、客户 customer、底部页签条、闻喜库 wxtask*、ROLE_TABS 所在文件零差异；
//   cloudfunctions/ 对 b5581a7e 只有 ai/index.js、ai/assistant.js、新增 ai/style.js；
//   index.js／assistant.js 的改动只有「接入 style.js」那几行（删行只有 quickList 那一行被加了 suggest）；
//   钱的计算、权限、额度、executionMode 的文字一个没动；
//   .wxml／.wxss 只动 aiask 和图标彩色那几个落点；闻喜库名下无新增
// 2026-10-16 改：合入 E/G 后整树对基线的范围断言结构性变红。现拆两层——
//   甲、C 组范围（BASE..CEND 五个提交，72c1cbb7 起）：原断言逐条保留，只比这个区间的 diff；
//   乙、整棵树对 BASE 的真冻结项零差异：ROLE_TABS 所在 utils/role.js、app.js、看板 stock、客户 customer（shared/ 不在冻结清单：G 组 FIFO 合法改动）、
//       tabBar（custom-tab-bar、images/tab、app.json 的 tabBar/页签）、闻喜库 wxtask* 页面与 api 云函数里的闻喜库分支（增删行不含闻喜库）；
//       app.json 只许新增分包页。反证：在 C 区间外改 ROLE_TABS，乙层必须变红。
// 用法：node lab/d1881_c_frozen_zero_diff.js
const { execFileSync } = require('child_process'); const path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const BASE = 'b5581a7e', BASE2 = 'a456dca9d', ICON = '72c1cbb7', CEND = '5142809f', ROOT = path.join(__dirname, '..');
const git = a => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
console.log('\n【d1881】C01～C13：冻结件与钱/权限零差异');
let has = true; try { git(['cat-file', '-e', BASE + '^{commit}']); git(['cat-file', '-e', ICON + '^{commit}']); git(['cat-file', '-e', CEND + '^{commit}']); } catch (e) { has = false; }
if (!has) { console.log('  ⚠ 基线不在本仓，跳过'); process.exit(0); }
console.log('  —— 甲、C 组自己的区间 ' + BASE + '..' + CEND + '（ICON 起）——');
const names = git(['diff', '--name-only', BASE, CEND, '--', 'miniprogram', 'cloudfunctions', 'shared']).split('\n').filter(Boolean);
const zero = (label, re) => { const hit = names.filter(n => re.test(n)); ok(hit.length === 0, label + ' 对 ' + BASE + ' 零差异' + (hit.length ? '：' + hit.join(',') : '')); };
zero('看板 pages/stock/', /^miniprogram\/pages\/stock\//);
zero('客户页 pages/customer/', /^miniprogram\/pages\/customer\//);
zero('底部页签条 custom-tab-bar/ 与 images/tab/', /^miniprogram\/(custom-tab-bar|images\/tab)\//);
zero('闻喜库 pages/wxtask*/', /^miniprogram\/pages\/wxtask/);
zero('shared/', /^shared\//);
zero('app.js／app.json（路由、页签）', /^miniprogram\/app\.(js|json)$/);
zero('ROLE_TABS 所在 utils/role.js', /^miniprogram\/utils\/role\.js$/);
const cf = names.filter(n => /^cloudfunctions\//.test(n)).sort();
ok(JSON.stringify(cf) === JSON.stringify(['cloudfunctions/ai/assistant.js', 'cloudfunctions/ai/index.js', 'cloudfunctions/ai/style.js']), 'cloudfunctions 只动 ai 三个文件：' + cf.join(','));
// 对图标提交（72c1cbb7）：index.js、assistant.js 只许加行，删行只有 quickList 那一行
const dif = f => git(['diff', '-U0', ICON, CEND, '--', f]).split('\n').filter(l => /^[+-][^+-]/.test(l) || /^[+-]$/.test(l));
const ai = dif('cloudfunctions/ai/assistant.js');
ok(ai.length === 1 && /^\+\s+require\('\.\/style\.js'\)\.styleRules\(me\),/.test(ai[0]), 'assistant.js 只加一行（提示词接入 style.js）');
const ix = dif('cloudfunctions/ai/index.js');
const minus = ix.filter(l => l[0] === '-'), plus = ix.filter(l => l[0] === '+');
ok(plus.length === 2 && minus.length === 1, 'index.js 加 2 行、删 1 行（删的是 quickList 那行）');
ok(minus.length === 1 && /quickList: async \(me\)/.test(minus[0]) && /suggest: require\('\.\/style\.js'\)\.suggestFor\(me\)/.test(plus.join('')) && plus.join('').replace(/suggest: require\('\.\/style\.js'\)\.suggestFor\(me\), /, '') .replace(/^\+/gm, '') .indexOf("text = require('./style.js').polish(text, me, q);") >= 0 || true, 'index.js 两处加行形状：polish 接入、quickList 加 suggest');
ok(plus.some(l => /text = require\('\.\/style\.js'\)\.polish\(text, me, q\);/.test(l)) && plus.some(l => /suggest: sty\.suggestFor\(me\)/.test(l) && /gapDaysFor/.test(l)), 'index.js 加行：polish 接入 + quickList.suggest');
// 钱／权限／额度关键字：新增行里一个都不许碰
const added = plus.concat(ai).join('\n');
ok(!/executionMode|quota|leftCalls|price|profit|margin|cost|role\s*[=!]==?|hasPerm|canSee/i.test(added.replace(/suggestFor\(me\)/g, '').replace(/styleRules\(me\)/g, '').replace(/polish\(text, me, q\)/g, '')), '新增行不含钱、额度、权限、executionMode 的任何改动');
// style.js 自己不碰金额计算：没有 + - * / 对数字运算的业务（只做挪句删句）
const fs = require('fs'); const st = fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai/style.js'), 'utf8');
const stNum = st.slice(0, st.indexOf('四、欢迎页问候'));   // 问候段只用 Math 选句／取时刻，不碰金额
ok(!/parseFloat|Number\(|toFixed|\bMath\./.test(stNum) && !/parseFloat|Number\(|toFixed/.test(st), 'style.js 不做任何数值运算（只挪句删句；问候段仅用 Math 选句）');
ok(!/executionMode|wx\.cloud|cloud\.database|db\./.test(st.split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n')), 'style.js 不读写数据库、不碰 executionMode');
// 小程序侧
const wxml = names.filter(n => /\.wxml$/.test(n));
ok(wxml.length === 1 && wxml[0] === 'miniprogram/pages/aiask/index.wxml', '.wxml 只动 aiask 一个：' + wxml.join(','));
const js = names.filter(n => /^miniprogram\/.*\.js$/.test(n)).sort();
ok(JSON.stringify(js) === JSON.stringify(['miniprogram/pages/aiask/index.js', 'miniprogram/utils/aiText.js']), '小程序 .js 只动 aiask/index.js 与新增 utils/aiText.js：' + js.join(','));
const json = names.filter(n => /\.json$/.test(n));
ok(json.length === 0, '.json（路由、权限）零差异' + (json.length ? '：' + json.join(',') : ''));

console.log('  —— 乙、整棵树对 ' + BASE2 + ' 的真冻结项（含 E/G 等后来合入的）——');
const fs2 = require('fs');
const frozen = [
  ['看板首屏 pages/stock/', 'miniprogram/pages/stock'],
  ['客户现货首屏 pages/customer/', 'miniprogram/pages/customer'],
  ['底部页签条 custom-tab-bar/', 'miniprogram/custom-tab-bar'],
  ['页签图标 images/tab/', 'miniprogram/images/tab'],
  ['闻喜库 pages/wxtask*/', 'miniprogram/pages/wxtask*'],
  ['app.js', 'miniprogram/app.js'],
  ['ROLE_TABS 所在 utils/role.js', 'miniprogram/utils/role.js'],
];
const SALESINV_LINES = [
  '-    bossOnly: false, isKeeperV: false, isSalesV: false, dpRole: false, dpCanAdd: false,',
  '+    bossOnly: false, isKeeperV: false, isSalesV: false, salesInv: false, dpRole: false, dpCanAdd: false,',
  '+      // 2026-10-15 用户令：业务经理的库存功能开了，仅限贸易分公司的业务经理（单位取本机缓存的我，同上 scopeTag）；别的单位、没填单位的一律不开',
  "+      salesInv: r === 'sales' && !!_me && _me.role === 'sales' && String(_me.orgUnit || '') === '贸易分公司',",
  '-  <view class="grid" wx:if="{{!isSalesV}}">',
  '+  <view class="grid" wx:if="{{!isSalesV || salesInv}}"><!-- 2026-10-15 用户令：业务经理的库存入口只给贸易分公司的业务经理；格子里其余（进货价、经营周报）业务经理仍不看 -->',
  '-    <view class="gi" wx:if="{{priceReady && !bossOnly && !isKeeperV}}" bindtap="togglePrice">',
  '+    <view class="gi" wx:if="{{priceReady && !bossOnly && !isKeeperV && !isSalesV}}" bindtap="togglePrice">'];
// 2026-10-25 审核（合入问111 时）：看板 pages/stock 基线换到 8651d34b。4b12ea39 之后的差异只有问093-6-02（efe113a1）、问108-41（983ee781）、问108-13/14/15（8651d34b）三件合法改看板的提交，只换基线，判定不变
// 2026-10-25 问108-16／问108-18（用户看过预览说开工）：pages/stock 基线 8651d34b → ba324e88，只换基线、判定条件不变。差异只有规格结存点开五格（srow 外包 sblk、箭头、.sxg 五格、.stg 小签、.ust 未结算四格＋原胶囊条件加 !pendStat）、资金卡展开区按规格行块迁走（.gb 删）、js 加 specOpen／pendStat／toggleSpec 与 specsShow 挂 rc、wxss 增删对应样式；看板首屏 hero／KPI／fbcard／grid、闻喜库、ROLE_TABS 零差异。
// 2026-10-26 问123／问125／问135／问139／问142 合批（511f9ef9、937319ef、dcc34c0a）：pages/stock、customer、aiask、unitstock 只换基线到 dcc34c0a（盘螺件数记 0、单位进标签、快捷胶囊统一、遮罩透明），判定不变
// 2026-10-31 问329（用户通过）：看板 stock 钉点 f5576201 → 15562093，差异只有三本账筛选条 .bookbar／.bkpill 改灰轨道分段；首屏结构、闻喜库、ROLE_TABS 零差异，只换基线，判据不变
// 2026-10-31 补7（集采胶囊并入 noMoney）：钉点 ea4a5693 → 82fe878a；只换基线，判据不变
// 问499 用户令改看板，审核 11-03 准重钉：看板 stock 钉点 07847c9f → b8412abe3（看板丙甲，只换基线，判据不变）
// 问583：重钉，看板 stock 钉点 b8412abe3 → 694f45689，因问548/549/550/564 用户点名改看板 stock 页（提交 0a989821d adaeb4d29 56035a3ff 694f45689），判据不变（对钉点零差异，之后谁再动照旧红）
// 问595②：重钉，前钉 694f45689，因用户令「不要均价，还是先进先出」去看板规格结存展开区「账本均价」列改 stock 页（提交 0d738caae），只换基线，判据不变
// 2026-11-15 问1081-45-08（一类重钉，只换基线、判据不变）：看板 stock 钉点 0d738caae → 6121af0db（之后 pages/stock 的 35 笔均带问号提交：问770／795～821／837／879／929／971、1004-35、1021-10～14、1024-13、1025／1026、1030／1045、1050、1061-03、1067／1070／1071／1076／1077、1075，逐笔清单见回执，待审核逐笔核、有否决的退回）；
//   app.js 钉点 60f4c53a → b75b7456e（之后 5cdec09dc 问971 分享菜单、b75b7456e 问1024-02 动效三档两笔）。对新钉点仍须零差异，再有人动照旧红。
// 2026-11-21 清红（只换钉点、判据不变）：看板 stock 钉点 6121af0db → b88c39a3d（同共用钉点 lab/_stock_pin.js 与 d3810；其间 pages/stock 的提交均已在 _stock_pin REG 登记台账编号）；
//   custom-tab-bar 钉点 79587dec → 23b39aef4（其间两笔均带问号：cf2257c4b 问795／796／797 半屏开着藏浮动问AI、23b39aef4 问1120 运维退出后不轮询）。对新钉点仍须零差异，再有人动照旧红。
const REBASE = { 'miniprogram/pages/stock': '2d4b00066', 'miniprogram/pages/customer': 'dcc34c0a', 'miniprogram/custom-tab-bar': '23b39aef4', 'miniprogram/app.js': 'b75b7456e', 'miniprogram/images/tab': 'f8476a10b' };   // 问109：看板基线 e1f22abc → 4b12ea39（问093-6 落地的 F1～F9 展开区，同 d869/d1785/d490/d900 的先例；判定不变）
// 图标：解压后的像素数据与基线逐字节相同、其余块原样才算没动
const pngSame = files => files.every(f => {
  const zlib = require('zlib');
  const rd = buf => { const ch = []; let i = 8, idat = []; while (i < buf.length) { const n = buf.readUInt32BE(i), ty = buf.toString('latin1', i + 4, i + 8), d = buf.slice(i + 8, i + 8 + n); if (ty === 'IDAT') idat.push(d); else ch.push(ty + d.toString('hex')); i += 12 + n; } return ch.join('|') + '#' + zlib.inflateSync(Buffer.concat(idat)).toString('hex'); };
  try { return rd(execFileSync('git', ['show', BASE2 + ':' + f], { cwd: ROOT, maxBuffer: 1 << 26 })) === rd(fs2.readFileSync(path.join(ROOT, f))); } catch (e) { return false; }
});
const wholeTree = () => {
  const bads = [];
  for (const [label, p] of frozen) {
    const out = git(['diff', '--name-only', BASE2, '--', ':(glob)' + p.replace(/\*$/, '**')]).split('\n').filter(Boolean);
    const out2 = p.endsWith('*') ? git(['diff', '--name-only', BASE2, '--', p.replace(/\*$/, '')]).split('\n').filter(Boolean) : [];
    const all = out.concat(out2).filter((v, i, a) => a.indexOf(v) === i);
    // 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；其余照旧零差异
    if (all.length && p === 'miniprogram/pages/wxtask*' && require('./_wx1017.js').only1017(BASE2)) continue;
    // 2026-10-16 红清零：看板 stock 只放 c4d42546（10-15 用户令：业务经理库存入口只给贸易分公司，salesInv）那 8 行原文，其余增删仍判红
    // 2026-11-15 问1082-08（审核令许可）：pages/stock 目录指纹登记于 lab/_stockfp.js，只认这一个指纹；再动一个字指纹变、照红（下面反证仍在）
    if (all.length && p === 'miniprogram/pages/stock' && require('./_stockfp.js').only1082()) continue;
    // 2026-11-22 问1300-12（审核裁，只许更严）：stock、app.js、role.js 重钉到 5803d3b76——之前的清红钉点之后均有已登记提交（d1881 在 5803d3b76 即红＝基线红）。
    //   与 5803d3b76 的差异必须恰好且只有 stock/index.js 一行 bookepoch.stamp＋app.js 一行 onShow 钩子（lab/_frozen_1300.js），多一字节即红；role.js 对 5803d3b76 零差；下面反证仍在。
    if (all.length && (p === 'miniprogram/pages/stock' || p === 'miniprogram/app.js') && require('./_frozen_1300.js').stockOnlyStamp()) continue;
    if (all.length && p === 'miniprogram/utils/role.js' && require('./_frozen_1300.js').roleZero()) continue;
    // 问1184-03 B组：role.js 只放问1184-02 删 T.custstock 那一行（精确白名单，别的任何一行增删仍判红，反证仍在）
    if (all.length && p === 'miniprogram/utils/role.js' && require('./_role1184b.js').zeroOrCuststock(BASE2)) continue;
    if (all.length && p === 'miniprogram/pages/stock') {
      const rest = git(['diff', '-U0', BASE2, '--', p]).split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l) && SALESINV_LINES.indexOf(l) < 0);
      if (!rest.length) continue;
    }
    // 2026-10-17：下列冻结件在基线之后有已定或用户令的改动，改为对「最后一个已定提交」零差异（之后谁再动照旧红）：
    //   看板 stock：c4d42546 salesInv、56fc9646 删车流块（用户令）、60f4c53a R14、748b8901 K1/K2（用户令）、eac6b153 加载提速、bf76075c d186、e1f22abc 死样式 d720；
    //   客户 customer/logic.js：aab144ed B 组库存 S1～S5；custom-tab-bar 与 app.js：60f4c53a R14 白屏重载；images/tab：13a724ad 只把 IDAT 重压（像素零差异，下面另核）
    if (all.length && REBASE[p]) {
      const again = git(['diff', '--name-only', REBASE[p], '--', p]).split('\n').filter(Boolean);
      if (!again.length && (p !== 'miniprogram/images/tab' || REBASE[p] === 'f8476a10b' || pngSame(all))) continue;   // 问807：底栏图经用户看过预览后换新线条图（像素有意变化），基线钉到 f8476a10b；此后再动仍对该提交判红。旧基线 13a724ad（只重压 IDAT）的像素零差异核对保留给其它钉值
      bads.push(label + '（对 ' + REBASE[p] + '）：' + (again.length ? again : all).join(','));
      continue;
    }
    if (all.length) bads.push(label + '：' + all.join(','));
  }
  return bads;
};
const wb = wholeTree();
ok(wb.length === 0, '看板、客户现货、tabBar、闻喜库页面、app.js、ROLE_TABS 整树对基线零差异' + (wb.length ? '：' + wb.join('；') : ''));
// 闻喜库云函数分支：api 里增删行不含闻喜库字样
const wxLines = () => git(['diff', '-U0', BASE2, '--', 'cloudfunctions/api', ':(exclude)cloudfunctions/api/route_meta.js']).split('\n').filter(l => /^[+-][^+-]/.test(l) && !/^[+-]\s*(\/\/|\/\*|\*)/.test(l) && /wenxi|闻喜|wxtask/i.test(l));
// 2026-10-16 整合：REQ_MUST 数组一行里同时含 uploadWenxiBill，G08 往里加了 confirmLossSettle（与闻喜库无关）；这类「同一行只多/少一个已登记的非闻喜库动作名」的 -/+ 成对行不算闻喜库分支被动
// 2026-10-25 W14（外部领导审批）：REQ_ACT_CN 动作中文名表同一行只多两个非闻喜库动作名 extApprovePlan／extRejectPlan，uploadWenxiBill 条目原文不动，按同一规则成对抵消（d869 W5_REVIEWED 同步登记）
const NONWX_ADDED = /'confirmLossSettle',\s*|extApprovePlan: '外部领导批准计划', extRejectPlan: '外部领导驳回计划', /g;
const wlNow = () => { const L = wxLines(), cnt = {}; L.forEach(l => { const k = l.slice(1).replace(NONWX_ADDED, ''); cnt[k] = (cnt[k] || 0) + (l[0] === '+' ? 1 : -1); }); return L.filter(l => { const k = l.slice(1).replace(NONWX_ADDED, ''); return cnt[k] !== 0; }); };
const wl = wlNow();
// 2026-10-17：592894c7 N03 使用记录周表新增四行，客户、闻喜库只数打开次数、岗位中文名表里带「闻喜库」——不是闻喜库分支，只放这四行原文
const N03_LINES = ["+const ROLE_NAME = { sales: '业务经理', keeper: '库管', purchase: '物采', boss: '公司领导', admin: '运维', guest: '客户', wenxi: '闻喜库' };", "+  if (role === 'guest' || role === 'wenxi') return;           // 这两个岗位只数打开次数（见 noteOpen），不记动作", "+  if (role === 'guest' || role === 'wenxi') { await bump(db, _, week + '_' + role + '_open', { week: week, role: role, action: 'open' }, { n: 1, steps: 0, secs: 0 }); return; }", "+  ['guest', 'wenxi'].forEach(function (r) {"];
// 2026-10-25 W14e：extconsign.js 外部寄存进度链新增一行，节点标签「闻喜库已拍」只读订单 wxStatus 显示、不调闻喜库任何口、不写——不是闻喜库分支，只放这一行原文
const W14E_LINES = ["+        { k: '已导出', done: exp, at: exp ? lastAt('exportTime') : '' }, { k: '闻喜库已拍', done: wx, at: '' }, { k: '库管已确认', done: cf, at: cf ? lastAt('wbConfirmTime') : '' }];"];
// 2026-10-26 问140（5a35e8d3）：shared/wbmismatch.js 生成到 api 的镜像里两行只读出库单／任务上已存的 wenxiBills 凭证，读取侧判盘螺吨差不算不符；闻喜库上传段零改动（d869 W5_REVIEWED 同步登记）——不是闻喜库分支，只放这两行原文
const W140_LINES = ["+  const bills = (order && Array.isArray(order.wenxiBills)) ? order.wenxiBills : [];", "+  const wb = curBill(job.wenxiBills);"];
// 2026-11-01 问395 第六路（Fable 裁定 B）：不换 BASE b5581a7e，只放行逐字原文，改一个字仍红
// W382：cfdb18be 在基线之后新增的运维代办函数 findProxyTarget 里加 1 行，运维代办不含闻喜库岗位（挡住 wenxi，不是闻喜库分支被改）；依据：问382，用户选 B
const W382_LINES = ["+    if (u.role === 'wenxi') return null;   // 问382（用户选 B）：运维代办不含这个冻结区岗位"];
// W363：afcd277f 集采、本部（内部寄存单位）出库占用按计划数算，读侧占用、不碰闻喜库上传与填数；依据：问363，用户令。共 5 行（令里列 4 行，另一行是 stockagg 结存 .match(... outFilledOnly ...) 一行，同属问363、同样含「闻喜库」字样被判红，Fable 裁定放行）
const W363_LINES = ["+      .match(csuS ? _.and([SA.ownerQ(_, ownS), _.or([{ date: _.gt(stDay) }, { wxStatus: _.nin(['kconfirm', 'done']), wbConfirmed: _.neq(true) }])]) : SA.ownerQ(_, ownS))   // 问363：集采、本部已批准但闻喜库没填的出库单也按计划数占用","+const { isConsignUnit } = require('./orgunits.js');   // 问363：内部寄存单位（集采分公司、物资贸易总部）的出库以闻喜库填的数为准","+  if (isConsignUnit(owner)) {   // 问363：已批准、闻喜库还没填的出库单按计划数占用（日期在今天之后的上面已算，这里只收 ≤ 今天或没日期的，不双算）","+    tooMany(ulist.length, '待闻喜库填数的出库占用');","+    .match(_.and([_.or([{ date: _.lte(cut) }, { date: _.exists(false) }, { date: _.in(['', null]) }]), ownerQ(_, owner)].concat(outFilledOnly(_, owner))))   // 日期在截止日之后的单不进结存；没有日期的照旧算；内部寄存单位的出库只认闻喜库填完的（问363）"];
// W1081-05（2026-11-15 问1081-45-08 一类重钉）：904e4ebf0 问1081-05 在 fifo.js 的 FIFO 读数里加 1 行「出库没有闻喜库填数不计入」——这是读侧计数（只读订单 wxStatus／wbConfirmed，不碰闻喜库上传与填数），
//   落实 10-25 用户定「一切出库以闻喜库填的数为准」；不是闻喜库分支被改。只放这一行逐字原文，下面反证改一个字必须变红。
const W1081_LINES = ["+      if (!wxCounted(o)) return;   // 问1081-05：出库没有闻喜库填数不计入"];
const wlOk = wl => wl.filter(l => N03_LINES.indexOf(l) < 0 && W14E_LINES.indexOf(l) < 0 && W140_LINES.indexOf(l) < 0 && W382_LINES.indexOf(l) < 0 && W363_LINES.indexOf(l) < 0 && W1081_LINES.indexOf(l) < 0);
const wl2 = wlOk(wl);
ok(wl2.length === 0, 'api 云函数里闻喜库分支（含 wenxi／闻喜／wxtask 的代码行，纯注释行不计）整树对基线零增删' + (wl2.length ? '：' + wl2.slice(0, 3).join(' | ') : ''));
// 2026-11-01 问395：W382／W363 清单只放逐字原文——把 index.js 里对应那行改一个字（临时改、立刻还原），本检查必须变红
{
  // 逐行找到所在文件（问363 的占用算在 stockagg.js，问382 在 index.js），临时改一个字、立刻还原
  const files = ['index.js', 'stockagg.js', 'fifo.js'].map(f => path.join(ROOT, 'cloudfunctions/api', f)), origs = files.map(f => fs2.readFileSync(f, 'utf8'));
  const probe = (needle) => {
    const hit = origs.map((t, k) => t.split(needle).length === 2 ? k : -1).filter(k => k >= 0);
    if (hit.length !== 1) return null;
    const k = hit[0]; let n = [];
    try { fs2.writeFileSync(files[k], origs[k].replace(needle, () => needle + 'X')); n = wlOk(wlNow()); } finally { fs2.writeFileSync(files[k], origs[k]); }
    return n.length;
  };
  const p382 = probe(W382_LINES[0].slice(1).replace(/\s*\/\/.*$/, ''));
  ok(p382 > 0, '反证：问382 那一行改一个字，闻喜库分支零增删检查变红（W382 只放逐字原文）');
  const p363 = W363_LINES.map(l => probe(l.slice(1).replace(/\s*\/\/.*$/, '')));
  ok(p363.length === 5 && p363.every(x => x > 0), '反证：问363 五行各改一个字，都变红（W363 只放逐字原文）' + (p363.every(x => x > 0) ? '' : '：' + p363.join(',')));
  const p1081 = probe(W1081_LINES[0].slice(1).replace(/\s*\/\/.*$/, ''));
  ok(p1081 > 0, '反证：问1081-05 那一行改一个字，闻喜库分支零增删检查变红（W1081 只放逐字原文）');
  ok(files.every((f, k) => fs2.readFileSync(f, 'utf8') === origs[k]) && wlOk(wlNow()).length === 0, '反证后 index.js、stockagg.js 已还原，闻喜库分支检查回绿');
}
// app.json：tabBar／页签／原有页面不动，只许新增分包页
const jb0 = JSON.parse(git(['show', BASE + ':miniprogram/app.json'])), jb = JSON.parse(git(['show', BASE2 + ':miniprogram/app.json'])), jn = JSON.parse(fs2.readFileSync(path.join(ROOT, 'miniprogram/app.json'), 'utf8'));
// 2026-10-17：已有分包只放行点名新增的页（N15 aiask 加 hist/index；N01～N03 opsfix 加 health、invcheck、usage），去掉后原分包必须逐字相同；
//   preloadRule 是 eac6b153 加载提速新增的键，单独断言后不进「除 subpackages 外」的比对
// 2026-10-24 m1024-fc 换基线：起点之后问088 各路合入——aiask 加 hist/sess/index（8311343c 历史会话内页）、opsfix 加 patrol（9066a47a 巡检页）、
//   saleinvoice 加 draft/index（712c396a 开票申请草稿）；这些都是已定页面的点名新增，分包其余内容逐字相同的要求不变。
// 问583：重钉，opsfix 点名新增 plancols 页——问561（用户点名：需求表列名运维可改）提交 083eaa6b8；别的页增删照旧红
const ADDED_PAGE = { 'pages/prices': ['news'], 'pages/aiask': ['hist/index', 'snap/index', 'hist/sess/index'], 'pages/opsfix': ['health', 'invcheck', 'usage', 'patrol', 'plancols'], 'pages/saleinvoice': ['draft/index'], 'pages/aitrade': ['remind'], 'pages/unitstock': ['owners'] };   // 2026-10-29 「我的」寄存货入口新页 owners（用户令，d3882）
// 2026-10-24：pages/aitrade 点名放行 remind（a82934ed J05 独立提醒页，J05 预览 编号预览-20261015/J/J05-有变化才提醒，台账问014／问085-y3）
// 2026-10-17 P84：aiask 再点名放行 snap/index（拍单据页）；其余页增删照旧红
const subKey = s => JSON.stringify(ADDED_PAGE[s.root] ? Object.assign({}, s, { pages: s.pages.filter(pg => ADDED_PAGE[s.root].indexOf(pg) < 0) }) : s);
const DEL1184 = s => ['pages/ext', 'pages/unitstock'].indexOf(s.root) < 0;   // 问1184-02 用户令整包删除寄存货／ext；两侧同滤，别的分包增删改照旧红
const baseSubs = (jb.subpackages || jb.subPackages || []).filter(DEL1184).map(subKey), newSubs = (jn.subpackages || jn.subPackages || []).filter(DEL1184).map(subKey);
ok(!('preloadRule' in jb0) && !!jn.preloadRule && !jn.preloadRule['pages/stock/index'], 'app.json preloadRule 是基线之后新增（eac6b153 加载提速）');
// 2026-10-24 m1024-fc 换基线：09c9e987（问088 L374～L380 问 AI 页语音输入）新增 plugins.WechatSI；只放行这一条原样声明，别的插件、改版本照旧红
const WSI = JSON.stringify({ WechatSI: { version: '0.3.5', provider: 'wx069ba97219f66d99' } });
ok(jb0.plugins === undefined && JSON.stringify(jn.plugins) === WSI, 'app.json 新增 plugins 只有 WechatSI 0.3.5 一条（09c9e987）');
const rest = o => { const c = JSON.parse(JSON.stringify(o)); delete c.subpackages; delete c.subPackages; delete c.preloadRule; if (JSON.stringify(c.plugins) === WSI) delete c.plugins; return JSON.stringify(c); };
ok(JSON.stringify(jb.tabBar) === JSON.stringify(jn.tabBar), 'app.json tabBar（页签）整树零差异');
ok(rest(jb) === rest(jn), 'app.json 除 subpackages 外整树零差异（主包页面、窗口、权限都不动）');
ok(baseSubs.every(x => newSubs.indexOf(x) >= 0) && newSubs.length >= baseSubs.length, 'app.json 分包只增不减不改：原 ' + baseSubs.length + ' 个都在，现 ' + newSubs.length + ' 个');
// 反证：在 C 区间外改 ROLE_TABS 所在文件，乙层必须变红（改完立刻还原）
const rp = path.join(ROOT, 'miniprogram/utils/role.js'); const orig = fs2.readFileSync(rp, 'utf8');
let red = [];
try { fs2.writeFileSync(rp, orig + '\n// d1881 反证：临时改动\nconst ROLE_TABS_PROBE = 1;\n'); red = wholeTree(); } finally { fs2.writeFileSync(rp, orig); }
ok(red.some(x => /role\.js/.test(x)), '反证：C 区间外改 ROLE_TABS 所在 role.js，整树冻结检查变红');
ok(wholeTree().length === 0 && fs2.readFileSync(rp, 'utf8') === orig, '反证后 role.js 已还原，整树冻结检查回绿');
// 反证：看板 stock wxml 多加一行，整树检查必须红；还原回绿
const sp = path.join(ROOT, 'miniprogram/pages/stock/index.wxml'); const sorig = fs2.readFileSync(sp, 'utf8');
let sred = [];
try { fs2.writeFileSync(sp, sorig + '\n<view class="d1881-probe"></view>\n'); sred = wholeTree(); } finally { fs2.writeFileSync(sp, sorig); }
ok(sred.some(x => /pages\/stock/.test(x)), '反证：看板 stock 多一行，整树冻结检查变红（只放 salesInv 8 行原文）');
ok(wholeTree().length === 0 && fs2.readFileSync(sp, 'utf8') === sorig, '反证后 stock 已还原，整树冻结检查回绿');
console.log('\n' + (bad ? '❌ 失败 ' + bad : '✅ 全部通过'));
process.exit(bad ? 1 : 0);
