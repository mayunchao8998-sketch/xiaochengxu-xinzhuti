// d2214 N13-v4 接线：只在审批页空状态、只领导；不挡页不弹错；闻喜库与冻结页零差异；d2141 n13_no_ai 仍成立（卡不在 emptydraw 里）。反证：改文件，对应断言必须变红
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const path = require('path'), fs = require('fs'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
// 问838／问854：AI 建议卡从审批中心空状态搬到领导审批首页（pages/planapprove）；审批中心页里不许再有
const WX = rd('miniprogram/components/pg-approve/index.wxml'), JS = rd('miniprogram/pages/approve/aisug/index.js') + rd('miniprogram/pages/planapprove/logic.js'),   // 取数在分包组件 attached，点击处理在页面
 JSON_ = rd('miniprogram/components/pg-approve/index.json');
const OLD = rd('miniprogram/pages/approve/index.wxml') + rd('miniprogram/pages/approve/index.js') + rd('miniprogram/pages/approve/index.json');
const API = rd('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const chk = (wx, js, jn, api) => ({
  gate: (wx.match(/<aisug\b/g) || []).length === 1 && /<aisug wx:if="\{\{todayOk\}\}"/.test(wx) && wx.indexOf('<todaycard') < wx.indexOf('<aisug') && wx.indexOf('<aisug') < wx.indexOf('seg5-wrap') && !/<aisug[^>]*\btop\b/.test(wx) && !/aisug|loadSug|qApproveSug/.test(OLD),   // 问841：整页只一份，在招呼语下、分段前，三态同一位置
  reg: /"aisug": "[^"]*aisug\/index"/.test(jn) && /"componentPlaceholder":\s*\{\s*"aisug":\s*"view"\s*\}/.test(jn),   // 主包页引用分包组件：必配占位，防真机白屏
  load: /attached\(\) \{ call\('qApproveSug'\)/.test(js),
  quiet: /call\('qApproveSug'\)\.then[\s\S]{0,400}?\.catch\(err => \{ console\.error\('\[问137\]/.test(js) && !/qApproveSug[^\n]*alert\(/.test(js),
  act: /sugAct\(e\)/.test(js) && /sugRow\(e\)/.test(js) && /bind:act="sugAct"/.test(wx) && /bind:row="sugRow"/.test(wx),
  case: /case 'qApproveSug':\s+return await actQApproveSug\(me, event\);/.test(api),
  noai: !/qApproveSug[\s\S]{0,400}(askAI|callModel|hunyuan|chatCompletion)/.test(api.slice(api.indexOf('async function actQApproveSug'), api.indexOf('async function actQApproveSug') + 2500))
});
const R = chk(WX, JS, JSON_, API);
ok(R.gate, '1 审批首页只有一份 aisug：招呼语（todaycard）之后、分段之前，条件只看 todayOk，不再有底部那份');
ok(R.reg, '2 页面登记了 aisug 组件并配 componentPlaceholder（主包页引用分包组件）');
ok(/"componentPlaceholder":\s*\{\s*"aisug":\s*"view"\s*\}/.test(rd('miniprogram/components/pg-approve/index.json')) && (JS.match(/call\('qApproveSug'\)/g) || []).length === 1, '2b 槽内模块 pg-approve 同样配占位；qApproveSug 整个审批首页只取一次');
ok(R.load, '3 只有领导且待办清零才去取；其余清掉旧数据');
ok(R.quiet, '4 取不到静默不出卡，不挡页不弹错');
ok(R.act, '5 按钮事件接到页内 sugAct，看已处理切页签、其余进审批页');
ok(R.case, '6 云函数登记了 qApproveSug');
ok(R.noai, '7 qApproveSug 里不调模型（纯规则）');
const emp = rd('miniprogram/components/emptydraw/index.wxml') + rd('miniprogram/components/emptydraw/index.wxss');
ok(!/AI 建议/.test(emp), '8 d2141 n13_no_ai 仍成立：AI 建议卡在 aisug 组件里，不在 emptydraw（说明：该演练原意是「空状态插画不带 AI 建议」，本次卡是插画下方独立组件，未改该演练）');
const ROLE = rd('miniprogram/utils/role.js');
let frozen = true, why = '';
try {
  const dw = cp.execSync('git diff --name-only HEAD -- miniprogram/pages/wxtask', { cwd: ROOT }).toString().trim();
  const untracked = cp.execSync('git ls-files --others --exclude-standard -- miniprogram/pages/wxtask', { cwd: ROOT }).toString().trim();
  // 问1081-26：问1017 经批给闻喜库加「出货单位」一行（9361c6ecf，d869 已重钉），基线从 f02bfe64 前移到 9361c6ecf，差异仍必须为零
  // 2026-10-17 审核：m1016-n1516 分支已并入（b358184c 合并 f02bfe64）后删掉，改比它的头 f02bfe64
  const br = cp.execSync('git diff --name-only 9361c6ecf HEAD -- miniprogram/pages/wxtask', { cwd: ROOT }).toString().trim();
  frozen = !dw && !untracked && !br; why = dw + untracked + br;
} catch (e) { frozen = false; why = String(e.message).slice(0, 80); }
ok(frozen, '9 闻喜库 pages/wxtask 相对 HEAD 与上一分支零差异' + (why ? '（' + why + '）' : ''));
ok(!/aisug|qApproveSug/.test(ROLE), '10 ROLE_TABS 所在 role.js 没沾卡');
console.log('--- 反证 ---');
const mut = (name, wx, js, jn, api, key) => ok(chk(wx, js, jn, api)[key] === false, '反证：' + name + ' → 对应断言变红');
mut('又多出一份（底部那份回来）', WX.rg('seg5-wrap', '<aisug rows="{{brief.rows}}" /><view class="seg5-wrap'), JS, JSON_, API, 'gate');
mut('挪到分段之后', WX.rg(/ *<aisug [^\n]*\n/, '').rg('seg5-wrap', 'seg5-wrap"></view><aisug wx:if="{{todayOk}}"></aisug><view class="x'), JS, JSON_, API, 'gate');
mut('漏登记组件', WX, JS, JSON_.rg('"aisug"', '"aisugx"'), API, 'reg');
mut('漏配占位', WX, JS, JSON_.rg('"componentPlaceholder"', '"componentPlaceholderx"'), API, 'reg');
mut('不去取数', WX, JS.rg("call('qApproveSug')", "call('qApproveSugX')"), JSON_, API, 'load');
mut('取失败弹错', WX, JS.rg("console.error('[问137] qApproveSug 取数失败，AI 建议区不出', err && (err.message || err.errMsg || err))", "alert(err)"), JSON_, API, 'quiet');
mut('取失败全吞不留日志（问137 回退）', WX, JS.rg(/\.catch\(err => \{ console\.error\('\[问137\][^\n]*\}\);/, '.catch(() => {});'), JSON_, API, 'quiet');
mut('按钮不接事件', WX.split(' bind:act="sugAct"').join(''), JS, JSON_, API, 'act');
mut('云函数没登记', WX, JS, JSON_, API.rg("case 'qApproveSug'", "case 'qApproveSugX'"), 'case');
console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
process.exit(bad ? 1 : 0);
