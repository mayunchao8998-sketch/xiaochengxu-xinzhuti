// d137 · 2026-09-20 页面操作排查出的八条：**转圈没有尽头 / 失败悄无声息 / 重复点得动**。
//
// 三类病，判据各不相同，别混成一句「加 catch」：
//   甲 **转圈没有尽头**：`then` 链没有 catch，失败时 loading 永远为真 —— 他连重试按钮都看不到。
//   乙 **把失败伪装成空**：`catch(() => setData({ x: [] }))` —— 他看到空的以为活干完了，
//      而其实是几张单没拉回来。**空和坏是两回事**，这一类最坑。
//   丙 **重复点得动**：改钱/打标这种动作没有 busy 守卫，点下去界面没反应，他就再点一次。
//
// 判据只读代码（先剥注释）—— 今晚已经栽过一次「断言被自己的注释满足」。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => { try { return fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8'); } catch (e) { return ''; } };
const NC = p => R(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
// 取一个函数体。★ 第一版写的是 `src.indexOf(name + '(')` —— **找到的是调用点不是定义**
// （`this.load(true)` 在 `load() {` 前面），于是整段判据都在读错的地方，九条一起假红。
// 认定义要认它的形状：**行首两格缩进 + 名字 + 参数 + `{`**。
function fnOf(src, name) {
  const m = new RegExp('\\n  ' + name + '\\s*\\([^)]*\\)\\s*\\{').exec(src);
  if (!m) return '';
  const i = m.index + 1;
  const s = src.indexOf('{', i);
  if (s < 0) return '';
  let d = 0;
  for (let k = s; k < src.length; k++) {
    if (src[k] === '{') d++;
    else if (src[k] === '}') { d--; if (d === 0) return src.slice(i, k + 1); }
  }
  return '';
}

console.log('【d137】转圈要有尽头 · 失败要说话 · 动作不许重复点');

console.log('\n══ 甲 转圈没有尽头 ══');
// O1 approve：里面那个 Promise.all 早有 catch，**但 fetchMe 本身失败时没人接** ——
// loading 不置 false、loadErr 不置 true，整页永远「加载中」，连重试按钮都不出来。
const apJ = NC('pages/approve/index.js'), apW = R('pages/approve/index.wxml');
const apLoad = fnOf(apJ, 'load');
ok(/fetchMe\(\)\.then/.test(apLoad), 'approve 的 load 里确实是 fetchMe().then（判据没读空）');
ok(/\}\)\.catch\([\s\S]{0,300}loadErr: true/.test(apLoad),
   '★ fetchMe 那一层有 catch，并置 loadErr —— 否则整页停在「加载中」，一条出路都没有');
ok(/wx:if="\{\{loadErr\}\}"[\s\S]{0,80}bindtap="retry"/.test(apW), '界面那一半：loadErr 时出重试（这条本来就有，确认没被改坏）');

// O8 add：qPageBoot 这一支既带红点又带业务经理那一整块
const adJ = NC('pages/add/index.js'), adW = R('pages/add/index.wxml');
const adBoot = fnOf(adJ, 'loadBoot');
ok(/catch\([\s\S]{0,160}bootErr: true/.test(adBoot), '★ add 的 qPageBoot 失败要置 bootErr（原来 catch 是空的）');
ok(!/catch\(\(\) => \{\}\)/.test(adBoot), 'add 那个空 catch 已经没了');
ok(/wx:if="\{\{bootErr\}\}"[\s\S]{0,60}bindtap="loadBoot"/.test(adW), '★ 界面上能看见、能点着重试');
// **红点那条老口径不许被顺手改掉**：取不到不拦着他建单（10-04 审核定：页签条上的红点读失败保留上次的数，不再清成 0，见下）
{
  const tb = R('custom-tab-bar/index.js');
  ok(!/catch\(\(\) => this\.setData\(\{ todo: 0/.test(tb) && !/todoJoin: 0 \}\)\)/.test(tb), '★ 页签条红点读失败不再清成 0（10-04 审核定：保留上次的数）');
  ok(/call\('qTodo', todoArg\(\)\)[\s\S]*?\.catch\(\(\) => \{[^\n]*todoUnknown: true/.test(tb), '★ X3 qTodo 失败标未知，界面不以旧数冒充实时数');
  ok(/call\('qCompanyStaff'\)\.then\([\s\S]*?\.catch\(\(\) => \{[^\n]*joinUnknown: true/.test(tb), '★ X3 加入审批计数失败标未知，允许重新取数');
  ok(/_todoRole !== undefined && \(this\._todoRole !== role[\s\S]{0,200}todoJoin: 0/.test(tb), '★ 换岗时旧岗的数先清零（loadTodo）');
}
ok(/planExport !== undefined/.test(adBoot) && !/loading: true/.test(adBoot),
   '★ 「红点取不到当 0、不影响建单页本身」这条老口径没被削掉（只给业务经理那块加了重试行）');

console.log('\n══ 乙 把失败伪装成空（这一类最坑）══');
const stJ = NC('pages/settle/index.js'), stW = R('pages/settle/index.wxml');
const stTodo = fnOf(stJ, 'loadSaleTodo');
ok(/saleTodoErr: true/.test(stTodo), '★ settle 的销售待结算：失败置 saleTodoErr，不再只写 saleTodo: []');
ok(!/catch\(\(\) => this\.setData\(\{ saleTodo: \[\] \}\)\)/.test(stJ), '原来那句「失败＝空数组」已经没了');
ok(/wx:if="\{\{isSales && saleTodoErr\}\}"/.test(stW) && /加载失败/.test(stW),
   '★ 界面上分得开：空是空、坏是坏，坏了能重试');

const mnJ = NC('pages/mine/index.js'), mnW = R('pages/mine/index.wxml');
const mnPv = fnOf(mnJ, 'loadPurchaseView');
ok(/pErr: '[^']+'/.test(mnPv), '★ 物采本月入库：失败给一句人话（原来 catch 是空的，数字停在初值像真数）');
ok(!/getConfig/.test(mnPv), '★ 物采不再拉额度（2026-09-29 用户令：预付额度只给领导、运维）');
ok(/pHeroTons: '—'/.test(mnPv),
   '★ 而且把数字清成「—」：**停在 0.000 比显示「—」更糟**，那看着像"这个月真没入库"');
ok(/wx:if="\{\{isPurchaseView && \(pErr \|\| pFundErr\)( && !previewing)?\}\}"[\s\S]{0,60}bindtap="loadPurchaseView"/.test(mnW),   // 1.11 返修：预览别岗时不出（那是运维自己的数）
   '★ 界面上能看见、能点着重拉');

console.log('\n══ 丙 重复点得动 ══');
const dtJ = NC('pages/detail/index.js');
const unset = fnOf(dtJ, 'unsettleSale');
ok(/if \(this\.data\.saleBusy\) return;/.test(unset), '★ 撤销销售结算：入口有 busy 守卫（这是一次改钱的动作）');
ok(/showLoading/.test(unset) && (unset.match(/hideLoading/g) || []).length >= 2,
   '★ 有转圈，且成功/失败两头都收（只在一头收＝另一头永远转下去）');
// O5 守卫必须在**函数入口**，不能在 chooseMedia 的回调里
const scan = fnOf(dtJ, 'scanWb');
const iGuard = scan.indexOf('if (this.data.wbBusy) return;');
const iChoose = scan.indexOf('wx.chooseMedia');
ok(iGuard > 0 && iChoose > 0 && iGuard < iChoose,
   '★ scanWb 的守卫在 chooseMedia **之前** —— 写在回调里等于没写，那时选图窗都还没弹，双击起两条 OCR');

const lsJ = NC('pages/list/index.js');
const mark = fnOf(lsJ, 'markInvoice');
ok(/if \(this\.data\.marking\) return;/.test(mark), '★ 销项打标有 busy 守卫');
ok((mark.match(/marking: false/g) || []).length >= 2, '★ 成功/失败两头都把 marking 放掉（只放一头就卡死了）');

console.log('\n══ 丁 plan / planexport 补查四条（2026-09-20 夜）══');
// 这三处都在 `modal` 或 `askReason` 的回调里直接 call —— **确认框一关就没有任何反馈**，
// 他会再点一次。三个都是不可逆的动作：出提货申请单（锁的货和价转成单）、撤回计划、申请作废。
// 同文件的 submit() 一直有 submitting 守卫，planexport 的 issuePickup 有 busyId —— **这三处是漏网，不是另一套口径**。
const plJ = NC('pages/plan/index.js');
// 2026-09-23 C1 返修：去提货、客户撤回改走 utils/planActs.js 同一份——三条保证改查新家：
// 本页 _actHost 的 busy 用原来那个 submitting + 带 mask 转圈，planActs 进门看 isBusy，成功 finish / 失败 failed 都 busy('') 放掉
const PAJ = NC('utils/planActs.js');
const hostSeg = plJ.slice(plJ.indexOf('  _actHost() {'), plJ.indexOf('  _actHost() {') + 500);
// 2026-09-24 C10（审核定 ②）：计划「申请作废」并进「申请撤回」，走 planActs.applyWithdraw（同一套 busy 守卫 / mask 转圈 / 两头放掉）
[['issuePickup', 'issuePickup', '去提货'], ['cancelMine', 'cancelMine', '客户撤回计划'], ['applyWithdraw', 'applyWithdraw', '申请撤回（原「申请作废」并入）']].forEach(function (x) {
  const fn = PAJ.slice(PAJ.indexOf('function ' + x[1] + '(p, host) {'), PAJ.indexOf('\n}\n', PAJ.indexOf('function ' + x[1] + '(p, host) {')));
  ok(new RegExp('PA\\.' + x[0] + '\\(p, this\\._actHost\\(\\)\\)').test(plJ) && /if \(!p \|\| host\.isBusy\(\)\) return;/.test(fn) && /isBusy: \(\) => !!this\.data\.submitting/.test(hostSeg), '★ ' + x[2] + '：有 busy 守卫（planActs 进门看本页 submitting）');
  ok(/busy: id => \{ this\.setData\(\{ submitting: !!id \}\); if \(id\) wx\.showLoading\(\{ title: '[^']+', mask: true \}\)/.test(hostSeg), '★ ' + x[2] + '：有带 mask 的转圈（_actHost）');
  ok(/host\.busy\(p\._id\)/.test(fn) && (/finish\(host/.test(fn) || /host\.busy\(''\)/.test(fn)) && /function finish\(host, text\) \{ host\.busy\(''\)/.test(PAJ) && /function failed\(host, title\) \{ return function \(err\) \{ host\.busy\(''\)/.test(PAJ), '★ ' + x[2] + '：成功/失败两头都把守卫放掉');
});
// O12：不同意重传，成功原来悄无声息
const pxJ3 = NC('pages/planexport/index.js');
const rf = fnOf(pxJ3, 'refuseRetake');
ok(/okSign\(/.test(rf), '★ 不同意重传：成功给回执（那一行从列表上消失，他得知道是自己办成了）');

console.log(bad ? '\n❌ d137 有 ' + bad + ' 处不对' : '\n✅ d137 全部通过');
process.exit(bad ? 1 : 0);
