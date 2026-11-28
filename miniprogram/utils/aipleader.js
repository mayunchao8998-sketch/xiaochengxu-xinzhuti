// 问141：领导 AI 多介入（审批页三项）。纯函数＋本地存储闸，不碰云端；数一律取页面已有的结果，取不到的条不出，不造数。
//   141-01 待批单里有毛利为负（G10）或成交价低于近期价（G11）：服务端在待审卡上挂 ldr（只给公司领导与运维，规则复用 remind_order 的 g10／g11），这里只汇总。
//   141-02 客户预付额度已用 ≥ 85%（G25）：取问 AI 趋势接口的 g25.cards（服务端按 roleSee 只给公司领导、贸易分公司领导与运维；先款后货，只讲预付）。
//   141-08 每日开工简报半屏：汇总 01、02 的结果，再加库存页、指导价页的条与压库个数（都随审批页取待办 qTodo 的 lead 一并回，不另发请求）；当天首次打开审批页、北京时间 7～22 点自动弹一次，每天只一次。
// 页内条是进页即见，不是推送，不占每人每天 3 条的推送封顶（问141 方案 §四-1）。
const { bjDayNo, dayOfNo } = require('./bjday.js');

const HOUR = 3600000;

function th(n, d) { return Number(n || 0).toFixed(d).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function wan3(fen) { return th(Number(fen || 0) / 1000000, 3); }
function bad(k, why) { try { console.error('[问141] ' + k + ' 条取数失败，不出条：' + why); } catch (e) {} return null; }

// 谁能看：公司领导、贸易分公司领导与运维（同服务端 fundSeeOk／roleSee）；业务经理及其余岗位一律不出
function seeOk(me) {
  if (!me || typeof me !== 'object') return false;
  if (me.role === 'admin') return true;
  if (me.role !== 'boss') return false;
  const u = String(me.orgUnit || '');
  return require('./orgunits.js').isFullUnit(u);   // 问522：公司领导、贸易分公司（FULL_UNITS）与没填单位的老领导，不手写单位名
}

// ---------- 141-01：亏损单、卖低了汇总 ----------
function ldrStrip(pend) {
  if (!Array.isArray(pend)) return bad('01', '待审批计划不是列表');
  const mine = pend.filter(function (p) { return p && (p.acts || []).indexOf('reviewPlan') >= 0; });
  let loss = 0, low = 0, ton = null, first = null;
  mine.forEach(function (p) {
    const d = p.ldr;
    if (!d || typeof d !== 'object') return;
    if (d.loss === 1) loss++;
    if (d.low === 1) low++;
    if (typeof d.ton === 'number' && isFinite(d.ton) && (ton === null || d.ton < ton)) ton = d.ton;
    if (d.loss === 1 || d.low === 1) {
      const rank = d.loss === 1 ? 0 : 1;
      if (!first || rank < first.rank || (rank === first.rank && typeof d.ton === 'number' && (first.ton === null || d.ton < first.ton))) first = { p: p, rank: rank, ton: typeof d.ton === 'number' ? d.ton : null };
    }
  });
  if (!loss && !low) return null;
  const parts = [];
  if (loss) parts.push(loss + ' 张亏损');
  if (low) parts.push(low + ' 张卖低了');
  return { id: 'ldr-01', k: 'L1', ai: true, tone: 'rd', title: mine.length + ' 张待批里有 ' + parts.join('、'),
    cells: [{ l: '亏损（张）', n: String(loss) }, { l: '卖低了（张）', n: String(low) }, { l: '最低每吨毛利（元）', n: ton === null ? '—' : th(ton, 2) }],
    label: '待审批计划 ' + String(first.p.schemeCode || '') + ' 起', act: loss ? '先看亏损单' : '先看卖低的单', ref: String(first.p._id || ''), loss: loss, low: low, code: String(first.p.schemeCode || '') };
}

// ---------- 141-02：客户预付额度快用满 ----------
// cards：qRemindTrend 的 data.g25.cards，每张随卡带 fen:{prepaid, occupied}（分）；没带的不出（不自己猜）
function creditCards(g25) {
  if (!g25 || g25.status !== 'ok' || !Array.isArray(g25.cards)) return [];
  return g25.cards.filter(function (c) {
    const f = c && c.fen;
    return f && isFinite(f.prepaid) && isFinite(f.occupied) && f.prepaid > 0;
  }).map(function (c) {
    const f = c.fen, name = String(c.title || '').replace(/ 预付额度快用满了$/, '');
    return { key: String(c.key || ''), name: name, title: String(c.title || ''), prepaid: f.prepaid, occupied: f.occupied, pct: Math.round(f.occupied / f.prepaid * 100) };
  });
}
function creditStrip(cards) {
  if (!Array.isArray(cards) || !cards.length) return null;
  const c = cards[0];
  return { id: 'ldr-02', k: 'L2', ai: true, tone: 'am', title: c.title,
    cells: [{ l: '额度（万元）', n: wan3(c.prepaid) }, { l: '已用（万元）', n: wan3(c.occupied) }, { l: '剩余（万元）', n: wan3(c.prepaid - c.occupied), cls: 'warn' }, { l: '已用（%）', n: String(c.pct), cls: 'warn' }],
    label: '额度台账 今日', act: '看额度', ref: c.key };
}

// ---------- 141-08：每日开工简报 ----------
// in：{ pendN 待批张数, abnN 异常张数, ldr 01 的条或 null, cards 02 的卡（creditCards 的结果）或 null＝取不到, strips 服务端给的库存页／指导价页条, agedN 压库规格个数或 null＝没算出 }
// 四个数格里拿不到数的格不出（不造数）；下面最多 5 条，顺序：审批、资金、库存、价格，条取自 01、02 与服务端已算好的结果
// 库存页条点开带规格去库存页定位；指导价页条去指导价页
function brief(inp) {
  const cells = [{ l: '待批（张）', n: String(inp.pendN || 0) }, { l: '异常（张）', n: String(inp.abnN || 0) }];
  const cards = Array.isArray(inp.cards) ? inp.cards : null;
  if (cards) cells.push({ l: '快满户（个）', n: String(cards.length) });
  if (typeof inp.agedN === 'number' && isFinite(inp.agedN) && inp.agedN >= 0) cells.push({ l: '压库（个）', n: String(inp.agedN) });
  const rows = [];
  const s = inp.ldr;
  if (s) rows.push({ tag: '审批', text: s.loss ? s.loss + ' 张亏损单待批，先看 ' + s.code : s.low + ' 张卖低了的单待批，先看 ' + s.code, to: 'plan', ref: s.ref });
  (cards || []).forEach(function (c) { rows.push({ tag: '资金', text: c.name + ' 预付额度已用 ' + c.pct + '%', to: 'climit', ref: c.key }); });
  (Array.isArray(inp.strips) ? inp.strips : []).forEach(function (t) {
    if (!t || typeof t.title !== 'string' || !t.title) return;
    if (t.page === 'prices') rows.push({ tag: '价格', text: t.title, to: 'prices', ref: '' });
    else if (t.page === 'inventory') rows.push({ tag: '库存', text: t.title, to: 'inventory', ref: String(t.spec || '') });
  });
  return { cells: cells, rows: rows.slice(0, 5) };
}

// ---------- 自动弹的闸：北京时间 7～22 点，每天只一次（存取包 try/catch） ----------
function popHourOk(now) { const h = new Date(now + 8 * HOUR).getUTCHours(); return h >= 7 && h < 22; }
function defStore() {
  return {
    get: function (k) { try { return wx.getStorageSync(k); } catch (e) { return ''; } },
    set: function (k, v) { try { wx.setStorageSync(k, v); } catch (e) {} }
  };
}
// 返回 true＝这会儿该自动弹，并当场记下当天已弹；其余一律 false
function popClaim(now, uid, store) {
  if (!popHourOk(now)) return false;
  const st = store || defStore();
  const key = 'ldrb_' + dayOfNo(bjDayNo(now)) + '_' + String(uid || '');
  let seen = '';
  try { seen = st.get(key); } catch (e) { seen = ''; }
  if (seen) return false;
  try { st.set(key, '1'); } catch (e) {}
  return true;
}

module.exports = { seeOk, ldrStrip, creditCards, creditStrip, brief, popHourOk, popClaim, wan3 };
