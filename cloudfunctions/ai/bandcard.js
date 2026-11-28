// 2026-10-19 问090：价格走势预判卡的服务端拼装（纯函数，不读库、不调模型）。
// 区间算法在 priceband.js（回测选 A，不改）；这里只把区间、库存、近两周出货、FIFO 成本拼成「三组 + 动作」。
// 库存口径复用 core.stockBySpec（未来单不算在库、领导审批后才核减、FIFO 成本同看板）；不另写一套。
'use strict';
const PRC = require('./price.js');
const { publishedSeries, grpOf } = require('./priceband.js');

// 动作阈值集中一处（问144，用户 10-26 认可）：够卖 < RESTOCK_WEEKS 补货；偏涨且够卖 < UP_RESTOCK_WEEKS 且把握不低补货；
// 够卖 > CUT_WEEKS 且非「偏涨且把握不低」控量；偏跌且够卖 > DN_CUT_WEEKS 且把握不低控量；其余观望。出货看最近 OUT_DAYS 天
const BAND_ACT = { RESTOCK_WEEKS: 2, UP_RESTOCK_WEEKS: 4, CUT_WEEKS: 10, DN_CUT_WEEKS: 6, OUT_DAYS: 14, CONF_MIN_N: 10 };
const GROUPS = [{ grp: 'gx', name: '高线／盘螺' }, { grp: 'l12', name: '螺纹钢 12～14' }, { grp: 'l16', name: '螺纹钢 16～32' }];
const r3 = n => Math.round(Number(n || 0) * 1000) / 1000;
const r1 = n => Math.round(Number(n || 0) * 10) / 10;

// 价格序列键：品类＋直径（×9000 与 ×12000 同一条挂牌价）
function seriesKey(spec) { return PRC.catOf(spec) + '|' + PRC.diaOf(spec); }
function labelOf(spec) { return PRC.catOf(spec) + ' Φ' + PRC.diaOf(spec); }
// 把握（只看方向命中，区间命中几乎总满分不能当把握）：hitN<CONF_MIN_N 或命中率<0.5 为低；命中率≥0.75 且（横盘或 z≥1）为高；其余中。返回 lo／mid／hi
function confOf(dhit, hitN, dir, z) {
  const n = Number(hitN), d = Number(dhit);
  if (!(n >= BAND_ACT.CONF_MIN_N) || !isFinite(d) || d / n < 0.5) return 'lo';
  return d / n >= 0.75 && (dir === 'flat' || Number(z) >= 1) ? 'hi' : 'mid';
}
// weeks 为空（出库为 0）退到观望；dir／conf 缺（数据不足或老批次）按横盘、低把握，只看够卖周数
function actOf(weeks, dir, conf) {
  if (weeks === null || weeks === undefined || !isFinite(weeks)) return 'watch';
  const up = dir === 'up' && conf !== 'lo';
  if (weeks < BAND_ACT.RESTOCK_WEEKS) return 'restock';
  if (up && weeks < BAND_ACT.UP_RESTOCK_WEEKS) return 'restock';
  if (weeks > BAND_ACT.CUT_WEEKS && !up) return 'cut';
  if (dir === 'dn' && conf !== 'lo' && weeks > BAND_ACT.DN_CUT_WEEKS) return 'cut';
  return 'watch';
}
const ACT_TXT = { restock: '补货', cut: '控量', watch: '观望' };

// bands：priceBand 结果（每规格一条，含 enough:false）；stock：core.stockBySpec；orders：自营单；prices：指导价；day：yyyy-mm-dd
function build(o) {
  const day = o.day, stock = o.stock || {}, orders = o.orders || [], prices = o.prices || [];
  const cutDay = PRC.stockCutDay(day);
  const from = require('./core.js').ymdAdd(cutDay, -(BAND_ACT.OUT_DAYS - 1));
  const outBy = {};
  orders.forEach(od => {
    if (!od || od.voided === true || od.mode !== 'out' || od.stockOwner) return;
    const d = String(od.date || '');
    if (d > cutDay || d < from) return;
    (od.items || []).forEach(it => { const w = Number(it.weight || 0); if (w && isFinite(w)) { const k = seriesKey(it.spec); outBy[k] = (outBy[k] || 0) + w; } });
  });
  const stockBy = {};
  Object.keys(stock).forEach(k => {
    const s = stock[k]; if (!s) return;
    const sk = seriesKey(k), a = stockBy[sk] || (stockBy[sk] = { tons: 0, pw: 0, cw: 0 });
    a.tons += Number(s.bal || 0);
    const pw = Number(s.pricedW || 0), av = Number(s.avg || 0);
    if (pw > 0 && av > 0) { a.pw += pw; a.cw += pw * av; }
  });
  const seen = {}, items = [];
  (o.bands || []).forEach(b => {
    if (!b || !(Number(b.n) >= 1)) return;   // 一期都没有的规格不是指导价在发的规格，不列
    const sk = seriesKey(b.spec);
    if (seen[sk] && (seen[sk].enough || !b.enough)) return;
    const st = stockBy[sk] || { tons: 0, pw: 0, cw: 0 }, out = outBy[sk] || 0;
    const weekly = out / (BAND_ACT.OUT_DAYS / 7);
    const tons = r3(st.tons), weeks = weekly > 0 ? r1(Math.max(0, st.tons) / weekly) : null;
    const it = { spec: b.spec, label: labelOf(b.spec), sk, grp: b.grp || grpOf(b.spec), enough: !!b.enough, n: b.n, tons, weeks, weekly: r3(weekly) };
    if (b.enough) {
      const fifo = st.pw > 0 ? Math.round(st.cw / st.pw * 100) / 100 : null;
      const ser = publishedSeries(prices, b.spec, day).slice(-20);
      Object.assign(it, { last: b.last, lastDate: b.lastDate, low: b.low, high: b.high, trend: b.trend, chg5: b.chg5, chg20: b.chg20, max20: b.max20, min20: b.min20,
        hit20: b.hit20, hitN: b.hitN, E: b.E, z: b.z, dir: b.dir, dhit: b.dhit, hits: b.hits, same5: b.same5, nz5: b.nz5,
        conf: b.dir ? confOf(b.dhit, b.hitN, b.dir, b.z) : 'lo', horizon: b.horizon || 5, ser20: ser.map(x => x.mill), d0: ser.length ? ser[0].date : '', fifo,
        dlo: r3(st.tons * (b.low - b.last) / 10000), dhi: r3(st.tons * (b.high - b.last) / 10000),
        dmid: b.E === undefined ? undefined : r3(st.tons * b.E / 10000) });
    }
    if (seen[sk]) items[items.indexOf(seen[sk])] = it; else items.push(it);
    seen[sk] = it;
  });
  const groups = GROUPS.map(g => {
    const its = items.filter(x => x.grp === g.grp);
    if (!its.length) return null;
    const ok = its.filter(x => x.enough);
    const tons = r3(its.reduce((a, x) => a + x.tons, 0)), weekly = its.reduce((a, x) => a + x.weekly, 0);
    const weeks = weekly > 0 ? r1(Math.max(0, tons) / weekly) : null;
    const rep = ok.slice().sort((a, b) => b.tons - a.tons)[0] || null;
    return { grp: g.grp, name: g.name, count: its.length, act: actOf(weeks, rep ? rep.dir : 'flat', rep ? rep.conf : 'lo'), tons, weeks, hit20: rep ? rep.hit20 : null, hitN: rep ? rep.hitN : null, rep: rep ? rep.spec : '',
      dlo: r3(ok.reduce((a, x) => a + x.dlo, 0)), dhi: r3(ok.reduce((a, x) => a + x.dhi, 0)),
      dmid: ok.some(x => x.dmid === undefined) ? undefined : r3(ok.reduce((a, x) => a + x.dmid, 0)), items: its };
  }).filter(Boolean);
  return { day, head: headOf(groups), groups };
}
function headOf(groups) {
  if (!groups.length) return '暂无挂牌价';
  const rs = groups.filter(g => g.act === 'restock').map(g => g.name), cs = groups.filter(g => g.act === 'cut').map(g => g.name);
  const p = [];
  if (rs.length) p.push('先补' + rs.join('、'));
  if (cs.length) p.push(cs.join('、') + ' 控量');
  if (p.length) return p.join('，');
  if (!groups.some(g => g.items.some(x => x.enough))) return '数据不足，暂不出预判';
  // 问144 预览 03：混合组（有规格数据不足）或老批次（只有 trend、没有 dir）时，观望句前加「数据不足，」
  const lack = groups.some(g => g.items.some(x => !x.enough || x.dir === undefined));
  return (lack ? '数据不足，' : '') + '库存够卖周数正常，先观望';
}
// 没有进价权限的岗位：去掉成本线、货值（含组汇总）；其余原样
const COST_KEYS = ['fifo', 'dlo', 'dhi', 'dmid'];
function mask(card, canCost) {
  if (!card || canCost) return card;
  const c = JSON.parse(JSON.stringify(card));
  (c.groups || []).forEach(g => { COST_KEYS.forEach(k => { delete g[k]; }); (g.items || []).forEach(x => COST_KEYS.forEach(k => { delete x[k]; })); });
  return c;
}
// 哪些岗位看得到进价：公司领导（不含按单位隔开的分公司／科室领导）、运维、业务经理；其余岗位不给成本线与货值
function canSeeCost(role, unitScoped) { return (role === 'boss' && !unitScoped) || role === 'admin' || role === 'sales'; }

// 混元一句理由：只许出现页面上已有的数。page = 该规格半屏上显示的数
function pageNums(it) {
  const a = [it.last, it.low, it.high, it.chg5, it.chg20, it.max20, it.min20, it.tons, it.weeks, it.hit20, it.hitN, it.horizon, 5, 20, PRC.diaOf(it.spec), it.E, it.dhit, it.same5, it.nz5];
  return a.filter(x => x !== null && x !== undefined && isFinite(Number(x))).map(x => Math.abs(Number(x)));
}
function checkReason(text, it) {
  const raw = String(text || '').trim();
  const t = raw.replace(/\s+/g, ' ');
  if (!t || t.length > 120 || /[%％]/.test(t) || /[\r\n]/.test(raw)) return '';   // 一句话，不许换行
  const nums = t.match(/\d[\d,]*(?:\.\d+)?/g) || [];
  const ok = pageNums(it);
  for (let i = 0; i < nums.length; i++) {
    const v = Number(nums[i].replace(/,/g, ''));
    if (!ok.some(x => Math.abs(x - v) < 0.0005)) return '';
  }
  return t;
}
function reasonInput(it, act) {
  return { 规格: it.label, 最新挂牌价: it.last, 近5期变动: it.chg5, 近20期变动: it.chg20, 近20期最高: it.max20, 近20期最低: it.min20, 在库吨: it.tons, 够卖周: it.weeks, 往后5期预计变动: it.E, 方向: ({ up: '偏涨', dn: '偏跌', flat: '横盘' })[it.dir] || '', 把握: ({ hi: '高', mid: '中', lo: '低' })[it.conf] || '', 方向命中次数: it.dhit, 回测起点数: it.hitN, 动作: ACT_TXT[act] };
}
const REASON_SYS = '你在给公司写一句价格走势依据，只一句话、60 字以内。只引用给出的数字，不写涨跌预测，不写成本、货值、把握百分比。例：「近 5 期、近 20 期挂牌价都涨 30.00 元/吨；在库 56.000 吨只够卖 1.6 周，先补货。」';

module.exports = { BAND_ACT, GROUPS, ACT_TXT, actOf, confOf, build, mask, canSeeCost, checkReason, reasonInput, REASON_SYS, seriesKey, labelOf, headOf };
