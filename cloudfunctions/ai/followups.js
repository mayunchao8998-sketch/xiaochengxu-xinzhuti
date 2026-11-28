'use strict';
// 2026-10-16 N14b 追问胶囊：回答下面最多 3 个，按「本次真调用的工具＋参数」用规则生成，不再调模型。
//  - 每个胶囊要么是一句完整的话（q，点了等于用户自己发这句，权限、额度、隔离照常走服务端），要么是去某一页（go，前端按白名单键换成页面路径）。
//  - 只给本岗位有权限的动作（按 INTENTS 的岗位表），客户岗只会拿到客户自己能查的工具对应的胶囊。
//  - 规格名只取：本次工具参数里的规格（已归一）、本次回答表里本岗位本来就看得到的规格；客户名、进价、成本一概不进胶囊。
//  - 没有合适的就返回空数组，不编。
const { SPEC_NAMES } = require('./specs.js');

const NO_FOLLOW = ['getDaily', 'draftPlan', 'exportFile'];   // 草稿／导出／每日提示：话和动作由程序定，不追问

function addDays(s, n) { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

// 问932：胶囊点出去必须有答案。每个胶囊自带「程序固定流程」——要并行调哪几个工具、什么参数（calls），随选项一起签名下发；
//   点选时服务端按签名里的 calls 直接取数、一次成文，不再让模型先选工具（接着问时上文非空，原预取判断一律不走，点了就慢甚至答不出）。
//   没有现成工具能答的问法不给胶囊（如「可用现金够不够」要金额、没有毛利／成交的导出表）。
const pruneArgs = o => { const r = {}; Object.keys(o || {}).forEach(k => { if (o[k] !== undefined && o[k] !== '') r[k] = o[k]; }); return r; };
const C = (tool, args) => ({ tool, args: pruneArgs(args) });
// 问1000-2：月末对月末（11-30 减一月＝10-31），不是同号
function addMonths(s, n, snap) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return ''; const y = +m[1], mo = +m[2] - 1 + n, last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(), srcLast = new Date(Date.UTC(y, +m[2], 0)).getUTCDate(); const d = new Date(Date.UTC(y, mo, snap !== false && +m[3] === srcLast ? last : Math.min(+m[3], last))); return d.toISOString().slice(0, 10); }   // 11-12 审查裁定：月末对月末只用于整月对整月（snap 默认开）；其余区间（如近 7 天）按同日期平移，不把期末拉到上月最后一天、多出一天

// 11-12 审查裁定：「上月同期」——整月对整月（1 号到月末）月末对月末；其余区间先按月末对齐算，天数和本期不等就改按同日期平移，保证两段一样长（近 7 天不会对上 8 天）
function priorSpan(f, t) {
  const dn = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000) + 1;
  const monthEnd = x => new Date(Date.UTC(+x.slice(0, 4), +x.slice(5, 7), 0)).getUTCDate();
  const whole = /-01$/.test(f) && +t.slice(8, 10) === monthEnd(t) && f.slice(0, 7) === t.slice(0, 7);
  const a = [addMonths(f, -1), addMonths(t, -1)];
  if (whole || dn(a[0], a[1]) === dn(f, t)) return a;
  return [addMonths(f, -1, false), addMonths(t, -1, false)];
}

// 上一问的时段化成明确起止：from／to 优先；month（YYYY-MM）取整月；days 取近 N 天；period 取本月（1 日到今天）或本周（周一到今天）；认不出返回 null（不出这条胶囊，不乱对）
function spanOf(a, today) {
  a = a || {}; const ok = x => /^\d{4}-\d{2}-\d{2}$/.test(x || '');
  if (ok(a.from)) return [a.from, ok(a.to) ? a.to : a.from];
  if (ok(a.date)) return [a.date, a.date];
  const mm = /^(\d{4})-(\d{2})$/.exec(String(a.month || ''));
  if (mm) { const last = new Date(Date.UTC(+mm[1], +mm[2], 0)).getUTCDate(); return [mm[1] + '-' + mm[2] + '-01', mm[1] + '-' + mm[2] + '-' + String(last).padStart(2, '0')]; }
  if (!ok(today)) return null;
  const n = Number(a.days); if (n >= 1 && n <= 366 && Math.floor(n) === n) return [addDays(today, -(n - 1)), today];
  if (a.period === 'month') return [today.slice(0, 8) + '01', today];
  if (a.period === 'week') { const dow = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7; return [addDays(today, -dow), today]; }
  if (!a.month && !a.days && !a.period) return [today, today];   // 什么时段都没说：出库默认今天
  return null;
}

function allow(INTENTS, role, intent) { const d = INTENTS && INTENTS[intent]; return !!d && d.roles.indexOf(role) >= 0; }

function validSpec(s) { return typeof s === 'string' && SPEC_NAMES.indexOf(s) >= 0 ? s : ''; }

// 同一回答表里另一个规格（本岗位已经看得到这张表）；表里没有别的，退到「同直径另一个定尺」（规格表里真有的）
function sibling(spec, table) {
  const rows = Array.isArray(table) ? table : [];
  for (let i = 0; i < rows.length; i++) { const s = validSpec(rows[i] && rows[i].规格); if (s && s !== spec) return s; }
  const m = /^(Φ\d+)×(9000|12000)$/.exec(spec || '');
  if (m) { const o = m[1] + '×' + (m[2] === '9000' ? '12000' : '9000'); if (SPEC_NAMES.indexOf(o) >= 0) return o; }
  return '';
}

// 问932：工具自带的单位／岗位闸（和 tools2.inboundBatches、assistant 到货闸同口径）。闸住的工具，提示不许出——点了只会得到「无权限」，等于没效果
function toolGated(me, tool) {
  try {
    const data = require('./data.js'), OU = require('./orgunits.js');
    if (tool === 'getInboundBatches') return (me.role === 'boss' && !!data.unitScope(me) && !data.ledgerUnit(me)) || (me.role === 'sales' && !OU.isFullUnit(me.orgUnit) && !data.ledgerUnit(me));   // 问1093-01：有自己账本的（集采、本部）照给本账
    if (tool === 'getArrivals') return me.role === 'boss' && !!data.unitScope(me) && !data.ledgerUnit(me);
  } catch (e) { return false; }   // 判不了（身份字段不全）就不拦：点了由工具自己回话
  return false;
}
const gatedAny = (me, calls) => !!(calls && calls.some(c => toolGated(me, c.tool)));

// me 要有 role；opts: { INTENTS, unitBoss, qText }
// 问652-④：这一问被权限挡了（工具没给／无权）——build 照旧不出（d2145／d3889 原断言不动），由本函数另给本岗位真能查的固定流程（每条都过 allow 岗位表）
function denyAlt(me, outs, opts) {
  const role = me && me.role, INTENTS = opts && opts.INTENTS;
  if (!role || role === 'wenxi' || !INTENTS) return [];
  const lastAny = (outs || []).filter(o => o && o.tool).slice(-1)[0];
  if (!(lastAny && (lastAny.denied || (lastAny.result && lastAny.result.refused)))) return [];
  const dn = [];
  const ask0 = (t, q, intent, calls) => { if (allow(INTENTS, role, intent) && !gatedAny(me, calls)) dn.push(calls && calls.length ? { t, q, calls } : { t, q }); };
  ask0('现在库存', '现在库存多少', 'stock', [C('getStock', {})]); ask0('今天挂牌价', '今天的挂牌价', 'guidePrice', [C('getPrices', {})]); ask0('我的待办', '我名下待办有哪些', 'docStatus', [C('getDocStatus', {})]);
  if (role === 'keeper' || role === 'purchase') ask0('我的待办', '我的待办有哪些', 'approvals', [C('getApprovals', {})]);
  const q00 = String((opts && opts.qText) || '').replace(/\s+/g, ''), sn0 = {};
  return dn.filter(x => { if (sn0[x.q] || x.q.replace(/\s+/g, '') === q00) return false; sn0[x.q] = 1; return true; }).slice(0, 3);
}

function build(me, outs, opts) {
  const role = me && me.role, INTENTS = opts && opts.INTENTS;
  if (!role || role === 'wenxi' || !INTENTS) return [];
  const real = (outs || []).filter(o => o && !o.denied && o.result && !o.result.refused && !o.result.notFound && !o.result.error && !NO_FOLLOW.includes(o.tool));
  const last = real[real.length - 1];
  if (!last) return [];
  const a = last.args || {}, tbl = last.result.table;
  const sp = validSpec(a.spec), UB = !!(opts && opts.unitBoss);
  const A = k => allow(INTENTS, role, k);
  const out = [];
  const ask = (t, q, intent, calls) => { if (A(intent) && !gatedAny(me, calls)) out.push(calls && calls.length ? { t, q, calls } : { t, q }); };
  const go = (t, key) => { if (A('planDraft')) out.push({ t, go: key }); };
  switch (last.tool) {
    case 'getStock': {
      const top = sp || (role === 'guest' ? '' : validSpec(tbl && tbl[0] && tbl[0].规格));
      if (top && !UB && role !== 'guest') ask('看' + top + '批次明细', top + '的批次明细', 'inboundBatches', [C('getInboundBatches', { spec: top })]);
      if (sp) { const sib = sibling(sp, tbl); if (sib) ask(sib + '呢', sib + '还剩多少', 'stock', [C('getStock', { spec: sib })]); }
      else ask('各规格撑几天', '各规格在库还能撑几天', 'runout', [C('getRunout', {})]);
      go('去提计划', 'plan');
      break;
    }
    case 'getInboundBatches':
      if (sp) { ask(sp + '还剩多少', sp + '还剩多少', 'stock', [C('getStock', { spec: sp })]); ask('看走势', sp + '最近 7 天的涨跌', 'priceHistory', [C('getPriceHistory', { spec: sp })]); }
      go('去提计划', 'plan');
      break;
    case 'getPrices':
      if (sp) { ask('看走势', sp + '最近 7 天的涨跌', 'priceHistory', [C('getPriceHistory', { spec: sp })]); ask(sp + '还剩多少', sp + '还剩多少', 'stock', [C('getStock', { spec: sp })]); }
      go('去提计划', 'plan');
      break;
    case 'getPriceHistory':
      if (sp) { ask(sp + '还剩多少', sp + '还剩多少', 'stock', [C('getStock', { spec: sp })]); if (role !== 'guest' && role !== 'keeper') ask('今天挂牌价', sp + '今天的挂牌价', 'guidePrice', [C('getPrices', { spec: sp })]); }
      go('去提计划', 'plan');
      break;
    case 'getRunout':
      if (sp) ask(sp + '还剩多少', sp + '还剩多少', 'stock', [C('getStock', { spec: sp })]);
      go('去提计划', 'plan');
      break;
    case 'findDoc': {   // 问628：模糊找单——对上多张或只有最接近，给候选胶囊（单号取自结果表，逐个落到「某单号到哪一步」固定流程）；对上一张、一张都没有不出单号候选
      const codes = [];
      (Array.isArray(tbl) ? tbl : []).forEach(r => { const c = String((r && r['单号']) || '').trim(); if (/^[A-Za-z]{2,}-[A-Za-z0-9-]{3,}$/.test(c) && codes.indexOf(c) < 0) codes.push(c); });
      if (codes.length >= 2 || (last.result.docKind === 'closest' && codes.length >= 1)) codes.slice(0, 3).forEach(c => ask(c + ' 到哪一步', c + ' 到哪一步', 'docStatus', [C('getDocStatus', { docNo: c })]));
      ask('现在库存', '现在库存多少', 'stock', [C('getStock', {})]);
      if (role === 'boss' || role === 'admin') ask('预付额度还剩多少', '预付额度还剩多少', 'credit', [C('getCredit', {})]);
      go('去提计划', 'plan');
      break;
    }
    case 'getApprovals': case 'getDocStatus': {   // 问652-④：待审单、单据到哪步——对上多张给候选（单号取自结果表，逐个落到「某单号到哪一步」固定流程），否则给固定下一步
      const codes = [];
      (Array.isArray(tbl) ? tbl : []).forEach(r => String((r && r['单号']) || '').split(/[、,，]/).forEach(c => { c = c.trim(); if (/^[A-Za-z]{2,}-[A-Za-z0-9-]{3,}$/.test(c) && codes.indexOf(c) < 0) codes.push(c); }));
      const coded = !!a.code || !!a.docNo;
      if (!coded && codes.length >= 2) codes.slice(0, 3).forEach(c => ask(c + ' 到哪一步', c + ' 到哪一步', 'docStatus', [C('getDocStatus', { docNo: c })]));
      if (coded && last.result.docKind === 'closest') codes.slice(0, 3).forEach(c => ask(c + ' 到哪一步', c + ' 到哪一步', 'docStatus', [C('getDocStatus', { docNo: c })]));   // 问632：整号对不上给最接近的，逐个落到固定流程
      if (!coded) ask('在途计划卡在哪步', '在途计划各卡在哪一步', 'planProgress', [C('getPlanProgress', {})]);
      ask('现在库存', '现在库存多少', 'stock', [C('getStock', {})]);
      if (role === 'boss' || role === 'admin') ask('预付额度还剩多少', '预付额度还剩多少', 'credit', [C('getCredit', {})]);
      go('去提计划', 'plan');
      break;
    }
    case 'getCredit':   // 问652-④：额度够不够——下一步看资金够不够、看库存
      ask('可用现金够不够', '可用现金够不够', 'fnCash', [C('getCredit', {})]);
      ask('现在库存', '现在库存多少', 'stock', [C('getStock', {})]);
      ask('待我审批的', '待我审批的有哪些', 'approvals', [C('getApprovals', {})]);
      break;
    case 'getHolding':
      ask('先处理哪个规格', '先处理哪个规格', 'priority', [C('getSpecPriority', {})]);
      break;
    case 'getMyPlans':
      go('去提计划', 'plan');
      break;
    case 'getArrivals': case 'getOutbound': case 'getMargin': case 'getSales': {   // 问168 时机②：到货、出库、毛利、销售答完也给下一步（不足 2 个不给）
      if (rowCount(last.result) <= 0) return [];
      const mode = opts && opts.mode, today = (opts && opts.today) || '';
      const per = a.from ? (a.to && a.to !== a.from ? a.from + ' 到 ' + a.to : a.from) : (a.date || (a.month ? String(a.month) : a.days ? '近 ' + a.days + ' 天' : a.period === 'week' ? '本周' : a.period === 'month' ? '本月' : null) || (last.tool === 'getMargin' || last.tool === 'getSales' ? '本月' : '今天'));
      const who = a.sales ? '业务经理' + a.sales + '名下' : '';
      const base = who + per;
      const d0 = a.date || today, fr = a.from || a.date || '', to0 = a.to || '', ex = { month: a.month, days: a.days, period: a.period }, hasEx = !!(a.month || a.days || a.period), rg = Object.assign({ from: fr, to: to0 }, ex);   // 问1000-3：上一问用 month／days／period 说的时段，胶囊固定取数同样带上，跟手打同一参数
      const who2 = a.sales ? { sales: a.sales } : {};
      if (last.tool === 'getArrivals') {
        const d = d0;
        if (mode !== '查数' && d && /^\d{4}-\d{2}-\d{2}$/.test(d)) ask('和上周同日比', '和上周同日（' + addDays(d, -7) + '）比，到货差多少', 'arrivals', [C('getArrivals', { date: d }), C('getArrivals', { date: addDays(d, -7) })]);
        if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) ask('看这几车明细', base + '到货的车次明细', 'vehicleTrips', [C('getArrivals', { date: d })]);
        ask('哪些规格快断货', '各规格在库还能撑几天', 'runout', [C('getRunout', {})]);
        if (!(opts && opts.hasExport) && d && /^\d{4}-\d{2}-\d{2}$/.test(d)) ask('导出明细', '导出' + base + '到货明细', 'exportFile');
      } else if (last.tool === 'getOutbound') {
        const o0 = Object.assign({}, rg, who2, a.spec ? { spec: a.spec } : {}, a.party ? { party: a.party } : {});
        if (!a.spec && a.groupBy !== 'spec') ask('按规格看', base + '出库按规格看', 'outbound', [C('getOutbound', Object.assign({}, o0, { groupBy: 'spec' }))]);
        if (role !== 'guest' && !a.party && a.groupBy !== 'party' && !(opts && opts.ledger)) ask('按客户看', base + '出库按客户看', 'outbound', [C('getOutbound', Object.assign({}, o0, { groupBy: 'party' }))]);
        const sp = spanOf(a, today);   // 问1000-3 退补：上一问用 month／days／period 说的时段，先化成明确的起止，再跟上月同一段比，两次取数的参数同本问对齐
        if (mode !== '查数' && sp) { const f1 = sp[0], t1 = sp[1], o1 = Object.assign({}, o0, { from: f1, to: t1 }); delete o1.month; delete o1.days; delete o1.period; ask('和上月同期比', base + '出库和上月同期比', 'outbound', [C('getOutbound', o1), C('getOutbound', Object.assign({}, o1, { from: priorSpan(f1, t1)[0], to: priorSpan(f1, t1)[1] }))]); }
        if (!(opts && opts.hasExport) && /^\d{4}-\d{2}-\d{2}$/.test(fr || today || '')) ask('导出明细', '导出' + base + '出库明细', 'exportFile');
      } else if (last.tool === 'getMargin') {
        const m0 = Object.assign({}, rg, who2, a.spec ? { spec: a.spec } : {}, a.party ? { party: a.party } : {});
        if (a.groupBy !== 'spec') ask('按规格看毛利', base + '毛利按规格看', 'margin', [C('getMargin', Object.assign({}, m0, { groupBy: 'spec' }))]);
        if (a.groupBy !== 'party') ask('按客户看毛利', base + '毛利按客户看', 'margin', [C('getMargin', Object.assign({}, m0, { groupBy: 'party' }))]);
        ask('看成交', base + '成交情况', 'sales', [C('getSales', Object.assign({}, rg, who2, a.spec ? { spec: a.spec } : {}, a.party ? { party: a.party } : {}))]);   // 问932：毛利没有对得上的导出表（不给「导出明细」），换成答得出的成交明细
      } else {
        const s0 = Object.assign({}, rg, who2, a.spec ? { spec: a.spec } : {}, a.party ? { party: a.party } : {});
        if (!a.spec) ask('按规格看', base + '成交按规格看', 'sales', [C('getSales', s0)]);
        ask('看毛利', base + '毛利多少', 'margin', [C('getMargin', Object.assign({}, rg, who2, a.spec ? { spec: a.spec } : {}, a.party ? { party: a.party } : {}))]);
      }
      const q1 = String((opts && opts.qText) || '').replace(/\s+/g, ''), sn = {};
      const r1 = out.filter(x => { const k = x.q || x.go; if (sn[k] || (x.q && x.q.replace(/\s+/g, '') === q1)) return false; sn[k] = 1; return true; });
      return r1.length >= 2 ? r1.slice(0, 3) : [];
    }
    default: break;
  }
  const q0 = String((opts && opts.qText) || '').replace(/\s+/g, '');
  const seen = {};
  return out.filter(x => { const k = x.q || x.go; if (seen[k] || (x.q && x.q.replace(/\s+/g, '') === q0)) return false; seen[k] = 1; return true; }).slice(0, 3);
}

// 问168：把 build() 的结果转成统一选项（待 pickstore.issue 签发）：有 q 的点后当用户发言，有 go 的去页面
function toPick(list) {
  const a = Array.isArray(list) ? list : [];
  if (!a.length) return null;
  return { kind: 'next', lead: '', src: '', opts: a.map(x => x.go ? { t: x.t, desc: '打开提计划页', send: '', act: 'go', go: x.go } : Object.assign({ t: x.t, desc: String(x.q || '').slice(0, 60), send: x.q, act: 'send' }, x.calls && x.calls.length ? { calls: x.calls, fixed: true } : {})) };
}

// 出处各来源行数：只取工具结果表的行数（被截断的取 more.total）；没有表＝不给数
function rowCount(result) {
  if (!result || result.refused) return 0;
  const m = result.more && Number(result.more.total);
  if (m > 0) return m;
  return Array.isArray(result.table) ? result.table.length : 0;
}

module.exports = { build, denyAlt, rowCount, sibling, toPick };
