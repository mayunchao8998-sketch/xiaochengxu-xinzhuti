// 1.14 每日指导价 · 报价 + 1.15 领导看板显示库存：当前 vs 提案（设计 2026-09-23）。依赖镜像 stockP / customerP。
const D1 = require('./data.js'), D2 = require('./data2.js');
const fmt = n => n.toLocaleString('en-US');
const FR = 5;   // 忻州市 忻府区（utils/freight.js）
const SPECS = [['Φ12', 3560, 20], ['Φ14', 3530, 20], ['Φ16', 3500, 20], ['Φ18', 3480, 20], ['Φ20', 3480, 20], ['Φ22', 3480, 20], ['Φ25', 3480, 0]];
const ADD = 15;
function rows(showBase, stale, add) {
  const A = add === undefined ? ADD : add;
  return SPECS.map(([s, m, c]) => ({ s, base: fmt(m), chg: stale ? '' : (c ? (c > 0 ? '↑' + c : '↓' + (-c)) : ''), up: c > 0,
    add: (A >= 0 ? '+' : '−') + Math.abs(A), p1: fmt(m + A), p2: fmt(m + A + FR) }));
}
const cats = [{ k: '螺纹钢', on: true }, { k: '高线' }, { k: '盘螺' }];
const DP = {
  boss: { title: '每日指导价 · 报价', dateText: '09-23 建龙 · 今日已更新', cats, region: '忻州市 忻府区', frText: '运费 +5 元/吨', showBase: true, rows: rows(true),
    foot: '只作参考，不作定价 · 自提价 = 建龙价 + 加价', act: '调加价' },
  bossTry: { title: '每日指导价 · 报价', dateText: '正在按 +40 测算 · 只你看得到', stale: true, cats, region: '忻州市 忻府区', frText: '运费 +5 元/吨', showBase: true, rows: rows(true, false, 40),
    foot: '测算不保存，不影响别人和客户', act: '恢复默认 +15' },
  sales: { title: '每日指导价 · 报价', dateText: '09-23 建龙 · 今日已更新', cats, region: '忻州市 忻府区', frText: '运费 +5 元/吨', showBase: true, rows: rows(true),
    foot: '只作参考，不作定价 · 点规格看近 30 天走势', act: '调加价' },
  salesStale: { title: '每日指导价 · 报价', dateText: '今日未更新 · 显示 09-22 的价', stale: true, cats, region: '忻州市 忻府区', frText: '运费 +5 元/吨', showBase: true, rows: rows(true, true),
    foot: '建龙今天的价还没录，报价沿用 09-22', act: '调加价' },
  guest: { title: '今日报价', dateText: '09-23 更新', cats, region: '忻州市 忻府区', frText: '已含运费', showBase: false, rows: rows(false),
    foot: '价格以业务经理确认为准' },
};
const bossD = Object.assign({}, D1.boss.stock.data || D1.boss.stock, { bossOnly: true, canReport: true, isKeeperV: false, isSalesV: false, isPur: false });
const salesD = Object.assign({}, D2.sales.stock.data || D2.sales.stock, { isSalesV: true, bossOnly: false });
const guestD = Object.assign({}, D2.guest.customer.data || D2.guest.customer);
const f = (page, d, sc) => ({ nav: page === 'customer' || page === 'customerP' ? '现货' : '看板', scroll: sc, data: d });
const cfg = { title: '每日指导价 · 报价（1.14）+ 领导看板库存（1.15）', intro: '<div class="x-intro"><h1>每日指导价看板：左 = 当前真代码，右 = 提案</h1><p>数字为示意：建龙价、默认加价 +15、送到忻府区运费 +5（utils/freight.js）。加价可本机测算，不保存。</p></div>', rows: [] };
const add = (key, label, frames) => { cfg[key] = { todo: 0 }; frames.forEach(([k, v]) => cfg[key][k] = v); cfg.rows.push([label, '', key, frames.map(([k], i) => [k, k.indexOf('P') > 0 ? '提案' + (k.split('#')[1] ? ' · ' + k.split('#')[1] : '') : '当前'])]); };
add('b', '公司领导（加价本机测算；1.15 各规格结存放开）', [['stock', f('stock', bossD, 1250)], ['stockP', f('stockP', Object.assign({}, bossD, { dp: DP.boss, bossStock: true }), 960)], ['stockP#本机测算中', f('stockP', Object.assign({}, bossD, { dp: DP.bossTry, bossStock: true }), 960)], ['stockP#库存', f('stockP', Object.assign({}, bossD, { dp: DP.boss, bossStock: true }), 2600)]]);
add('s', '业务经理（同样可本机测算）', [['stock', f('stock', salesD, 0)], ['stockP', f('stockP', Object.assign({}, salesD, { dp: DP.sales }), 380)], ['stockP#今日未更新', f('stockP', Object.assign({}, salesD, { dp: DP.salesStale }), 380)]]);
add('g', '客户（只见最终报价）', [['customer', f('customer', guestD, 1000)], ['customerP', f('customerP', Object.assign({}, guestD, { dp: DP.guest }), 1000)]]);
module.exports = cfg;
