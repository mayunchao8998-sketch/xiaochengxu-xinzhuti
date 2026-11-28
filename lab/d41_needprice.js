// ============ 演练四十一 · 没单价不许出单 ============
// 2026-09-02 用户定：「以后如果没单价，就不能提提货单，放在小程序里也是。」
// 起因是山西立昂 8-31 那车 37.678 吨——货发出去了，系统里从头到尾没有价，
// 既开不出结算单也算不出毛利，隔了两天对账才发现。
//
// 这份演练盯两件事：
//   ① 三条建单路 + 一条改单路，一条都不许漏（wbRequired 那个戳当初就漏过导入这条路）
//   ② 前端不许留死按钮——服务端拦了前端不拦，领导点了只能看到「失败」，还不知道找谁补价
const fs = require('fs');
const ROOT = require('path').resolve(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✗ ') + m); if (!c) bad++; };

const api = fs.readFileSync(ROOT + '/cloudfunctions/api/index.js', 'utf8');
const stl = fs.readFileSync(ROOT + '/cloudfunctions/settle/index.js', 'utf8');

console.log('① 闸门本身：只拦卖货那两种，规格逐个点名，不替人估价');
// 把两份实现都抠出来跑，确认行为一致
function load(src, tag) {
  const i = src.indexOf('function missingSalePrice(items, mode) {');
  const j = src.indexOf('\n}\n', i) + 3;
  if (i < 0) { ok(false, tag + ' 里根本没有 missingSalePrice'); return () => ''; }
  const mod = { exports: {} };
  new Function('module', src.slice(i, j) + '\nmodule.exports = missingSalePrice;')(mod);
  return mod.exports;
}
const fA = load(api, 'api'), fS = load(stl, 'settle');
const rows = [{ spec: 'Φ14×9000', weight: 10, salePrice: 3140 },
              { spec: 'Φ20×9000', weight: 15.336 },
              { spec: 'Φ16×9000', weight: 7.68, salePrice: 0 }];
const msg = fA(rows, 'out');
ok(/Φ20×9000/.test(msg) && /Φ16×9000/.test(msg), '缺价的两个规格都点名了');
ok(!/Φ14×9000/.test(msg), '有价的那行不打扰');
ok(/2 个规格/.test(msg), '数对（2 个）');
ok(/不会替你估价/.test(msg), '明说系统不估价——跟采购侧「没指导价就留空」同一条规矩');
ok(fA(rows, 'in') === '', '入库不受这道闸管，它的价走指导价，是另一套');
ok(/直发单/.test(fA(rows, 'direct')), '直发也是卖货，照样拦，文案说「直发单」');
ok(fA([{ spec: 'Φ14×9000', weight: 0 }], 'out') === '', '重量为 0 的空行不算缺价，别拿空行卡人');
ok(fA(rows.slice(0, 1), 'out') === '', '全都有价 → 放行');
ok(fS(rows, 'out') === msg && fS(rows, 'direct') === fA(rows, 'direct'),
   'api 与 settle 两份行为一模一样');

console.log('② 三条建单路 + 一条改单路，一条都不能漏');
const seg = (src, name) => {
  const i = src.indexOf(name);
  return i < 0 ? '' : src.slice(i, i + 6000);
};
ok(/missingSalePrice\(items, mode\)/.test(seg(api, 'async function actAddOrder')),
   '出入库页建单（actAddOrder）设了闸');
// 审批建单那条路后来改成按计划类型传（直发 / 出库都拦），写法是 planMode，不再是字面 'out'
// 2026-10-24 锚点更新：actReviewPlan 已长过 6000 字，seg 截断会漏掉闸；改成截整个函数体（到下一个 async function 为止），并要求闸写成「寄存货单价可不填（2026-10-15）」之外不留别的豁免：plan.stockOwner ? '' : missingSalePrice(items, planMode)
const rvSeg = (function () { const i = api.indexOf('async function actReviewPlan'); return i < 0 ? '' : api.slice(i, api.indexOf('\nasync function ', i + 10)); })();
ok(/const noPricePlan = qtyOnlyLock \? '' : planPriceMsg\(plan\.stockOwner, items, planMode\)/.test(rvSeg),
   '计划审批建单（actReviewPlan）设了闸（2026-11-07 问734：只有待定价的锁量单 qtyOnlyLock 批准时不查价，其余照拦）');
ok(/const qtyOnlyLock = plan\.lockMode === true && plan\.priceState === 'pending'/.test(rvSeg), 'qtyOnlyLock 豁免只限「锁货＋待定价」，不能放宽到别的单');
ok(/missingSalePrice\(items, order\.mode\)/.test(api), '改单那条路也设了闸（先建有价的再改没价的，闸门就白设了）');
// 2026-09-27 第 74 条（审核 5dv ①）：出库清单导入 settle outImport 已下线，这条改核「确实下线了」（不存在没设价闸的建单路子）
ok(/if \(_act === 'create' \|\| _act === 'outImport'\) return \{ ok: false, msg: '这个功能已停用' \}/.test(stl) && stl.indexOf("event.action === 'outImport'") < 0,
   '出库清单导入（settle outImport）已下线');

console.log('③ 计划审批：报错要在锁计划之前');
// 2026-09-23 C1 返修顺手：原来只截 6000 字、找的是早已改名的实参 (items, 'out')，两边都 -1 时比较失真——改成截整个函数、两个锚点都必须找得到
const rp = (function () { const i = api.indexOf('async function actReviewPlan'); return api.slice(i, api.indexOf('\nasync function ', i + 10)); })();
// 锚点要盯批准那次 CAS（status 改成 approved），不是上面驳回分支那次（改成 rejected）
// 2026-11-07 问698：闸改名 planPriceMsg（按货主分，自营仍走 missingSalePrice），锚点同步，仍要求写在批准那次 CAS 之前
ok(rp.indexOf('planPriceMsg(') > 0 && rp.indexOf("status: 'approved', reviewBy") > 0 && rp.indexOf('planPriceMsg(') < rp.indexOf("status: 'approved', reviewBy"),
   '缺价先报错，再 CAS 抢锁——否则计划锁成 approved 而单没建成，人回去连改都改不了');

console.log('④ 前端不许留死按钮');
const pj = fs.readFileSync(ROOT + '/miniprogram/pages/planapprove/logic.js', 'utf8');
const pw = fs.readFileSync(ROOT + '/miniprogram/components/pg-approve/index.wxml', 'utf8');
// 2026-09-23 待办 C1：noQuoteN 搬进 utils/planpl.js（详情服务端同一份），批准弹窗搬进 utils/planActs.js——改查新家
const PLP = require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/utils/planpl.js'), 'utf8');
const PAJ = require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/utils/planActs.js'), 'utf8');
ok(/function noQuoteN\(rows\)/.test(PLP) && /noQuoteN/.test(pj), '前端有「缺报价行数」这个算法（utils/planpl.js，审批页引用）');
// 2026-10-30 问841：审批页旧的改米数、改吨数两个无人引用的方法已删，缺口数只在 fmtPlan 里算一次；改认「定义一份、调用一次、页面再没第二套手写」
ok(/function badNOf\(rows\)/.test(pj) && (pj.match(/badNOf\(rows\)/g) || []).length >= 2, '缺口数只用同一个 badNOf（一处定义、fmtPlan 调用），不各写各的');
ok((pj.match(/r\.needLen \|\| r\.needW/g) || []).length === 1, '「缺定尺／缺吨数」的筛法全文件只有 badNOf 里一处，没有第二套手写');
ok(!/rows\.filter\(r => r\.needLen \|\| r\.needW\)\.length/.test(pj),
   '旧的那份 badN 算法已经收干净了，没有残留的第二套');
ok(/noQuoteN: noQuoteN\(rows\)/.test(pj), 'noQuoteN 传给了页面');
ok(/if \(p\.noQuoteN\) \{ modal\(\{ title: p\.noQuoteN \+ ' 行没有单价'/.test(PAJ) && /if \(p\.badN\)/.test(PAJ), '点批准时单独弹窗说「没有价」，不跟「规格或吨数不全」混成一句（utils/planActs.js）');
ok(/p\.noQuoteN \+ ' 行没有单价'/.test(pw) && /c1pass \{\{p\.canPass/.test(pw), '卡片上直接写明缺几行价，批准置灰（C1 起卡上只留一行，驳回在详情里办）');

console.log('⑤ 报计划这一步就要拦：填了单价才能往下走（2026-09-02 用户原话）');
// 用户原话：「就是原来填单价的那个地方就行啊」「但是必须填了单价才能进行下一步的动作」——
// 不另开口子，就是每行那个报价栏；填不齐提交按钮就是灰的，点了也拦。
const plj = fs.readFileSync(ROOT + '/miniprogram/pages/plan/index.js', 'utf8');
const plw = fs.readFileSync(ROOT + '/miniprogram/pages/plan/index.wxml', 'utf8');
ok(/bindinput="onCarQuote"/.test(plw), '报价栏还是原来那个（多车版 onCarQuote），没另开口子');
ok(/noQuoteN: noQuoteN/.test(plj), 'calcSum 逐行数出「有吨数没报价」的行（09-09 起客户也填价，人人计数）');
ok(/else if \(t > 0\) noQuoteN\+\+/.test(plj), '只数有吨数的行，空行不算');
ok(/行没填单价，没单价不能出单/.test(plj), 'submit 拦得住，并说清还差几行');
// 2026-11-07 问734：先锁量后定价，只有 lockfill 补司机一步与 lockMode（仅锁量）不查价；其余一律拦，锚点补认 !this.data.lockMode
ok(/if \(this\.data\.editMode !== 'lockfill' && !this\.data\.lockMode\) \{[^\n]*\n\s*const nq/.test(plj), '拦截对客户、业务经理一视同仁（09-09：客户自己填单价），只有锁价单补司机那一步与问734 仅锁量不查价');
// 2026-11-07 问698：按钮灰态后面又并了「付款方式没选」，锚点改认 submitting || noQuoteN 打头、结果仍是 'off'
ok(/submitting \|\| \(noQuoteN && !lockMode\)(?: \|\| \([^?]*\))? \? 'off'/.test(plw), '没填齐时提交按钮是灰的');
ok(/还差 ' \+ noQuoteN \+ ' 行单价/.test(plw), '按钮上直接写还差几行，不用点一下才知道');
// 问1184-03：按单位去钱已删，提示不再受 noMoney 管（所有单位都带钱）
ok(/wx:elif="\{\{noQuoteN && !lockMode\}\}"/.test(plw) && !/noMoney/.test(plw), '填了一半也提示——原来有 sumAmt 就把提示藏了；且不再被 noMoney 挡（集采、本部都带钱）');

console.log(bad ? '\n❌ d41 有 ' + bad + ' 处不对' : '\n✅ d41 全过');
process.exit(bad ? 1 : 0);
