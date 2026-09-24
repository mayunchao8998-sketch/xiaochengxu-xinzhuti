// 预付额度按批次冲抵（马超 2026-09-13）：
//   「第一批额度 100 万，还剩 3 万，第二批 50 万，还剩多少」「都要在看板显示」
//   「只在领导和库管、物采、运维可以看见」
//
// 规矩：
//   · 每批打款一条（日期由领导/运维自己填），按打款先后排队；
//   · 从建龙提的货（入库 + 直发）按单据日期先后，依次冲抵：先把第一批扣光，不够的部分接着扣第二批
//     （马超 09-13：「第一批就剩 3 万，第二批进的货 3 万不够」→ 同一车拆着扣）；
//   · 一批被扣光那天＝这批的「用完日」，周转天数 = 用完日 − 打款日；
//   · 全部批次扣光还不够 = 超额，单独给一个数，页面红字提示。
// 已用金额口径走 price.js 的 lineCost（跟看板、库存、经营报告同一份），这里只管怎么分摊。
const { lineCost, r2 } = require('./price.js');

const n2 = r2;   // 2026-09-24 定价技术修正（Y03）：金额舍入用正本 r2

// 两个日期差几天（按北京口径的日历天，不看时分秒）
function daysBetween(a, b) {
  if (!a || !b) return 0;
  const t1 = Date.parse(String(a).slice(0, 10) + 'T00:00:00+08:00');
  const t2 = Date.parse(String(b).slice(0, 10) + 'T00:00:00+08:00');
  if (!t1 || !t2) return 0;
  return Math.round((t2 - t1) / 86400000);
}

// orders：全部单据（函数内部只取未作废的入库/直发）；prices：指导价表
// batches：[{ id, date, amount, note, byName }]，date 为打款日
function allocFundBatches(batches, orders, prices) {
  const list = (batches || []).map(function (b) {
    return { id: b.id || '', date: String(b.date || '').slice(0, 10), amount: n2(b.amount),
             note: b.note || '', byName: b.byName || '',
             used: 0, remain: 0, doneDate: '', turnDays: 0 };
  }).filter(function (b) { return b.date && b.amount; })
    .sort(function (x, y) { return x.date < y.date ? -1 : (x.date > y.date ? 1 : 0); });

  // 提货（入库 + 直发）按单据日期先后排队
  const buys = (orders || []).filter(function (o) {
    return o && o.voided !== true && (o.mode === 'in' || o.mode === 'direct');
  }).map(function (o) {
    let amt = 0;
    (o.items || []).forEach(function (it) { amt += Number(lineCost(it, o.date, prices).amount || 0); });
    return { date: String(o.date || '').slice(0, 10), amount: n2(amt) };
  }).filter(function (x) { return x.amount !== 0; })   // 2026-09-24 定价技术修正 9b（Y29）：负数订正单照进（原来只留正的，和 fundUsed 对不上）
    .sort(function (x, y) { return x.date < y.date ? -1 : (x.date > y.date ? 1 : 0); });

  // 冲销（负数批次）先从总盘子里扣掉，不占某一批的队列位置
  let negative = 0;
  const pos = [];
  list.forEach(function (b) { if (b.amount > 0) pos.push(b); else negative += -b.amount; });

  let carry = negative;   // 待分摊的金额：先摊冲销，再摊提货
  let over = 0;
  let bi = 0;
  function eat(amount, date) {
    let left = amount;
    while (left > 0.004) {
      if (bi >= pos.length) { over = n2(over + left); return; }
      const b = pos[bi];
      const room = n2(b.amount - b.used);
      if (room <= 0.004) { if (!b.doneDate && date) { b.doneDate = date; } bi++; continue; }
      const take = Math.min(room, left);
      b.used = n2(b.used + take);
      left = n2(left - take);
      if (b.used >= b.amount - 0.004) {
        // 用完那天不能早于打款那天：8-14 打的款被 8-13 的提货单扣光，会算出「周转 −1 天」（2026-09-18 审查）。
        // 冲销没有日期（date 为空）时沿用原值。
        if (date) b.doneDate = date < b.date ? b.date : date;
        else b.doneDate = b.doneDate || b.date;
        bi++;
      }
    }
  }
  // Y29：负数订正单按日期顺序抵减——先冲掉超额，再从最近在扣的那批往前退回已占用的
  function spit(amount) {
    let left = amount;
    if (over > 0.004) { const t = Math.min(over, left); over = n2(over - t); left = n2(left - t); }
    let k = Math.min(bi, pos.length - 1);
    while (left > 0.004 && k >= 0) {
      const b = pos[k];
      const t = Math.min(b.used, left);
      b.used = n2(b.used - t); left = n2(left - t);
      if (b.used < b.amount - 0.004) { b.doneDate = ''; if (k < bi) bi = k; }
      if (left > 0.004) k--;
    }
  }
  if (carry > 0) eat(carry, '');
  buys.forEach(function (x) { if (x.amount > 0) eat(x.amount, x.date); else spit(-x.amount); });

  pos.forEach(function (b) {
    b.remain = n2(b.amount - b.used);
    if (b.remain <= 0.004) {
      b.remain = 0;
      b.turnDays = b.doneDate ? daysBetween(b.date, b.doneDate) : 0;
    } else {
      b.doneDate = '';
      b.turnDays = 0;
    }
  });

  // 口径跟服务端 fundSum 一致（2026-09-18 审查：同一页两个数打架——
  // 大牌子按「打款净额」算，批次块按「正数批次合计」算，使用率两个数）：
  // 总额 = 打款 − 冲销；已用 = 只算提货占用，冲销不算「用掉」。
  // 每批的 b.used 里含冲销分摊，是排队用的内部量，不动。
  const gross = n2(pos.reduce(function (a, b) { return a + b.amount; }, 0));
  const total = n2(gross - negative);
  const used = n2(pos.reduce(function (a, b) { return a + b.used; }, 0) - negative);
  const remain = n2(pos.reduce(function (a, b) { return a + b.remain; }, 0));
  return {
    batches: pos, negative: n2(negative), total: total, used: used,
    remain: remain, over: n2(over),
    pct: total > 0 ? Math.round((used / total) * 1000) / 10 : 0
  };
}

// 预付额度流水账本（马超 2026-09-16：「额度使用记录、增加记录都弄明白，几月几号增加了多少、
// 原来的余额多少、那批钱用了多少」）。把「增加（打款）/冲销」和「使用（从建龙提货）」两类事件
// 按日期排成一条时间线，每条带**发生前余额 → 发生后余额**，一眼看清每一笔钱的来龙去脉。
//   · 增加：+金额（领导录的打款批次）
//   · 冲销：−金额（录错回冲，也是 fundBatches 里的负数条）
//   · 使用：−采购额（入库 + 直发，口径同 fundUsed / 看板）
// 同一天里先算增加/冲销、再算使用，余额语义与「可用额度」一致。
function fundLedger(batches, orders, prices) {
  const events = [];
  (batches || []).forEach(function (b) {
    const amt = n2(b.amount);
    const date = String(b.date || '').slice(0, 10);
    if (!date || !amt) return;
    events.push({
      date: date,
      type: amt >= 0 ? 'add' : 'offset',
      amount: amt,
      label: amt >= 0 ? '预付打款' : '冲销回冲',
      note: b.note || '',
      byName: b.byName || '',
      sort: amt >= 0 ? 0 : 1   // 同日：先打款、再冲销、最后提货
    });
  });
  (orders || []).forEach(function (o) {
    if (!o || o.voided === true) return;
    if (o.mode !== 'in' && o.mode !== 'direct') return;
    let amt = 0;
    (o.items || []).forEach(function (it) { amt += Number(lineCost(it, o.date, prices).amount || 0); });
    amt = n2(amt);
    if (amt === 0) return;   // 2026-09-24 定价技术修正 9b（Y29）：负数订正单照记（额度回来一笔），和 fundUsed 同口径
    events.push({
      date: String(o.date || '').slice(0, 10),
      type: 'use',
      amount: -amt,
      label: amt < 0 ? '提货订正' : (o.mode === 'direct' ? '直发提货' : '入库提货'),
      note: String(o.party || '').trim(),
      code: String(o.code || ''),
      sort: 2
    });
  });
  events.sort(function (x, y) {
    if (x.date !== y.date) return x.date < y.date ? -1 : 1;
    return x.sort - y.sort;
  });
  let bal = 0;
  events.forEach(function (e) {
    e.before = n2(bal);
    bal = n2(bal + e.amount);
    e.after = bal;
  });
  return { events: events, balance: bal };
}

module.exports = { allocFundBatches: allocFundBatches, fundLedger: fundLedger, daysBetween: daysBetween };
