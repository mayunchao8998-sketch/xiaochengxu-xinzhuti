// -*- coding: utf-8 -*-
// d8098 · 问1258-03／04／05＋问1263 我的页：滚动播报条、身份卡宽松、真液态原底色、任务中心并进「我的待办」五状态数格。
// 钉：播报组件存在且可点（swiper vertical 三秒、条目只取现有数、没数不播、点哪条去哪页）；身份卡内距 40 与各间距；低填充玻璃且底色层未动（.mh 渐变逐字原样）；
//     五个数格加直达路径（?g=五个键）、只有「有异常」数用红、头部没有「任务中心」格。
// 反证：内置多项撤修（MUT 清单），每项改回都必须红。
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SRC = { js: rd('miniprogram/pages/mine/index.js'), x: rd('miniprogram/pages/mine/index.wxml'), c: rd('miniprogram/pages/mine/index.wxss') };

function run(S, say) {
  let k = 0; const t = (m, c) => { if (!c) k++; if (say) console.log((c ? '  ✓ ' : '  ❌ ') + m); };
  const { js, x, c } = S;
  const rule = s => { const i = c.indexOf('\n' + s + '{'); return i < 0 ? '' : c.slice(i, c.indexOf('}', i)); };
  const head = (x.split('class="mh ')[1] || '').split('<!-- 我的待办')[0];

  // ── 播报条（1258-03）──
  t('播报条：swiper 纵向、循环自播、三秒一换、条目键 k', /<swiper class="mh-sw" vertical circular="\{\{bar\.length > 1\}\}" autoplay="\{\{bar\.length > 1\}\}" interval="3000"/.test(head) && /wx:for="\{\{bar\}\}" wx:key="k"/.test(head));
  t('播报条整条可点（barTap，data-k）且只在有条目时出', /class="mh-ar" wx:if="\{\{bar\.length\}\}"/.test(head) && /class="mh-bi" data-k="\{\{item\.k\}\}" bindtap="barTap"/.test(head));
  t('固定应收通栏已去（头部没有 goArBook 直连、没有「应收账款（万元）」）', !/goArBook|应收账款（万元）|arBal/.test(head));
  // 逻辑：把 _bar／barTap 抠出来跑
  const i0 = js.indexOf('  _bar() {'), i1 = js.indexOf('  // 问1263：任务中心五状态数');
  t('_bar／barTap 在源里', i0 > 0 && i1 > i0);
  let nav = [], todo = [];
  const sandbox = { go: (m, u) => nav.push(u), JSON, Number };
  const mk = data => { const o = vm.runInNewContext('({' + js.slice(i0, i1) + '})', sandbox); o.data = data; o.setData = p => Object.assign(o.data, p); o.goTodo = e => todo.push(e.currentTarget.dataset); o.goArBook = () => nav.push('AR'); return o; };
  const mine = [{ label: '出库单待审批', go: 'planapprove', n: 2, maxDays: 3, items: [{ _id: 'a' }], dateFrom: '1', dateTo: '2' }];
  let o = mk({ tdMine: mine, ntN: 3, tcs: [{ g: 'mine', n: '4' }], arShow: true, arBal: '128.500', bar: [] });
  o._bar();
  t('四条都有数：待办、通知、任务、应收各一条，文字全取现有数', o.data.bar.map(b => b.k).join() === 'td,nt,tk,ar' && o.data.bar[0].t === '出库单待审批　2 笔，最长 3 天' && o.data.bar[1].t === '通知　3 条未读' && o.data.bar[2].t === '我的任务　4 件待办' && o.data.bar[3].t === '应收账款　128.500 万元');
  o = mk({ tdMine: [], ntN: 0, tcs: [{ g: 'mine', n: '0' }], arShow: false, arBal: '—', bar: [] }); o._bar();
  t('没有数的条一律不播，全无则 bar 为空（整条不出）', o.data.bar.length === 0);
  o = mk({ tdMine: [{ label: '补资料', go: 'salesfix', n: 3 }, { label: '读失败', go: 'retryTodo', n: 1 }], ntN: 0, tcs: [], arShow: false, arBal: '—', bar: [] }); o._bar();
  t('补资料、读失败行不进播报', o.data.bar.length === 0);
  o = mk({ tdMine: [], ntN: 2, tcs: [{ g: 'mine', n: '未知' }], arShow: false, arBal: '—', bar: [] }); o._bar();
  t('任务数未知不编，只播通知', o.data.bar.length === 1 && o.data.bar[0].k === 'nt');
  o = mk({ tdMine: mine, ntN: 3, tcs: [], arShow: false, arBal: '—', bar: [] }); nav = []; todo = [];
  o.barTap({ currentTarget: { dataset: { k: 'td' } } }); o.barTap({ currentTarget: { dataset: { k: 'nt' } } }); o.barTap({ currentTarget: { dataset: { k: 'tk' } } }); o.barTap({ currentTarget: { dataset: { k: 'ar' } } });
  t('点开去向：待办走 goTodo、通知进 notices、任务进任务中心 g=mine、应收进应收账本', todo.length === 1 && todo[0].go === 'planapprove' && nav.join('|') === '/pages/notices/index|/pages/taskcenter/index?g=mine|AR');

  // ── 身份卡宽松（1258-04）＋真液态（1258-05）──
  const cd = rule('.mh-card');
  t('身份卡内距 40、圆角 48、高 312 不变', /padding:40rpx/.test(cd) && /border-radius:48rpx/.test(cd) && /min-height:312rpx/.test(cd));
  t('间距：单位→姓名 16、姓名→副行 16、名字块→圆钮 32、圆钮间 24、卡→播报条 48、播报条→卡底 40', /\.mh-name\{[^}]*margin-top:16rpx/.test(c) && /\.mh-sub\{[^}]*margin-top:16rpx/.test(c) && /\.mh-rb\{[^}]*margin-left:32rpx/.test(c) && /\.mh-rbtn\{[^}]*margin-left:24rpx/.test(c) && /\.mh-ar\{[^}]*margin-top:48rpx/.test(c) && /\n\.mh\{[^}]*padding:24rpx 32rpx 40rpx/.test(c));
  t('身份卡、播报条、圆钮同一做法的低填充液态玻璃（填充≤.20、模糊＋饱和、用全站玻璃阴影档 --sh-glass）', [cd, rule('.mh-ar'), rule('.mh-rbtn')].every(r => /background:rgba\(255,255,255,\.(1\d|20)\)/.test(r) && /backdrop-filter:blur\(\d+rpx\) saturate/.test(r) && /box-shadow:var\(--sh-glass\)/.test(r)));
  t('底色层不动：.mh 两道径向渐变逐字原样，卡与条上无渐变底色、无光晕层', /\.mh\{[^}]*background:radial-gradient\(ellipse 560rpx 400rpx at 12% 0,rgba\(255,255,255,\.95\),rgba\(255,255,255,0\) 72%\),radial-gradient\(ellipse 520rpx 380rpx at 100% 6%,rgba\(226,220,210,\.9\),rgba\(226,220,210,0\) 72%\); \}/.test(c) && !/linear-gradient/.test(cd + rule('.mh-ar') + rule('.mh-rbtn')) && !/\.mh-(glow|halo)|\.mh::after/.test(c));
  t('1258-02 不回退：铃红点读未读数、两枚圆钮 catchtap 不穿透', /ntDot: Number\(n\) > 0/.test(js) && /catchtap="openNotice"/.test(head) && /catchtap="openSettings"/.test(head));
  t('热区 ≥ 88：播报条 96、圆钮 88', /\.mh-ar\{[^}]*height:96rpx/.test(c) && /\.mh-rbtn\{[^}]*width:88rpx;height:88rpx/.test(c));

  // ── 五状态数格（1263）──
  const tcsM = /<view class="tcs" wx:if="\{\{tcs\.length\}\}"><view class="tcc \{\{c\.er \? 'er' : ''\}\}" wx:for="\{\{tcs\}\}" wx:for-item="c" wx:key="g" data-g="\{\{c\.g\}\}" bindtap="goTc"><text class="tck">\{\{c\.name\}\}<\/text><text class="tcv">\{\{c\.n\}\}<\/text>/.test(x);
  t('数格：标签在上、数字在下、整格可点 goTc（data-g）', tcsM);
  t('数格在「我的待办」标题行之后、钱包卡栈之前', x.indexOf('class="glabel tdh"') < x.indexOf('class="tcs"') && x.indexOf('class="tcs"') < x.indexOf('class="wstk'));
  t('goTc 直达 /pages/taskcenter/index?g=<键>', /goTc\(e\) \{ go\('navigateTo', '\/pages\/taskcenter\/index\?g=' \+ e\.currentTarget\.dataset\.g/.test(js));
  t('五个键与任务中心同序同名：mine／waiting／started／exception／completed ＝ 该我办／等别人办／已开始／有异常／已完成', /KS = \['mine', 'waiting', 'started', 'exception', 'completed'\], NMS = \['该我办', '等别人办', '已开始', '有异常', '已完成'\]/.test(js));
  t('只有「有异常」数用红，其余深色；标签 #4A4F4E', /\.tcc\.er \.tcv\{ color:var\(--red-9\); \}/.test(c) && /\.tck\{[^}]*color:#4A4F4E/.test(c) && !/\.tcv\{[^}]*red/.test(rule('.tcv')) && /er: k === 'exception' && ok && Number\(x\.count\) > 0/.test(js));
  t('字号：标签 24、数字 40；格高 ≥ 88', /\.tck\{[^}]*font-size:var\(--fs-1\)/.test(c) && /\.tcv\{[^}]*font-size:var\(--fs-4\)/.test(c) && /\.tcc\{[^}]*min-height:120rpx/.test(c));
  t('读失败的组显示「未知」不编数；闻喜库不读', /n: ok \? String\(Number\(x\.count\) \|\| 0\) : '未知'/.test(js) && /if \(role === 'wenxi'\) return;/.test(js));
  t('头部没有「任务中心」格（问1263 不重复出现）', !/goTaskCenter|任务中心（项）|taskcenter/.test(head));
  t('冻结：ROLE_TABS、闻喜库不碰（本页不引用 wxtask）', !/wxtask/.test(x) && !/ROLE_TABS\s*=/.test(js));
  t('不写说明性灰字：新增块里没有 hint／提示语类', !/class="(mh-hint|tc-hint|tcs-tip)"/.test(x));
  return k;
}

const MUTS = [
  ['M1 播报不循环不自播', S => Object.assign({}, S, { x: S.x.replace('autoplay="{{bar.length > 1}}"', '') })],
  ['M2 播报条不可点', S => Object.assign({}, S, { x: S.x.replace('bindtap="barTap"', '') })],
  ['M3 通知 0 条也播', S => Object.assign({}, S, { js: S.js.replace('if (d.ntN > 0) a.push', 'if (true) a.push') })],
  ['M4 播报点任务不去任务中心', S => Object.assign({}, S, { js: S.js.replace("'/pages/taskcenter/index?g=mine'", "'/pages/mine/index'") })],
  ['M5 应收通栏加回', S => Object.assign({}, S, { x: S.x.replace('<view class="mh-ar" wx:if="{{bar.length}}">', '<view class="mh-ar" bindtap="goArBook"><view class="mh-k">应收账款（万元）</view><view class="mh-ar" wx:if="{{bar.length}}">') })],
  ['M6 身份卡内距回 32', S => Object.assign({}, S, { c: S.c.replace('min-height:312rpx;padding:40rpx', 'min-height:312rpx;padding:32rpx') })],
  ['M7 姓名到副行回 8', S => Object.assign({}, S, { c: S.c.replace('.mh-sub{ display:flex;align-items:center;margin-top:16rpx', '.mh-sub{ display:flex;align-items:center;margin-top:8rpx') })],
  ['M8 卡面改回白色渐变实底', S => Object.assign({}, S, { c: S.c.replace('min-height:312rpx;padding:40rpx;border-radius:48rpx;\n  background:rgba(255,255,255,.18)', 'min-height:312rpx;padding:40rpx;border-radius:48rpx;\n  background:linear-gradient(160deg,rgba(255,255,255,.82),rgba(247,241,233,.7))') })],
  ['M9 .mh 底色渐变改色', S => Object.assign({}, S, { c: S.c.replace('rgba(226,220,210,.9)', 'rgba(240,160,170,.9)') })],
  ['M10 播报条回 136 高', S => Object.assign({}, S, { c: S.c.replace('margin-top:48rpx;height:96rpx', 'margin-top:48rpx;height:136rpx') })],
  ['M11 数格去掉直达（只跳首页）', S => Object.assign({}, S, { js: S.js.replace("'/pages/taskcenter/index?g=' + e.currentTarget.dataset.g", "'/pages/taskcenter/index'") })],
  ['M12 数格不绑点击', S => Object.assign({}, S, { x: S.x.replace('bindtap="goTc"', '') })],
  ['M13 所有数用红', S => Object.assign({}, S, { c: S.c.replace('.tcv{ margin-top:8rpx;', '.tcv{ color:var(--red-9);margin-top:8rpx;') })],
  ['M14 异常数 0 也标红', S => Object.assign({}, S, { js: S.js.replace("er: k === 'exception' && ok && Number(x.count) > 0", "er: k === 'exception'") })],
  ['M15 读失败编 0', S => Object.assign({}, S, { js: S.js.replace(": '未知', er:", ": '0', er:") })],
  ['M16 头部加回任务中心格', S => Object.assign({}, S, { x: S.x.replace('<view class="mh-card"', '<view bindtap="goTaskCenter">任务中心（项）</view><view class="mh-card"') })],
  ['M17 闻喜库也读任务数', S => Object.assign({}, S, { js: S.js.replace("if (role === 'wenxi') return;", '') })],
  ['M18 铃红点常亮', S => Object.assign({}, S, { js: S.js.replace('ntDot: Number(n) > 0', 'ntDot: true') })],
];

console.log('d8098 问1258-03／04／05＋问1263 我的页播报条与任务中心数格');
const k0 = run(SRC, true);
let bad = k0;
for (const [nm, f] of MUTS) { const S2 = f(SRC); const changed = JSON.stringify(S2) !== JSON.stringify(SRC); const r = changed ? run(S2, false) : 0; const ok = changed && r > 0; if (!ok) bad++; console.log((ok ? '  ✓ ' : '  ❌ ') + '反证 ' + nm + (changed ? '：红 ' + r + ' 项' : '：改动没生效'));}
console.log(bad ? '❌ d8098 红 ' + bad : '✓ d8098 全过');
process.exit(bad ? 1 : 0);
