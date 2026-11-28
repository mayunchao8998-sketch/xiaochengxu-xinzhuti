// d118 · 入口按角色重排（2026-09-20 用户定的第三步）+ 两个就地弹层的 js 落地。
// 口径：一个页签＝一条完整业务线；单个角色自己操作的过程中不该跳（SKILL.md §0.5）。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => { try { return fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8'); } catch (e) { return ''; } };

console.log('【d118】入口重排 + 批量查弹层 + 计划精确落点');

const spJs = R('pages/salesplan/index.js'), spW = R('pages/salesplan/index.wxml'),
      adJs = R('pages/add/index.js'), plJs = R('pages/plan/index.js'),
      inJs = R('pages/inventory/index.js'), inW = R('pages/inventory/index.wxml'),
      inN = R('pages/inventory/index.json'), lkJs = R('pages/lookup/index.js');

console.log('\n① 业务经理那条线：出库清单导入 / 直发录入，就在他自己的页签上');
ok(/bindtap="goOutImport"/.test(spW) && /goOutImport: function \(\)/.test(spJs), '出库清单导入：入口 + js 都在');
ok(/outimport\/index/.test(spJs), '指向 pages/outimport（照 add 那行）');
ok(/bindtap="goDirect"/.test(spW) && /goDirect: function \(\)/.test(spJs), '直发录入：入口 + js 都在');

console.log('\n② 直发这条：add 是 tabBar 页，switchTab 带不了参数——走一次性存储标记，不新造模式');
ok(/setStorageSync\('openDirect'/.test(spJs) && /switchTab/.test(spJs), 'salesplan 写标记 + switchTab');
ok(/getStorageSync\('openDirect'\)/.test(adJs) && /removeStorageSync\('openDirect'\)/.test(adJs),
   'add 的 onShow 读一次就删（不删的话下次自己点进来也会莫名其妙弹出直发表单）');
ok(/openDirect[\s\S]{0,300}isSales\(\)/.test(adJs), '只有业务经理读到才开（别的岗位读到标记也不开）');
ok(/openDirect[\s\S]{0,400}this\.goDirect\(\)/.test(adJs), '复用本页现成的 goDirect，不另写一份展开逻辑');

console.log('\n③ plan 精确落点：带 edit=<id> 进去直接进那张的编辑态（总则第 2 条）');
ok(/options\.edit/.test(plJs) && /_editWant/.test(plJs), 'onLoad 接 edit/mode 参数');
ok(/loadPlans[\s\S]*?this\._editWant[\s\S]{0,400}startEdit\(hit, want\.mode\)/.test(plJs),
   '计划拉回来之后才 startEdit（onLoad 那会儿还没有数据，认不出是哪张）');
ok(/这张计划不在列表里/.test(plJs), '指过来的那张已不在列表时说清楚，不静默失败');
ok(/_editWant = null/.test(plJs), '只进一次编辑态（消费掉），失败路径也清');

console.log('\n④ 对清单批量查：库存页就地弹层，逻辑整份搬自 pages/lookup');
ok(/bindtap="openLookup"/.test(inW) && !/bindtap="goLookup"/.test(inW), '入口改 openLookup');
ok(!/goLookup\s*\(\)\s*\{/.test(inJs), 'goLookup 孤儿方法删掉');
['openLookup', 'closeLookup', 'lkChooseFile', 'lkChoosePic', 'lkRun', 'lkAiSpecs', 'lkReset'].forEach(m => {
  ok(new RegExp('\\b' + m + '\\s*\\(').test(inJs), '有 ' + m);
});
['lkOpen', 'lkDone', 'lkBusy', 'lkError', 'lkAiTip', 'lkFileName', 'lkTotal', 'lkHit', 'lkRows'].forEach(k => {
  ok(new RegExp(k + '\\s*:').test(inJs), 'data 有 ' + k);
});
ok(/"sheet"\s*:\s*"\/components\/sheet\/index"/.test(inN), '注册了通用壳');
ok(/action: 'lookupStock'/.test(inJs) && /action: 'lookupStock'/.test(lkJs), '服务端调用与老页一模一样（lookupStock 一个字不改）');
ok(/specNorm/.test(inJs), '规则认不出规格时请 AI 给提示那条也搬了（只提示、不替人查）');
ok(/if \(this\.data\.lkBusy\) return;/.test(inJs), '解析中不给关弹层');
ok(!!lkJs, 'pages/lookup 整页保留不删（回退用）');

console.log('\n⑤ 物采那条线：导发货表和对结算是同一摊事，入口并到结算页');
const seW = R('pages/settle/index.wxml'), seS = R('pages/settle/index.wxss');
// 2026-10-26 分诊（演练过时·A类）：问133 把「入库」与「导入建龙发货表」合成一行，navigator 的 url 改成 {{inUrl}}（物采默认去 /pages/import/index，见 settle/entry.js），不再写死路径；入口卡改按 url="{{inUrl}}" 找，并加判 inUrl 默认值与 entry.js 去向（判定只多不少）
const impCard = (seW.match(/<navigator[^>]*url="\{\{inUrl\}\}"[\s\S]*?<\/navigator>/) || [''])[0];
ok(/inUrl: '\/pages\/import\/index'/.test(R('pages/settle/index.js')) && /inUrl/.test(R('utils/settleEntry.js')), '入口去向：settle 默认 inUrl 指导入页，entry.js 管能手工入库岗位的去向（问133）');
ok(!!impCard, 'settle 上有「导入建龙发货表」入口卡');
ok(/导入建龙发货表/.test(impCard) && !/钢厂发货明细表，导进来自动入库/.test(impCard), '标题照设计；说明句 1.16 删（D72）'); // 2026-09-23 待办 1.16（用户定「提示语全部删掉」，清单 docs/清单-删除提示语）：这句删了——与本条旧「留」判定冲突，已报审核裁
// 问1000 尾：箭头已由字符 › 改为全站箭头字体图标 .zf（<view class="ar"><text class="zf">），仍是真跳走的可供性；两种写法都认，但必须落在右端 .ar 里
ok(/›/.test(impCard) || /<view class="ar"><text class="zf"><\/text><\/view>/.test(impCard), '带 ›（或右端 .ar 内的 .zf 箭头图标；真跳走，可供性总则第 4 条）');
ok(/class="imp"/.test(impCard), '版面照本页现有 .imp 入口卡，不新造');
ok(/iic-price/.test(impCard) && /\.iic-price\{/.test(seS), '图标复用已定义的 .iic-price，没新写样式');
ok(/wx:if="\{\{isPurchase\}\}"/.test(impCard), '只给物采');
ok(/goImport\(\)/.test(R('pages/add/index.js')), 'add 上那行「一键导入」继续留着（两边并存一版，确认新路通了再撤）');
// 同屏两个入口的说明必须互斥（官方 1.1：避免与决策无关的干扰）——旧说明写着一件 add 根本不做的事
const inCard = ((seW.match(/<navigator[^>]*pages\/add(-tool)?\/index[\s\S]*?<\/navigator>/) || [''])[0])   /* 2026-09-24 C2 R12：入库卡进 add-tool */.replace(/<!--[\s\S]*?-->/g, '');   // 注释里可以引旧文案说明为什么改，看的是渲染出来的字
// 问133：「入库」卡已并入上面的导入行，不再有单独的入库 navigator；判定改为：不存在指向 add/add-tool 的入口卡，且 settle 渲染文案里没有「一键导入」
ok(!inCard && !/一键导入/.test(seW.replace(/<!--[\s\S]*?-->/g, '')), '「入库」卡不再说「建龙发货表一键导入」（并入导入行，无单独入库卡，页面渲染文案无「一键导入」）');
ok(!/到货核实，一车一车登记入库/.test(inCard), '入口卡说明 1.16 删（D72）'); // 2026-09-23 待办 1.16（用户定「提示语全部删掉」，清单 docs/清单-删除提示语）：这句删了——与本条旧「留」判定冲突，已报审核裁

console.log('\n⑦ 依据不许署没核验过的名（2026-09-20 设计查出、审核转办）');
const files = ['pages/myplan/index.wxss', 'pages/myplan/index.js', 'pages/list/index.js', 'pages/salesplan/index.js'];
files.forEach(f => {
  const t = R(f);
  const claims = (t.match(/[^\n]*(京东|支付宝)[^\n]*/g) || []).filter(l => !/未能对实物核验|不作依据/.test(l));
  ok(claims.length === 0, f + ' 没有未标注的大厂署名' + (claims.length ? '　剩：' + claims[0].trim().slice(0, 40) : ''));
});
ok(/设计指南》2\.1/.test(R('pages/list/index.js')), 'refreshKeep 的依据改成引微信官方 2.1 原文');

console.log('\n⑥ 业务经理也要有「下一步等谁」（用户：六个角色一视同仁）');
ok(/wx:if="\{\{item\.nextText\}\}"/.test(spW), 'wxml 用 wx:if 挂着——字段没下来就不显示，不留半截');
ok(/nextTextSales\(p, chain\.action\)/.test(spJs), 'shapePlan 里下发 nextText');
// 规矩：只在没有按钮的那几档出现（有按钮时按钮已经说了该干什么）
const fn = (spJs.match(/function nextTextSales[\s\S]*?\n\}/) || [''])[0];
ok(/if \(action\) return '';/.test(fn), '有按钮的档一律不给（不跟按钮重复）');
// 2026-09-24 C6（清单 A9）：改读 st，「状态 · 等谁」同详情页（stview.line）；驳回带原因；「改好可以重提」这类说明句删掉
const nts = new Function('STV', fn + '\nreturn nextTextSales;')(require('../miniprogram/utils/stview.js'));
const ST = (code, label, role, roleName, x) => Object.assign({ code: code, label: label, role: role, roleName: roleName, user: '', done: false, mine: false }, x || {});
const cases = [
  [{ status: 'pending', st: ST('pending_approval', '待审批', 'boss', '领导') }, '', '待审批　待领导处理'],
  [{ status: 'approved', wbConfirmed: false, st: ST('keeper_export', '待库管导出', 'keeper', '库管') }, '', '待库管导出　待库管处理'],
  [{ status: 'locked', st: ST('approved', '已批准（锁货待提）', 'guest', '客户') }, '', '已批准（锁货待提）　待客户处理'],
  [{ status: 'rejected', st: ST('rejected', '已驳回', 'sales', '业务经理', { reason: '吨数不对' }) }, '', '已驳回　吨数不对'],
  [{ status: 'approved', wbConfirmed: true, saleSettled: true, saleInvoiced: false }, '', '已结算，等开销项发票'],
  [{ status: 'approved', wbConfirmed: true, saleSettled: true, saleInvoiced: true }, '', ''],
  [{ status: 'customer_submitted' }, '确认报领导', ''],
  [{ status: 'approved', wbConfirmed: true, saleSettled: false }, '开结算单', '']
];
cases.forEach(c => {
  const got = nts(c[0], c[1]);
  ok(got === c[2], (c[0].status + (c[1] ? ' + 按钮「' + c[1] + '」' : '')) + ' → ' + (c[2] ? '「' + c[2] + '」' : '不给') + '　得 ' + (got ? '「' + got + '」' : '空'));
});
ok(!/nextText/.test(R('pages/planapprove/logic.js')), 'planapprove 不加（领导在那页每张卡都带按钮，加了是噪音——设计判定，审核认）');

console.log(bad ? `\n❌ d118 有 ${bad} 处不对` : '\n✅ d118 全部通过');
process.exit(bad ? 1 : 0);
