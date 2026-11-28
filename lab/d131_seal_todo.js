// d131 · 封账关闭：给"永远走不完的那几笔"一条出路（2026-09-20 马超定：
// 「这笔我上传凭证上传不了，都弄不掉」「封账」「不要让他再出现在待办里」「你处理掉」）
//
// 在此之前**待办只会挂着，没有出路** —— 全项目搜「忽略/关闭/挂账/不再提醒」零命中。
// 这条演练守三件：① 关了就不在任何一类待办里；② **账上的字段一个字没动**；③ 关了能开回来、两头都留痕。
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ord = id => S.orders.find(o => o._id === id);

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active' },
    { _id: 'a', _openid: 'o-a', name: '马芸超', role: 'admin', status: 'active' },
    { _id: 'k', _openid: 'o-k', name: '张库管', role: 'keeper', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', orgUnit: '贸易分公司' }
  ];
  S.requests = []; S.plans = []; S.counters = []; S.oplogs = [];
  // 照 RK20260912-001 的真实形状：建龙发货表导入、凭证缺、已结算、进项票没核销
  S.orders = [{
    _id: 'RK1', mode: 'in', voided: false, verified: false, photos: [],
    date: '2026-09-12', code: 'RK20260912-001', party: '山西建龙实业有限公司', truck: '晋M02327D',
    settleStatus: 'settled', invoiceStatus: 'none', arrivalExported: true,
    totalWeight: 36.358, totalPieces: 14,
    items: [{ spec: 'Φ12×9000', weight: 36.358, pieces: 14, costPrice: 3162, settled: true }],
    remark: '建龙发货表导入；提货经办人闻喜昶达', logs: []
  }];
}
// qTodo 回的是 { role, mine:[{label,...}], others:[...] } —— 本岗的在 mine、别人的在 others。
// 两边都取：封账关闭要证明的是「**任何一个人的待办里都不再出现**」，只看 mine 证明不了。
const titlesFor = async who => {
  as(who);
  const r = await api.main({ action: 'qTodo' });
  const d = (r && r.data) || {};
  return [].concat(d.mine || [], d.others || []).map(x => x.label || '');
};

const fs = require('fs'), path = require('path');

(async () => {
  console.log('\n【d131】封账关闭');

  console.log('\n══ ① 关之前：它挂在待办上（不然这条演练什么也没证明）══');
  seed();
  let kt = JSON.stringify(await titlesFor('o-k'));
  let pt = JSON.stringify(await titlesFor('o-p'));
  // 2026-09-29 审核（用户：「库管不需要再拍照核实到货」）：核实到货那条撤了，这里改成反证
  ok(!/核实到货/.test(kt), '★ 库管待办不再出现「核实到货」（09-29 撤）');
  ok(/进项发票还没核销/.test(pt), '物采待办里有「已结算，进项发票还没核销」');

  console.log('\n══ ② 谁能关：服务端拦，不只靠界面藏 ══');
  let r = await call('o-k', { action: 'sealTodo', id: 'RK1', why: '库管来关' });
  ok(!r.ok && /领导(或|、)运维/.test(r.msg || ''), '库管关不了：' + r.msg);
  r = await call('o-p', { action: 'sealTodo', id: 'RK1', why: '物采来关' });
  ok(!r.ok, '物采也关不了');
  r = await call('o-b', { action: 'sealTodo', id: 'RK1' });
  ok(!r.ok && /为什么/.test(r.msg || ''), '不写原因不让关（半年后翻账要靠它）：' + r.msg);

  console.log('\n══ ③ 关了：十二类待办一条都不再出现 ══');
  const before = JSON.stringify({ s: ord('RK1').settleStatus, i: ord('RK1').invoiceStatus,
    v: ord('RK1').verified, items: ord('RK1').items, tw: ord('RK1').totalWeight });
  r = await call('o-b', { action: 'sealTodo', id: 'RK1', why: '建龙发货表导入，实物已无法追溯核验' });
  ok(r.ok && (r.data.done || []).length === 1, '领导能关：' + ((r.data && r.data.done || []).length) + ' 笔');
  ok(ord('RK1').todoSealed === true && ord('RK1').todoSealedWhy === '建龙发货表导入，实物已无法追溯核验', '标记 + 原因落库');
  ok(ord('RK1').todoSealedBy === '杨晓锋' && !!ord('RK1').todoSealedAt, '谁关的、何时，都记下来');
  kt = JSON.stringify(await titlesFor('o-k'));
  pt = JSON.stringify(await titlesFor('o-p'));
  ok(!/进项发票还没核销/.test(pt), '★ 物采那条也没了（**过滤放在 live 那一行，十二类一次覆盖**）');
  ok((ord('RK1').logs || []).some(l => /封账关闭/.test(l.act || '')), '单上留痕');

  console.log('\n══ ③b ★ "十二类一次覆盖"不能只靠上面两条抽查 —— 直接去证源头那一行 ══');
  // 上面只实测到两类。剩下十类靠"每一类都从同一个 live 派生"来证：
  // 只要 chainPending 在 live 那一行之后**再也没碰过原始 orders**，就说明十二类共用同一个过滤。
  // 这比逐类造数据可靠：新增第十三类时，它要么用 live（自动被覆盖），要么就会让这条演练变红。
  const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
  const cpStart = src.indexOf('function chainPending(orders, plans');
  ok(cpStart > 0, '找得到 chainPending');
  // 函数体到下一个顶格 function 为止
  const cpEnd = src.indexOf('\nfunction ', cpStart + 10);
  const cp = src.slice(cpStart, cpEnd > 0 ? cpEnd : src.length);
  const liveAt = cp.indexOf('const live = (orders || []).filter');
  ok(liveAt > 0, '找得到 live 那一行（封账过滤就在它上面）');
  ok(/o\.todoSealed !== true/.test(cp.slice(liveAt, liveAt + 200)), '★ 过滤条件确实写在 live 这一行上');
  const afterLive = cp.slice(liveAt + 200).replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/\borders\b/.test(afterLive), '★ live 之后整个函数再没碰过原始 orders —— 十二类只能从 live 派生');
  const packs = (cp.match(/\n\s+pack\(/g) || []).length;
  ok(packs === 11, '正好十一类（09-29 撤核实到货）（pack 调用 ' + packs + ' 处）——数变了就要回来重念一遍这段话');

  console.log('\n══ ③c ★ 边界：有三条待办也是从单据来的，但它们**故意不被封账关闭盖住** ══');
  // 这三条不走 chainPending，所以 todoSealed 管不到它们。**这是有意的，不是漏网**：
  //   · 「解封后还没改」—— 账正开着。能被关掉的话，一张解封的单可以永远没人管，那比改错更危险。
  //   · 「实发和计划对不上」—— 它自己已经有出口（点「知道了」就消），不需要第二条出口。
  //   · 「本月出库单该装订了」—— 数的是这个月实际有几张出库单要装订成册，是本盖章的册子，
  //     不是流程环节；关掉一张单不该让这个月少装订一张。
  // 写成演练是为了：以后谁想"顺手把这三条也纳进来"，会先撞到这段话。
  seed();
  S.orders[0].todoSealed = true; S.orders[0].todoSealedWhy = '实物无法追溯';
  S.orders[0].unsealed = true; S.orders[0].unsealAt = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
  S.orders[0].actualAlerts = ['实发比计划少 1.2 吨']; S.orders[0].actualAlertAt = new Date().toISOString();
  const bt = JSON.stringify(await titlesFor('o-b'));
  ok(/解封后还没改/.test(bt), '★ 封了也照样提「解封后还没改」（账开着就得有人管）');
  ok(/实发和计划对不上/.test(bt), '★ 封了也照样提「实发和计划对不上」（它自己有「知道了」那条出口）');
  ok(!/进项发票还没核销/.test(bt), '而链路那十一类里的，确实被关掉了（对照组，证明这一屏本身是有效的）');

  console.log('\n══ ④ ★ 账上的字段一个字没动（这是这件事的底线）══');
  const after = JSON.stringify({ s: ord('RK1').settleStatus, i: ord('RK1').invoiceStatus,
    v: ord('RK1').verified, items: ord('RK1').items, tw: ord('RK1').totalWeight });
  ok(before === after, '结算状态/开票状态/核实状态/货物明细/总吨数 **逐字未变**');
  ok(ord('RK1').settleStatus === 'settled' && ord('RK1').verified === false, '没有被顺手"标成已结算"或"标成已核实"');

  console.log('\n══ ⑤ 关错了能开回来，而且开这个动作本身也留痕 ══');
  r = await call('o-k', { action: 'unsealTodo', id: 'RK1' });
  ok(!r.ok, '库管开不了（和关同一个口径）');
  r = await call('o-b', { action: 'unsealTodo', id: 'RK1' });
  ok(r.ok && ord('RK1').todoSealed !== true, '领导能重新打开');
  ok(ord('RK1').todoReopenBy === '杨晓锋' && !!ord('RK1').todoReopenAt, '★ 开这个动作也留痕（否则关和开一来一回就没影了）');
  ok((ord('RK1').logs || []).some(l => /重新打开/.test(l.act || '')), '日志里两头都有');
  pt = JSON.stringify(await titlesFor('o-p'));
  ok(/进项发票还没核销/.test(pt), '★ 打开之后它又回到待办里');
  r = await call('o-b', { action: 'unsealTodo', id: 'RK1' });
  ok(!r.ok && /没有被封账关闭/.test(r.msg || ''), '没关过的不给开（不造点了必被拒的按钮）');

  console.log('\n══ ⑥ 批量：先列出来给他看，再按数字确认 ══');
  seed();
  S.orders.push({ _id: 'RK2', mode: 'in', voided: false, verified: false, photos: [], date: '2026-08-13',
    code: 'RK20260813-01', party: '山西建龙实业有限公司', totalWeight: 36.442, items: [], logs: [] });
  r = await call('o-a', { action: 'qSealable', kind: 'inNoPhoto' });
  ok(r.ok && r.data.total === 0, '★ 没有核实这一步了，「凭证缺、核实不了」一笔不列　得 ' + (r.data && r.data.total));
  r = await call('o-a', { action: 'qSealable', kind: 'all' });
  ok(r.ok && r.data.total === 2, '候选逐笔列出来（单号/日期/客户/吨数）　得 ' + (r.data && r.data.total));
  ok((r.data.rows || []).every(x => x.code && x.date && x.weight), '每一行都带得出他要看的字段');
  r = await call('o-p', { action: 'qSealable' });
  ok(!r.ok, '物采连这份名单都看不到');
  r = await call('o-a', { action: 'sealTodo', ids: ['RK1', 'RK2'], why: '实物已无法追溯核验' });
  ok(r.ok && (r.data.done || []).length === 2, '按 ids 批量关：' + ((r.data && r.data.done || []).length) + ' 笔');
  r = await call('o-a', { action: 'sealTodo', ids: ['RK1'], why: '再关一次' });
  ok(r.ok && (r.data.skipped || []).length === 1 && /已经关过/.test(r.data.skipped[0].why), '重复关只跳过、不报错、不重复留痕');

  console.log('\n══ ⑦ 界面那一半 ══');
  const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
  const mW = R('pages/mine/index.wxml'), mJ = R('pages/mine/index.js'), dW = R('pages/detail/index.wxml');
  // 2026-09-20 当天又改：用户要「领导『我的』页精简」，封账关闭**从领导那边收起来、只剩运维**。
  // 权限本身没放宽——**服务端仍然是领导/运维都能做**（见上面 ② 那几条，库管/物采照样被拒）；
  // 收的只是「我的」页那个入口。两件事别混：**界面藏不等于权限收**。
  // 2026-09-23 待办 1.6 M3：入口挪进设置弹层，点它先关设置再 openSeal（setSeal）
  ok(/wx:if="\{\{isAdmin\}\}"[\s\S]{0,120}setSeal/.test(mW), '「我的」页入口只剩运维（领导那边按用户要求收起来了）');
  ok(/关闭这 ' \+ sealRows\.length \+ ' 笔|关闭这 \{\{sealRows\.length\}\} 笔|'关闭这 ' \+ sealRows\.length/.test(mW.replace(/\s+/g, ' ')), '★ 数字写在按钮上（点之前就看见规模）');
  ok(/sealrow/.test(mW) && /item\.code/.test(mW) && /item\.weight/.test(mW), '逐笔列出来，不是"一键关掉全部"');
  ok(!/账上的数一个不动/.test(mW), '封账说明小字已删（2026-09-29 用户：说明性小字全删）');
  // ★ 2026-09-20 审核定：原因框摆在清单**上面**。这一批有 46 笔，清单撑得老长——
  // 原因框在底下，他得先划过 46 行才看见「这里还有个必填」，而按钮上写着「关闭这 46 笔」，看着像点了就能走。
  const sheetBlk = (mW.match(/<sheet[^>]*title="封账关闭"[\s\S]*?<\/sheet>/) || [''])[0];
  ok(!!sheetBlk, '找得到封账关闭那个弹层（按标题认，不按顺序认）');
  ok(sheetBlk.indexOf('sealwhy') > 0 && sheetBlk.indexOf('sealwhy') < sheetBlk.indexOf('wx:for="{{sealRows}}"'),
     '★ 原因框在清单上面（必填项要在他动手之前就露脸，不能藏在清单尽头）');
  ok(/qSealable/.test(mJ) && /sealTodo/.test(mJ), '接的是列候选 + 批量关两个动作');
  ok(/todoSealed/.test(dW) && /unsealTodo/.test(dW), '详情页显示状态并给「重新打开」（不许又造一条死路）');
  ok(/todoSealedWhy/.test(dW) && /todoSealedBy/.test(dW), '详情页写清原因、谁关的、何时');
  // 导出那一列：大表那头要认得出它是什么
  const ex = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'export', 'index.js'), 'utf8');
  ok(/todoSealed === true[\s\S]{0,120}封账关闭/.test(ex), '导出的「改过」列写上封账关闭 + 原因');

  console.log(bad ? `\n❌ d131 有 ${bad} 处不对` : '\n✅ d131 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
