// d136 · 2026-09-20 用户实机：**从客户页点「锁货锁价」进去，还是普通提货。**
// 两个 bug 叠在一起，任何一个单独存在都足以让这个功能整个不生效：
//
//   A. 草稿把入口参数吃掉了 —— onLoad 按 lock=1 置了 lockMode:true，
//      onShow 紧接着 restoreDraft()，而 lockMode 在 _draftKeys 里，上次草稿的 false 盖回来。
//      **入口说的是他这一次的意图，草稿是上一次的；被上一次压住了。**
//   B. editMode 初值写成了 'change' —— 'change' 的意思是「在给一张已有计划提修改申请」，
//      那一档锁货锁价是只读的（wxml:213）。于是**新建计划也被当成"申请修改"**，
//      那一行永远渲染成「否（不可改）」，**这个开关自打有它那天起就没人拨得动过。**
//
// 这条演练**驱动页面真本**（mkPage），不是静态搜字符串：A 是时序问题，静态断言看不出来。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const W = globalThis.wx;
let store = {}, role = 'guest';
const ME = { _openid: 'o-t', companyKey: '演练公司', role: 'guest', status: 'active' };
const DK = pg => require('../miniprogram/utils/draft.js').keyFor(ME, pg);   // 2026-09-23 F4 先修：草稿 key 带身份（返修 4：只认当前登录身份）
W.getStorageSync = k => (k === 'user_role' ? role : store[k] === undefined ? '' : store[k]);
W.setStorageSync = (k, v) => { store[k] = v; };
W.removeStorageSync = k => { delete store[k]; };
W.pageScrollTo = () => {};
W.cloud.callFunction = async () => ({ result: { ok: false } });
const call = async () => [];

// 上一次填过、**没开锁货**的草稿。restoreDraft 要求 cars 非空才会恢复，照真实形状给。
const OLD_DRAFT = {
  mode: 'single', carCount: 1, planType: 'out', customerName: '山西超跃贸易有限公司',
  cars: [{ prov: '晋', plateBody: 'A12345', driver: '王师傅', driverPhone: '13800001111',
           rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', pieces: 3, weight: 6.3 }] }],
  lockMode: false, payMode: 'prepay', channel: 'external'
};

async function open(opts, withDraft) {
  store = {};   // 2026-09-23 F4 先修：草稿 key 带身份
  if (withDraft) store[DK('plan')] = { t: Date.now(), d: OLD_DRAFT };
  const pg = mkPage('pages/plan/index.js', { call, me: ME, askNotice: async () => true, alert: () => {} });
  pg.onLoad(opts || {});
  pg.onShow();
  await sleep(80);
  return pg;
}

(async () => {
  console.log('\n【d136】锁货锁价入口');

  console.log('\n══ A 草稿不许盖掉入口带来的意图 ══');
  let pg = await open({ lock: '1' }, false);
  ok(pg.data.lockMode === true, '没有草稿时，lock=1 进来就是锁货态（这一条本来就是对的，作对照组）');

  pg = await open({ lock: '1' }, true);
  ok(pg.data.lockMode === true,
     '★ 有上次草稿（lockMode:false）时，lock=1 仍然是锁货态 —— 入口压草稿，不是草稿压入口');
  ok(pg.data.customerName === '山西超跃贸易有限公司' && (pg.data.cars[0].rows || []).length === 1,
     '★ 草稿其余内容照常恢复（只摘掉 lockMode 这一个键，不是把整个草稿丢掉）');

  pg = await open({}, true);
  ok(pg.data.lockMode === false,
     '★ 不带 lock=1 正常进来时，草稿里的 lockMode 照常恢复（没把"恢复草稿"这件事一起废掉）');
  // 反过来也要成立：上次开着锁、这次普通进来，应当恢复成开着
  store = {}; store[DK('plan')] = { t: Date.now(), d: Object.assign({}, OLD_DRAFT, { lockMode: true }) };
  let pg2 = mkPage('pages/plan/index.js', { call, me: ME, askNotice: async () => true, alert: () => {} });
  pg2.onLoad({}); pg2.onShow(); await sleep(80);
  ok(pg2.data.lockMode === true, '上次草稿开着锁、这次普通进来：照常恢复成开着（草稿本身没被削）');

  console.log('\n══ B editMode 初值：新建计划那一行必须是可拨的开关，不是「否（不可改）」══');
  // wxml:213 的判据：editMode === 'change' || editMode === 'lockfill' → 渲染只读文字；否则渲染 <switch>
  const RO = m => (m === 'change' || m === 'lockfill');
  pg = await open({}, false);
  ok(pg.data.editPlanId === '', '新建计划：没有 editPlanId');
  ok(!RO(pg.data.editMode),
     '★ 新建计划时 editMode 不是 change/lockfill，那一行渲染成 <switch>（他拨得动）　得 ' + JSON.stringify(pg.data.editMode));
  // 拨得动这件事本身也验一下：setLock 能把它拨开
  pg.setLock({ detail: { value: true } });
  ok(pg.data.lockMode === true, '★ 拨开关真的生效（setLock 落到 lockMode）');

  // 放弃编辑之后要回到"新建态"，不能留着 'change'
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram', 'pages', 'plan', 'index.js'), 'utf8');
  const nc = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');   // 判据只读代码，先剥注释
  // 问602（11-06）：原正则 /cancelEdit\s*\(…/ 先撞上 :197 的调用 this.cancelEdit()、取错了块；改锚方法定义（行首两格 `cancelEdit() {`），只更准，判据不变
  const cancelOf = t => (t.match(/\n  cancelEdit\(\) \{[\s\S]*?\n  \},/) || [''])[0];
  const cancelOk = b => /editMode:\s*''/.test(b) && !/editMode:\s*'change'/.test(b);
  const cancelBlk = cancelOf(nc);
  ok(!!cancelBlk && (nc.match(/\n  cancelEdit\(\) \{/g) || []).length === 1, '取得到 cancelEdit 的函数体（锚方法定义，且只有一处定义）');
  ok(cancelOk(cancelBlk),
     '★ cancelEdit 把 editMode 清回空串（放弃编辑＝回到新建态，留着 change 开关又变只读）');
  { const bad1 = cancelBlk.replace(/editMode:\s*''/, "editMode: 'change'");
    ok(bad1 !== cancelBlk && !cancelOk(cancelOf(nc.rg(cancelBlk, bad1))), '反证：cancelEdit 写回 \'change\' → 上条判红'); }
  // 初值也从源码认一次：两处都不许再写 'change'
  const dataBlk = (nc.match(/data:\s*\{[\s\S]*?\n  \},/) || [''])[0];
  ok(/editMode:\s*''/.test(dataBlk), '★ data 初值是空串');

  console.log('\n══ C 真进了编辑态时，只读仍然要只读（别把 B 修过头）══');
  ok(RO('change') && RO('lockfill'), '（判据本身：change / lockfill 两档确实算只读）');
  ok(/editMode:\s*mode\s*\|\|\s*'change'/.test(nc),
     '★ startEdit 仍按传进来的 mode 设值、缺省仍是 change —— 编辑态没被 B 的改动削掉');

  console.log('\n══ D 合计+提交提成底部浮层（2026-09-20 结构改动）══');
  const fs2 = require('fs'), pa2 = require('path');
  const RD = f => fs2.readFileSync(pa2.join(__dirname, '..', 'miniprogram', 'pages', 'plan', f), 'utf8');
  const wx_ = RD('index.wxml'), ws_ = RD('index.wxss'), js_ = RD('index.js');
  const wxNc = wx_.replace(/<!--[\s\S]*?-->/g, '');          // 判据只读代码，先剥注释
  const wsNc = ws_.replace(/\/\*[\s\S]*?\*\//g, '');
  const jsNc = js_.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

  // ① 位置：必须在页面根节点之外、custom-tab-bar 之前。在根节点里面就跟着页面滚，等于没搬。
  const iBar = wxNc.indexOf('class="planbar'), iTab = wxNc.indexOf('<custom-tab-bar');
  // 「在根节点之外」＝**它前面的 <view> 全都闭合了**（深度 0）。
  // 第一版判据写的是 `</view>\n<view class="planbar"` 这个字面形状，被中间那段注释隔开就红了 ——
  // 判的是排版不是结构。改成真的数嵌套深度。
  // 切到**浮层自己那个 `<view` 之前**，不是切到 class= 那个属性 ——
  // 切到属性上会把浮层自己的开标签数进去，深度永远多 1（第二版判据就栽在这六个字符上）。
  const before = wxNc.slice(0, wxNc.lastIndexOf('<view', iBar));
  const depth = (before.match(/<view\b/g) || []).length - (before.match(/<\/view>/g) || []).length;
  ok(iBar > 0 && iTab > iBar, '★ 浮层在 custom-tab-bar 之前');
  // 2026-10-10 wp1 P002：定稿要 .planbar 落在 .v2 根内（.v2 .perr / .pbtn.off 才生效）；根上无 transform/filter，fixed 照样不随页面滚 —— 判据由「深度 0」改为「深度 1（只在根里）」
  ok(depth === 1, '★ 浮层在 .v2 根节点之内一层（嵌套深度 ' + depth + '；position:fixed，根上无 transform/filter）');
  ok(!/class="ptally2"/.test(wxNc), '原来卡里那两行合计已经搬走（不是复制一份、两处都在）');

  // ② 不许浮一条空条：加载中/出错时整条不渲染
  ok(/<view class="planbar[^>]*wx:if="\{\{!loading && !error[^"]*\}\}"/.test(wxNc),
     '★ 加载中/出错时整条不渲染（否则开页先闪一条「合计 0.000 吨」的空壳）');

  // ③ 键盘避让 —— 这一页全是输入框，没有它浮层就盖住他正在填的那一格
  ok(/kb: false/.test(jsNc), 'data 里有 kb');
  // 2026-09-23 返修 B2：键盘让位收进 utils/kbd.js（高度事件 + 输入框焦点两路），这页改成调它；绑 / 解绑的要求不变
  ok(/onLoad\([^)]*\)\s*\{[\s\S]{0,1200}kbd\.attach\(this\)/.test(jsNc), '★ onLoad 绑了键盘高度变化（kbd.attach）');
  ok(/onUnload\(\)[\s\S]{0,240}kbd\.detach\(this\)/.test(jsNc),
     '★ onUnload 解绑（只绑不解＝页面走了回调还留着，下次进来绑第二个）');
  ok(/class="planbar \{\{kb \? 'kbhide' : ''\}\}"/.test(wxNc), '★ 键盘弹起时这一条让位');
  ok(/\.planbar\.kbhide\{[^}]*pointer-events:none/.test(wsNc.replace(/\s+/g, ' ')),
     'kbhide 不只是透明，还要不可点（只 opacity:0 的话他会点到看不见的按钮）');

  // ④ 底部留白跟着加大，否则滚到底「我的计划」最后一行被浮层盖住
  // ★ 2026-09-20 改值：340 → 440。**不是代码坏了，是我那笔高度账算错了。**
  // 先前注释里写「浮层高约 150–180」是**估的**；设计 headless 渲染实测 `.planbar` **实高 189rpx**，
  // 加上离底 180rpx，顶离屏底 369rpx > 340 —— **滚到底最后一行仍被压掉约 29rpx**，
  // 我方送货多一行运费还要再 +42rpx。440 = 180 + 189 + 42 + 呼吸 24。
  // 记一句：**这条闸当初钉住的是一个估算值**，所以它守住了"没人乱改"，却守不住"当初就估错了"。
  // 判据只能钉「有没有按当前口径写」，**钉不出这个数本身对不对** —— 那得靠量。
  ok(/padding:16rpx 32rpx calc\(440rpx \+ env\(safe-area-inset-bottom\)\)/.test(wsNc),
     '★ .page 底部留白 440（实测账：离底 180 + 浮条实高 189 + 运费行 42 + 呼吸 24）');

  // ⑤ 提交按钮在玻璃浮层上必须看得出是按钮
  // ★ 2026-09-20 更正：原来这条钉「浮层里的提交按钮要深绿」，**前提是错的** ——
  // `.pbtn.main`（plan/index.wxss:106）本来就是深绿，我看的是 `.pbtn` 基类那身白玻璃。
  // 我那条覆盖还把五个页面共用的主按钮配方削掉了。现在反过来钉：
  // **浮层里不许再声明一遍底色和阴影** —— 让它继承 `.pbtn.main`，全 app 的主按钮长一个样。
  // 问602（11-06）：问583① 已把主钮从深绿 #486048 改成玻璃（d4083），「认一下」改钉现行主钮配方；主判据「浮层不重写底色和阴影」一字不松
  const cp = t => t.replace(/\s+/g, ' ').replace(/ ?([{};:,]) ?/g, '$1'); // 问1044 主包压缩后样式为紧凑写法，判据不看空白
  const pbOf = t => (cp(t).match(/\.planbar \.pbtn\.main\{[^}]*\}/) || [''])[0];
  const pbOk = b => !!b && !/background|box-shadow/.test(b);
  const pbMain = pbOf(wsNc);
  ok(!!pbMain, '浮层里给了提交按钮一条规则（外边距）');
  ok(pbOk(pbMain),
     '★ 但**不重写底色和阴影** —— 让它继承 .pbtn.main 的现行配方，重写一遍只会把既有配方削掉');
  { const W = cp(wsNc);
    ok(W.indexOf(cp('.pbtn.main,.sbtn,.pldb.main{ position:relative; isolation:isolate; color:var(--cel-ink); text-shadow:none; background:linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,0) 55%),linear-gradient(160deg,rgba(176,214,203,.7),rgba(214,230,224,.85)) !important; box-shadow:var(--sh-glass),var(--sh-float);')) >= 0
       && /\.lite \.pbtn\.main,\.lite \.sbtn,\.lite \.pldb\.main\{background:#D6E6E0 !important;box-shadow:none;/.test(W)
       && !/\.pbtn\.main\{[^}]*#486048/.test(W),
       '（认一下：.pbtn.main 现行配方＝青瓷玻璃两层渐变＋玻璃阴影，lite #D6E6E0，不再是深绿 #486048，判据没读空）'); }
  { const bad2 = cp(wsNc).replace('.planbar .pbtn.main{margin-top:16rpx;}', '.planbar .pbtn.main{margin-top:16rpx;background:#486048;}');
    ok(bad2 !== cp(wsNc) && !pbOk(pbOf(bad2)), '反证：浮层重写底色 → 上条判红'); }

  console.log(bad ? '\n❌ d136 有 ' + bad + ' 处不对' : '\n✅ d136 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
