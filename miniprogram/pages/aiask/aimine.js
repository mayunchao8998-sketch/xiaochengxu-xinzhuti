// 2026-10-17 P82 AI 页「我的数」：大数＋叠卡＋AI 说＋小组件的数据整形。纯函数，不算金额：
//   领导／业务经理的卡来自 ai 云函数 qMine（工具原值），库管／物采来自 qTodo 的 mine 项（件数），运维来自 aiStats 与 qMine 额度；
//   岗位名单以服务端为准（qMine 只给有权看的卡），这里只在服务端没给的岗位上取现成待办件数，一张卡也凑不出就返回空（页面给「暂无」）。
const COLOR = { stock: 'sand', unbilled: 'sage', credit: 'lilac', plans: 'sky', out: 'sand', recon: 'sage', run: 'sky', usage: 'sand', fail: 'rose', cars: 'sand', inquiry: 'sky' };
function nOf(t) { const n = Number(t && t.n); return n > 0 ? n : 0; }
function sumGo(mine, gos) { return (Array.isArray(mine) ? mine : []).reduce(function (a, t) { return gos.indexOf(t && t.go) >= 0 ? a + nOf(t) : a; }, 0); }
function cardOf(key, title, main, cells, extra) { return Object.assign({ key: key, title: title, color: COLOR[key] || 'sand', main: main || null, cells: cells || [] }, extra || {}); }
// 库管：待出库确认／资料缺项（缺项＝业务经理补不了、出库单转人工两类待办）；「今日出库车数」来自 qMine（服务端复用出库工具的车数）
function keeperCards(mine, qm) {
  const out = sumGo(mine, ['planexport']), miss = sumGo(mine, ['fixcannot']);
  const cs = [{ k: '待出库确认', v: String(out), u: '' }, { k: '资料缺项', v: String(miss), u: '' }];
  const cars = cellsOfKey(qm, 'cars');
  if (cars) cs.push({ k: '今日出库车数', v: cars[0].v, u: '' });   // 数据来自服务端 qMine，没给就不凑
  return [cardOf('out', '待出库确认', { v: String(out), u: '单' }, cs)];
}
// 物采：待对账结算单／待收进项票（进项票＝invoice 待办）；「有效询价」来自 qMine（本人名下待办的询价任务数）
function purchaseCards(mine, qm) {
  const rc = sumGo(mine, ['settle']), iv = sumGo(mine, ['invoice']);
  const cs = [{ k: '待对账结算单', v: String(rc), u: '' }, { k: '待收进项票', v: String(iv), u: '' }];
  const inq = cellsOfKey(qm, 'inquiry');
  if (inq) cs.push({ k: '有效询价', v: inq[0].v, u: '' });
  return [cardOf('recon', '采购', { v: String(rc), u: '张' }, cs, { bigLabel: '待对账结算单' })];
}
// 运维：AI 运行状态（aiStats.run 各行是否有原因码）、问 AI 用量（调用次数）、额度（qMine）
function adminCards(qm, ops) {
  const c = [];
  if (ops && ops.runKnown) c.push(cardOf('run', 'AI 运行状态', { v: ops.bad > 0 ? ops.bad + ' 项异常' : '正常', u: '' }, [{ k: '异常项', v: String(ops.bad), u: '' }]));
  if (ops && ops.callsKnown) c.push(cardOf('usage', '问 AI 用量', { v: String(ops.calls), u: '次' }, [{ k: '调用次数', v: String(ops.calls), u: '' }]));
  return c;
}
// 服务端 qMine 里某张计数卡的数格（没有返回 null）
function cellsOfKey(qm, key) {
  const c = (qm && Array.isArray(qm.cards) ? qm.cards : []).filter(function (x) { return x && x.key === key; })[0];
  return c && Array.isArray(c.cells) && c.cells.length ? c.cells : null;
}
// 库管／物采的计数卡已并进 out／recon 数格，不再单独成卡
const MERGED = { keeper: ['cars'], purchase: ['inquiry'] };
function fromQ(qm, role) {
  const skip = MERGED[role] || [];
  return (qm && Array.isArray(qm.cards) ? qm.cards : []).filter(function (x) { return skip.indexOf(x.key) < 0; }).map(function (x) {
    const lk = Array.isArray(x.lock) && x.lock.length ? x.lock.map(String).slice(0, 4) : null;   // 问088 L363：服务端说这块本岗看不到，只给锁形＋能看的岗位名
    return cardOf(x.key, x.title, x.main, x.cells, lk ? { lock: lk, color: 'cel' } : { low: !!x.low });
  });
}
// 运维的大数取「智能体失败任务」（定稿），其余岗位取第一张有主数的卡
function bigOf(cards, role) {
  const c = (role === 'admin' ? cards.filter(function (x) { return x.key === 'fail' && x.main; })[0] : null) || cards.filter(function (x) { return x.main; })[0];
  if (!c) return null;
  return { label: (c.bigLabel || c.title) + (c.main.u ? '（' + c.main.u + '）' : ''), v: c.main.v, key: c.key };
}
// role：当前岗；qm：qMine 的 data（可空）；mine：qTodo mine；ops：运维的 aiStats 摘要（可空）
function build(role, qm, mine, ops, csu) {
  let cards;
  if (role === 'keeper') cards = keeperCards(mine, qm).concat(fromQ(qm, role));
  else if (role === 'purchase' && csu) cards = fromQ(qm);   // 问358：集采、本部的物采没有待对账、待收进项票，只留服务端给的卡
  else if (role === 'purchase') cards = purchaseCards(mine, qm).concat(fromQ(qm, role));
  else if (role === 'admin') cards = adminCards(qm, ops).concat(fromQ(qm));
  else cards = fromQ(qm);   // boss、sales：服务端按岗位给
  const big = bigOf(cards, role);
  const W = qm && qm.widgets ? qm.widgets : {};
  const io = ['io', 'plan', 'task', 'inv'].map(function (k) { return W[k] && Array.isArray(W[k].cells) ? W[k] : null; }).filter(Boolean)[0] || null;   // 底部左格小组件：盯出入（库管、公司领导）／盯计划（业务经理）／盯任务（运维）／盯进项（物采），服务端按岗位给
  return { cards: cards, big: big, empty: !cards.length, io: io };
}
// 拆岗位卡集合给演练钉（顺序＝规格 12.7）
function keys(role, qm, mine, ops) { return build(role, qm, mine, ops).cards.map(function (c) { return c.key; }); }
module.exports = { COLOR, build, keys, keeperCards, purchaseCards, adminCards, bigOf };
