// 2026-10-31 问162-01（问205-13/14）：计划偏离检查——5 项逐项判符合／偏离／待核，纯函数、不读库、不写库。
//   取数在 index.js 的 actQPlanCheck；本文件只管判定、数格、出处标签与按岗位去数。数字全由程序出，没有任何一处交给模型。
//   五项：P04 采购价口径（指导价 − 103 ＝ 采购价）、P01 先款后货、P02 库存可提（领导审批完才核减，未来单不算在库）、P05 额度、G08 本单盈亏。
//   事前可以拦，事后只能记：只有 P01、P02 硬规则才「拦下」，其余只提示；P01 还要看 FLAGS.blockPrepay 开关（关着时系统本来就不拦，这里只提示）。
//   读不到＝待核，数写「—」、出处写「未取到」；无权看＝「无权核」。不猜、不拿别的数顶。
'use strict';

// 业务经理看到「到账／差」两个预付数（问381-1 裁定，11-01 审核记录：预览样张业务经理帧有这两格，照样张放开）
const SALES_SEE_PREPAY_NUMS = true;

const NAMES = { P04: '采购价口径', P01: '先款后货', P02: '库存可提', P05: '额度', G08: '本单盈亏' };
const ORDER = ['P04', 'P01', 'P02', 'P05', 'G08'];
const MINUS = '−';

function group3(s) { return String(s).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
// 元：2 位加千分位；带符号时 + / −（差值用）
function yuan(v, signed) {
  if (!isFinite(v)) return '—';
  const c = Math.round(v * 100);
  const t = group3((Math.abs(c) / 100).toFixed(2));
  if (c === 0) return t;
  return (c < 0 ? MINUS : signed ? '+' : '') + t;
}
// 万元：3 位（分 → 万元）
function wan(fen, signed) {
  if (!Number.isSafeInteger(fen)) return '—';
  const t = group3((Math.abs(fen) / 1000000).toFixed(3));
  if (fen === 0) return t;
  return (fen < 0 ? MINUS : signed ? '+' : '') + t;
}
// 吨：3 位
function ton(v, signed) {
  if (!isFinite(v)) return '—';
  const r = Math.round(v * 1000) / 1000;
  const t = group3(Math.abs(r).toFixed(3));
  if (r === 0) return t;
  return (r < 0 ? MINUS : signed ? '+' : '') + t;
}
const cell = function (k, v) { return { k: k, v: v }; };
const tag = function (k, v) { return { k: k, v: v }; };

function item(id, state, cells, tags, extra) {
  const o = { id: id, name: NAMES[id], state: state, cells: cells || [], tags: tags || [] };
  if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
  return o;
}
// 读不到：数写「—」，出处写「未取到」
function unread(id, srcName, cells) {
  return item(id, 'tbd', cells || [], [tag('口径', id), tag(srcName, '未取到')]);
}
// 无权看：不带任何数

const DASH3 = function (a, b, c) { return [cell(a, '—'), cell(b, '—'), cell(c, '—')]; };

// ---- 五项各自的判定 ----
function judgeP04(f) {
  const d = f.p04;
  if (!d || !d.read) return unread('P04', '入库单', DASH3('采购价（元/吨）', '口径价（元/吨）', '差（元/吨）'));
  const buyC = Math.round(d.buy * 100), stdC = Math.round(d.std * 100), diffC = buyC - stdC;
  const tags = [tag('口径', 'P04')];
  (d.lots || []).slice(0, 3).forEach(function (c) { tags.push(tag('入库单', c)); });
  if (!(d.lots || []).length && f.lotsShown !== false) tags.push(tag('入库单', '未取到'));
  if (d.priceDate) tags.push(tag('指导价', d.priceDate));
  return item('P04', diffC === 0 ? 'ok' : 'dev', [cell('采购价（元/吨）', yuan(buyC / 100)), cell('口径价（元/吨）', yuan(stdC / 100)), cell('差（元/吨）', yuan(diffC / 100, true))], tags);
}
function judgeP01(f) {
  const d = f.p01;
  const tags = [tag('口径', 'P01')];
  if (!d || (d.applies !== false && !d.read)) return unread('P01', '预付台账', DASH3('应付（万元）', '到账（万元）', '差（万元）'));
  if (d.applies === false) return item('P01', 'ok', [], tags);   // 不适用（先货后款、寄存、直发、内部单）：不挡
  // 已批准之后台账余额早已变动，不再按现在的余额重算；只认提交时记下的「预付不足」事实（plan.prepayShort），应付照当前计划算
  if (d.recorded) return item('P01', d.wasShort ? 'dev' : 'ok', [cell('应付（万元）', wan(d.need))], tags);
  const diffF = d.avail - d.need;
  if (d.at) tags.push(tag('预付台账', d.at));
  const showNums = f.seeFund || (f.role === 'sales' && SALES_SEE_PREPAY_NUMS);
  const cells = showNums
    ? [cell('应付（万元）', wan(d.need)), cell('到账（万元）', wan(d.avail)), cell('差（万元）', wan(diffF, true))]
    : [cell('应付（万元）', wan(d.need)), cell('到账（万元）', '无权核'), cell('差（万元）', '无权核')];
  return item('P01', diffF >= 0 ? 'ok' : (d.enforce ? 'block' : 'dev'), cells, tags);
}
function judgeP02(f) {
  const d = f.p02;
  const tags = [tag('口径', 'P02')];
  if (!d || !d.read) return unread('P02', '库存', DASH3('计划（吨）', '可提（吨）', '差（吨）'));
  if (!d.short || !d.short.length) return item('P02', 'ok', [], tags);
  let want = 0, have = 0, diff = 0;
  d.short.forEach(function (x) { want += x.want; have += Math.max(0, x.have); diff += x.diff; });
  const lines = d.short.map(function (x) { return x.spec + ' 差 ' + ton(x.diff) + ' 吨（可用 ' + ton(Math.max(0, x.have)) + ' 吨）'; });
  return item('P02', 'block', [cell('计划（吨）', ton(want)), cell('可提（吨）', ton(have)), cell('差（吨）', ton(-diff, true))], tags, { lines: lines });
}
function judgeP05(f) {
  const d = f.p05;
  if (!d || !d.read) return unread('P05', '额度', DASH3('剩余（万元）', '本单成本（万元）', '差（万元）'));
  const diffF = d.leftFen - d.needFen;
  return item('P05', diffF >= 0 ? 'ok' : 'dev', [cell('剩余（万元）', wan(d.leftFen)), cell('本单成本（万元）', wan(d.needFen)), cell('差（万元）', wan(diffF, true))], [tag('口径', 'P05')]);
}
function judgeG08(f) {
  const d = f.g08;
  if (!d || !d.read || !(d.tons > 0)) return unread('G08', '成本', DASH3('售价（元/吨）', '成本（元/吨）', '差（元/吨）'));
  const sale = d.saleFen / d.tons / 100, cost = d.cogsFen / d.tons / 100;
  const diffC = Math.round(sale * 100) - Math.round(cost * 100);
  const neg = d.saleFen < d.cogsFen;   // 亏不亏按整单分算，同 actReviewPlan 的 G08（fifoGrossFen < 0）；单价格只给人看
  const tags = [tag('口径', 'G08')];
  if (f.planNo) tags.push(tag('计划单', f.planNo));
  return item('G08', neg ? 'dev' : 'ok', [cell('售价（元/吨）', yuan(sale)), cell('成本（元/吨）', yuan(cost)), cell('差（元/吨）', yuan(diffC / 100, true))], tags, neg ? { flag: '亏损单须领导确认' } : undefined);
}

// 汇总。偏离＝dev＋block；待核＝tbd＋noauth（无权核也是没核）；rec＝已记入
function counts(items) {
  const c = { total: items.length, ok: 0, dev: 0, block: 0, tbd: 0, noauth: 0, rec: 0 };
  items.forEach(function (x) {
    if (x.state === 'ok') c.ok++;
    else if (x.state === 'block') { c.block++; c.dev++; }
    else if (x.state === 'dev') c.dev++;
    else if (x.state === 'rec') c.rec++;
    else if (x.state === 'noauth') c.noauth++;
    else c.tbd++;
  });
  return c;
}

// 一句总述（程序拼，数字都是上面的计数；不经模型）
function summary(c, mode) {
  const w = c.tbd + c.noauth;
  if (mode === 'submit') {
    if (c.block) return '有 ' + c.block + ' 项被拦下，先处理再提交。';
    if (c.dev) return '没有拦下项，' + c.dev + ' 项偏离只作提示。';
    return w ? '没有偏离，' + w + ' 项未判。' : '检查项都符合。';
  }
  if (c.rec) return c.rec + ' 项偏离已记入。';
  if (c.dev) return c.dev + ' 项偏离，' + w + ' 项未判。';
  return w ? '没有偏离，' + w + ' 项未判。' : '检查项都符合。';
}

// 主入口。f 由 index.js actQPlanCheck 组装；mode：'submit'（业务经理提交前）或 'review'（领导审批时）
//   P05 行只给 seeFund（两类领导和运维）；
//   已批准之后（recordedAt 有值）：偏离项改标「已记入」＋记入时间——事后只能记，不再拦。
function build(f) {
  const ids = ORDER.filter(function (id) { return id !== 'P05' || f.seeFund; });
  const J = { P04: judgeP04, P01: judgeP01, P02: judgeP02, P05: judgeP05, G08: judgeG08 };
  const items = ids.map(function (id) { return J[id](f); });
  if (f.recordedAt) {
    items.forEach(function (x) {
      if (x.state === 'dev' || x.state === 'block') { x.state = 'rec'; x.tags.push(tag('记入', f.recordedAt)); }
    });
  }
  const c = counts(items);
  const blocked = f.mode === 'submit' && items.some(function (x) { return x.state === 'block'; });
  return { mode: f.mode, role: f.role, items: items, counts: c, blocked: blocked, sum: summary(c, f.mode) };
}

module.exports = { build: build, counts: counts, summary: summary, SALES_SEE_PREPAY_NUMS: SALES_SEE_PREPAY_NUMS, NAMES: NAMES, yuan: yuan, wan: wan, ton: ton };
