// d132 · 豁免盖章出库单（2026-09-20 马超：「这笔我上传凭证上传不了，都弄不掉」「你去处理」）
//
// 病根不是那一笔：08-30 之后建的单全带 `wbRequired: true` 戳，
// **一旦盖章单传不上去（不管什么原因），这一单就永远卡死 —— 没有任何人、任何路径能放行。**
// 那是又一条死路。补法：一单一单由领导/运维放行，**必填原因 + 永久留痕 + 可撤销**。
// ★ 和他 08-30 否掉的那条不是一回事：他否的是"按日期一刀切自动不卡"，不是"由人放行并留痕"。
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ord = () => S.orders.find(o => o._id === 'O3');

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', orgUnit: '公司领导' },
    { _id: 'a', _openid: 'o-a', name: '马芸超', role: 'admin', status: 'active', orgUnit: '公司领导' },
    { _id: 'k', _openid: 'o-k', name: '张库管', role: 'keeper', status: 'active', orgUnit: '贸易分公司' },
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active', orgUnit: '贸易分公司' }
  ];
  S.requests = []; S.counters = []; S.oplogs = [];
  // 照 JH-202609-003 的真实形状：09-04 批准、09-06 导出、三行合计 37.439、盖章单从没传成功
  S.orders = [{
    _id: 'O3', mode: 'out', voided: false, exported: true, wbRequired: true,
    date: '2026-09-04', code: 'SJTH-202609-003', party: '山西立昂钢铁有限公司',
    salesOpenid: 'o-s', salesManager: '李杰', channel: 'external', payMode: 'prepay',
    totalWeight: 37.439, totalPieces: 0, totalSale: 0, saleSettleStatus: 'none',
    items: [
      { spec: 'Φ16×12000', weight: 24.650, pieces: 0, salePrice: 3300 },
      { spec: 'Φ28×9000', weight: 2.565, pieces: 0, salePrice: 3300 },
      { spec: 'Φ20×9000', weight: 10.224, pieces: 0, salePrice: 3300 }
    ], logs: []
  }];
  S.plans = [];
}
const labels = async who => {
  as(who);
  const r = await api.main({ action: 'qTodo' });
  const d = (r && r.data) || {};
  return [].concat(d.mine || [], d.others || []).map(x => x.label || '');
};

(async () => {
  console.log('\n【d132】豁免盖章出库单');

  console.log('\n══ ① 放行之前：它卡着，而且**没有任何人能放行**（这就是那条死路）══');
  seed();
  ok(JSON.stringify(await labels('o-k')).indexOf('盖章出库单还没传') >= 0, '待办里挂着「盖章出库单还没传」');
  // 明细要给真的：给空行的话会先撞"没有可开单的明细"，就验不到我们要验的那道卡口了
  const SALE_ROWS = [
    { spec: 'Φ16×12000', weight: 24.650, price: 3300 },
    { spec: 'Φ28×9000', weight: 2.565, price: 3300 },
    { spec: 'Φ20×9000', weight: 10.224, price: 3300 }];
  let r = await call('o-s', { action: 'issueSaleBill', id: 'O3', rows: SALE_ROWS });
  ok(!r.ok && /库房出库单还没齐|盖章/.test(r.msg || ''), '开销售结算单被卡口拦住：' + String(r.msg).slice(0, 24));

  console.log('\n══ ② 谁能放行：服务端拦，不只靠界面藏 ══');
  r = await call('o-k', { action: 'waiveWb', id: 'O3', why: '库管来放行' });
  ok(!r.ok && /领导(或|、)运维/.test(r.msg || ''), '库管放不了：' + r.msg);
  r = await call('o-s', { action: 'waiveWb', id: 'O3', why: '业务经理来放行' });
  ok(!r.ok, '业务经理也放不了');
  r = await call('o-b', { action: 'waiveWb', id: 'O3' });
  ok(!r.ok && /为什么/.test(r.msg || ''), '不写原因不让放（这句话以后一直显示在这张单上）');

  console.log('\n══ ③ ★ 放行只动那道卡口，账上的字段一个字不改 ══');
  const before = JSON.stringify({ w: ord().totalWeight, s: ord().totalSale, ss: ord().saleSettleStatus,
    wx: ord().wxStatus, items: ord().items, conf: ord().wbConfirmed });
  r = await call('o-b', { action: 'waiveWb', id: 'O3', why: '盖章单上传故障，已核实实物出库' });
  ok(r.ok, '领导能放行');
  ok(ord().wbRequired === false && ord().wbWaived === true, '卡口撤了，并打上"被放行过"的标记');
  ok(ord().wbWaivedBy === '杨晓锋' && !!ord().wbWaivedAt && ord().wbWaivedWhy === '盖章单上传故障，已核实实物出库',
     '谁放的、何时、为什么，全记下来');
  const after = JSON.stringify({ w: ord().totalWeight, s: ord().totalSale, ss: ord().saleSettleStatus,
    wx: ord().wxStatus, items: ord().items, conf: ord().wbConfirmed });
  ok(before === after, '★ 吨数/金额/结算状态/wxStatus/货物明细 **逐字未变**');
  ok((ord().logs || []).some(l => /放行/.test(l.act || '')), '单上留痕');

  console.log('\n══ ④ 放行之后：待办消失，而且他真能往下走 ══');
  ok(JSON.stringify(await labels('o-k')).indexOf('盖章出库单还没传') < 0, '★ 那条待办没了');
  r = await call('o-s', { action: 'issueSaleBill', id: 'O3', rows: SALE_ROWS });
  ok(r.ok, '★ 卡口撤了之后，销售结算单开得出来：' + (r.msg || 'ok'));

  console.log('\n══ ⑤ 放错了能撤回来（不许造新的死路）══');
  seed();
  await call('o-b', { action: 'waiveWb', id: 'O3', why: '先放一下' });
  r = await call('o-k', { action: 'unwaiveWb', id: 'O3' });
  ok(!r.ok, '库管撤不了（和放行同一个口径）');
  r = await call('o-a', { action: 'unwaiveWb', id: 'O3' });
  ok(r.ok && ord().wbRequired === true && ord().wbWaived === false, '运维能撤销，卡口装回去');
  ok(ord().wbUnwaiveBy === '马芸超' && !!ord().wbUnwaiveAt, '撤销这个动作本身也留痕');
  ok(JSON.stringify(await labels('o-k')).indexOf('盖章出库单还没传') >= 0, '撤销之后那条待办又回来了');
  r = await call('o-a', { action: 'unwaiveWb', id: 'O3' });
  ok(!r.ok && /没有放行过/.test(r.msg || ''), '没放行过的不给撤（不造点了必被拒的按钮）');

  console.log('\n══ ⑥ 边界 ══');
  seed();
  ord().wbRequired = false;
  r = await call('o-b', { action: 'waiveWb', id: 'O3', why: '老单再放一次' });
  ok(!r.ok && /本来就不要求/.test(r.msg || ''), '老单（没戳的）不给放行，免得留一条无意义的痕');
  seed();
  ord().mode = 'in';
  r = await call('o-b', { action: 'waiveWb', id: 'O3', why: '入库单放行' });
  ok(!r.ok && /只有销售提货单/.test(r.msg || ''), '入库单没有盖章出库单这回事');

  console.log('\n══ ⑦ 界面那一半：说清卡在哪、点了会怎样、永久显示、能撤销 ══');
  const fs = require('fs'), path = require('path');
  const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
  const dW = R('pages/detail/index.wxml'), dJ = R('pages/detail/index.js'), pxJ = R('pages/planexport/index.js');
  ok(/这一单卡在「必须有盖章出库单」上/.test(dW), '说清它卡在哪');
  // 2026-09-20 改：按钮砍成「确认放行」四个字，「不再要盖章单」并进上面那行说明。
  // 依据边界要说清：Apple 那句「Avoid explaining alert buttons」说的是 **alert 里的按钮**，
  // 而这颗不在弹窗里 → 不直接适用；用的是可推广的前半句「按钮标题说结果」，
  // 那一条也正好是本项目自己的规矩。
  // 2026-09-23 待办 3.3 D5：放行收进钉底栏「更多」半屏，按钮在半屏底部（文案、必填规则原样）
  ok(/moreKey === 'waive' \? '确认放行'/.test(dW), '按钮说结果，四个字');
  ok(/放行之后不再要盖章单/.test(dW), '「不再要盖章单」并进上面那行说明，不丢信息');
  ok(/凭证会记为「缺」/.test(dW), '★ 代价写出来了（那张单没进系统）');
  ok(/d\.canSeal && o\.wbRequired && !o\.wbDone && !o\.wbWaived && o\.isSale\) list\.push\(\{ key: 'waive'/.test(dJ), '只有领导/运维、且真卡着的时候才出现（「更多」里）');
  ok(/wx:if="\{\{o\.wbWaived\}\}"[\s\S]{0,200}已豁免盖章出库单/.test(dW), '★ 放行过的**永远显示**一条状态，不是提示一下就没了');
  ok(/wbWaivedWhy/.test(dW) && /wbWaivedBy/.test(dW), '原因、谁放的、何时都在那张单上');
  ok(/unwaiveWb/.test(dW) && /unwaiveWb\(\)/.test(dJ), '给「撤销豁免」');
  // 2026-09-24 C6（清单 A4）：进度短语改用 state12 的说法——放行过的是「待销售结算」（state12 同口径），放行本身另有 wbWaived 标记
  ok(/wbWaived\) return \{ t: S12\.settle_pending/.test(pxJ), '提货页不再说「待传出库单」——卡口已经撤了，放行的按 state12 是「待销售结算」');
  // ★ 把动作搬到他已经在的那一屏（§0.5 铁律一）：他看见这一笔的地方是那张卡，不是详情页。
  // 原来要：待办 → 进详情 → 找到那一块 → 放行 → 填原因 → 回来 → 开结算单。
  const pxW = R('pages/planexport/index.wxml');
  ok(/canWaive && p\.wbRequired && !p\.wbDone && !p\.wbWaived[\s\S]{0,120}waiveWbHere/.test(pxW),
     '提货页那张卡上直接给「放行」，入口条件和详情页那颗一致');
  // ★ 形状要比主路低一级：通栏胶囊(.pbtn)在本项目里是"这一步该做的事"，
  // 放行是"走不通时的出路"。两颗同款同色紧挨着，而后果相反 —— 点错会永久留一条「已豁免」。
  const pxS = R('pages/planexport/index.wxss').replace(/\s+/g, ' ');
  ok(/class="waivehere"/.test(pxW) && !/pbtn ghost2[^>]*waiveWbHere/.test(pxW), '放行不做成通栏胶囊，降一级');
  ok(/\.waivehere\{[^}]*color:var\(--warnfg\)/.test(pxS), '琥珀不是红：它是例外动作不是危险动作（账上一个字不动、可撤销）');
  ok(/\.waivehere\{[^}]*text-decoration:underline/.test(pxS), '带下划线（"看不出能点"今天已经栽过两次）');
  ok(/\.waivehere::after\{[^}]*top:-32rpx/.test(pxS), '热区撑够');
  ok(/领导有这个权限[\s\S]{0,60}没有任何入口能走到这一页|T\.pickup[\s\S]{0,40}只出现在 keeper/.test(pxJ),
     '把"领导有权但走不到这一页"写成注释，而不是拿可达性去改权限');
  ok(/waiveWbHere\(e\)/.test(pxJ) && /that\.load\(\)/.test(pxJ), '就地刷新，不跳页');
  ok(/canWaive: \['boss', 'admin'\]\.indexOf/.test(pxJ.replace(/\s+/g, ' ')), '只给领导/运维（和服务端同口径）');
  // 原因预填：他点确定就行，不用打字；留痕一个字没少
  ok(/const WAIVE_WHY = '盖章出库单上传故障，已核实实物出库';/.test(dJ), '详情页那颗预填原因');
  ok(/const WAIVE_WHY = '盖章出库单上传故障，已核实实物出库';/.test(pxJ), '提货页那颗预填同一句（两处一字不差）');
  // 详情页那颗**不弹确认**（设计定）：原因框就地在按钮上面、预填、空了按钮点不动；
  // 提货页那颗在卡片列表里，没地方摆表单，仍用弹框把同一句带进去当初值。**两处都能改。**
  ok(/waiveWhy: WAIVE_WHY/.test(dJ), '详情页把那句话预填进输入框');
  ok(/class="fixsub \{\{moreBusy \|\| !moreWhy \|\| moreWhy.length < 2/.test(dW) && /why\.length < 2\) \{ this\.setData\(\{ moreErr/.test(dJ), '★ 原因为空或不足两字时按钮禁用，提交函数再次拦住');
  ok(/\.sealb\.btn\.off\{[^}]*pointer-events:none/.test(R('pages/detail/index.wxss').replace(/\s+/g, ' ')), '而且是真点不动，不只是看着浅');
  ok(/if \(why\.length < 2\)/.test(dJ), '前端再兜一道');
  ok(/why\.length < 2/.test(fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8')), '服务端也挡（不能只靠界面）');
  ok(/content: WAIVE_WHY/.test(pxJ), '提货页那颗把同一句带进弹框当初值，能改');
  // 两条状态条不互斥，靠左侧竖标分开：豁免＝琥珀、封账关闭＝灰
  const dS = R('pages/detail/index.wxss').replace(/\s+/g, ' ');
  ok(/\.sealed::before\{[^}]*background:var\(--faint\)/.test(dS) && /\.sealed\.warn::before\{[^}]*background:var\(--warnfg\)/.test(dS),
     '★ 两条状态条用竖标分开（同一张单可能两条都有，不然是两块一模一样的灰卡）');
  ok(!/\.sealed[^{]*::before\{[^}]*var\(--in\)/.test(dS), '不许用绿——绿在本项目是「已走完」，而这条要否定的正是这件事');
  // ★ 判据要对准 .sealb 这条规则本身：整份文件里搜 underline 会被别处（.preq-cancel）满足，
  // 那样闸就是空的 —— 今天这已经是第四次撞上「判据本身是空的」，还是反向验证抓出来的。
  ok(/\.sealb\{[^}]*text-decoration:underline/.test(dS),
     '「撤销豁免」「重新打开」共用 .sealb，一处加下划线、两颗一起好');
  // ★ 2026-09-20 收尾：全项目「纯文字可点」的下划线名册收在这一处，别再各写各的。
  // 「重拍」压在照片上，灰字、没框、没箭头，跟旁边的说明字长得一样 —— 他不点就不知道还能重拍，
  // 而拍糊了只有重拍这一条路。判据对准 .vfre 这条规则本身（整份文件搜 underline 会被别处满足）。
  // 用户 09-29 撤库管核实到货；该专属弹层已删除，不复活旧入口。
  ok(!fs.existsSync(path.join(__dirname, '..', 'miniprogram/components/verify-sheet/index.wxss')) && !/<verify-sheet\b/.test(dW), '已撤核实到货弹层不再注册或渲染，不要求复活旧重拍样式');
  // ★ 2026-09-20：上传盖章单失败时，原来把数据库原话直接甩给他看 ——
  // 「document.get:fail document with _id ... does not exist」。他看不懂，只会一遍遍再传，
  // 而这一种错**再传一百次也不会成**（单据在库里已经没了）。
  // 两条判据缺一不可：① 这一种要单独说人话；② **其余的错必须仍走原来的 alert** ——
  // 那个格式本身是好的（他能截图发管理员），别顺手一起改掉。
  const pxJ2 = R('pages/planexport/index.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  ok(/does not exist[\s\S]{0,400}这张单在系统里已经没有了/.test(pxJ2),
     '★ 「单据不存在」这一种单独说人话，不甩数据库原话');
  ok(/alert\('上传失败', err\)/.test(pxJ2), '★ 其余的错仍走原来的 alert（那个格式是好的，别一起改掉）');
  // 说清「谁能办这件事」要按岗位分：封账关闭只有领导/运维点得动（服务端也拦，见 d131 ②），
  // 对库管说「你去封账关闭」等于指一条他走不通的路。
  ok(/canWaive[\s\S]{0,120}封账关闭/.test(pxJ2) && /发给运维/.test(pxJ2),
     '★ 按岗位分岔：领导/运维给封账关闭那条出路，库管/业务只告诉他找谁 —— 不指他走不通的路');
  ok(!/\*\*[^*\n]+\*\*/.test((pxJ2.match(/这张单在系统里已经没有了[\s\S]{0,600}/) || [''])[0]),
     '弹框文案里没有 ** 这种记号（弹框不渲染 markdown，会原样显示两个星号）');

  const ex = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'export', 'index.js'), 'utf8');
  ok(/wbWaived === true[\s\S]{0,140}已豁免盖章单/.test(ex), '导出的「改过」列写上，大表那头看得见');

  console.log(bad ? `\n❌ d132 有 ${bad} 处不对` : '\n✅ d132 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
