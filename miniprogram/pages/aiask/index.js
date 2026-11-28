// AI 助手：一句话查库存、经营、计划；「帮我做提货申请」只出草稿，去计划页人工核对后自己提交。
// 模型只做意图识别（一次），数据由云函数按岗位查、按模板回答；快捷问题不调模型。
//
// 2026-09-18 设计动效规格：
//   思考态 —— 左边 ai-rig（pose=think）+ 右边胶囊；胶囊里 ✦ 旋转，文字按 1.5s 一条轮播，
//             换句前先把 ✦ 变成绿 ✓ 停 320ms；5 秒还没回来就换成「通常需要几秒，请稍候」。
//   回答   —— 服务端一次性返回，前端 25ms 一个字打出来（40 字/秒）；打字期间不能输入、
//             点屏幕任意处或发送键立刻出全文；数字格/表格/草稿卡等文字打完后整块淡入；
//             打完点一次头，1 秒后气泡下方淡入「复制、重答、有用」。
//   失败 / 拒答 / 次数用完不打字、不出操作行；历史消息重新渲染不打字；
//   系统开了「减弱动态效果」不打字、不转 ✦（文字轮播保留）。
const { askFull, config } = require('../../utils/ai.js');
const KEEP = require('./x793_keep.js');   // 问793：离开再回来接着显示本次会话
const FIT = require('./x745_fit.js');   // 问745：首屏标题一行放不下时等比缩字号
const PK = require('./pk.js');   // 问168：选项归一
const MIC = require('../../utils/micguard.js');   // 问871：麦克风授权闸
const DL = require('../../utils/dlfile.js');   // 问870：下载带超时
const BR = require('./brief187.js');   // 问187：正式报告 exportBrief
const { isCoil } = require('../../utils/speckey.js');
const MODE3 = ['查数', '研判', '导出'];   // 问088 L342：服务端 modeauto.MODES 同三项
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { getRole } = require('../../utils/role.js');
const { call, alert: apiAlert } = require('../../utils/api.js');   // 问051：结果未明走共用三条出路
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const { SPEC_NAMES, SPECS, MAX_CAR_TONS } = require('../../utils/specs.js');
const { aiKey } = require('../../utils/draft.js');   // 2026-09-27 U3（Codex E3）：对话跟身份走，身份键变了全作废
const { fetchMe } = require('../../utils/user.js');
// 问358：集采、本部的人（运维除外）不做结算单对账和进项票核销，AI 页物采的「待对账」入口和卡不出
function csuOf(me) { try { return !!me && me.role !== 'admin' && require('../../utils/orgunits.js').isConsignUnit(me.orgUnit) && me.orgUnit !== '集采分公司'; } catch (e) { return false; } }   // 问524：集采照贸易开放进项发票、结算单识别，只剩本部不开
const RD = require('./remindDeck.js');   // 2026-10-16 审查补口 B：三条提醒线合一组
const HAPTIC_M = require('../../utils/haptic.js');   // 2026-10-18 问068 轻触感
const HAPTIC = { light: () => { try { HAPTIC_M.light(); } catch (e) {} }, heavy: () => { try { HAPTIC_M.heavy(); } catch (e) {} } };   // 触感失败当没震
const aiText = require('./aiText.js');
const QA = require('./x088a_input.js').methods;
const PREFL = require('../../utils/x088a_local.js');   // 问088补 L315：默认仓库／默认格式偏好（存本机，key 是 own／mill／Excel，不存库名）   // 问088补 A 组：草稿找回、暂存
const X88 = Object.assign({ mix: b => b, camView: () => null, compose: (r, t) => t, draftList: () => [], hm: () => '', rateView: () => null, showNext: () => true }, require('./x088_cd.js'));   // 问088 CD 组：输入栏与额度
const G2 = require('./x088_g2.js') || {};   // 2026-10-19 问088 G2：回答下的动作与回答内容（演练桩给 {} 时整体退成空操作）
const G2x = o => (G2.extend ? G2.extend(o) : o);
const AIU = require('../../utils/ai.js');   // P83-2 上传文件：要带本人段的上传路径（upPath）
const X6 = Object.assign({ plusRows: () => [], plusView: () => ({ tiles: [], rows: [], lost: [] }) }, require('./x1024_l6.js'));   // 2026-10-24 问088补 L327／L341：输入栏终态（＋、输入框、按住说话、发送）
const XC = Object.assign({ read: () => null, write: () => {} }, require('./x088c_cache.js'));   // 问088补 L319 今天先办先显缓存
const AT = require('./aitoday.js');   // 2026-10-17 P81 今天先办（纯函数）
const AS = require('./aisnap.js');   // 2026-10-17 P84 拍单据（按岗位出本岗类型）
const FM = require('./ansfm.js');   // 2026-10-19 问088 L017／L034／L041／L042／L043／L143／L164／L166：回答卡 fm 整形
const X088S = require('./x088_sell.js');   // 2026-10-19 问088 L369
const ASIDE = require('./aside.js');   // 问088 L336 旁问
const X088T = require('./x088_tier.js');   // 2026-10-19 问088 L333／L368 确认偏好
const X088C = require('./x088_cp.js');   // 2026-10-23 问088 L425 客户档案
const X088P = require('./x088_plancard.js');   // 2026-10-19 问088 L415
const XW = require('./x088b_wait.js');   // 2026-10-25 问088补 L337／L344／L317
const XFB = require('./x088b_fb.js');   // 问088补 L316
const XVR = require('./x088b_ver.js');   // 问088补 L94
const XQT = require('./x088b_quiet.js');   // 问088补 L279
const C88 = require('./c88.js');   // 2026-10-19 问088 GH 组回答卡（纯函数）
const c88f = (k, x) => (typeof C88[k] === 'function' ? C88[k](x) : null);   // 页面演练台的 require 桩不带这个模块时按没有卡处理
const AC = require('./aicomp.js');   // 2026-10-19 问088 E/F 组：重试、排队、芯片、详略、档位、过程（纯函数）
const { todoArg } = require('../../utils/role.js');   // 2026-10-15 C02/C05/C07：回答排版、选项、长文稿

// 2026-10-16 G15～G20：服务端 remind_stock.build 的条目 → 提醒卡（前端只排版，不改一个数）
// compact＝今天先办位的精简版（定稿预览：G15 只留 每吨浮亏／在库／合计，G20 只留 缺口／错过毛利）；回答卡里仍是全格
function remCompact(x) {
  const g = x.grid || [], pick = ls => ls.map(l => g.filter(c => (Array.isArray(l) ? l.indexOf(c.label) >= 0 : c.label === l))[0]).filter(Boolean);   // 问160-续：标签带单位，新旧两种回包都认
  if (x.id === 'G15') {
    const a = pick(['每吨浮亏']), z = pick(['合计']);
    return x.inTons ? a.concat([{ label: '在库（吨）', v: isFinite(Number(x.inTons)) ? Number(x.inTons).toFixed(3) : String(x.inTons) }], z) : g;
  }
  if (x.id === 'G20') { const c = pick([['缺口（吨）', '缺口'], '错过毛利']); return c.length === 2 ? c : g; }
  return g;
}
function remCards(d, max, compact) {
  if (!d || !Array.isArray(d.items)) return [];
  if (!d.items.length && !(d.slow || []).length && Array.isArray(d.calm) && !compact) return d.calm.slice(0, max || 3).map(x => ({ key: 'calm|' + x.id + '|' + x.spec, id: x.id, calm: true, title: x.title, cells: x.grid || [], src: x.source || '', btn: '', action: '' }));
  const cards = d.items.concat((d.slow || []).slice(0, 1).map(x => Object.assign({}, x, { title: x.spec + ' 已 ' + x.idleDays + ' 天没出货' })));
  return cards.slice(0, max || 3).map(x => ({ key: x.id + '|' + (x.spec || '') + '|' + (x.title || ''), id: x.id, title: x.title, cells: compact ? remCompact(x) : (x.grid || []).concat(x.hit ? [{ label: '历史命中', v: x.hit }] : []), src: (compact && x.srcShort) ? x.srcShort : (x.source || ''), btn: x.advice || '看测算', action: x.action || 'calc', rspec: x.restockSpec || '', rtons: x.gapTons || '' }));
}
// N10-A（10-16 定稿 v3b 的 A 摘要条）：三条线的卡统一成「类型＋出处 / 一句结论 / 主数＋按钮 / 细线分隔小数格」。
// 数与字全来自服务端下发的卡（不新造、不改格式；缺项就不显示那格）；这里只挑哪一格当主数、把数和单位拆开排版。
const DK_TAG = { G10: '利润', G11: '卖低了', G12: '价差', G13: '运费', G14: '少收', G15: '跌价', G16: '压库', G17: '滞销', G18: '涨价', G19: '买贵', G20: '缺货', G22: '压价', G23: '亏损', G24: '流失', G25: '额度', G26: '未开票', G27: '毛利率', G28: '库存', G29: '改单' };
const DK_TONE = { G10: 'rose', G11: 'rose', G15: 'rose', G18: 'rose', G19: 'rose', G22: 'rose', G23: 'rose', G29: 'rose', G13: 'ochre', G14: 'ochre', G16: 'ochre', G17: 'ochre', G28: 'ochre' };   // 其余（到货、缺货、额度…）雾蓝
const DK_MAIN = { G15: ['每吨浮亏'], G16: ['占用资金', '占库存资金', '超出', '累计利息'], G17: ['占库存资金（万元）', '占库存资金', '没出货（天）', '没出货'], G18: ['少赚'], G19: ['多付'], G20: ['缺口（吨）', '缺口'], G22: ['低于平均成交价（元/吨）', '低于平均成交价'], G23: ['累计毛利（元）', '累计毛利'], G24: ['上次下单（天前）', '上次下单'], G25: ['剩余（万元）', '剩余'], G26: ['金额（元）', '金额'], G29: ['利润（元）', '利润'] };
function dkSplit(v) {   // '62.400 万' → { n: '62.400', u: '万' }；拆不开就整串当数
  const s = String(v == null ? '' : v).trim(), m = /^([+\-−]?[\d,]+(?:\.\d+)?)\s*(.*)$/.exec(s);
  return m ? { n: m[1], u: m[2] } : { n: s, u: '' };
}
function dkView(kind, c) {
  const raw = kind === 'rem' ? (c.cells || []).map(x => ({ k: x.label, v: x.v, hot: false })) : kind === 'rt' ? (c.cells || []).map(x => ({ k: x.k, v: x.v, hot: !!x.hot })) : (c.cells || []).map(x => ({ k: x.l, v: x.n, hot: false }));
  const cells = raw.filter(x => x && x.k && x.v !== undefined && x.v !== null && String(x.v) !== '');
  const id = String(c.id || '').toUpperCase();
  let mi = -1;
  (DK_MAIN[id] || []).some(l => { mi = cells.findIndex(x => x.k === l); return mi >= 0; });
  if (mi < 0) mi = cells.findIndex(x => x.hot);
  if (mi < 0 && cells.length) mi = 0;
  const m = mi >= 0 ? cells[mi] : null, rest = cells.filter((x, i) => i !== mi).slice(0, 3);
  return { tag: DK_TAG[id] || '提醒', tone: DK_TONE[id] || 'mist', title: c.title || '',
    src: kind === 'rem' ? (c.src || '') : kind === 'rt' ? (c.source || '') : (c.label || ''),
    main: m ? { k: m.k, n: dkSplit(m.v).n, u: dkSplit(m.v).u } : null, cells: rest.map(x => ({ k: x.k, v: x.v })),
    btn: kind === 'rem' ? (c.btn || '') : kind === 'rt' ? (c.action || '') : (c.act || '') };
}
const TOOL_NAME = { getStock: '库存', getMyPlans: '我的计划', getBizSummary: '经营', getMySales: '我的销售', getArrivals: '到货',
  getPrices: '价格', getWxTasks: '提货任务', draftPlan: '提货申请草稿', getDaily: '每日提示',
  getPriceCheck: '成交价对比', getProfitRemind: '盈利提醒', profitRemind: '盈利提醒', priceCheck: '成交价对比', getSellOrHold: '卖还是压', getSpecPriority: '先处理哪个规格', sellHold: '卖还是压', priority: '先处理哪个规格',
  stock: '库存', myPlans: '我的计划', bizSummary: '经营', mySales: '我的销售', arrivals: '到货', guidePrice: '价格', wxTasks: '提货任务',
  getCustOverview: '客户全貌', getPlanProgress: '计划进度', custOverview: '客户全貌', planProgress: '计划进度', queryMetric: '指标表' };
// 2026-10-18 补充 4：等待时的工具状态文字。工具名只在回答回来后才有（steps），等的时候按问句里点到的数据源先报；
// 点不到就报「正在查系统数据…」，不写泛泛的思考字样。库名与 TOOL_NAME 的叫法一致
const WAIT_KEYS = [[/库存|现货|吨|规格|Φ|φ/, '库存'], [/待出库|出库|提货|计划/, '待出库'], [/到货|入库/, '到货'], [/价|报价/, '价格'],
  [/销售|成交|卖/, '我的销售'], [/经营|毛利|利润|周报/, '经营'], [/客户/, '客户全貌']];
function waitText(q) {
  const t = String(q || ''), hit = [];
  WAIT_KEYS.forEach(k => { if (k[0].test(t) && hit.indexOf(k[1]) < 0) hit.push(k[1]); });
  return hit.length ? '正在查' + hit.slice(0, 3).join('和') + '数据…' : '正在查系统数据…';   // 问385 119：照问238 批1 步4 样张「正在查经营数据…」
}
// 问712～714 圆点环：两圈各 16 点；颜色从顶部顺时针 紫→品红→粉→珊瑚→杏→驼→青→天蓝→蓝→紫
const W7DOTS = (function () {
  const S = [[0, [139, 108, 255]], [40, [181, 82, 232]], [90, [224, 79, 192]], [135, [242, 87, 143]], [180, [255, 138, 107]], [215, [242, 165, 110]], [250, [201, 178, 143]], [275, [127, 192, 208]], [300, [63, 180, 240]], [335, [91, 140, 255]], [360, [139, 108, 255]]];
  const col = a => { for (let i = 0; i < S.length - 1; i++) if (a >= S[i][0] && a <= S[i + 1][0]) { const t = (a - S[i][0]) / (S[i + 1][0] - S[i][0]); return S[i][1].map((v, j) => Math.round(v + (S[i + 1][1][j] - v) * t)); } return S[0][1]; };
  const o = [];
  [['o', 30.5, 2.6, 0], ['i', 25.5, 1.7, 11.25]].forEach(g => {
    for (let k = 0; k < 16; k++) {
      const a = k * 22.5 + g[3], rad = a * Math.PI / 180, c = col(a % 360), r = g[2];
      // 72×72 画布 → 72rpx；点中心 (36+R·sin, 36−R·cos)，左上角 = 中心 − r
      o.push({ k: g[0] + k, ring: g[0], st: 'left:' + (36 + g[1] * Math.sin(rad) - r).toFixed(2) + 'rpx;top:' + (36 - g[1] * Math.cos(rad) - r).toFixed(2) + 'rpx;width:' + (r * 2) + 'rpx;height:' + (r * 2) + 'rpx;background:rgb(' + c.join(',') + ');--a:' + (a / 360).toFixed(4) });
    }
  });
  return o;
})();
// 2026-10-16 N14b：出处各来源行数——服务端 steps[].n 是该工具结果表的行数；同名来源合并相加；没有表的只显示名称（c 为 0 不显示）
function usedRows(steps, fallback) {
  const m = {}, order = [];
  (steps || []).filter(x => x && !x.denied && TOOL_NAME[x.tool]).forEach(x => { const k = TOOL_NAME[x.tool]; if (!(k in m)) { m[k] = 0; order.push(k); } m[k] += Number(x.n) > 0 ? Number(x.n) : 0; });
  (fallback || []).forEach(k => { if (!(k in m)) { m[k] = 0; order.push(k); } });
  return order.map(k => ({ n: k, c: m[k] }));
}
// 渲染返修 219（问303④）：已查展开里的「过程」两组数格——查数（次数、用时）取 steps，写回答取服务端给的 wms；没给的用时写「—」，不在前端猜
function procCells(steps, wms) {
  const st = (steps || []).filter(x => x && !x.denied && x.tool);
  const ms = st.reduce((a, x) => a + (Number(x.ms) > 0 ? Number(x.ms) : 0), 0);
  const sec = v => (v / 1000).toFixed(1);
  return st.length ? [{ t: '查数', c: [{ k: '次数（次）', v: String(st.length) }, { k: '用时（秒）', v: ms > 0 ? sec(ms) : '—' }] }, { t: '写回答', c: [{ k: '次数（次）', v: '1' }, { k: '用时（秒）', v: Number(wms) > 0 ? sec(Number(wms)) : '—' }] }] : [];
}
// N14b 追问胶囊：只收服务端规则生成的 q（一句话）或 go（白名单页），最多 3 个
const FUP_GO = { plan: '/pages/plan/index' };
function fupsOf(a) {
  return (Array.isArray(a) ? a : []).filter(x => x && typeof x.t === 'string' && x.t && ((typeof x.q === 'string' && x.q) || FUP_GO[x.go])).slice(0, 3)
    .map(x => ({ t: x.t.slice(0, 24), q: typeof x.q === 'string' ? x.q.slice(0, 60) : '', go: FUP_GO[x.go] ? x.go : '' }));
}
// 思考态文案：前两条各停 1.5 秒，最后一条常驻到回答到达
const THINKS = ['正在理解问题', '正在查系统数据', '正在整理结果'];
const STEP_MS = 1500;      // 一条停多久
const TICK_MS = 320;       // 换字前绿 ✓ 停多久
const TYPE_MS = 25;        // 每 25ms 一个字 = 40 字/秒
const SCROLL_EVERY = 6;    // 每 6 个字滚一次底
const NOD_MS = 1000;       // 点头一次的时长，点完才淡入操作行
// N14 回答页排版：把一条回答的段落分三段——c 结论（首段，气泡）、p 总答卡里的补充段（第一个小标题之前的其余段）、s 分块（小标题起往后，不包卡）
const zOf = blocks => {
  const bs = Array.isArray(blocks) ? blocks : [];
  let k = bs.findIndex(b => b && b.t === 'h'); if (k < 0) k = bs.length;
  // 2026-10-18 问085 b2 N14：分块 s 另按小标题收成 g（每块＝标题＋其后的段），页面上一块一个玻璃分块；s 原样保留
  const g = [];
  bs.slice(k).forEach(b => { if (b && b.t === 'h') g.push({ h: b, ps: [] }); else if (g.length) g[g.length - 1].ps.push(b); });
  return { c: bs.slice(0, Math.min(1, k)).map(b => (typeof aiText !== "undefined" && aiText.fsMark ? aiText.fsMark(b) : b)), p: bs.slice(1, k), s: bs.slice(k), g };
};
const DIS_KEY = 'aiDeckDismiss';   // N11：今天删掉的提醒卡，按「天＋身份」记在本地，次日自动清空
const dayKey = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const GOOD_KEY = 'aiGoodMsgs';   // 「有用」只记在本地
const BAD_KEY = 'aiBadMsgs';     // 2026-10-15 C06：「没用」同样只记在本地
const FIX_NUM = /^\d{1,9}(\.\d{1,3})?$/;   // L021-1 正确值：非负数、最多 3 位小数
const BAD_REASONS = ['数不对', '不是我问的', '漏了东西', '太慢'];   // 2026-10-17 P85-5 定稿 问AI-补充 帧 5；服务端另收旧四项
// 打字用的文字：去掉「选项：…」行；长内容只流出结论那一段（其余进文稿面板）
function typeSrc(text, long) {
  const lines = String(text || '').split('\n').filter(l => !/^\s*选项\s*[：:]/.test(l));
  return long ? (lines.filter(l => l.trim())[0] || '') : lines.join('\n');
}
let _seq = 0;
// 2026-10-18 问085-z N15：旧会话气泡时间戳（今天不标、昨天 HH:MM、更早 MM-DD HH:MM）与日期分隔（今天／昨天／MM-DD HH:MM）；ts 是云端每轮存的真时间（毫秒），没有就返回 null、不显示不编造
const bjParts = ms => { const d = new Date(ms + 8 * 3600000), p2 = n => (n < 10 ? '0' : '') + n; return { day: d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()), md: p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()), hm: p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()) }; };
function stampOf(ts, nowMs) {
  const n = Number(ts); if (!(n > 0) || !isFinite(n)) return null;
  const a = bjParts(n), t0 = bjParts(nowMs === undefined ? Date.now() : nowMs), y0 = bjParts((nowMs === undefined ? Date.now() : nowMs) - 86400000);
  const lab = a.day === t0.day ? '今天' : a.day === y0.day ? '昨天' : a.md;
  return { day: a.day, lab, hm: a.hm, today: a.day === t0.day, full: lab + ' ' + a.hm, bub: a.day === t0.day ? '' : lab + ' ' + a.hm };
}
// 2026-10-18 问085-z P82：展开的那张卡放在叠卡最下面，其余卡保持原顺序
const uid = () => 'm' + Date.now() + '_' + (++_seq);
function draftTons(cars) {
  let tons = 0, valid = true;
  (cars || []).forEach(c => (c.rows || []).forEach(r => {
    const n = Number(r.weight || 0);
    if (!Number.isFinite(n) || n < 0) valid = false;
    else tons += n;
  }));
  return valid && Number.isFinite(tons) ? tons.toFixed(3) : '—';
}
// 系统开了「减弱动态效果」就不做打字机、不转 ✦。字段各版本不一，取得到才算开，取不到当没开。
function reduceMotion() {
  try {
    const i = (wx.getSystemInfoSync ? wx.getSystemInfoSync() : null) || {};
    if (typeof i.enableReduceMotion === 'boolean') return i.enableReduceMotion;
    if (typeof i.reduceMotion === 'boolean') return i.reduceMotion;
  } catch (e) {}
  return false;
}
// 2026-10-19 问088 L333／L368：确认方式偏好，按人存（身份键含岗位）；没有身份键就不存、每次问
function tierId() { try { return aiKey() || ''; } catch (e) { return ''; } }
function tierStore() { return { get: k => { try { return wx.getStorageSync(k); } catch (e) { return ''; } }, set: (k, v) => { wx.setStorageSync(k, v); } }; }
// 2026-10-15 G03：卖还是压三格。数全由服务端算好，这里只排版；缺报价／暂不可算不出任何盈亏数
function shapeSell(sh) {
  if (!sh || typeof sh !== 'object') return null;
  // 2026-10-18 问085 乙3 G03：元 2 位加千分位、吨 3 位加千分位（-2,700.00 / 30.000）；空值仍为空串
  const fm = (n, d) => (n === null || n === undefined || n === '' || isNaN(Number(n)) ? '' : Number(n).toFixed(d).replace(/\B(?=(\d{3})+(?!\d))/g, ','));
  const f = n => fm(n, 2), ft = n => fm(n, 3);
  const rg = sh.range && sh.range.low > 0 ? { text: f(sh.range.low) + '～' + f(sh.range.high), label: sh.rangeLabel || '' } : null;
  if (sh.status !== 'ok') {
    const noQuote = (sh.reasons || []).indexOf('NO_QUOTE') >= 0;
    return { ok: false, pill: noQuote ? '缺报价，不给结论' : (sh.label || '暂不可算'), cells: ['现在卖', '压 30 天', '压 60 天'].map(k => ({ k, v: noQuote ? '缺报价' : '暂不可算', warn: true })), range: rg };
  }
  const c = sh.cases || [];
  return { ok: true, pill: '', head: '锁定盈亏', hq: f(sh.quote), ht: ft(sh.tons), q0: Number(sh.quote), tn: Number(sh.tons), sp: String(sh.spec || ''),   // 2026-10-18 问080-⑤：抬头不再用「·」串数字，价格和吨数进数格（标签上、数字下，单位进标签）
   
    cells: ['现在卖', '压 30 天', '压 60 天'].map((k, i) => ({ k, v: c[i] ? f(c[i].pnl) : '', neg: !!(c[i] && c[i].pnl < 0), u: '元' })),
    ints: c.map(x => f(x.interest)), range: rg, unit: !!sh.unit,
    // 出处：公司级＝取走的账面成本层；分公司／科室级＝服务端只给的五个键，原样排，不补不猜
    src: (sh.sources || []).map(x => sh.unit ? { spec: x.spec, tons: ft(x.tons), band: x.band, daily: f(x.daily), basis: x.basis === 'quote' ? '按报价' : '按库龄档' }
      : { k: '第 ' + x.no + ' 层', id: x.id, tons: ft(x.tons), price: f(x.price) }) };
}
// 2026-10-16 J10 周报来源单号：服务端核过的数照出、对不上的标待核；前端只排版，来源 / 待核都用服务端给的
const fix1 = n => (typeof n === 'number' && isFinite(n) ? n.toFixed(3) : '');
function mkWk(w) {
  if (!w || !w.src || !Array.isArray(w.hold)) return null;
  const held = k => w.hold.indexOf(k) >= 0;
  const chip = a => (a.length === 1 ? a[0].code : a.length + ' 单');
  const cells = [
    { key: 'in', k: '入库（吨）', v: fix1(w.inW), hold: held('in'), chip: w.src.in.length ? chip(w.src.in) : '' },
    { key: 'out', k: '出库（吨）', v: fix1(w.saleW), hold: held('out'), chip: w.src.out.length ? chip(w.src.out) : '' },
    { key: 'gross', k: '毛利（万元）', v: typeof w.gross === 'number' ? (w.gross / 10000).toFixed(3) : '', hold: held('gross'), chip: w.src.out.length ? w.src.out.length + ' 单' : '' }
  ];
  const nm = { in: '入库', out: '出库', gross: '毛利' };
  const codes = (w.bad || []).map(x => x.code).filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 2).join('、');
  return { title: w.label === '本周' ? '本周周报' : w.from === w.to ? w.from : w.from + ' 至 ' + w.to, cells, strip: w.hold.length ? w.hold.length + ' 项未过核　' + w.hold.map(k => nm[k]).join('、') + (codes ? '　' + codes + ' 对不上' : '') : '', src: w.src };
}
// 2026-10-16 G11 这单价格合适吗：触发＝琥珀提醒条（remind-strip）；没触发＝三格数格。数与字全由服务端下发，这里只排版；暂不可算只留回答文字
function shapePc(pc) {
  if (!pc || pc.status !== 'ok') return null;
  return { strip: pc.strip ? [Object.assign({}, pc.strip, { act: '去原单' })] : null, cells: pc.cells || [], planId: pc.planId || '' };
}
// 表格行 → 页面上的数字格 / 列表行
// 2026-10-16 J08b：进页参数 → { q, req }；没有问题、或 skill 不在白名单就当没带（只带问题的链接不自动发，免得别人拼链接替人耗额度）。白名单与 cloudfunctions/ai/skills.js 的包名一致
const SEG_T = { today: '今天先办', ask: '问 AI' };
const PRE_SKILLS = ['weekly', 'reconcile', 'planDraft'];
function parsePre(o) {
  if (!o || typeof o.q !== 'string' || !o.q) return null;
  if (typeof o.skill !== 'string' || PRE_SKILLS.indexOf(o.skill) < 0) return null;
  let q = '';
  try { q = decodeURIComponent(o.q); } catch (e) { q = ''; }
  q = q.trim().slice(0, 200);
  if (!q) return null;
  const skill = o.skill;
  const by = o.byButton === '1' || o.byButton === true;
  const req = { question: q, skill };
  if (by) req.byButton = true;
  return { q, req };
}
// 落地A二 N2／N3：数格数字按标签单位统一写法——吨、万元 3 位加千分位，元 2 位加千分位，张／单／车等个数取整；带字的值（「缺报价」）原样
function fmtCell(label, v) {
  const t = String(v == null ? '' : v).trim();
  if (!/^-?\d[\d,]*(?:\.\d+)?$/.test(t)) return v;
  const n = Number(t.replace(/,/g, ''));
  if (!isFinite(n)) return v;
  const lb = String(label || '');
  const um = lb.match(/[（(]([^（）()]+)[）)]\s*$/);
  const u = um ? um[1].trim() : '';
  let d = -1;
  if (u === '吨' || u === '万元') d = 3;
  else if (u === '元' || u === '元/吨') d = 2;
  else if (/^(车|天|单|张|件|次|条|行|批|笔|个|套|趟|人)$/.test(u) || /调整$/.test(lb)) d = 0;
  if (d < 0) return v;
  const a = Math.abs(n).toFixed(d).split('.');
  return (n < 0 ? '-' : '') + a[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (a[1] ? '.' + a[1] : '');
}
// 问197-10：晨会总览——云端 morning.items 里有数格的项排成「标题＋数格」（标签带单位在上、数在下），没有数格的项仍走文字
function morningOf(d) {
  const it = d && d.morning && Array.isArray(d.morning.items) ? d.morning.items : [];
  if (!it.length) return { mn: [], text: '' };
  const mn = [], rest = [];
  it.forEach(x => {
    if (!x || typeof x.label !== 'string') return;
    const cs = Array.isArray(x.cells) ? x.cells.filter(c => c && typeof c.label === 'string' && typeof c.value === 'string' && c.label && c.value).slice(0, 6) : [];
    if (cs.length >= 2) mn.push({ label: x.label.slice(0, 20), grid: cs.map(c => ({ k: c.label, kl: c.label, v: fmtCell(c.label, c.value) })) });
    else if (x.text) rest.push(x.label + '\n' + String(x.text));
  });
  return { mn: mn, text: rest.join('\n\n') };
}
function shape(d) {
  const table = Array.isArray(d.table) ? d.table : [];
  const cols = table.length ? Object.keys(table[0]) : [];
  // 1~4 行、且每行只有「项目 + 数字」的，做成数字格；其余做列表
  const grid = table.length && table.length <= 4 && cols.length <= 3 && cols[0] === '项目'
    ? table.map(r => ({ k: r[cols[0]], v: r[cols[cols.length - 1]], u: cols[cols.length - 1] })) : [];
  const rows = grid.length ? [] : table.map(r => ({ k: String(r[cols[0]] === undefined ? '' : r[cols[0]]), v: cols.slice(1).map(c => (r[c] === '' || r[c] === undefined ? '' : String(r[c]))).filter(Boolean).join('　'),
    vs: cols.slice(1).filter(c => r[c] !== '' && r[c] !== undefined).map(c => ({ l: c, n: String(r[c]) })) }));   // 问160-续：不用「·」串数，列名当标签、数字在下
  const wk = mkWk(d.wk);
  // 2026-10-16 C02「出处 ›」：服务端按核验口径给的每格来源单号（csrc，已过本范围）；前端只收形状对的，格里没有就不出，不猜
  const cs = d.csrc && typeof d.csrc === 'object' ? d.csrc : {};
  // 工具自己给的数字格（库存、计划）：k/v 都是服务端的字符串；表里本身成数字格的（周报）优先
  const sc = Array.isArray(d.cells) ? d.cells.filter(c => c && typeof c.k === 'string' && typeof c.v === 'string' && c.k && (c.v || (Array.isArray(c.lock) && c.lock.length))).slice(0, 6).map(c => Array.isArray(c.lock) && c.lock.length ? { k: c.k, v: '', u: '', lock: c.lock.map(String).slice(0, 4) } : { k: c.k, v: c.v, u: '' }) : [];   // 问088 L363：lock＝服务端说本岗看不到，格内锁形＋岗位名
  const cashLow = !!(d.cash && d.cash.low);   // 2026-10-16 N08：可用不足时「可用」那一格染暖色
  const cells = (wk ? [] : (grid.length ? grid : sc)).map(g => {
    const a = Array.isArray(cs[g.k]) ? cs[g.k].filter(x => x && x.code && x.id && typeof x.t === 'number').map(x => ({ code: x.code, id: x.id, t: x.t, kind: x.kind === 'plan' ? 'plan' : 'order', title: String(x.title || ''), lines: Array.isArray(x.lines) ? x.lines.slice(0, 2).map(String) : [], loc: x.loc && typeof x.loc.text === 'string' ? x.loc.text : '', exc: typeof x.exc === 'string' ? x.exc : '', batch: x.batch, line: x.line })) : [];
    // 问031-2：单位写进标签（「在库（吨）」），数字格只放数字
    const g1 = Object.assign({}, g, { kl: g.u ? g.k + '（' + g.u + '）' : g.k });
    g1.v = fmtCell(g1.kl, g1.v);   // 落地A二 N2／N3
    const g2 = cashLow && g.k === '可用' ? Object.assign({}, g1, { am: true }) : g1;
    return a.length ? Object.assign({}, g2, { src: a }) : g2;
  });
  // 表体（C02/C10）：有数字格就不重复排一遍同一张表；没有数字格才把整张表排成灰列头＋细线行
  const tv = wk || grid.length ? null : aiText.tblView(table);   // 数字格就是这张表本身时不重排；服务端另给的数字格（库存、计划）和表是两回事，表照排
  // J08b：金额字符数 ≥9 的数格整行缩字（.gv.s），免得长数挤贴
  const longRow = cells.some(g => String(g.v).length >= 9);
  if (longRow) cells.forEach((g, i) => { cells[i] = Object.assign({}, g, { s: true }); });
  // 问233：四格并排放不下 9 位以上的数、三格放不下 12 位以上的数（3,123,456.78）→ 整排改两格一行，字号不再缩
  const maxLen = cells.reduce((m, g) => Math.max(m, String(g.v || '').length), 0);
  if ((cells.length >= 4 && maxLen >= 9) || (cells.length === 3 && maxLen >= 12)) cells.forEach((g, i) => { cells[i] = Object.assign({}, g, { t: true }); });
  // 2026-10-16 N16 出处半屏：额度／已用／可用三格就是回答里的数格；各批余额只用服务端回的（运维与公司领导才有），没有就不出批次段
  const cb = d.cash && Array.isArray(d.cash.bats) ? d.cash.bats.filter(b => b && /^\d{4}-\d{2}-\d{2}$/.test(String(b.date)) && typeof b.remain === 'number' && isFinite(b.remain) && b.remain > 0).slice(0, 8)
    .map(b => ({ k: String(b.date).slice(5, 7) + String(b.date).slice(8, 10) + ' 批', v: (Math.round(b.remain / 10) / 1000).toFixed(3) + ' 万' })) : [];
  const cashOk = d.cash && typeof d.cash.src === 'string' && d.cash.src && cells.length;
  return { cashSh: cashOk ? { cells: cells.map(g => ({ k: g.k, kl: g.kl || g.k, v: g.v, u: g.u || '', am: !!g.am })), bats: cb } : null, cash: d.cash && typeof d.cash.src === 'string' && d.cash.src && cells.length ? { src: d.cash.src } : null, grid: cells, rows: wk ? [] : rows, tbv: tv, sh: shapeSell(d.sellhold), wk, pc: shapePc(d.pricecheck) };
}

// 2026-10-18 定稿 回答三卡的进度卡：只给计划类回答；步骤状态优先用服务端给的 d.prog.steps，没有就只排步骤名（不替服务端猜卡在哪一步）
function progOf(d) {
  const o = aiText.originOf(d.steps, d.intent);
  if (!o || !/\/pages\/myplan\//.test(o.url)) return null;
  const sv = d.prog && Array.isArray(d.prog.steps) ? d.prog.steps : null;
  if (sv) return { steps: sv.map(x => ({ n: String(x.n), st: x.st === 'done' || x.st === 'stuck' ? x.st : 'todo' })) };
  return { steps: AT.stepsOf('plan').map(x => ({ n: x.n, st: 'todo' })) };
}
// 问088：服务端给的记忆提议／引用只认形状正确的，其余一律丢掉
function memPropOf(p) { return p && typeof p.text === 'string' && p.text.trim() ? { text: p.text.slice(0, 120), topic: ['偏好', '客户', '提醒'].indexOf(p.topic) >= 0 ? p.topic : '偏好' } : null; }
function citeOf(c) { return c && /^[A-Za-z0-9_-]{8,40}$/.test(String(c.sid || '')) && /^\d{2}-\d{2}$/.test(String(c.day || '')) ? { sid: String(c.sid), day: String(c.day) } : null; }
Page(X88.mix(G2x({
  data: { dOpen: '', qaDraft: '', qaParkN: 0, qaMenu: false, qaSheet: false, qaList: [], qaSs: -1, qaSe: -1, seg: 'ask', navSc: false, segs: [], sbH: 20, navH: 64, capR: 16, narrow: false, tv: { greet: { title: '', sub: '' }, entries: [], cards: [], empty: true }, tdErr: false, tdRef: false, mvLoad: true, note: '',
    plusSheet: false, plusRows: [], plusV: { tiles: [], rows: [], lost: [] },
    siOpen: false, siWrite: false, rtCard: null, job: null, jobRun: false, wnote: null, incog: false, memOn: false, noMem: false, facts: [], cmpN: 0, footPad: 0, kbH: 0, gx: 0, gy: 0, on: false, down: false, ready: false, offText: '', usedUp: false, limitDup: false, leftCalls: null, limitMsg: '', msgs: [], input: '', thinking: false, quicks: [], scrollTo: '',
    xgShow: false, xg: null,
    cpShow: false, cpEdit: false, cpDirty: false, cpErr: '', cp: null,
    asideShow: false, asideId: '', asideQ: '', asideBusy: false, asideRes: null, cashShow: false, cashSh: null, greet: null, hello: '', helloFs: 56, fitOk: true, wEnts: [], w7dots: W7DOTS, recap: null, rm: [], rmw: [], rmMore: 0, deck: [], deckN: 0, delNone: false, undo: false, rems: [], remNone: false, welcome: [], chips: [], chipPool: [], chipOff: 0, bootErr: false, small: false, narrow: false, lite: false, live: true, srcSheet: null, c88Sheet: null,   // live：走查 X4，页面隐藏时停掉背后光晕的旋转
    // 2026-10-19 问088 E/F 组
    modeList: AC.MODES, dayList: AC.DAYS, fx: {}, tier: '', mode: '', modeT: '自动', deepOn: false, detail: '简洁', dopts: [], xs: '', retry: null, rtmId: '', rtModes: ['研判', '查数', '导出'], queue: [], atts: [], fullEdit: false, fullText: '', kb: 0, rec: '', recHot: '', cur: -1, focusIn: false, pv: null, rf: null, wdeep: null,
    // 思考胶囊
    thinkText: THINKS[0], waitText: '', thinkOk: false, thinkFlip: false, slow: false,
    // 打字机：正在打的那条只改这一个字段，不动 msgs 数组（演练台不支持 setData 的 bracket 路径）
    typing: false, typeText: '', typeBlocks: [], typeZ: { c: [], p: [], s: [] }, typeId: '', rigId: '', actsId: '', nodN: 0,
    // 2026-10-18 问064 复制后图标原地变对勾（值＝消息 id 或 'panel'）；问066 回底钮
    copied: '', toEnd: false,
    // 2026-10-15 C05/C06：文稿面板、点踩抽屉、原地改了重问
    panel: null, exportOpen: false, drawer: '', drawerOn: {}, drawerPicked: false, drawerFix: '', drawerOk: false, badReasons: BAD_REASONS, editId: '', editText: '',
    // 草稿表（2026-09-20）：AI 填好的提货申请就在气泡里改、在气泡里提交，不再支人去计划页。
    // specNames 与计划页同一份（utils/specs.js），规格一律选、不手打——钢材规格手打必错，从源头堵。
    specNames: SPEC_NAMES, salesNames: [] },

  // 2026-09-23 待办 5.3：回答下面「查看这辆车 ›」→ 车辆记录页（按自己的范围）
  // N14b 追问胶囊：问句＝用户自己发这句（权限、额度、隔离照常走服务端）；go＝去白名单页
  // 问088 L340 下一问：服务端按规则给的一个问句；连续 3 次没点就隔着出
  cdNext(d) {
    const n = d && d.nextQ && (d.nextQ.q || d.nextQ.go) ? { t: String(d.nextQ.t || '').slice(0, 16), q: String(d.nextQ.q || '').slice(0, 60), go: FUP_GO[d.nextQ.go] ? d.nextQ.go : '' } : null;
    if (!n || !n.t) return null;
    this._nqN = (this._nqN || 0) + 1;
    const shown = X88.showNext(this._nqIgn || 0, this._nqN);
    this._nqShown = shown ? n.q : '';
    return shown ? { t: n.t, q: n.q, go: n.go, nq: true } : null;
  },
  openLink(e) {
    const url = e.currentTarget.dataset.url;
    if (url) require('../../utils/go.js').go('navigateTo', url, { what: '车辆记录', hard: true });
  },
  // 2026-10-19 问088 G2：页面事件的落点都在 x088_g2.js（演练桩给 {} 时不会被调到）
  g2Bg(e) { return G2.m.g2Bg.call(this, e); },
  g2Calib(e) { return G2.m.g2Calib.call(this, e); },
  g2CalibDecide(e) { return G2.m.g2CalibDecide.call(this, e); },
  g2CalibOpen(e) { return G2.m.g2CalibOpen.call(this, e); },
  g2Num(e) { return G2.m.g2Num.call(this, e); },
  g2PopClose(e) { return G2.m.g2PopClose.call(this, e); },
  g2PopCopy(e) { return G2.m.g2PopCopy.call(this, e); },
  g2Press(e) { return G2.m.g2Press.call(this, e); },
  g2RbClose(e) { return G2.m.g2RbClose.call(this, e); },
  g2RbOk(e) { return G2.m.g2RbOk.call(this, e); },
  g2RbOpen(e) { return G2.m.g2RbOpen.call(this, e); },
  g2Resume(e) { return G2.m.g2Resume.call(this, e); },
  g2RmClose(e) { return G2.m.g2RmClose.call(this, e); },
  g2RmDate(e) { return G2.m.g2RmDate.call(this, e); },
  g2RmOk(e) { return G2.m.g2RmOk.call(this, e); },
  g2RmOpen(e) { return G2.m.g2RmOpen.call(this, e); },
  g2RmTime(e) { return G2.m.g2RmTime.call(this, e); },
  g2RmWhen(e) { return G2.m.g2RmWhen.call(this, e); },
  g2ShareCopy(e) { return G2.m.g2ShareCopy.call(this, e); },
  g2ShareDo(e) { return G2.m.g2ShareDo.call(this, e); },
  g2ShareOpen(e) { return G2.m.g2ShareOpen.call(this, e); },
  g2Task(e) { return G2.m.g2Task.call(this, e); },
  g2TcGo(e) { return G2.m.g2TcGo.call(this, e); },
  onLoad(options) {
    MIC.watchPrivacy();   // 问871：隐私保护指引没同意时原生弹窗（不加半屏）

    // 2026-10-16 J08b：别的页带问题进来（提计划「问 AI 整理成草稿」、发票「问 AI 差在哪」）——进页自动发一次；
    //   skill 只收白名单，byButton 只认 '1'/true（点了按钮才算），其余一律忽略；_pre 发出就清空，onShow／返回不会再发
    this._pre = parsePre(options);
    if (!this._pre && options && String(options.ask566) === '1') this._pre = require('../../utils/askgo.js').take();   // 问566＋569：页内入口带着卡上数据拼的问题，自动发出
    if (options && /^[0-9a-f]{18}$/.test(String(options.share || '')) && G2.openShare) { this._pre = null; G2.openShare(this, String(options.share)); }   // 问088 L359 打开分享快照（只读）
    // 小屏（窗口高 < 700px）：小人缩小、推荐卡片只留标题；能力说明一律完整显示
    let h = 800;
    try { h = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowHeight || 800; } catch (e) {}
    this.setData({ lite: require('../../utils/lite.js').lite() });
    this.reduce = reduceMotion();
    this.follow = true; this._st = 0;   // 问066：自动跟随到底；用户上滑就停
    try { const w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(); this._wh = w.windowHeight || 800; this._thr = 200 * (w.windowWidth || 375) / 750; } catch (e) { this._wh = 800; this._thr = 100; }
    let ww = 375;
    try { ww = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowWidth || 375; } catch (e) {}
    this.setData({ small: h < 700, narrow: ww <= 340 });
    this._calcNav();
    // P80：三段（客户只留问 AI）；带问题进页或从历史点进来直接落「问 AI」，其余默认「今天先办」
    let sg = [];
    try { this.setData({ snaps: AS.typesOf(getRole(), csuOf(require('../../utils/user.js').peekMe ? require('../../utils/user.js').peekMe() : null)) }); } catch (e) { this.setData({ snaps: [] }); }   // P84：只出本岗类型
    try { this.setData({ sellStp: X088S.canStep(getRole()) }); } catch (e) { this.setData({ sellStp: false }); }   // 2026-10-19 问088 L369：现价步进只给公司领导与运维
    try { this.setData({ upOk: ['boss', 'admin', 'keeper', 'purchase', 'sales'].indexOf(getRole()) >= 0 }); } catch (e) { this.setData({ upOk: false }); }   // P83-2：上传文件只给内部五岗（与服务端 readFile 名单同）
    try { sg = AT.segsOf(getRole()); } catch (e) { sg = []; }   // 助手模块取不到就退回只有「问 AI」的老页面，不整页挂掉
    this.setData({ segs: sg.map(k => ({ k, t: SEG_T[k] })), seg: this._pre || (options && options.sid) || sg.indexOf('today') < 0 ? 'ask' : 'today' });
    this._idk = aiKey(); this._rq = 0;
    this.boot();
    this.keepRestore(options);   // 问793
    QA.qaInit.call(this, options);   // 问088补 L312／L355：草稿条与登录失效后的恢复
    require('./x088_carry.js').intake(this, options);   // 问088 L360：失败条带来的详情填进输入栏
    if (options && options.sid && /^[A-Za-z0-9_-]{8,40}$/.test(String(options.sid)) && getRole() !== 'wenxi') this.openHist(String(options.sid));   // N15：从历史会话点进来，续看
  },
  // 2026-10-16 N15 历史会话：每段对话一个 sid（进页或「新对话」后第一次提问时生成），无痕不带；点输入栏左侧时钟键去列表；
  //   列表点开一条＝带 sid 回本页，服务端按本人 openid 取回，沿用同一个 sid 往下问（接着存进同一条）
  newSid() { return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); },
  goHist() { if (this.data.thinking || this.data.typing) return; go('navigateTo', '/pages/aiask/hist/index', { what: '历史会话', hard: true }); },
  openHist(sid, ttl) {
    const idk = this._idk;
    return askFull('histGet', { sid }).then(r => {
      if (idk !== this._idk || !r || !r.ok || !r.data || !Array.isArray(r.data.turns) || !r.data.turns.length) {
        if (!ttl) { try { wx.showToast({ title: '这条会话找不到了', icon: 'none' }); } catch (e) {} }
        return false;
      }
      const msgs = [];
      let prevDay = '';
      r.data.turns.forEach(t => {
        const st = stampOf(t.ts);
        msgs.push({ id: uid(), idk, who: 'me', text: String(t.q || ''), qsig: String(t.qs || ''), dv: st && prevDay && prevDay !== st.day ? st.full : '' });
        if (st) prevDay = st.day;
        const used = (t.steps || []).filter(x => x && !x.denied).map(x => TOOL_NAME[x.tool]).filter(Boolean);
        const pr = aiText.parse(String(t.text || ''));
        const names = Array.from(new Set(used));
        msgs.push({ id: uid(), idk, who: 'ai', kind: 'answer', nl: true, text: String(t.text || ''), blocks: pr.blocks, z: zOf(pr.blocks), pk: PK.local({ fups: fupsOf(t.fups) }),
          used: names.join('、'), usedL: names, usedR: usedRows(t.steps, []), usedP: procCells(t.steps, t.wms), readAt: /^\d{2}:\d{2}$/.test(String(t.readAt || '')) ? String(t.readAt) : '',
          hsig: String(t.hs || ''), stamp: st ? st.bub : '', done: true, foot: true });
      });
      this._sid = sid;
      this.setData({ msgs, actsId: '', rigId: '', scrollTo: msgs[msgs.length - 1].id });
      try { wx.setNavigationBarTitle({ title: String(ttl || r.data.title || 'AI 助手').slice(0, 14) }); } catch (e) {}
      return true;
    });
  },
  // 问088 L191：头部「记忆」胶囊；发出第一条后锁定（msgs 非空即锁）
  toggleNoMem() {
    if (this.data.msgs.length || this.data.thinking || this.data.typing) return;
    this.setData({ noMem: !this.data.noMem });
  },
  // 问088 L182：点选确认的规格、客户、提货日期收成顶部小卡（只认点选，不认打字）
  noteFact(l, kind) {
    const s = String(l || '').trim().slice(0, 24);
    const k = kind || (/^\d{1,2}[-\/月]\d{1,2}[日号]?$/.test(s) ? '提货日期' : (/^[\u4e00-\u9fa5]{1,6}\s?\d{1,3}$/.test(s) ? '规格' : ''));
    if (!k || !s) return;
    const fs = this.data.facts.filter(f => f.k !== k).concat([{ k, v: s }]);
    fs.sort((a, b) => ['规格', '客户', '提货日期'].indexOf(a.k) - ['规格', '客户', '提货日期'].indexOf(b.k));
    this.setData({ facts: fs });
  },
  // 问088 L179：记忆提议「不用」「保存」；保存只在用户点了才写
  propNo(e) { const id = e.currentTarget.dataset.id; this.setData({ msgs: this.data.msgs.map(m => (m.id === id ? Object.assign({}, m, { memProp: null }) : m)) }); },
  propSave(e) {
    const id = e.currentTarget.dataset.id, m = this.data.msgs.find(x => x.id === id);
    if (!m || !m.memProp || m.propBusy) return;
    this.setData({ msgs: this.data.msgs.map(x => (x.id === id ? Object.assign({}, x, { propBusy: true }) : x)) });
    askFull('memAdd', { text: m.memProp.text, topic: m.memProp.topic }).then(r => {
      const ok = !!(r && r.ok);
      if (!ok) { try { wx.showToast({ title: String((r && r.msg) || '现在记不上，请稍后再试').slice(0, 20), icon: 'none' }); } catch (e2) {} }
      this.setData({ msgs: this.data.msgs.map(x => (x.id === id ? Object.assign({}, x, { propBusy: false }, ok ? { memProp: null, memAct: '已记住 1 条' } : {}) : x)) });
    });
  },
  // 问088 L192：点「引用了 MM-DD 的对话」回原会话，页头「MM-DD 的对话」；原会话不可见就出灰条
  openCite(e) {
    if (this.data.thinking || this.data.typing) return;
    const id = e.currentTarget.dataset.id, m = this.data.msgs.find(x => x.id === id);
    if (!m || !m.cite) return;
    const day = m.cite.day;
    this.openHist(m.cite.sid, day + ' 的对话').then(ok => {
      if (!ok) this.setData({ msgs: this.data.msgs.map(x => (x.id === id ? Object.assign({}, x, { citeGone: true }) : x)) });
    });
  },
  // P80 顶栏：状态栏高度＋微信胶囊避让（取不到胶囊回退 状态栏＋44）；右侧让出 胶囊宽＋8px，窄屏（<340px）收起光球保证三段放得下
  _calcNav() {
    let sb = 20, w = 375, nav = 0, capR = 16;
    try { const wi = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(); sb = wi.statusBarHeight || 20; w = wi.windowWidth || 375; } catch (e) {}
    try { const m = wx.getMenuButtonBoundingClientRect(); if (m && m.height) { nav = m.height + (m.top - sb) * 2 + sb; if (m.left > 0 && m.left < w) capR = Math.max(16, Math.round(w - m.left + 8)); } } catch (e) {}
    if (!(nav > sb)) nav = sb + 44;
    this.setData({ sbH: sb, navH: nav, capR: capR, narrow: w < 340 });
  },
  // 返回：有上一页就退回；没有（直接进来）落本岗首页，走项目现成的 goHome
  navBack() {
    let n = 0;
    try { n = (getCurrentPages() || []).length; } catch (e) {}
    if (n > 1) wx.navigateBack({ fail: () => require('../../utils/go.js').goHome() });
    else require('../../utils/go.js').goHome();
  },
  segTap(e) {
    const k = e.currentTarget.dataset.k;
    if (!k || k === this.data.seg || this.data.segs.every(x => x.k !== k)) return;
    this.setData({ seg: k });
    if (k !== 'ask') this.todayLoad();
  },
  // P81/P82 取数：qTodo（各岗待办，服务端按岗位和本人隔开）；读不到不凑，出「点此重试」
  todayLoad() {
    try { this._todayLoad(); } catch (e) { this.setData({ tdErr: true }); }
  },
  _todayLoad() {
    const r = getRole(), idk = this._idk, seq = this._tdq = (this._tdq || 0) + 1;
    if (AT.segsOf(r).indexOf('today') < 0) return;   // 只有「问 AI」或没有入口的身份不取今天先办的数
    const cur = () => seq === this._tdq && idk === this._idk;
    const hit = this._mine ? null : XC.read(r, idk, Date.now());   // L319 重开先显示上次的卡，顶部细线表示后台刷新
    if (hit) { this._mine = hit.mine; this.setData({ tdErr: false, tdRef: true }); this._tvSync(); }
    else this.setData({ tdErr: false });
    call('qTodo', todoArg()).then(d => {
      if (!cur()) return;
      if (!d || !Array.isArray(d.mine)) { this._mine = null; this.setData({ tdErr: true, tdRef: false }); this._tvSync(); return; }   // 10-25 本机审查第 5 条：刷新失败走出错态，清掉缓存显示出的旧卡
      this._mine = d.mine; XC.write(r, idk, d.mine, Date.now()); this.setData({ tdRef: false }); this._tvSync();
    }).catch(() => { if (cur()) { this._mine = null; this.setData({ tdErr: true, tdRef: false }); this._tvSync(); } });   // 10-25 本机审查第 5 条
  },
  _tvSync() { try { this._tvSync2(); } catch (e) {} },
  _tvSync2() {
    const me = require('../../utils/user.js').peekMe ? require('../../utils/user.js').peekMe() : null;
    this.setData({ tv: require('./x088_carry.js').decorate(AT.view(getRole(), this._mine || [], me && me.name ? String(me.name) : '', undefined, this.data.deckN || 0, csuOf(me))) });
  },
  entGo(e) {
    const d = e.currentTarget.dataset, role = getRole();
    if (d.g) {   // 资料缺项：有对应待办就走现成待办跳转（带单据定位），没有落出库页
      const t = (this._mine || []).filter(x => x && x.go === d.g && Number(x.n) > 0)[0];
      if (t && require('../../utils/todonav.js').goTodo(d.g, require('../../utils/todaycard.js').dsOf({ go: t.go, src: t }))) return;
    }
    const R = require('../../utils/role.js');
    const rt = AT.routeFrom(role, String(d.u || ''), R.isTabBarPage);   // 问552：往下一层要能返回问 AI，不清栈（细则见 aitoday.routeFrom）
    if (!rt) return;
    go(rt.fn, rt.url, { what: '这一页', hard: true });
  },
  x88Pick(e) { require('./x088_carry.js').pick(this, e); },   // 问088 L361
  x88Carry() { require('./x088_carry.js').carry(this); },
  tcGo(e) {
    const c = (this.data.tv.cards || [])[Number(e.currentTarget.dataset.i)];
    if (!c) return;
    require('../../utils/todonav.js').goTodo(c.go, require('../../utils/todaycard.js').dsOf({ go: c.go, src: c.src }));
  },
  boot() {
    // 10-04 待办 T07（23 aiask）：主动建议入口只在本地岗位下出，换身份随 idGuard→boot 重取
    try { const r0 = getRole(); this.setData({ role: r0 === 'wenxi' ? '' : (r0 || '') }); } catch (e) { this.setData({ role: '' }); }
    this.setData({ wEnts: [] });   // 问942：问AI 首屏只放让 AI 回答的一句话提问，功能入口（待出库、资料缺项等）一律不放
    const seq = this._bootSeq = (this._bootSeq || 0) + 1, key = aiKey();
    const current = () => seq === this._bootSeq && key === aiKey();
    this.setData({ on: false, down: false, ready: false, bootErr: false, bootEid: '', offText: '', quicks: [], welcome: [], chips: [], chipPool: [], chipOff: 0, rm: [], rmw: [], rmMore: 0, deck: [], deckN: 0, rems: [], remNone: false, rtCard: null, greet: null, hello: '', helloFs: 56, fitOk: true, recap: null });
    this._src = { rem: null, rm: null, rt: [] };
    this._mine = null;   // P81/P82：换身份不带上一个人的待办和数
    // 闻喜库不用 AI（2026-09-18 马超定）：误入时说明白，不显示欢迎态
    if (getRole() === 'wenxi') { this.setData({ ready: true, on: false, offText: '问 AI 未对闻喜库开放' }); return; }
    // 剩余额度由服务端给（leftCalls），前端只显示不计算（2026-09-18）
    return config(true).then(c => {
      if (!current()) return;
      if (c && c.leftCalls !== null && c.leftCalls !== undefined) {
        this.setData({ leftCalls: c.leftCalls, usedUp: c.leftCalls <= 0, cdCam: c.leftCalls <= 0 && c.myLimit ? X88.camView(c.usedToday, c.myLimit.calls) : null });
      }
      this.setData({ memOn: !!(c && c.mem && c.mem.on === true) });   // 问088 L191：记忆开关在才出头部「记忆」胶囊
      this.fxApply(c);   // 问088 E/F：按岗位与额度档决定哪些新控件出现
      if (!c || !c.on) { this.setData({ ready: true, on: false }); return; }
      this.setData({ ready: true, on: true, down: !!c.tempDown });
      this.todayLoad();
      const pc = this._pre && this._pre.card;   // 问088 L360：带入数格卡摆在用户句之后
      if (this._pre && getRole() !== 'wenxi') { const p = this._pre; this._pre = null; this.run(p.req, p.q); }   // J08b：只发一次
      if (pc && !this._pre) this.push(pc);
      const ql = askFull('quickList').then(r => {
        if (!current()) return;
        if (!r || !r.ok || !r.data || !Array.isArray(r.data.quicks)) { const er = new Error('快捷问题未读完整'); er.eid = r && r.eid; throw er; }
        const d = r.data || {};
        const q = d.quicks || [];
        // 2026-10-15 C04：欢迎页建议胶囊由服务端按岗位给（suggest）；老版本服务端没有这个字段就退回原来的 welcome
        const sg = Array.isArray(d.suggest) && d.suggest.length ? d.suggest : (d.welcome || q);
        this.setData({ quicks: q, welcome: (d.welcome || q).slice(0, 3), chips: sg, chipPool: sg, chipOff: 0, tkList: sg.length > 3 ? sg.concat(sg.slice(0, 3)).map((x, k) => Object.assign({}, x, { tkk: 't' + k })) : sg.map((x, k) => Object.assign({}, x, { tkk: 't' + k })), tkI: 0, tkAnim: false, tkRows: 3, greet: d.greeting || null, hello: String(d.hello || ''), helloFs: 56, fitOk: false, recap: c88f('recap', d.recap) }); if (this.data.recap) this.setData({ hello: this.data.recap.text });   this._sgPid = d.suggestPid || ''; this._sgAt = Date.now(); this.tkStart();   // 问088 L418 离线回顾三格
        this._remCur = current; if (this._remGo) this._remGo();   // 问1097：领导提醒条不挡首屏——首屏渲染完（onReady 注册 _remGo）再取；已渲染过的换身份重取直接走
        FIT.fitWelcome(this);   // 问745：先实测标题字号、芯片个数
      }).catch((er) => { if (current()) this.setData({ bootErr: true, bootEid: XW.normEid(er && er.eid), quicks: [], welcome: [], chips: [], greet: null, hello: '', helloFs: 56, fitOk: true, recap: null }); });
      this.loadRem(current);   // 快捷问题先发（演练与排队顺序不变），提醒卡后发
      return ql;
    }).catch(() => { if (current()) this.setData({ ready: true, on: false, offText: 'AI 配置没加载出来，请重试' }); });
  },
  // 2026-10-16 G15～G20 主动提醒卡：欢迎态头像下、对话上。数全由服务端 qRemind 按岗位算好（含出处、建议），前端只排版；
  //  读不到或没有本岗位的提醒就不出卡，不拿空当「没问题」——只有读成功且没有时才出「眼下无事」。
  loadRem(current) {
    const r = getRole();
    if (['boss', 'admin', 'purchase', 'sales'].indexOf(r) < 0) return;
    askFull('qRemind').then(res => {
      if (!current() || !res || !res.ok || !res.data || !Array.isArray(res.data.items)) return;
      const rems = remCards(res.data, 3, true);
      this._src.rem = res.data; this.setData({ remNone: !rems.length }); this.deckSync();
    }).catch(() => {});
  },
  remGo(e) {
    const a = e.currentTarget.dataset.act, ds = e.currentTarget.dataset;
    // 去补货：采购岗现成的补货入口是「山晋智能体建议」列表（补货缺口任务）；没有可带规格的采购计划页，所以不预填
    const to = a === 'reprice' ? ['/pages/plan/index', '我的计划'] : a === 'restock' ? ['/pages/aitrade/list', '补货缺口'] : ['/pages/aiprio/index', '先处理哪个规格'];
    // 2026-10-19 G20：去补货带上缺货规格和缺口吨数，列表把对得上规格的建议排到最前
    const q = a === 'restock' && ds.spec ? '?spec=' + encodeURIComponent(ds.spec) + (ds.tons ? '&tons=' + encodeURIComponent(ds.tons) : '') : '';
    go('navigateTo', to[0] + q, { what: to[1], hard: true });
  },
  // 2026-09-27 U3：回到页面先按本机身份比一次，再现取一次身份（改岗、换公司、停用在服务端变的）再比
  onShow() {
    this.measureFoot();
    if ((this.data.chips || []).length > 3 && !this._tkT) this.tkStart();
    if (!this.data.live) this.setData({ live: true });
    // 2026-10-16 审查补口 A：闻喜库不用 AI，什么都不发；其余岗位按服务端各接口的岗位名单在前端先挡（没权限的发了也只是被拒，白占一次云函数）
    const r = getRole();
    if (r === 'wenxi') return;
    this.idGuard();
    fetchMe(true).then(() => this.idGuard(), () => {});
    if (r === 'boss' || r === 'keeper' || r === 'purchase' || r === 'admin') this.loadWnote();   // aitrade tradeWatchList 名单
    this.loadJob();
    if (r === 'boss' || r === 'admin') this.rtCards();   // ai qRemindTrend 名单
  },
  // J05：规格低于阈值的站内提醒卡（只取本人最新一条未读；服务端按岗位和本人隔开，读不到就不显示）
  loadWnote() {
    const T = require('../../utils/aiTrade.js'), seq = (this._wq = (this._wq || 0) + 1);
    T.read('tradeWatchList').then(r => {
      if (seq !== this._wq || !r || !r.ok || !r.data) { if (seq === this._wq) this.setData({ wnote: null }); return; }
      const hc = r.data.hourCap;   // 问088 L320：本小时提醒到上限，站内只提示一次（点「知道了」后本小时不再出）
      if (hc && hc.hour) {
        const hm0 = hc.at ? new Date(Date.parse(hc.at) + 8 * 3600000).toISOString().slice(11, 16) : '';
        this.setData({ wnote: { cap: true, hour: hc.hour, sent: String(hc.sent), capN: String(hc.cap), at: hm0 } });
        return;
      }
      const n = (r.data.notes || []).filter(x => !x.read)[0];
      const hm = n && n.at ? new Date(Date.parse(n.at) + 8 * 3600000).toISOString().slice(11, 16) : '';
      this.setData({ wnote: n ? { id: n.id, name: n.name, tons: Number(n.tons).toFixed(3), belowTon: n.belowTon, at: hm } : null });
    }).catch(() => {});
  },
  // J09：上次周报研判没做完（只公司领导、运维有；服务端按本人读），顶部给「接着做」
  loadJob() {
    if (getRole() !== 'boss' && getRole() !== 'admin') return;
    const seq = (this._jq = (this._jq || 0) + 1);
    askFull('aiJobGet', {}).then(r => { if (seq === this._jq && !this.data.jobRun) this.setData({ job: r && r.ok && r.data && r.data.job ? r.data.job : null }); }).catch(() => {});
  },
  jobRestart() { this.setData({ job: null }); askFull('aiJobRestart', {}).catch(() => {}); },
  jobResume() {
    const j = this.data.job; if (!j || this.data.thinking || this.data.typing || this.data.usedUp) return;
    const a = j.ask || {}, req = a.quick ? { quick: a.quick, resumeJob: true } : a.question ? { question: a.question, resumeJob: true } : null;
    if (!req) { this.jobRestart(); return; }
    this.run(req, '接着做');
    this.setData({ jobRun: true });
  },
  wnoteKnow() { const n = this.data.wnote; if (!n) return; this.setData({ wnote: null }); require('../../utils/aiTrade.js').read('tradeWatchRead', n.cap ? { capHour: n.hour } : { noteId: n.id }).then(() => this.loadWnote(), () => {}); },
  wnoteGo() { this.wnoteKnow(); go('switchTab', '/pages/stock/index', { what: '库存' }); },
  // 2026-10-16 G23/G24/G25/G29 主动提醒卡：头像下面、对话上面；服务端按每人每天 3 条、22～7 点不推筛过，读不到就不出
  rtCards() {
    const k = this._idk;
    askFull('qRemindTrend', {}).then(r => {
      if (k !== this._idk) return;
      const c = r && r.ok && r.data && r.data.proactive ? r.data.proactive.cards : [];
      this._src.rt = Array.isArray(c) ? c : []; this.deckSync();
    }, () => {});
  },
  // 2026-10-16 审查补口 B：G10～G14（api）、G15～G20（ai）、G22～G29（ai 趋势）合成一组「今天的 3 条」，选法见 pages/aiask/remindDeck.js（与推送生产者同顺序）
  deckSync() {
    const S = this._src || {}, role = getRole();
    const d = RD.deck({ rem: S.rem, rm: S.rm, rt: S.rt }, role);
    const remMap = {}; remCards(S.rem || {}, 99, true).forEach(c => { remMap[c.id + '|' + (c.title || '')] = c; });
    const dis = this.disKeys();
    const shown = d.shown.filter(e => dis.indexOf(RD.contentOf(e.x)) < 0);
    const deck = shown.map((e, i) => {
      if (e.kind === 'rm') return { k: 'rm', key: 'rm' + i, no: i + 1, items: [e.x], v: dkView('rm', e.x), dk: RD.contentOf(e.x) };
      if (e.kind === 'rt') return { k: 'rt', key: 'rt' + i, no: i + 1, card: e.x, v: dkView('rt', e.x), dk: RD.contentOf(e.x) };
      const x = e.x, t = x.title || (x.spec ? x.spec + ' 已 ' + x.idleDays + ' 天没出货' : '');
      const one = remCards({ items: [x.id === 'G17' && !x.title ? Object.assign({}, x, { title: t }) : x] }, 1, true)[0];
      return { k: 'rem', key: 'rem' + i, no: i + 1, card: one, v: dkView('rem', Object.assign({ id: x.id }, one)), dk: RD.contentOf(e.x) };
    });
    this.setData({ deck: deck, deckN: deck.length, delNone: !deck.length && d.shown.length > 0, rmMore: d.more });
    if (this._mine) { this._tvSync(); }
  },
  // N10-A 卡上的主按钮：按卡的来源转给原有的三个去处（行为不变）
  deckGo(e) {
    const i = Number(e && e.currentTarget.dataset.i), it = this.data.deck[i]; if (!it) return;
    if (it.k === 'rm') this.onRmAct({ detail: { item: it.items[0] } });
    else if (it.k === 'rt') this.rtGo({ currentTarget: { dataset: { i: i } } });
    else if (it.card) this.remGo({ currentTarget: { dataset: { act: it.card.action, spec: it.card.rspec, tons: it.card.rtons } } });
  },
  // 左滑删除（同 × 走 deckDel）：横向位移超过 50px 且竖向不到 30px
  deckTs(e) { const t = e.touches && e.touches[0]; this._ts = t ? { x: t.clientX, y: t.clientY } : null; },
  deckTe(e) {
    const t = e.changedTouches && e.changedTouches[0], s = this._ts; this._ts = null;
    if (!t || !s) return;
    if (Math.abs(t.clientY - s.y) >= 30) return;
    const i = Number(e.currentTarget.dataset.i), dx = t.clientX - s.x;
    if (dx < -50) this._deckSw(i, true);        // 问164：左滑露出「不看了」，点它才删
    else if (dx > 50) this._deckSw(i, false);
  },
  _deckSw(i, on) {
    const upd = {};
    (this.data.deck || []).forEach((x, j) => { const v = on && j === i; if (!!x.sw !== v) upd['deck[' + j + '].sw'] = v; });
    this._swAt = Date.now();
    if (Object.keys(upd).length) this.setData(upd);
  },
  // 问164：整行可点。已露出删除钮先收回；有数格先展开，已展开再走原动作
  deckRow(e) {
    if (this._swAt && Date.now() - this._swAt < 300) return;
    const i = Number(e && e.currentTarget.dataset.i), it = (this.data.deck || [])[i]; if (!it) return;
    if (it.sw) { this._deckSw(i, false); return; }
    if (it.v && it.v.cells && it.v.cells.length && this.data.dOpen !== it.key) { this.setData({ dOpen: it.key }); return; }
    this.deckGo(e);
  },
  // N11 删除提醒卡：右上 ×，卡右滑淡出、余下补位、序号与计数跟着变；底部「撤销」4 秒；删光走「眼下无事」一行
  disKeys() {
    try { const v = wx.getStorageSync(DIS_KEY); if (v && v.day === dayKey() && v.idk === aiKey() && Array.isArray(v.keys)) return v.keys; } catch (e) {}
    return [];
  },
  disSave(keys) { try { wx.setStorageSync(DIS_KEY, { day: dayKey(), idk: aiKey(), keys: keys }); } catch (e) {} },
  deckDel(e) {
    const i = Number(e && e.currentTarget.dataset.i), it = this.data.deck[i];
    if (!it || it.out || !it.dk) return;
    const keys = this.disKeys().filter(k => k !== it.dk).concat([it.dk]);
    this.disSave(keys); this._undoKey = it.dk;
    const fin = h => {
      const deck = this.data.deck.map(x => x), upd = {};
      let n = 0;
      deck.forEach((x, j) => { if (j === i) { upd['deck[' + j + '].h'] = h; } });
      this.setData(upd, () => {
        const u2 = {};
        deck.forEach((x, j) => { const out = j === i || x.out; if (!out) n++; u2['deck[' + j + '].out'] = out; u2['deck[' + j + '].no'] = out ? 0 : n; });
        u2.deckN = n; u2.delNone = !n; u2.undo = true;
        this.setData(u2);
      });
    };
    wx.createSelectorQuery().in(this).selectAll('.rmrow').boundingClientRect(rs => { fin(rs && rs[i] ? Math.ceil(rs[i].height) : 0); }).exec();
    if (this._undoT) clearTimeout(this._undoT);
    this._undoT = setTimeout(() => { this._undoT = 0; this._undoKey = ''; this.setData({ undo: false }); }, 4000);
  },
  deckUndo() {
    const k = this._undoKey; if (!k) return;
    if (this._undoT) { clearTimeout(this._undoT); this._undoT = 0; }
    this._undoKey = '';
    this.disSave(this.disKeys().filter(x => x !== k));
    this.setData({ undo: false }); this.deckSync();
  },
  rtGo(e) { const c = (this.data.deck[Number(e && e.currentTarget.dataset.i)] || {}).card; if (!c) return; if (c.id === 'G26') this.openSi(); else go('navigateTo', '/pages/report/index', { what: '经营报告' }); },
  openSi() { this.setData({ siOpen: true, siWrite: require('../../utils/role.js').isSales() }); },   // G26 去开票：就地开销项发票弹层（和别的页同一个组件）
  closeSi() { this.setData({ siOpen: false }); },
  onSiDone() { this.rtCards(); },   // 开完票重取趋势卡（G26 跟着变）
  // 2026-09-27 U3（第十一轮落实单；Codex E3）：身份键变了（换账号、改岗、换公司 / 单位、切预览）——
  //  页面消息、草稿表、在途回答全作废，「有用」记录和带去计划页的 AI 草稿清掉，快捷问题按新身份重取
  idGuard() {
    const k = aiKey();
    if (k === this._idk) return true;
    this._idk = k; this._rq = (this._rq || 0) + 1;
    this._sid = '';   // N15：换了身份不能接着存进上一个人的会话
    this.finishType(true); this.stopThink(); this.clearTimers(); this.retryStop(); KEEP.clear();
    try { wx.removeStorageSync(GOOD_KEY); wx.removeStorageSync(BAD_KEY); wx.removeStorageSync('aiPlanDraft'); } catch (e) {}
    this.setData({ msgs: [], input: '', barMulti: false, actsId: '', rigId: '', thinking: false, typing: false, typeText: '', typeBlocks: [], typeId: '', panel: null, drawer: '', editId: '',
      quicks: [], welcome: [], chips: [], greet: null, hello: '', helloFs: 56, fitOk: true, recap: null, rems: [], remNone: false, rtCard: null, deck: [], deckN: 0, rm: [], rmw: [], rmMore: 0, usedUp: false, limitDup: false, limitMsg: '', leftCalls: null, cdCam: null, cdDn: 0, cdRefs: [], cdPop: null, queue: [], atts: [], retry: null });
    this.boot();
    return false;
  },
  // 这条消息是不是当前身份下产生的（旧身份的回答、草稿不能再提交、再带走）
  mine(m) { return !!m && this.idGuard() && m.idk === this._idk; },
  // 离开页面：定时器一个不留；正在打的字直接补全（别把半句话留在屏幕上）
  onHide() { this.tkStop(); this.finishType(true); this.clearTimers(); KEEP.save(this); this.setData({ live: false }); },
  onUnload() { MIC.unwatchPrivacy(this); this.pvNo(); this.tkStop(); this.finishType(true); this.clearTimers(); this.retryStop(); this.w7WaitStop(); KEEP.save(this); this._gone = true; if (this._pendT) { clearInterval(this._pendT); this._pendT = null; } },
  // 问793：进页恢复本次会话（带问题进页、分享快照、历史点进来、无痕都不恢复）；最后一条是自己的提问且回答还没回来＝接着等，页面销毁时在飞的请求会把回答写进存档
  keepRestore(options) {
    if (this._pre || this.data.incog) return;
    if (options && (options.sid || options.share || String(options.ask566) === '1')) return;
    const k = KEEP.load(this._idk); if (!k) return;
    this._sid = k.sid || '';
    this.setData({ msgs: KEEP.shown(k.msgs), thinking: !!k.pend, seg: 'ask' }, () => { try { if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 999999, duration: 0 }); } catch (e) {} });
    if (k.pend) this.keepWait(k.at);
  },
  keepWait(at) {
    if (this._pendT) clearInterval(this._pendT);
    const t0 = Date.now();
    this._pendT = setInterval(() => {
      const k = KEEP.load(this._idk);
      if (k && !k.pend && k.at !== at) { clearInterval(this._pendT); this._pendT = null; this.setData({ msgs: KEEP.shown(k.msgs), thinking: false }); this.toBottom(); return; }
      if (Date.now() - t0 > 90000) { clearInterval(this._pendT); this._pendT = null; this.setData({ thinking: false }); }
    }, 1000);
  },
  // 问723：换一组——后台给的建议多于一屏时轮着看
  // 问942：待问问题循环滚动。每 2.8 秒上移一行（一次露 3 行），到头无缝回第一行；手按住时停，松开 2.5 秒后继续；有对话了就不动
  tkStart() {
    this.tkStop();
    if ((this.data.chips || []).length <= 3) return;
    this._tkT = setInterval(() => this.tkStep(), 2800);
  },
  tkStop() { if (this._tkT) { clearInterval(this._tkT); this._tkT = null; } if (this._tkHT) { clearTimeout(this._tkHT); this._tkHT = null; } if (this._tkRT) { clearTimeout(this._tkRT); this._tkRT = null; } this._tkHold = false; },
  tkStep() {
    if (this._gone || this._tkHold || (this.data.msgs || []).length) return;
    const n = (this.data.chips || []).length, i = (this.data.tkI || 0) + 1;
    this.setData({ tkAnim: true, tkI: i });
    if (i >= n) this._tkRT = setTimeout(() => { if (!this._gone) this.setData({ tkAnim: false, tkI: 0 }); }, 640);
  },
  tkHold() { this._tkHold = true; if (this._tkHT) clearTimeout(this._tkHT); },
  tkGo() { if (this._tkHT) clearTimeout(this._tkHT); this._tkHT = setTimeout(() => { this._tkHold = false; }, 2500); },
  clearTimers() {
    [this.thinkT, this.tickT, this.slowT, this.typeT, this.nodT, this.copiedT, this.scrollQ, this._dt].forEach(t => { if (t) clearTimeout(t); });
    this.copiedT = this.scrollQ = null;
    if (this.typeT) clearInterval(this.typeT);
    this.thinkT = this.tickT = this.slowT = this.typeT = this.nodT = null;
  },
  // 新对话：清空，回到欢迎态
  // 2026-10-16 J07 无痕提问：开关在输入栏左端；开启后整页转暗、顶部出「无痕」；切换时清掉当前对话（不让有痕、无痕混在一页）。
  // 无痕状态只在本页内存里，不写本地存储；问句带 incognito:true 给服务端（服务端留痕只记次数，不存内容）
  toggleIncog() {
    if (this.data.thinking || this.data.typing) return;
    this._sid = '';   // N15：换了有痕／无痕就是另一段对话
    KEEP.clear();   // 问793：切无痕＝换一场对话，旧存档不再回来
    this.setData({ incog: !this.data.incog, limitDup: false, msgs: [], input: '', barMulti: false, actsId: '', rigId: '', noMem: false, facts: [], cmpN: 0 });
    try { wx.setNavigationBarColor({ frontColor: this.data.incog ? '#ffffff' : '#000000', backgroundColor: this.data.incog ? '#3A3D43' : '#ffffff' }); } catch (err) {} // PURE-OK 导航栏 frontColor 只认 #ffffff/#000000 两个纯值，API 限制
  },
  newChat() { if (!this.data.thinking && !this.data.typing) this._sid = ''; if (!this.data.thinking && !this.data.typing) KEEP.clear(); if (!this.data.thinking && !this.data.typing) this.setData({ limitDup: false, msgs: [], input: '', barMulti: false, actsId: '', rigId: '', noMem: false, facts: [], cmpN: 0, queue: [], atts: [] }); },
  onInput(e) { QA.qaOnInput.call(this, e.detail.value); const bm = this.barMultiOf(e.detail.value, null); this.setData(bm !== !!this.data.barMulti ? { input: e.detail.value, barMulti: bm } : { input: e.detail.value }); this.measureFoot(); },
  // 问088补 A 组（L312 L339 L355 L398）：事件入口，实现在 x088a_input.js
  qaFind(e) { return QA.qaFind.call(this, e); },
  qaDrop(e) { return QA.qaDrop.call(this, e); },
  qaSnap() { return QA.qaSnap.call(this); },
  qaLong(e) { return QA.qaLong.call(this, e); },
  qaMenuOff(e) { return QA.qaMenuOff.call(this, e); },
  qaPark(e) { return QA.qaPark.call(this, e); },
  qaSelAll(e) { return QA.qaSelAll.call(this, e); },
  qaOpenPark(e) { return QA.qaOpenPark.call(this, e); },
  qaClose(e) { return QA.qaClose.call(this, e); },
  qaRestore(e) { return QA.qaRestore.call(this, e); },
  qaDel(e) { return QA.qaDel.call(this, e); },
  // P83-13 悬浮条（无痕/历史钮＋输入条）实高 → 页面底部占位：实高 + safe-area（量的是 .foot 顶到屏幕底的距离，已含）+ 16rpx；静态 408/528rpx 只是初始值
  // 问829：输入条「多行」不再只信原生 lineCount（iOS 自增高 textarea 在单行高 96／行高 40 下会把一行「你好」报成 2 行，条被切成上下两行并冒出展开角）。
  //   有换行符才算多行；没有换行符时，按字宽估算装不下一行（估算宽 > 可用宽的 75%）才信 lineCount>1；输入清空或变短到装得下，barMulti 立即复位。
  barMultiOf(text, lc) {
    if (!text) return false;
    if (String(text).indexOf('\n') >= 0) return true;
    let w = 375; try { w = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowWidth || 375; } catch (e) {}
    let est = 0; for (const ch of String(text)) est += ch.charCodeAt(0) > 255 ? 32 : 20;
    if (est <= 0.75 * (w * 2 - 336)) return false;
    return lc == null ? !!this.data.barMulti : lc > 1;
  },
  onLineChange() { this.measureFoot(); const e = arguments[0]; const n = (e && e.detail && e.detail.lineCount) || 1; if (this.barMultiOf(this.data.input, n) !== !!this.data.barMulti) this.setData({ barMulti: n > 1 && this.barMultiOf(this.data.input, n) }); },   // 问147-1 补：多行才贴底
  // 问088 CD 组：页面事件入口（实现在 x088_cd.js 的 methods，这里只转手，预检才认得到绑定）
  cdTab(e) { return X88.methods.cdTab.call(this, e); },
  cdToggleDirect(e) { return X88.methods.cdToggleDirect.call(this, e); },
  cdPickAct(e) { return X88.methods.cdPickAct.call(this, e); },
  cdCloseDrafts(e) { return X88.methods.cdCloseDrafts.call(this, e); },
  cdDropRef(e) { return X88.methods.cdDropRef.call(this, e); },
  cdOpenDrafts(e) { return X88.methods.cdOpenDrafts.call(this, e); },
  cdVoiceMode(e) { return X88.methods.cdVoiceMode.call(this, e); },
  cdPickRef(e) { return X88.methods.cdPickRef.call(this, e); },
  cdGoDraft(e) { return X88.methods.cdGoDraft.call(this, e); },
  cdVoiceStart(e) { return X88.methods.cdVoiceStart.call(this, e); },
  cdVoiceEnd(e) { return X88.methods.cdVoiceEnd.call(this, e); },
  // 问555：键盘升起不再整页上顶（输入框 adjust-position 关掉），只把输入条抬到键盘上沿＋8px，顶部导航留在原处；对话区让出的高度随之重测
  onKbH(e) { const h = Number(e && e.detail && e.detail.height); const kbH = Number.isFinite(h) && h > 0 ? Math.round(h) : 0; if (!kbH) this._inpF = 0; if (kbH !== this.data.kbH) { this.setData({ kbH }); this.measureFoot(); } },   // 问833：键盘收起即清聚焦标记
  measureFoot() {
    if (this._mfT) clearTimeout(this._mfT);
    this._mfT = setTimeout(() => {
      try {
        const wi = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(), H = wi.windowHeight || 0, W = wi.windowWidth || 375;
        wx.createSelectorQuery().select('.foot').boundingClientRect(r => {
          if (!r || !H) return;
          const bdg = this.data.cdDn > 0 ? 112 * W / 750 : 0;   // 稿件药丸浮在输入条上沿（88rpx＋间距 16rpx），占位同步让出（问135 已去掉剩余次数徽标）
          const lift = this.data.kbH || 0;   // 问787：键盘抬起时输入条已被抬高 kbH，让位量按「未抬起」算——键盘一弹页面高度不跳，不触发页面重排和滚动，输入框不被顶掉焦点
          const pad = Math.ceil(H - (r.top + lift) + 16 * W / 750 + bdg);
          if (pad !== this.data.footPad) this.setData({ footPad: pad });
        }).exec();
      } catch (e) {}
    }, 60);
  },

  push(m) {
    if (m.who === 'ai' && !m.blocks) m = Object.assign({}, m, { blocks: aiText.parse(m.text).blocks });   // 2026-10-15 C02：回答按段落摆，不再一整块文字
    if (m.who === 'ai' && m.nl && !m.z) m = Object.assign({}, m, { z: zOf(m.blocks) });
    const msgs = this.data.msgs.concat([Object.assign({ id: uid(), idk: this._idk }, m)]);
    if (this._gone) { KEEP.save(this, msgs); return msgs[msgs.length - 1].id; }   // 问793：页面已销毁、请求才回来——回答写进存档，回来时看得到   // 2026-09-27 U3：每条消息记下产生时的身份键
    // 走查 J1：新气泡渲染完滚到底，别让它被底部固定输入条挡住（duration 200 有个跟随感）
    if (m.who === 'me') { this.follow = true; this._up = false; if (this.data.toEnd) this.setData({ toEnd: false }); }   // 问066：自己发话一定回到底
    this.setData({ msgs, scrollTo: msgs[msgs.length - 1].id, cdDn: X88.draftList(msgs).length }, () => {
      KEEP.save(this);
      this.measureFoot();
      if (this.follow === false) return;   // 问066：用户上滑读前文时不拉回
      if (m.who !== 'me' && this.inpBusy()) return;   // 问833：回答落地时输入框聚焦中不程序化滚页面（自己发话仍滚到底）
      try { if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 999999, duration: 200 }); } catch (e) {}
    });
    return msgs[msgs.length - 1].id;
  },
  send() {
    if ((this.data.typing || this.data.thinking) && this.data.fx && this.data.fx.queue && String(this.data.input || '').trim() && !this.data.editId) { this.qPut(); return; }   // 问088 L377：回答中输入了字，发送＝排队
    if (this.data.typing) { this.finishType(); return; }   // 打字中点发送 = 先出全文
    if (this.data.thinking) { this.stopAsk(); return; }   // 2026-10-15 C03：发送键在回答过程中变停止键
    const q = X88.compose(this.data.cdRefs, String(this.data.input || '').trim());   // 问088 L324：@ 引用芯片排在问句前
    if (!String(this.data.input || '').trim()) return;
    { const lm = this.data.msgs[this.data.msgs.length - 1]; if (lm && lm.nq) this._nqIgn = (this._nqIgn || 0) + 1; }   // 问088 L340：上一条的下一问没点就记一次
    if (this.data.cdRefs && this.data.cdRefs.length) this.setData({ cdRefs: [] });
    require('./x088_carry.js').afterSend();   // 问088 L364：暂停的提醒在发消息后恢复
    const ei = this.data.editId ? this.data.msgs.findIndex(x => x.id === this.data.editId) : -1;
    if (ei >= 0) this.setData({ msgs: this.data.msgs.slice(0, ei), editId: '', input: '', barMulti: false, actsId: '', panel: null });
    else this.setData({ input: '', barMulti: false, editId: '' });
    if ((this.data.atts || []).length) { this._sendChips = this.data.atts.map(x => ({ i: x.i, t: x.t })); this.setData({ atts: [] }); }   // 问088 L378
    QA.qaAfterSend.call(this);   // 问088补 L312：发出去的不再留草稿
    this._qaLast = q;   // 问088补 L339：run 遇到次数用完时把这句放回输入框
    this.run({ question: q }, q);
  },
  // C03 停止：等回答时放弃这一问（回来的答案不再落页）；流出时＝先出全文
  stopAsk() {
    if (this.data.typing) { this.finishType(); return; }
    if (!this.data.thinking) return;
    this._rq = (this._rq || 0) + 1;
    if (this._pendT) { clearInterval(this._pendT); this._pendT = null; }   // 问793：接着等的恢复态点停止
    this.retryStop();
    this.stopThink();
    this.setData({ thinking: false });
  },
  // 2026-10-16 J04：点候选胶囊＝标记被点的那个（金边）＋按该客户重问（权限照常走服务端）
  tapCand(e) {
    if (this.data.thinking || this.data.typing || this.data.usedUp) return;
    const l = String(e.currentTarget.dataset.l || '').trim(), id = e.currentTarget.dataset.id;
    if (!l) return;
    this.setData({ rtmId: '', msgs: this.data.msgs.map(m => (m.id === id ? Object.assign({}, m, { picked: l }) : m)) });
    if (this.data.msgs.some(m => m.id === id && m.cands && m.cands.indexOf(l) >= 0)) this.noteFact(l, '客户');   // 问088 L182：点的是客户候选
    this.run({ question: l }, l);
  },
  // 2026-10-18 补充 6（定稿晚于 C06）：点自己的问题＝文字回到底部输入栏，被改的那条气泡加金边；不再原位变编辑框。
  // 人改完点发送：这条和后面的收掉，从这里重新开始，上文照带；再点同一条＝取消
  editMe(e) {
    if (this.data.thinking || this.data.typing || this.data.usedUp) return;
    const m = this.data.msgs.find(x => x.id === e.currentTarget.dataset.id);
    if (!this.mine(m)) return;
    if (this.data.editId === m.id) { this.setData({ editId: '', input: this.data.input === String(m.text || '') ? '' : this.data.input }); return; }
    this.setData({ editId: m.id, input: String(m.text || ''), barMulti: this.barMultiOf(String(m.text || ''), 2) });
  },
  // C05 文稿面板
  openPanel(e) {
    const m = this.data.msgs.find(x => x.id === e.currentTarget.dataset.id);
    if (!m) return;
    this.setData({ panel: { id: m.id, title: m.title || aiText.docTitle(m.text), blocks: aiText.parse(m.text, { links: m.dl }).blocks, grid: m.grid || [], rows: m.rows || [], tbv: (m.tbv && m.tbv.rows && m.tbv.rows.length ? m.tbv : aiText.tblView(m.tbl)) || null, nrow: (m.tbv && m.tbv.rows && m.tbv.rows.length ? m.tbv.rows.length : (aiText.tblView(m.tbl) || { rows: m.rows || [] }).rows.length), full: false, readAt: m.readAt || '', ex: !!(m.tsig && m.tbl) }, exportOpen: false });
    // 2026-10-29 有成文的长回答：面板按 brief 的标题／小节／数格／表排，不再塞模型原文、旧表和数格
    this.setData({ 'panel.br': BR.can(m, getRole()), 'panel.sh': !!m.g2sh });   // 问187：面板导出抽屉里加「正式报告（Word）」
    { const tr = m.brief ? null : aiText.transitView(m.tbl, m.text); if (tr) this.setData({ 'panel.tr': tr, 'panel.title': '在途计划' }); }   // 问385 114/120：在途半屏照 217-3b 定稿
    if (m.brief) this.setData({ 'panel.brief': m.brief, 'panel.blocks': [], 'panel.grid': [], 'panel.rows': [], 'panel.tbv': null, 'panel.nrow': 0, 'panel.readAt': '' });
  },
  closePanel() { this.setData({ panel: null, exportOpen: false }); },
  openExport() { if (this.data.panel && (this.data.panel.ex || this.data.panel.br)) this.setData({ exportOpen: true }); },
  closeExport() { this.setData({ exportOpen: false }); },
  exportPanel(e) { this.exportTbl(e); this.setData({ exportOpen: false, panel: null }); },
  togglePanel() { if (this.data.panel) this.setData({ 'panel.full': !this.data.panel.full }); },
  copyPanel() {
    const m = this.data.panel && this.data.msgs.find(x => x.id === this.data.panel.id);
    if (!m) return;
    try { wx.setClipboardData({ data: aiText.tagCopy(m.brief ? aiText.briefCopy(m.brief) : aiText.copyText(m.text, m.tbl), require('../../utils/curbook.js').get()), success: () => this.markCopied('panel') }); } catch (err) {}
  },
  // 2026-10-17 P84-1 拍单据：点圆钮开类型抽屉；销项发票走拍照识别页，其余直达现有导入页
  snapOpen() { if (this.data.thinking || this.data.typing || !(this.data.snaps || []).length) return; this.setData({ snapSheet: true }); },
  snapClose() { this.setData({ snapSheet: false }); },
  // 2026-10-19 P83-2 上传文件（定稿 问AI-补充二 帧 16a／16b）：＋ 开抽屉（照片／Excel／PDF）；选好的文件传上去读成文字，文件卡进对话，下一问带上它
  // 2026-10-24 问088补 L327：输入栏左边只留「＋」，点开半屏；原来摆在输入条上的拍单据、直查、深度、回答方式、全屏、按住说话都收进来
  plusOpen() { if (this.data.thinking || this.data.typing) return; this.setData({ plusSheet: true, plusRows: X6.plusRows(this.data), plusV: X6.plusView(this.data) }); },   // 问438：plusV 按定稿分区摆，plusRows 照旧是全部入口
  plusClose() { this.setData({ plusSheet: false }); },
  plusPick(e) {
    const k = String(e.currentTarget.dataset.k || '');
    this.setData({ plusSheet: false });
    if (k === 'photo' || k === 'album') { if (!this.data.usedUp && !this.data.down) this.snapOpen(); return; }   // 拍照、相册＝拍单据（识别走现有拍单据流程）
    if (k === 'file') { if (!this.data.usedUp && !this.data.down) this.upOpen(); return; }
    if (k === 'snap') { this.snapOpen(); return; }
    if (k === 'direct') { this.cdToggleDirect(); return; }
    if (k === 'deep') { this.toggleDeep(); return; }
    if (k === 'mode') { this.modeOpen(); return; }
    if (k === 'full') { this.fullOpen(); return; }
    if (k === 'voice') { this.cdVoiceMode(); return; }
    if (k === 'detail') { this.detailOpen(); return; }
    if (k === 'incog') { this.toggleIncog(); return; }
    if (k === 'mem') { this.toggleNoMem(); }
  },
  // 问438：回答方式半屏里的直查、深度查证开关（原＋半屏两行并进来，原函数照接），点完刷新当前值
  xsToggle(e) { const k = String(e.currentTarget.dataset.k || ''); if (k === 'direct') this.cdToggleDirect(); else if (k === 'deep') this.toggleDeep(); },
  upOpen() { if (this.data.thinking || this.data.typing || this.data.usedUp || this.data.down) return; this.setData({ upSheet: true }); },
  upClose() { this.setData({ upSheet: false }); },
  upPick(e) {
    const k = String(e.currentTarget.dataset.k || '');
    this.setData({ upSheet: false });
    if (k === 'photo') { this.snapOpen(); return; }   // 照片＝拍单据（识别走现有拍单据流程）
    if (k !== 'xlsx' && k !== 'pdf' && k !== 'docx') return;
    if (!wx.chooseMessageFile) { wx.showToast({ title: '当前版本不能选文件', icon: 'none' }); return; }
    wx.chooseMessageFile({ count: 1, type: 'file', extension: [k], success: res => { const f = res && res.tempFiles && res.tempFiles[0]; if (f) this.upFile(f); } });
  },
  upFile(f) {
    const name = String(f.name || ''), ext = aiText.fileExt(name);
    const big = aiText.fileTooBig(f.size, ext);
    if (big) { wx.showToast({ title: big, icon: 'none', duration: 3000 }); return; }
    const seq = this._upSeq = (this._upSeq || 0) + 1;
    wx.showLoading({ title: '读取中', mask: true });
    const fail = msg => { if (seq !== this._upSeq) return; try { wx.hideLoading(); } catch (e) {} wx.showToast({ title: msg || '文件没读出来，请重试', icon: 'none', duration: 3000 }); };
    AIU.upPath('aifile/', ext).then(cp => wx.cloud.uploadFile({ cloudPath: cp, filePath: f.path })).then(up => {
      if (seq !== this._upSeq) return null;
      return askFull('readFile', { fileID: up.fileID, name });   // 问1137：Word 与 xlsx／PDF 同走 readFile 读文字；报告核数留作模型可选工具，端上不硬分流
    }).then(r => {
      if (!r || seq !== this._upSeq) return;
      if (!r.ok) { fail(typeof r.msg === 'string' && /[\u4e00-\u9fa5]/.test(r.msg) ? r.msg : ''); return; }
      try { wx.hideLoading(); } catch (e) {}
      const d = r.data || {};
      this._fileRef = { ref: d.ref, name: d.name || name };
      this.push({ who: 'file', fname: d.name || name, fsub: aiText.fileSub(d), ext: d.kind || ext });
    }).catch(() => fail(''));
  },
  snapPick(e) {
    const t = AS.typeOf(String(e.currentTarget.dataset.k || ''));
    if (!t || !(this.data.snaps || []).some(x => x.k === t.k)) return;
    this.setData({ snapSheet: false });
    if (t.photo) go('navigateTo', '/pages/aiask/snap/index?kind=' + t.k, { what: '拍单据', hard: true });
    else go('navigateTo', t.url, { what: t.what, hard: true });
  },
  // ── 问700 首屏：三入口按岗位、试着问问、气泡轮换、发送扩散、等待竖排 ──
  // 发送那一刻：气泡中心扩散环（问706：从点发送开始，不挂输入聚焦）
  w7Burst() { this.setData({ w7x: true }); if (this._w7x) clearTimeout(this._w7x); this._w7x = setTimeout(() => { this._w7x = null; this.setData({ w7x: false }); }, 700); },
  // 等待竖排（问707；问1093-05 改）：步骤由服务端真实工具调用驱动——每秒取一次本人这一问已跑完的工具（aiProg），跑完一个加一行「已查X」；
  //   还没有工具跑完＝「正在查系统数据…」，有了就接「正在整理回答…」。不按问句猜、不定时推进；取不到就停在原样，不编步骤
  w7Wait(q, rid) {
    this.w7WaitStop();
    this._w7rid = rid || ''; this._w7t0 = Date.now(); this._w7n = 0; this._w7busy = false;
    this.setData({ w7steps: [], w7cur: '正在查系统数据…', w7sec: '0.0' });
    this._w7tm = setInterval(() => this.setData({ w7sec: ((Date.now() - this._w7t0) / 1000).toFixed(1) }), 100);
    if (!rid) return;
    this._w7st = setInterval(() => {
      if (this._w7busy) return;
      this._w7busy = true;
      askFull('aiProg', { rid }).then(r => {
        this._w7busy = false;
        if (this._w7rid !== rid || !this._w7st || !r || !r.ok || !r.data || !Array.isArray(r.data.steps)) return;
        const st = r.data.steps.filter(x => x && TOOL_NAME[x.tool]);
        if (st.length === this._w7n) return;
        this._w7n = st.length;
        const seen = [];
        st.forEach(x => { if (seen.indexOf(TOOL_NAME[x.tool]) < 0) seen.push(TOOL_NAME[x.tool]); });
        this.setData({ w7steps: seen.map(x => '已查' + x), w7cur: '正在整理回答…' });
      }).catch(() => { this._w7busy = false; });
    }, 1000);
  },
  w7WaitStop() { if (this._w7tm) { clearInterval(this._w7tm); this._w7tm = null; } if (this._w7st) { clearInterval(this._w7st); this._w7st = null; } },
  tapQuick(e) {
    if (this.data.thinking || this.data.typing) return;
    const k = e.currentTarget.dataset.k, label = e.currentTarget.dataset.l;
    // 带 ask 的是「动笔」类建议（写材料、问行情），不走程序直出，直接当普通提问发（2026-09-18）
    const ask = e.currentTarget.dataset.ask;
    const skill = e.currentTarget.dataset.skill;   // 2026-10-16 J08：建议条带技能名就一并发（服务端按岗位再闸）
    const by = e.currentTarget.dataset.byButton === true || e.currentTarget.dataset.byButton === '1';   // 2026-10-16 J08b
    if (ask) { const rq0 = skill ? { question: ask, skill } : { question: ask }; if (skill && by) rq0.byButton = true; const oid = e.currentTarget.dataset.oid; if (oid && this._sgPid && Date.now() - (this._sgAt || 0) < 20 * 60 * 1000) rq0.pick = { pid: this._sgPid, oid: oid };   // 问942：点一下＝用户自己发了这句，带上签名的固定流程，直接取数回答；签名快到期就当普通提问发
      this.run(rq0, ask); return; }
    this.run({ quick: k }, label);
  },
  retry(e) {
    const id = e.currentTarget.dataset.id;
    const m = this.data.msgs.find(x => x.id === id);
    if (!this.mine(m) || this.data.thinking || this.data.typing) return;
    // 走查 J40：点了重试就把这条失败气泡的「重试」收起——不然重试出结果后，
    // 上面那条旧失败还挂着一个能点的「重试」，再点一次又发一遍。
    const msgs = this.data.msgs.map(x => x.id === id ? Object.assign({}, x, { canRetry: false }) : x);
    this.setData({ msgs: msgs });
    if (m.kind === 'answer') this._verNext = m.vg || m.id;   // 问072：答出来的再答一版，并进同一组
    this.run(m.req, null);
  },
  // 多轮：带最近 6 条纯文字给服务端（服务端还会再截断、只收 user/assistant）
  history() {
    // 2026-09-27 U3：只带当前身份下的消息；助手句带服务端签名（服务端只认本身份、30 分钟内签过的）
    return this.data.msgs.filter(m => m.vis !== false && m.idk === this._idk && m.text && (m.who === 'me' || m.kind === 'answer' || m.kind === 'draft'))
      // 服务端 2026-09-18 已放到 10 轮 × 800 字，这里还卡着 6 × 300，实际生效的是小的那个——
      // 聊到第七句它就忘了前面说的。两边对齐（《AI 现存闸清单》第 9 条）。
      .slice(-10).map(m => m.who === 'me' ? { role: 'user', content: String(m.text).trim().slice(0, 800), sig: String(m.qsig || '') } : { role: 'assistant', content: String(m.text).slice(0, 800), sig: String(m.hsig || '') });
  },

  // ── 思考胶囊的文字轮播 ──
  startThink() {
    this.thinkStep = 0;
    this.setData({ thinkText: THINKS[0], thinkOk: false, thinkFlip: false, slow: false });
    this.thinkT = setTimeout(() => this.nextThink(), STEP_MS);
    this.slowT = setTimeout(() => {
      if (this.thinkT) clearTimeout(this.thinkT);
      if (this.tickT) clearTimeout(this.tickT);
      this.thinkT = this.tickT = null;
      this.setData({ slow: true, thinkOk: false, thinkText: '通常需要几秒，请稍候', thinkFlip: !this.data.thinkFlip });
    }, 5000);
  },
  nextThink() {
    this.thinkT = null;
    if (this.thinkStep >= THINKS.length - 1) return;   // 最后一条常驻
    this.setData({ thinkOk: true });                   // ✦ 先变绿 ✓
    this.tickT = setTimeout(() => {
      this.tickT = null;
      this.thinkStep++;
      this.setData({ thinkOk: false, thinkText: THINKS[this.thinkStep], thinkFlip: !this.data.thinkFlip });
      this.thinkT = setTimeout(() => this.nextThink(), STEP_MS);
    }, TICK_MS);
  },
  stopThink() {
    this.deepWaitStop();   // 问088 L380：多想档的已等待计时
    this.w7WaitStop();
    if (this.data && this.data.jobRun) this.setData({ jobRun: false, job: null });   // J09：这一问走完（成功、失败、停止）步骤卡收起
    if (this.thinkT) clearTimeout(this.thinkT);
    if (this.tickT) clearTimeout(this.tickT);
    if (this.slowT) clearTimeout(this.slowT);
    this.thinkT = this.tickT = this.slowT = null;
    if (this._w20) { clearTimeout(this._w20); this._w20 = null; }   // 问088补 L337：二十秒计时跟着收
    if (this.data && this.data.waitSlow) this.setData({ waitSlow: false });
  },
  // 问088补 L337：等了 20 秒仍无数据＝「仍在等待回复」＋停止＋重试；点重试回到普通等待、计时重来；40 秒不再换文案
  waitRetry() {
    if (!this.data.thinking || !this._cur) return;
    const req = this._cur;
    this._retryOf = req.eid || '';   // 10-25 本机审查第 4 条：带上旧请求的编号，服务端认「同一问」不重复扣次数
    this._rq = (this._rq || 0) + 1;
    this.retryStop();
    this.stopThink();
    this.setData({ thinking: false, waitSlow: false });
    this.run(req, null);
  },
  // 问088补 L94：出处版本半屏、按最新版重答
  // 问799：点出处直达那一笔单据详情（权限由详情页和服务端闸把关）。根因：旧半屏只摆「引用版本／最新版本」，按钮 verSeeOld 只关半屏不跳转
  verOpen(e) {
    const m = this.data.msgs.find(x => x.id === e.currentTarget.dataset.id), it = m && m.vw && m.vw.items[Number(e.currentTarget.dataset.i) || 0];
    if (!it || !it.code) return;
    require('../../utils/route.js').open({ bizType: it.kind === 'plan' ? 'plan' : 'order', bizId: it.code, from: 'aiask', what: '这一单' });
  },
  verRedo(e) {
    if (this.data.thinking || this.data.typing || this.data.usedUp) return;
    const m = this.data.msgs.find(x => x.id === e.currentTarget.dataset.id); if (!m || !m.vw || !m.vw.stale) return;
    const rq = XVR.reReq(m.vq, m.vw.stale); if (!rq) return;
    this._verNext = m.vg || m.id;
    this.run(rq, '按最新重答');
  },
  // 问088补 L279：撤销静默记录的提醒，走原来的取消提醒
  qrecUndo(e) { this.rmCancel(e); this.setData({ msgs: this.data.msgs.map(x => (x.id === e.currentTarget.dataset.id ? Object.assign({}, x, { qrec: null }) : x)) }); },
  // 问088补 L316：「我的反馈」块补充
  fbOpen(e) { this.setData({ msgs: this.data.msgs.map(x => (x.id === e.currentTarget.dataset.id && x.fb ? Object.assign({}, x, { fb: Object.assign({}, x.fb, { open: true }) }) : x)) }); },
  fbIn(e) { const v = String((e.detail && e.detail.value) || ''); this.setData({ msgs: this.data.msgs.map(x => (x.id === e.currentTarget.dataset.id && x.fb ? Object.assign({}, x, { fb: Object.assign({}, x.fb, { draft: v }) }) : x)) }); },
  fbAdd(e) {
    const id = e.currentTarget.dataset.id, m = this.data.msgs.find(x => x.id === id); if (!m || !m.fb) return;
    const nf = XFB.add(m.fb, m.fb.draft, Date.now()); if (nf === m.fb) return;
    this.setData({ msgs: this.data.msgs.map(x => (x.id === id ? Object.assign({}, x, { fb: nf }) : x)) });
    if (m.logId && !this.data.incog) { try { askFull('markBad', { logId: m.logId, add: nf.rows[nf.rows.length - 1].v })   // 10-25 本机审查第 1 条：补充只带 logId 和 add，不再带 why（服务端不让补充覆盖原来的点踩）
      .catch(() => {}); } catch (err) {} }
  },
  // 问088补 L317：点错误编号复制
  g2Pt(e) { const id = e.currentTarget.dataset.id; this.setData({ g2pt: this.data.g2pt === id ? '' : id }); },
  eidCopy(e) {
    const t = XW.normEid(e.currentTarget.dataset.eid); if (!t) return;
    try { wx.setClipboardData({ data: t, success: () => wx.showToast({ title: '已复制编号', icon: 'none' }) }); } catch (err) {}
  },

  // ── 打字机 ──
  // 只有「刚到的答案 / 草稿」才打字：失败、拒答、次数用完不打；历史消息重新渲染也不打。
  startType(id, text) {
    const full = String(text || '');
    if (this.reduce || !full) { this.settle(id); return; }   // 减弱动态效果：直接整段落定
    if (this.typeT) { clearInterval(this.typeT); this.typeT = null; }   // 问882：上一段没打完又来一段，旧计时器不清会一直跑、把新的一段掐断后 typing 卡在 true，输入框一直 disabled 点不出键盘
    this.typeFull = full; this.typeN = 0; this.typeCur = id;
    this.setData({ typing: true, typeText: '', typeBlocks: [], typeZ: zOf([]), typeId: id });
    this.typeT = setInterval(() => {
      this.typeN++;
      if (this.typeN >= this.typeFull.length) { this.finishType(); return; }
      const part = this.typeFull.slice(0, this.typeN);
      { const tb = aiText.parse(part, { links: this._lks }).blocks; this.setData({ typeText: part, typeBlocks: tb, typeZ: zOf(tb) }); }   // 2026-10-15 C03：逐字流出，按段落摆
      if (this.typeN % SCROLL_EVERY === 0) this.toBottom();
    }, TYPE_MS);
  },
  // quiet=true：离开页面时补全，不点头、不淡入操作行
  finishType(quiet) {
    if (this.typeT) { clearInterval(this.typeT); this.typeT = null; }
    const id = this.typeCur;
    this.typeCur = null; this.typeFull = ''; this.typeN = 0;
    if (!id) { if (this.data.typing) this.setData({ typing: false, typeText: '', typeBlocks: [], typeId: '' }); return; }   // 问882：没有在打的段也要把 typing 复位
    this.setData({ typing: false, typeText: '', typeBlocks: [], typeId: '' });
    this.settle(id, quiet);
    if (!quiet) this.qSoon();   // 问088 L377：这条答完，排队的按序发下一条
  },
  // 文字落定：结构化内容整块淡入 → 点一次头 → 1 秒后淡入「查了：…」和操作行
  settle(id, quiet) {
    this.setData({ msgs: this.data.msgs.map(m => (m.id === id ? Object.assign({}, m, { done: true }) : m)) });
    this.toBottom();
    if (quiet) { this.showActs(id); return; }
    this.setData({ nodN: this.data.nodN + 1 });
    if (this.nodT) clearTimeout(this.nodT);
    this.nodT = setTimeout(() => { this.nodT = null; this.showActs(id); }, this.reduce ? 0 : NOD_MS);
  },
  showActs(id) {
    this.setData({ msgs: this.data.msgs.map(m => (m.id === id ? Object.assign({}, m, { foot: true }) : m)), actsId: id });
  },
  // 点屏幕任意处：正在打字就立刻出全文
  skipType() { if (this.data.typing) this.finishType(); },
  // 问833：输入框聚焦标记。问787 只在键盘高度回报之后（kbH>0）才拦程序化滚动，点输入框到键盘高度回报之间、以及答完一轮的收尾滚动（push／toBottom／settle）正好落在这个空档里，滚动一动 iOS 就把焦点收掉，键盘弹出约半秒又收回。
  inpFocus() { this._inpF = Date.now(); },
  inpBlur() { this._inpF = 0; },
  inpBusy() { return (this.data.kbH || 0) > 0 || (!!this._inpF && Date.now() - this._inpF < 600000); },
  toBottom() {
    if (this.inpBusy()) return;   // 问787／问833：键盘开着或输入框聚焦中（含键盘还没报高度的头 1 秒）不程序化滚页面——滚动会让 iOS 把输入框的焦点收掉
    if (this.follow === false) return;   // 问066：上滑后不再跟随
    try { if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 999999, duration: 0 }); } catch (e) {}
  },

  // 2026-10-18 问066：页面滚动——往上滑且离底超过 200rpx 就停止自动跟随、亮「↓」；回到底部附近（或点「↓」）恢复跟随
  onPageScroll(e) {
    const top = Number(e && e.scrollTop) || 0, last = this._st || 0;
    this._st = top;
    const sc = top > 2;   // 问855：页面在顶时顶栏底垫透明（无边），内容滚进顶栏下才显出
    if (sc !== !!this.data.navSc) this.setData({ navSc: sc });
    if (top < last - 2) this._up = true;
    if (this.scrollQ) return;
    this.scrollQ = setTimeout(() => {
      this.scrollQ = null;
      try {
        wx.createSelectorQuery().selectViewport().scrollOffset(r => {
          if (!r) return;
          const dist = (r.scrollHeight || 0) - (this._wh || 800) - (r.scrollTop || 0);
          if (dist <= (this._thr || 100)) { this.follow = true; this._up = false; }
          else if (this._up) this.follow = false;
          const show = this.follow === false;
          if (show !== this.data.toEnd) this.setData({ toEnd: show });
        }).exec();
      } catch (err) {}
    }, 80);
  },
  goEnd() {
    this.follow = true; this._up = false;
    this.setData({ toEnd: false });
    try { if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 999999, duration: 200 }); } catch (e) {}
  },
  // 2026-10-18 问064：复制成功＝图标原地变对勾 1.5 秒后还原，不弹提示条；连点重新计时
  markCopied(key) {
    if (this.copiedT) clearTimeout(this.copiedT);
    this.setData({ copied: key });
    this.copiedT = setTimeout(() => { this.copiedT = null; this.setData({ copied: '' }); }, 1500);
  },
  // 2026-10-18 问072：重答后保留多版。同一问的几版同属一组（vg），任一时刻只显示一版（vis），操作行里「‹ 1/2 ›」切换
  joinVer(id, g) {
    const ids = this.data.msgs.filter(x => x.who === 'ai' && (x.id === g || x.vg === g || x.id === id)).map(x => x.id);
    if (ids.length < 2) return;
    this.setData({ msgs: this.data.msgs.map(x => { const k = ids.indexOf(x.id); return k < 0 ? x : Object.assign({}, x, { vg: g, vi: k + 1, vc: ids.length, vis: x.id === id }); }) });
  },
  switchVer(e) {
    if (this.data.thinking || this.data.typing) return;
    const d = e.currentTarget.dataset, m = this.data.msgs.find(x => x.id === d.id);
    if (!m || !m.vg) return;
    const ids = this.data.msgs.filter(x => x.vg === m.vg).map(x => x.id);
    const to = ids.indexOf(m.id) + Number(d.d);
    if (to < 0 || to >= ids.length) return;
    this.setData({ msgs: this.data.msgs.map(x => (x.vg === m.vg ? Object.assign({}, x, { vis: x.id === ids[to] }) : x)), actsId: ids[to] });
  },

  // ── 操作行 ──
  // 2026-10-15 G03：出处展开／收起（只翻这条消息）
  // ── 2026-10-16 E01/E05 对话里导出：文件卡 / 勾选再导 / 到货表确认 / 表格卡一键导出 ──
  // 谁能导什么全由 export 云函数按本人身份判，这里只发请求、原样显示它的话
  msgIdx(e) { return this.data.msgs.findIndex(x => x.id === e.currentTarget.dataset.id); },
  exFail(msg) { try { wx.showToast({ title: String(msg || '没导出').slice(0, 20), icon: 'none' }); } catch (err) {} },
  // 2026-10-31 问205-19～26（问187）：只出正式报告（Word）——问179 文稿、周报研判；逻辑在 brief187.js
  exportBrief(e) {
    const i = this.msgIdx(e), m = this.data.msgs[i];
    if (!m || m.brBusy || !BR.can(m, getRole())) return;
    this.setData({ ['msgs[' + i + '].brBusy']: true });
    BR.request(askFull, m).then(r => {
      const f = BR.fileOf(r);
      if (!f) { this.setData({ ['msgs[' + i + '].brBusy']: false }); this.exFail(r && r.msg); return; }
      this.setData({ ['msgs[' + i + '].brBusy']: false, ['msgs[' + i + '].brDone']: true, ['msgs[' + i + '].files']: BR.addTo(m.files, f) });
    }).catch(() => { this.setData({ ['msgs[' + i + '].brBusy']: false }); this.exFail('没能连上，再点一次'); });
  },
  exportBriefPanel(e) { this.exportBrief(e); this.setData({ exportOpen: false, panel: null }); },
  exportTbl(e) {
    const i = this.msgIdx(e), m = this.data.msgs[i];
    if (!m || m.exBusy || m.exDone || !m.tsig) return;
    this.setData({ ['msgs[' + i + '].exBusy']: true });
    // 2026-10-29 问169：经营回答带取数签名，导出走 exportBiz（六个 sheet 的明细簿），其余表照旧 exportTable
    (m.bsig && m.bx ? askFull('exportBiz', { bx: m.bx, bsig: m.bsig }) : askFull('exportTable', { table: m.tbl, cols: Object.keys((m.tbl || [])[0] || {}), tsig: m.tsig, title: m.ttl || '', fmt: PREFL.prefGet('exp') })).then(r => {
      const f = r && r.ok && r.data && r.data.file, rp = r && r.ok && r.data && r.data.report;
      if (!f && !rp) { this.setData({ ['msgs[' + i + '].exBusy']: false }); this.exFail(r && r.msg); return; }
      // 2026-10-29 问187：先放正式报告（docx），再放明细簿／表格 xlsx
      const fs = (rp ? [Object.assign({ same: true, dx: true }, rp)] : []).concat(f ? [Object.assign({ same: true }, f)] : []);
      this.setData({ ['msgs[' + i + '].exBusy']: false, ['msgs[' + i + '].exDone']: true, ['msgs[' + i + '].files']: (m.files || []).concat(fs) });
    }).catch(() => { this.setData({ ['msgs[' + i + '].exBusy']: false }); this.exFail('没能连上，再点一次'); });
  },
  pickTap(e) {
    const i = this.msgIdx(e), m = this.data.msgs[i], k = Number(e.currentTarget.dataset.k);
    if (!m || !m.pick || m.pick.busy || m.pick.state) return;
    const its = m.pick.items.map((x, j) => (j === k ? Object.assign({}, x, { on: !x.on }) : x));
    this.setData({ ['msgs[' + i + '].pick.items']: its, ['msgs[' + i + '].pick.n']: its.filter(x => x.on).length });
  },
  pickAll(e) {
    const i = this.msgIdx(e), m = this.data.msgs[i];
    if (!m || !m.pick || m.pick.busy || m.pick.state) return;
    const on = !m.pick.items.every(x => x.on);
    this.setData({ ['msgs[' + i + '].pick.items']: m.pick.items.map(x => Object.assign({}, x, { on })), ['msgs[' + i + '].pick.n']: on ? m.pick.items.length : 0 });
  },
  pickGo(e) {
    const i = this.msgIdx(e), m = this.data.msgs[i];
    if (!m || !m.pick || m.pick.busy || m.pick.state) return;
    const ids = m.pick.items.filter(x => x.on).map(x => x.id);
    if (!ids.length) return;
    this.setData({ ['msgs[' + i + '].pick.busy']: true });
    askFull('exportDo', { kind: m.pick.kind, orderIds: ids }).then(r => {
      const d = (r && r.ok && r.data) || null;
      if (!d) { this.setData({ ['msgs[' + i + '].pick.busy']: false }); this.exFail(r && r.msg); return; }
      this.setData({ ['msgs[' + i + '].pick.busy']: false, ['msgs[' + i + '].pick.state']: d.files.length ? 'done' : '', ['msgs[' + i + '].files']: (m.files || []).concat(d.files) });
      if (d.fails && d.fails.length) this.exFail(d.fails[0].msg);
    }).catch(() => { this.setData({ ['msgs[' + i + '].pick.busy']: false }); this.exFail('没能连上，再点一次'); });
  },
  // 2026-10-19 问088 L333／L368：选确认方式（灰锁档、固定类选不动）
  tierPick(e) {
    const d = e.currentTarget.dataset, i = this.msgIdx(e), m = this.data.msgs[i];
    if (!m || !m.cfm || !m.cfm.tv || m.cfm.busy) return;
    const cls = m.cfm.tv.cls;
    if (m.cfm.tv.two) { this.setData({ ['msgs[' + i + '].cfm.tv']: X088T.view(tierStore(), tierId(), cls, d.k) }); return; }   // 二选一：点「允许」才存
    if (!X088T.pick(tierStore(), tierId(), cls, d.k)) return;
    this.setData({ ['msgs[' + i + '].cfm.tv']: X088T.view(tierStore(), tierId(), cls) });
  },
  cfmCancel(e) { const i = this.msgIdx(e); if (i >= 0) this.setData({ ['msgs[' + i + '].cfm.state']: 'cancel' }); },
  cfmGo(e) {
    const i = this.msgIdx(e), m = this.data.msgs[i];
    if (!m || !m.cfm || m.cfm.busy || m.cfm.state) return;
    if (m.cfm.tv && m.cfm.tv.two) X088T.pick(tierStore(), tierId(), m.cfm.tv.cls, X088T.chosen(m.cfm.tv));   // 提货计划：点「允许」时才记下「此后同类都允许」
    this.setData({ ['msgs[' + i + '].cfm.busy']: true });
    const p = m.cfm.params || {};
    askFull('exportDo', { kind: m.cfm.kind, confirmed: true, start: p.start, end: p.end, noticeNo: p.noticeNo }).then(r => {
      const d = (r && r.ok && r.data) || null;
      if (!d) { this.setData({ ['msgs[' + i + '].cfm.busy']: false }); this.exFail(r && r.msg); return; }
      this.setData({ ['msgs[' + i + '].cfm.busy']: false, ['msgs[' + i + '].cfm.state']: d.files.length ? 'done' : '', ['msgs[' + i + '].files']: (m.files || []).concat(d.files) });
      if (d.fails && d.fails.length) this.exFail(d.fails[0].msg);
    }).catch(() => { this.setData({ ['msgs[' + i + '].cfm.busy']: false }); this.exFail('没能连上，再点一次'); });
  },
  // 打开 / 下载：同 utils/xls.js 的做法（下载后复制成规范文件名，右上角菜单可转发、保存）
  // 「打开」＝下载后用 openDocument 在线预览（不带菜单）；「下载」＝存到本机：wx.saveFileToDisk 可用就用它，手机端没有它就走 openDocument 带菜单让用户另存 / 转发
  // 2026-10-19 问088 L164：导出先出半屏确认（服务端给了 fm.cfm 才拦；确认后放行同一次点击）
  xgNo() { this.setData({ xgShow: false }); },
  xgOk() {
    const q = this._xgPend;
    this._xgPend = null;
    this.setData({ xgShow: false, xg: null });
    if (q) { this._xgOkId = q.id; this.fileTap({ currentTarget: { dataset: q.ds } }); this._xgOkId = ''; }
  },
  fileTap(e) {
    const i = this.msgIdx(e), m = this.data.msgs[i], f = m && (m.files || [])[Number(e.currentTarget.dataset.fi)];
    if (!f || !f.fileID) return;
    if (m.fm && m.fm.cfm && this._xgOkId !== m.id) { this._xgPend = { id: m.id, ds: Object.assign({}, e.currentTarget.dataset) }; this.setData({ xgShow: true, xg: m.fm.cfm }); return; }
    const save = e.currentTarget.dataset.mode === 'save';
    const ext = (String(f.fileName || '').split('.').pop() || 'xlsx').toLowerCase();
    const canDoc = ['xlsx', 'xls', 'docx', 'doc', 'pdf', 'pptx', 'ppt'].indexOf(ext) >= 0;
    if (!save && !canDoc) { this.exFail('这种文件请点「下载」保存'); return; }
    if (this._fileBusy) return;   // 问870：下载中再点不重复起；遮罩不再锁整页（mask:false），超时即撤
    this._fileBusy = true;
    wx.showLoading({ title: save ? '保存中' : '打开中', mask: false });
    DL.fetch(f.fileID).then(tmp => {
      let p = tmp;
      try { const dst = wx.env.USER_DATA_PATH + '/' + String(f.fileName || '').replace(/[\\/:*?"<>|]/g, '-'); wx.getFileSystemManager().copyFileSync(tmp, dst); p = dst; } catch (err) {}
      this._fileBusy = false;
      wx.hideLoading();
      if (!save) { wx.openDocument({ filePath: p, fileType: ext, showMenu: BR.menuOf(f), fail: () => this.exFail('打不开，稍后再试') }); return; }
      if (typeof wx.saveFileToDisk === 'function') {
        wx.saveFileToDisk({ filePath: p, success: () => { try { wx.showToast({ title: '已保存', icon: 'none' }); } catch (err) {} }, fail: () => this.exFail('没存上，稍后再试') });
      } else if (canDoc) {
        wx.openDocument({ filePath: p, fileType: ext, showMenu: true, fail: () => this.exFail('没存上，稍后再试') });
      } else if (typeof wx.shareFileMessage === 'function') {
        wx.shareFileMessage({ filePath: p, fileName: f.fileName, fail: () => this.exFail('没存上，稍后再试') });
      } else this.exFail('这台手机存不了，请在电脑上下载');
    }).catch(err => { this._fileBusy = false; wx.hideLoading(); this.exFail(err && err.timeout ? '网络慢，稍后再试' : '下载失败，稍后再试'); });
  },
  // 2026-10-16 G11：提醒条上的按钮（去原单）→ 计划详情
  // 问1097：首屏渲染完才取提醒条（_remCur 由 boot 在快捷问题读完后放好，先到先走、只走一次）
  onReady() { this._remGo = () => this.remindKick(); this._remGo(); },
  remindKick() { const c = this._remCur; if (!c) return; this._remCur = null; this.remindLoad(c); },
  // 2026-10-16 G10～G14 主动提醒：只有公司领导／运维读得到（服务端判角色、每天 3 条、22～7 点不出）；读不到就不出这一块
  remindLoad(current) {
    const r0 = getRole(); if (r0 !== 'boss' && r0 !== 'admin') { this._src.rm = null; this.deckSync(); return; }
    call('qRemind', {}).then(d => { if (!current()) return; const x = d && d.data ? d.data : d; this._src.rm = x && Array.isArray(x.items) ? x : null; this.deckSync(); }, () => { if (current()) { this._src.rm = null; this.deckSync(); } });
  },
  rmReport() { go('navigateTo', '/pages/report/index', { what: '经营报告', hard: true }); },   // 「另 N 条在周报 ›」
  onRmAct(e) {
    const it = e && e.detail && e.detail.item; if (!it) return;
    if (it.id === 'g12') go('navigateTo', '/pages/report/index', { what: '经营报告', hard: true });
    else if (it.planId) go('navigateTo', '/pages/detail/index?plan=' + it.planId + '&from=approve', { what: '单据详情', hard: true });
  },
  // A08（G03 预览）：回答卡动作行「去提计划」走项目里已有的提计划入口（同 remGo 的 reprice）
  goSellPlan() { go('navigateTo', '/pages/plan/index?from=aiask', { what: '提计划', hard: true }); },
  onPcAct(e) {
    const it = this.data.msgs.find(m => m.id === e.currentTarget.dataset.id);
    if (it && it.pc && it.pc.planId) go('navigateTo', '/pages/detail/index?plan=' + it.pc.planId + '&from=approve', { what: '单据详情', hard: true });
  },
  toggleUsed(e) {   // N14 总答卡「出处 ▾」就地展开，不弹层
    const i = this.data.msgs.findIndex(x => x.id === e.currentTarget.dataset.id);
    if (i < 0) return;
    this.setData({ ['msgs[' + i + '].usedOpen']: !this.data.msgs[i].usedOpen });
  },
  // 2026-10-19 问088 L369：现价步进，三格联动重算（服务端程序算，前端只排版）
  sellStep(e) {
    const d = e.currentTarget.dataset, i = this.data.msgs.findIndex(x => x.id === d.id);
    if (i < 0 || !X088S.canStep(getRole()) || this._sellBusy) return;
    const sh = this.data.msgs[i].sh;
    if (!sh || !sh.ok || !sh.sp) return;
    const cur = sh.qv || sh.q0, nq = X088S.nextQuote(cur, Number(d.dir));
    if (!nq) return;
    this._sellBusy = true;
    askFull('sellRecalc', { spec: sh.sp, tons: sh.tn, quote: sh.q0, quoteNew: nq }).then(r => {
      const o = X088S.overlay(sh, r, shapeSell);
      if (o) this.setData({ ['msgs[' + i + '].sh']: Object.assign({}, sh, o) });
    }).catch(() => {}).then(() => { this._sellBusy = false; });
  },
  planCardOpen(id, form, cars) {
    const role = getRole(), idk = aiKey();
    const show = credit => { if (aiKey() !== idk) return; this.setData({ planCard: Object.assign({ id: id }, X088P.build(form, cars, role, credit)) }); };
    if (!X088P.canSeeCredit(role)) { show(null); return; }
    askFull('planCredit', {}).then(r => show(r && r.ok ? r : null)).catch(() => show(null));
  },
  // 问088 L425 客户档案抽屉：点「已带上」胶囊打开；读写都走 api custProfile（只本人的）
  cpOpen(e) {
    const name = String((e.currentTarget.dataset || {}).n || ''); if (!name) return;
    this.setData({ cpShow: true, cpEdit: false, cpDirty: false, cpErr: '', cp: { name: name, specs: [], cells: [], pay: '', form: {} } });
    call('custProfile', { op: 'get', name: name }).then(d => {
      if (!this.data.cpShow) return;
      const v = X088C.view(d && d.profile);
      this.setData(v ? { cp: v } : { cpShow: false, cpErr: '' });
    }).catch(() => this.setData({ cpShow: false }));
  },
  cpClose() { this.setData({ cpShow: false, cpEdit: false, cpDirty: false }); },
  cpEditOn() { this.setData({ cpEdit: true, cpDirty: false, cpErr: '' }); },
  cpEditOff() { this.setData({ cpEdit: false, cpDirty: false, cpErr: '' }); },
  cpIn(e) { const k = e.currentTarget.dataset.k; if (k) this.setData({ ['cp.form.' + k]: e.detail.value, cpDirty: true }); },
  cpSave() {
    const c = this.data.cp; if (!c || this._cpBusy) return;
    this._cpBusy = true;
    call('custProfile', { op: 'save', profile: X088C.parse(c.name, c.form) }).then(d => {
      this._cpBusy = false;
      const v = X088C.view(d && d.profile); if (v) this.setData({ cp: v, cpEdit: false, cpDirty: false, cpErr: '' });
    }).catch(err => { this._cpBusy = false; this.setData({ cpErr: String((err && err.message) || '没存上，稍后再试') }); });
  },
  cpClear() {
    const c = this.data.cp; if (!c || this._cpBusy) return;
    modal({ title: '清除档案', content: '清除后这份档案就没有了，问 AI 时也不会再带上。', confirmText: '清除', danger: true }).then(r => {
      if (!(r && (r.confirm === true || r === true))) return;
      this._cpBusy = true;
      call('custProfile', { op: 'clear', name: c.name }).then(() => {
        this._cpBusy = false;
        this.setData({ cpShow: false, cpEdit: false, msgs: this.data.msgs.map(x => (x && x.cp && x.cp.length ? Object.assign({}, x, { cp: x.cp.filter(n => n !== c.name) }) : x)) });
      }).catch(err => { this._cpBusy = false; this.setData({ cpErr: String((err && err.message) || '没清掉，稍后再试') }); });
    });
  },
  planCardBack() { this.setData({ planCard: null }); },
  planCardGo() {
    const c = this.data.planCard; if (!c) return;
    if (c.wait) return;   // 问088补 L413：待款到不放行
    this.setData({ planCard: null });
    this._pcPass = c.id;
    this.onDraftSubmit({ currentTarget: { dataset: { id: c.id } } });
  },
  toggleSrc(e) {
    const i = this.data.msgs.findIndex(x => x.id === e.currentTarget.dataset.id);
    if (i < 0) return;
    this.setData({ ['msgs[' + i + '].srcOpen']: !this.data.msgs[i].srcOpen });
  },
  // 「再问」＝把上一句原话当普通一次提问再发，不新增接口
  reask(e) {
    if (this.data.thinking || this.data.typing) return;
    const i = this.data.msgs.findIndex(x => x.id === e.currentTarget.dataset.id);
    let q = '';
    for (let k = i - 1; k >= 0; k--) if (this.data.msgs[k].who === 'me') { q = String(this.data.msgs[k].text || ''); break; }
    if (q) this.run({ question: q }, q);
  },
  // 问168 选项行：点选项＝带 pid／oid 回服务端（验签后按选项里的 send 当本轮问句）；本地备用选项没有 pid，就是一次普通提问
  //   send／confirm＝发问；go＝去白名单页；fill＝把 send 放回输入栏；cancel＝收成「已取消」，不发请求；点过的一组收成一行，不再可点
  tapPick(e) {
    if (this.data.thinking || this.data.typing) return;
    const id = e.currentTarget.dataset.id, det = e.detail || {}, oid = det.oid;
    const m = this.data.msgs.find(x => x.id === id);
    if (!m || !m.pk || m.pkSel) return;
    if (det.skip || typeof det.other === 'string' || typeof det.multi === 'string') { this.tapPickCard(id, m, det); return; }   // 问1191 提问卡：跳过／自己填／多题答完，另走一处
    const o = (m.pk.opts || []).find(x => x.oid === oid);
    if (!o) return;
    const mark = () => this.setData({ msgs: this.data.msgs.map(x => (x.id === id ? Object.assign({}, x, { pkSel: oid, pkSelT: '' }) : x)) });
    if (o.act === 'cancel') { mark(); return; }
    if (m.pk.kind === 'next' && (o.act === 'go' || o.act === 'send')) askFull('chipTick', { t: o.t, go: o.act === 'go' }).catch(() => {});   // 问629⑤ 追问胶囊留痕：只记次数，服务端判种类，用户无感
    if (o.act === 'go') { if (PK.GO_OK.indexOf(o.go) >= 0) require('../../utils/go.js').go('navigateTo', o.go === '/pages/list/index' ? '/pages/list-tool/index' : o.go, { what: '页面', hard: true }); return; }   // 问837：流水走二级页（页签不能 navigateTo）
    if (o.act === 'fill') { mark(); this.setData({ input: o.send, barMulti: this.barMultiOf(o.send, 2) }); return; }
    if (this.data.usedUp) return;
    if (o.act === 'mode') {
      if (!this.mine(m) || !m.req || MODE3.indexOf(o.mode) < 0) return;
      mark(); this._verNext = m.vg || m.id;
      this.run(Object.assign({}, m.req, { asMode: o.mode }), null);
      return;
    }
    if (o.act === 'quick') { mark(); this.run({ quick: o.send }, o.t); return; }
    const q = String(o.send || '').trim();
    if (!q) return;
    mark();
    // 问798③：澄清（kind=ask）选完只带所选项续答，沿用已发的问句，不再追加一条整句的用户气泡
    this.run(m.pk.pid ? { question: q, pick: { pid: m.pk.pid, oid } } : { question: q }, m.pk.pid && m.pk.kind === 'ask' ? null : q);
  },
  // 问1191 提问卡：其他（自己填）、跳过、多题答完——卡内选完才发事件；选中的收成一行「已选：xx」
  tapPickCard(id, m, det) {
    const markT = (sel, t) => this.setData({ msgs: this.data.msgs.map(x => (x.id === id ? Object.assign({}, x, { pkSel: sel, pkSelT: t }) : x)) });
    if (det.skip) {
      const so = det.oid ? (m.pk.opts || []).find(x => x.oid === det.oid && x.act === 'send') : null;
      if (!so) {
        // 没有默认项：不替他选，按「未指定」继续发请求（沿用原问句＋「（未指定）」，走正常权限与额度，不借 pid）；接着问（next）没有待指定的内容，只收起
        if (m.pk.kind !== 'ask') { markT('__s', '已跳过'); return; }
        if (this.data.usedUp) return;
        const i = this.data.msgs.findIndex(x => x.id === id); let q0 = '';
        for (let k = i - 1; k >= 0; k--) if (this.data.msgs[k].who === 'me') { q0 = String(this.data.msgs[k].text || ''); break; }
        markT('__s', '已跳过，按未指定');
        if (q0) this.run({ question: (q0.slice(0, 190) + '（未指定）') }, null);
        return;
      }
      if (this.data.usedUp) return;
      this.tapPick({ currentTarget: { dataset: { id } }, detail: { oid: so.oid } });   // 带默认项继续：和点这一项同一条路（签名、额度闸都不绕）
      markT(so.oid, '已跳过，按「' + so.t + '」');
      return;
    }
    if (this.data.usedUp) return;
    const free = String(typeof det.other === 'string' ? det.other : det.multi).trim().slice(0, 200); if (!free) return;
    markT('__o', '已选：' + free); this.run({ question: free }, free);   // 自己填的／多题拼的是一句普通问话：走正常权限与额度，不借 pid
  },
  copyMsg(e) {
    const m = this.data.msgs.find(x => x.id === e.currentTarget.dataset.id);
    if (!m) return;
    try { wx.setClipboardData({ data: aiText.tagCopy(aiText.copyText(m.text, m.tbl), require('../../utils/curbook.js').get()), success: () => this.markCopied(e.currentTarget.dataset.src === 'cap' ? m.id + '#cap' : m.id) }); } catch (err) {}
  },
  // 2026-10-17 P85-4 改了再问：把这条回答对应的原问题放回输入栏，人改完自己发；不自动发
  editAgain(e) {
    if (this.data.thinking || this.data.typing) return;
    const i = this.data.msgs.findIndex(x => x.id === e.currentTarget.dataset.id);
    let q = '';
    for (let k = i - 1; k >= 0; k--) if (this.data.msgs[k].who === 'me') { q = String(this.data.msgs[k].text || ''); break; }
    if (q) this.setData({ input: q, barMulti: this.barMultiOf(q, 2) });
  },
  // 问290 余帧：重新回答图标点开菜单（研判／查数／导出），当前这条的口径打勾；点当前口径＝原样重答，点别的＝换口径重答
  rtMenuTap(e) {
    if (this.data.thinking || this.data.typing) return;
    const id = e.currentTarget.dataset.id;
    this.setData({ rtmId: this.data.rtmId === id ? '' : id });
  },
  rtMenuClose() { if (this.data.rtmId) this.setData({ rtmId: '' }); },
  rtMenuPick(e) {
    const id = e.currentTarget.dataset.id, md = e.currentTarget.dataset.m;
    const m = this.data.msgs.find(x => x.id === id);
    this.setData({ rtmId: '' });
    if (!m || MODE3.indexOf(md) < 0 || this.data.thinking || this.data.typing || !this.mine(m) || !m.req) return;
    if ((m.mode || '查数') === md) { this.retry({ currentTarget: { dataset: { id } } }); return; }
    if (this.data.usedUp) return;
    if (m.kind === 'answer') this._verNext = m.vg || m.id;
    this.run(Object.assign({}, m.req, { asMode: md }), null);
  },
  // 改了再问（问句旁小铅笔）：把这句问话放回输入栏，人改完自己发；不自动发
  editAsk(e) {
    if (this.data.thinking || this.data.typing) return;
    const m = this.data.msgs.find(x => x.id === e.currentTarget.dataset.id);
    const q = m ? String(m.text || '') : '';
    if (q) this.setData({ input: q, barMulti: this.barMultiOf(q, 2) });
  },
  markGood(e) {
    const id = e.currentTarget.dataset.id;
    const m = this.data.msgs.find(x => x.id === id);
    if (!this.mine(m) || m.good) return;
    this.setData({ msgs: this.data.msgs.map(x => (x.id === id ? Object.assign({}, x, { good: true }) : x)) });
    if (this.data.incog) { wx.showToast({ title: '已记下', icon: 'none' }); return; }   // J07 无痕：反馈句子不落本地
    try {
      const had = wx.getStorageSync(GOOD_KEY) || [];
      wx.setStorageSync(GOOD_KEY, (Array.isArray(had) ? had : []).concat([{ at: Date.now(), text: String(m.text || '').slice(0, 120) }]).slice(-50));
    } catch (err) {}
    wx.showToast({ title: '谢谢反馈', icon: 'none' });
  },

  // C06 没用：点开抽屉选原因，提交只记本机（同 aiGoodMsgs）
  markBad(e) {
    const m = this.data.msgs.find(x => x.id === e.currentTarget.dataset.id);
    if (!this.mine(m) || m.bad) return;
    this.setData({ drawer: m.id, drawerOn: {}, drawerPicked: false, drawerFix: '', drawerOk: false });   // L021-1 多一行可选「正确值（吨）」
  },
  pickBad(e) {
    const i = Number(e.currentTarget.dataset.i);
    const on = Object.assign({}, this.data.drawerOn); on[i] = !on[i];
    this.setData({ drawerOn: on, drawerPicked: Object.keys(on).some(k => on[k]) }, () => this.badOk());
  },
  // 2026-10-18 L021-1 正确值输入：只收非负数、最多 3 位小数；超出或非数字＝提交钮不亮（不弹解释）
  onFix(e) { this.setData({ drawerFix: String((e.detail && e.detail.value) || '') }, () => this.badOk()); },
  badOk() {
    const f = String(this.data.drawerFix || '').trim();
    const fixOk = f === '' || FIX_NUM.test(f);
    this.setData({ drawerOk: fixOk && (!!this.data.drawerPicked || f !== '') });
  },
  closeDrawer() { this.setData({ drawer: '' }); },
  // 2026-10-16 J10 点来源：抽屉列单号，选一张「去原单」（进单据详情，详情页自己问权限）
  openSrc(e) {
    const i = this.msgIdx(e), m = i >= 0 ? this.data.msgs[i] : null, k = e.currentTarget.dataset.k;
    if (!m || !m.wk) return;
    const c = m.wk.cells.filter(x => x.key === k)[0], isIn = k === 'in', a = isIn ? m.wk.src.in : m.wk.src.out;
    this.setData({ srcSheet: { title: c.k.replace(/（.*）/, '') + (c.hold ? '' : ' ' + c.v + ' ' + (k === 'gross' ? '万元' : '吨')) + ' 的来源', rows: a.map(x => ({ code: x.code, id: x.id, v: k === 'gross' ? require('../../utils/fmt.js').money(x.g) + ' 元' : String(x.t.toFixed(3)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' 吨' })), sel: 0 } });
  },
  // 2026-10-18 定稿 表格卡每行「出处 ›」：行自带来源就开来源半屏，没有就进本条回答的原页
  openRowSrc(e) {
    const i = this.msgIdx(e), m = i >= 0 ? this.data.msgs[i] : null;
    if (!m) return;
    const r = m.tbv && m.tbv.rows ? m.tbv.rows[Number(e.currentTarget.dataset.r)] : null;
    if (r && r.src && r.src.length) { this.setData({ srcSheet: { title: '这一行的来源', rows: r.src.map(x => ({ title: x.title || '', loc: x.loc || '', exc: x.exc || '', code: x.code, id: x.id, kind: x.kind, batch: x.batch || '', line: x.line || '', v: Number(x.t).toFixed(3) + ' 吨' })), sel: 0 } }); return; }
    this.goOrigin(e);
  },
  // 2026-10-16 C02 数字格「出处 ›」：同一张来源抽屉（J10），行来自服务端给的这一格的单号
  openCellSrc(e) {
    const i = this.msgIdx(e), m = i >= 0 ? this.data.msgs[i] : null, g = m && m.grid ? m.grid[Number(e.currentTarget.dataset.g)] : null;
    if (!g || !g.src || !g.src.length) return;
    this.setData({ srcSheet: { title: g.k + ' ' + g.v + ' 的来源', rows: g.src.map(x => ({ title: x.title || '', loc: x.loc || '', exc: x.exc || '', code: x.code, id: x.id, kind: x.kind, batch: x.batch || '', line: x.line || '', v: x.t.toFixed(3) + ' 吨' })), sel: 0 } });
  },
  // P83-2 帧 14：缺数据时的「去导入」，落在现有一键导入页
  goImport(e) {
    const i = this.msgIdx(e), m = i >= 0 ? this.data.msgs[i] : null;
    if (!m || !m.imp || !m.imp.url) return;
    require('../../utils/go.js').go('navigateTo', m.imp.url, { what: m.imp.what, hard: true });
  },
  // 2026-10-16 C02/C06「去原页 ›」：用到的工具对得上已有页面才出（aiText.ORIGIN 一张表），点了进那一页
  goOrigin(e) {
    const i = this.msgIdx(e), m = i >= 0 ? this.data.msgs[i] : null;
    if (!m || !m.origin || !m.origin.url) return;
    require('../../utils/go.js').go('navigateTo', m.origin.url, { what: m.origin.text });
  },
  // 2026-10-16 N08 可用现金卡「出处 ›」：进预付额度页（额度、已用、可用都在那一页，运维和两类领导能进）
  // N16 改：出处不再跳页，弹液态玻璃半屏（额度、已用、可用三格＋各批余额）；没有半屏数据（旧回答）才进额度页
  goCashSrc(e) {
    const i = this.msgIdx(e), m = i >= 0 ? this.data.msgs[i] : null;
    if (m && m.cashSh) { this.setData({ cashShow: true, cashSh: m.cashSh }); return; }
    require('../../utils/go.js').go('navigateTo', '/pages/climit/index', { what: '预付额度' });
  },
  // 问088 L336：草稿旁问——半屏里问，答案只在半屏里，不进草稿、不进主对话的上下文（不带历史和会话号、不记忆）
  openAside(e) { const id = String(e.currentTarget.dataset.id || ''); if (id) this.setData({ asideShow: true, asideId: id, asideQ: '', asideBusy: false, asideRes: null }); },
  asideClose() { this.setData({ asideShow: false, asideBusy: false }); },
  asideIn(e) { this.setData({ asideQ: e.detail.value }); },
  asideGo() {
    const q = String(this.data.asideQ || '').trim(), m = this.data.msgs.find(x => x.id === this.data.asideId);
    if (!q || !m || this.data.asideBusy) return;
    const tk = (this._asideTk = (this._asideTk || 0) + 1);
    this.setData({ asideBusy: true, asideRes: { q: q, text: '' } });
    ASIDE.asideAsync(m.form || {}, q, qq => askFull('assistant', { question: qq, noMem: true }).then(r => (r && r.ok && r.data && r.data.text) || null), getRole(), null).then(o => {
      if (tk !== this._asideTk || !this.data.asideShow) return;
      this.setData({ asideBusy: false, asideRes: { q: q, text: o.answer || '', fail: !o.answer }, asideQ: '' });
    });
  },
  cashClose() { this.setData({ cashShow: false }); },
  closeSrc() { this.setData({ srcSheet: null }); },
  onC88Lvl(e) { const m = (this.data.msgs || []).find(x => x.id === e.currentTarget.dataset.id); const sh = m && c88f('lvlSheet', m.c88); if (sh) this.setData({ c88Sheet: sh }); },   // 问088 L414 点来源级别看明细
  closeC88() { this.setData({ c88Sheet: null }); },
  pickSrc(e) { if (this.data.srcSheet) this.setData({ 'srcSheet.sel': Number(e.currentTarget.dataset.i) || 0 }); },
  // 问261-3：正文里的单号直达那张单；返回回到问 AI 页原位。权限仍由详情页和服务端闸把关，这里只负责跳
  goDoc(e) {
    const ds = e.currentTarget.dataset || {};
    if (!ds.i) return;
    require('../../utils/route.js').open({ bizType: ds.k === 'plan' ? 'plan' : 'order', bizId: ds.i, from: 'aiask', what: '这一单' });
  },
  goSrc() {
    const sh = this.data.srcSheet, r = sh && sh.rows[sh.sel];
    if (!r || !r.id) return;
    this.setData({ srcSheet: null });
    require('../../utils/route.js').open({ bizType: r.kind === 'plan' ? 'plan' : 'order', bizId: r.id, from: 'aiask', what: '这一单' });
  },
  submitBad() {
    const id = this.data.drawer;
    const m = this.data.msgs.find(x => x.id === id);
    if (!m || !this.data.drawerOk) return;   // L021-1 reason 或合法正确值至少有一个；正确值不合法时钮不亮
    const fixRaw = String(this.data.drawerFix || '').trim();
    const fix = FIX_NUM.test(fixRaw) ? fixRaw : '';
    let why = BAD_REASONS.filter((r, i) => this.data.drawerOn[i]);
    if (!why.length && fix) why = ['数不对'];   // 只填了正确值＝数不对
    const evalIn = !this.data.incog && !!m.logId;   // L005-2 只有真进了服务端留痕才出「已进评测」胶囊；无痕、旧回答仍是「已记下」
    this.setData({ drawer: '', msgs: this.data.msgs.map(x => (x.id === id ? Object.assign({}, x, { bad: true, noted: true, evalIn: evalIn, fixed: !!fix, fb: XFB.mk(why, fix, Date.now()) }) : x)) });   // P86-5 noted＝回答下方出状态；L021-2 fixed＝原回答标「已改正」并淡化
    if (this.data.incog) { this.setData({ drawer: '' }); wx.showToast({ title: '已记下', icon: 'none' }); this.redoFix(m, fix, false); return; }   // J07 无痕：只本机记（不进评测），重答照走
    try {
      const had = wx.getStorageSync(BAD_KEY) || [];
      wx.setStorageSync(BAD_KEY, (Array.isArray(had) ? had : []).concat([{ at: Date.now(), why, text: String(m.text || '').slice(0, 120) }]).slice(-50));
    } catch (err) {}
    // 2026-10-17 Q11：点踩同时记进服务端那条留痕（无痕在上面已返回，不会走到这里）；失败静默
    // 2026-10-18 L005-3 服务端同时把这条标成评测候选（evalCand）；L021-3 带上正确值 fix
    if (m.logId) { try { askFull('markBad', fix ? { logId: m.logId, why, fix } : { logId: m.logId, why }).catch(() => {}); } catch (err) {} }
    wx.showToast({ title: '已记下', icon: 'none' });
    this.redoFix(m, fix, evalIn);
  },
  // 2026-10-18 L021-4 填了正确值：用原问题＋用户给的正确值重答一次（正确值作为用户原话进问句，核数层规则一字不改）
  redoFix(m, fix, evalIn) {
    if (!fix || this.data.thinking || this.data.typing) return;
    const i = this.data.msgs.findIndex(x => x.id === m.id);
    let base = String(m.q0 || '');
    for (let k = i - 1; !base && k >= 0; k--) if (this.data.msgs[k].who === 'me') { base = String(this.data.msgs[k].text || '').replace(/，正确值 [\d.]+ 吨$/, ''); break; }
    if (m.req && m.req.question && !m.q0) base = String(m.req.question).replace(/，正确值 [\d.]+ 吨$/, '') || base;
    if (!base) return;
    const x3 = Number(fix).toFixed(3);
    this._fixNext = { evalIn: !!evalIn, q0: base };
    this.run({ question: base + '，正确值 ' + x3 + ' 吨' }, '正确值 ' + x3 + ' 吨');
  },

  run(req, userText) {
    this.idGuard();
    const qaKeep = this._qaLast || ''; this._qaLast = '';   // 问088补 L339
    if (req.question && this._nqShown && String(req.question).trim() === this._nqShown) this._nqIgn = 0;   // 问088 L340：点了下一问就重新计
    if (req.question && !req.history) req = Object.assign({}, req, { history: this.history() });
    if (req.question && this._fileRef && this._fileRef.ref) { req = Object.assign({}, req, { fileRef: this._fileRef.ref }); this._fileRef = null; }   // P83-2：这一问带上刚传的文件，发一次即清
    if (this.data.cdDirect && req.question) req = Object.assign({}, req, { direct: true });   // 问088 L357：直查开着，这一问只走程序
    { const ro = this._retryOf || ''; this._retryOf = ''; if (req.retryOf || ro) { req = Object.assign({}, req); delete req.retryOf; if (ro && req.question) req.retryOf = ro; } }   // 10-25 本机审查第 4 条：retryOf 只在 20 秒重试这一次带，重答、改问不带
    { const vt = this._voiceTxt || ''; this._voiceTxt = ''; if (vt && req.question && String(req.question).trim() === vt) req = Object.assign({}, req, { voice: true }); }   // 问205-51 L332：语音转写原样发出才带语音标，改过就按打字算
    if (req.question) req = Object.assign({}, req, { eid: XW.newEid() });   // 问088补 L317：这一次请求的短编号，服务端失败按它留痕
    if (req.question) req = Object.assign({}, req, { pref: { stock: PREFL.prefGet('ask') } });   // 问088补 L315：默认仓库随问带上，服务端只认 own／mill
    req = this.fxReq(req);   // 问088 L389／L382／L380／L375：当前详略与档位（重答、改问重问都沿用）
    if (req.question && this.data.memOn && this.data.noMem) req = Object.assign({}, req, { noMem: true });   // 问088 L191：本次不记忆，服务端不读不写
    if (req.question && this.data.facts.length) { const fo = {}; this.data.facts.forEach(f => { fo[f.k] = f.v; }); req = Object.assign({}, req, { facts: fo }); }   // 问088 L182：点选确认过的事实随问带上
    if (this.data.incog) req = Object.assign({}, req, { incognito: true });   // J07
    else if (req.question) { if (!this._sid) this._sid = this.newSid(); req = Object.assign({}, req, { sid: this._sid }); }   // N15：无痕不带 sid（服务端也不存）
    const rq = this._rq, idk = this._idk;
    const rn = this._rn || 0; this._rn = 0;   // 问088 L376：这一问是第几次自动重试
    const vgrp = this._verNext || ''; this._verNext = '';   // 问072：这一问是不是某条回答的重答
    const fixg = this._fixNext || null; this._fixNext = null;   // L021-4：这一问是不是「给了正确值」的重答
    if (userText) HAPTIC.light(); else if (vgrp) HAPTIC.light();   // 问068：发送＝轻
    this.finishType(true);
    this.stopThink();
    if (userText) { const ch = this._sendChips; this._sendChips = null; this.push(ch && ch.length ? { who: 'me', text: userText, chips: ch } : { who: 'me', text: userText }); }
    if (!this.data.msgs.length) this.w7Burst();
    this.setData({ thinking: true, waitText: waitText(req.question || userText), retry: null, actsId: '', scrollTo: 'thinking' });   // 重答时旧的那条不再显示操作行
    this.startThink();
    req.rid = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);   // 问1093-05：本问的等待步骤标识
    this.w7Wait(req.question || userText, req.rid);
    this._cur = req;
    const cw = XW.compactWait(req.history);   // 问088补 L344：上文很长就先写「正在整理上文」
    if (cw) this.setData({ waitText: cw, cmpWait: true }); else if (this.data.cmpWait) this.setData({ cmpWait: false });
    if (req.mode !== 'deep') this._w20 = setTimeout(() => { this._w20 = null; if (this.data.thinking && !this.data.retry) this.setData({ waitSlow: true }); }, XW.WAIT_MS);   // 问088补 L337
    if (req.mode === 'deep') this.deepWait();
    // ★ 2026-09-20 补 .catch（见下面链尾）：原来整条链**没有 catch** ——
    // 网络一断，thinking 一直是 true，那三个点永远在跳，输入框也一直禁着。
    // 他等不到答案、也没法再问，只能杀掉小程序重进。**转圈必须有尽头。**
    askFull('assistant', req).then(r => {
      if (rq !== this._rq || idk !== aiKey()) { this.idGuard(); return; }   // 2026-09-27 U3：迟到的旧身份回答不落
      this.stopThink();
      this.setData({ thinking: false });
      // 问904乙：点的追问选项过期（超 30 分钟／换了实例）不提示「已失效」，把这一问当普通问句重发（不带 pick，服务端走完整链路和岗位闸）；签名、岗位、格式、oid 对不上仍走下面原有的提示，不自动重发
      if (r && r.ok === false && r.pickWhy === 'expired' && req.pick && String(req.question || '').trim()) { this.run({ question: req.question }, null); return; }
      if ((!r || !r.ok) && this.retryMaybe(req, rn, r, { vgrp, fixg })) return;   // 问088 L376：网络类失败自动重试，状态区写第几次与倒计时
      if (!r || !r.ok) {
        // 2026-10-15 审核 15：按服务端的码分开说，优先用服务端给的话（msg），没有才用兜底：
        //   limit＝次数／用量用完（含全公司用量到顶，global），当天不会好，锁输入框；off＝功能没开／维护；fallback＝模型连不上，服务繁忙稍后再试；其余＝没查到。
        const srvMsg = r && typeof r.msg === 'string' && /[\u4e00-\u9fa5]/.test(r.msg) ? r.msg.trim() : '';   // 前端自己超时回的 msg 是英文 'timeout'，不是给人看的，不取
        const text = r && r.limit ? (srvMsg || '今天的次数用完了，明天再来')
          : (r && r.off ? (srvMsg || '这个功能暂未开放')
            : (r && r.fallback ? (srvMsg || '服务繁忙，请稍后再试') : (srvMsg || '暂时没查到，请稍后再试')));
        // 走查 J17：次数用完就别让人继续发了——输入框禁掉、占位说明白、发送键和快捷问题一起变灰
        if (r && r.limit) this.setData({ usedUp: true, limitDup: true, input: qaKeep, limitMsg: String(r.msg || ''), cdCam: r.quota ? X88.camView(r.quota.used, r.quota.cap, r.quota.resetText) : null });   // 问088 L338
        if (r && r.hyRate === true && typeof r.leftCalls === 'number') this.setData({ leftCalls: r.leftCalls });
        // 失败 / 次数用完：不打字、不出操作行（失败仍留「重答」）
        HAPTIC.heavy();   // 问068：出错＝重
        const netEnd = rn >= AC.RETRY_MAX && AC.retryable(r);   // 问088 L376：三次用完，写明已重试次数，给「重新提问」
        this.push({ who: 'ai', kind: 'fail', text: netEnd ? '网络不稳，没有查到' : (X88.rateView(r) ? '' : text),   /* 问385 N2：限流只出一行，不再带「混元服务限流」标题 */ rcells: netEnd ? AC.retryEnd() : undefined, eid: XW.eidOf(r, req.eid), req, canRetry: !(r && (r.limit || r.off)), done: true, foot: true, rate: X88.rateView(r) });
        this.toBottom();
        return;
      }
      const d = r.data || {};
      // 2026-09-28 V4 十条 4（第十二轮；Codex 云测试）：服务端给问句也签了名（qsig），记到最近那条同文字的「我」上，下轮带回去验
      // 2026-09-28 V4 十条 4 补（第十二轮；Codex 云测试）：两边都去首尾空白再比、回传也去空白，和服务端签名口径一致
      if (d.qsig && req.question) { const mm = this.data.msgs; for (let i = mm.length - 1; i >= 0; i--) { if (mm[i].who === 'me' && String(mm[i].text).trim() === String(req.question).trim()) { this.setData({ ['msgs[' + i + '].qsig']: d.qsig }); break; } } }
      if (d.quicks && d.quicks.length) this.setData({ quicks: d.quicks });
      if (d.stepcard && Array.isArray(d.stepcard.steps) && d.stepcard.steps.length) {   // 2026-10-18 第三批：先出步骤卡，人点「同意，开始」才真跑
        const sc = d.stepcard;
        const spk = PK.ofServer(d.pick);
        if (!spk) { this.push({ who: 'ai', kind: 'fail', text: '没有生成可点的选项，请重新提问', canRetry: true, req, done: true, foot: true }); this.toBottom(); return; }
        this.push({ who: 'ai', kind: 'stepcard', text: '', title: String(sc.title || '我打算这样办').slice(0, 20), steps: sc.steps.slice(0, 6).map((x, i) => ({ i: i + 1, t: String(x).slice(0, 40) })), q: String(sc.q || req.question || ''), pk: Object.assign({}, spk, { lead: spk.lead || '我打算这样办：' }), pkSel: '', done: true });
        this.toBottom();
        return;
      }
      if (d.refused) {   // 拒答：不打字、不出操作行
        this.push({ who: 'ai', kind: 'refused', text: d.text, sug: (d.quicks || this.data.quicks).slice(0, 3), pk: PK.dedupLead(PK.ofServer(d.pick) || PK.local({ sug: (d.quicks || this.data.quicks).slice(0, 3), alts: (sfOf(d) || {}).alts, go: ((sfOf(d) || {}).pg || {}).go }), d.text), sf: sfOf(d), done: true, foot: true });
        this.toBottom();
        return;
      }
      if (d.draft) {
        const dr = d.draft;
        // 2026-09-20：草稿在气泡里就是一张能改能提交的表（规格见 docs/规格-问AI里直接给表-20260920.md）。
        // 老的只读清单 lines 保留下发——历史消息、复制全文还在用它，删了会连带坏掉。
        const form = this.mkForm(dr);
        form.pay = X088P.payView(dr);   // 问088补 L413：款未到＝草稿卡标「待款到」、不放行提交
        // 客户本人的草稿不列「客户」这一行（没有要填的，免得看到「待补」以为漏了）
        const showCust = !!dr.customerName || getRole() !== 'guest';
        const lines = [
          { k: '规格与吨数', v: (dr.rows || []).filter(x => x.spec).map(x => x.spec + (x.weight ? ' ' + x.weight + ' 吨' : '') + (x.pieces && !isCoil(x.spec) ? ' ' + x.pieces + ' 件' : '')).join('；') },
          { k: '客户', v: dr.customerName }, { k: '项目', v: dr.projectName }, { k: '地址', v: dr.address }, { k: '计划日期', v: dr.planDate },
          { k: '车牌', v: dr.truckNo }, { k: '司机', v: dr.driver }, { k: '司机电话', v: dr.driverPhone ? require('../../utils/fmt.js').maskPhone(dr.driverPhone) : '' }   // 走查 P6：草稿卡只显示打码号，草稿本身仍带原号
        ].filter(x => x.k !== '客户' || showCust);
        const id = this.push({ who: 'ai', kind: 'draft', at: X88.hm(Date.now()), text: d.text, lines, draft: dr, form: form, req, hsig: d.hsig || '', done: false, foot: false });
        if (!this.data.salesNames.length) this.loadSalesNames();
        this.setData({ rigId: id });
        this.startType(id, d.text);
        return;
      }
      // P83-2 帧 18：用户在纠正上一条回答 → 这条新回答前缀「改了：」（前端认；服务端自带就不重复）
      if (typeof d.text === 'string' && aiText.isFix(req.question, this.data.msgs.some(m => m && m.who === 'ai' && m.kind === 'answer'))) d.text = aiText.fixText(d.text, true);
      if (typeof d.leftCalls === 'number') this.setData({ leftCalls: d.leftCalls });   // 问088 L322：剩余次数以服务端为准
      if (d.pick && PK.cardHead(PK.ofServer(d.pick), d.text)) d.text = '';   // 问1191：反问的正文就是提问卡的卡头句，只画卡一次
      const s = shape(d);
      const mo = morningOf(d);
      const used = (d.steps || []).filter(x => !x.denied).map(x => TOOL_NAME[x.tool]).filter(Boolean);
      // 2026-10-15 C02/C05/C11：回答按段落摆；长内容只留结论、全文进面板；「选项：」行变胶囊
      const lks = Array.isArray(d.docLinks) ? d.docLinks.filter(x => x && x.code && x.id).slice(0, 12) : [];   // 问261-3：服务端核过的单号
      this._lks = lks;
      const pr = aiText.parse(d.text, { links: lks });
      const isLong = aiText.isLong(d.text);
      const bf = isLong ? aiText.shapeBrief(d.brief) : null;   // 2026-10-29 有成文的长回答：气泡只留结论，文稿按结构排
      const nl = !s.cash && !s.wk && !s.pc && !s.sh;   // N14：自带卡片的几类（现金、周报、价格、卖压）保持原排法
      const nq88 = this.cdNext(d);   // 问088 L340
      const id = this.push({ who: 'ai', kind: 'answer', sec: this._w7t0 ? ((Date.now() - this._w7t0) / 1000).toFixed(1) : '', nl: nl, rtx: Number(d.retracted) > 0 ? (Number(d.retracted) === 1 ? '已撤回一句' : '已撤回 ' + Math.min(99, Math.floor(Number(d.retracted))) + ' 句') : '', text: d.text, dl: lks, blocks: mo.mn.length ? aiText.parse(mo.text, { links: lks }).blocks : (isLong ? (bf ? aiText.parse(bf.lead).blocks : pr.blocks.slice(0, 1)) : (s.grid.length >= 6 && !s.wk ? aiText.lead1(pr.blocks) : pr.blocks)),
      // 落地A二 N1：晨会数格已排数，下面的文字块只留数格以外的项，不再整段重复
      pk: PK.dedupLead(PK.ofServer(d.pick) || PK.local({ cands: (Array.isArray(d.cands) ? d.cands : []).concat(Array.isArray(d.mcands) ? d.mcands : []).slice(0, 3).map(String), fups: nq88 ? [nq88] : fupsOf(d.fups), alts: (sfOf(d) || {}).alts, go: ((sfOf(d) || {}).pg || {}).go }), d.text), mcal: d.mcal === '先进先出' ? '先进先出' : '', lim: typeof d.lim === 'string' ? d.lim : '', long: isLong, title: isLong ? (bf ? bf.title : (typeof d.dtitle === 'string' && d.dtitle ? d.dtitle : aiText.docTitle(d.text))) : '', brief: bf, tbl: Array.isArray(d.table) ? d.table : [], tsig: d.tsig || '', ttl: d.ttl || '', bsig: d.bsig || '', bx: d.bsig && d.bx ? d.bx : null, files: d.file ? [d.file] : [], pick: d.pick && Array.isArray(d.pick.items) && d.pick.items.length ? Object.assign({}, d.pick, { n: (d.pick.items || []).length, items: (d.pick.items || []).map(x => Object.assign({ on: true }, x)) }) : null, cfm: d.confirm || null, fm: FM.shape(d.fm), grid: FM.tagGrid(s.grid, FM.shape(d.fm)), cash: s.cash, cashSh: s.cashSh, rows: s.rows, tbv: s.tbv, origin: aiText.originOf(d.steps, d.intent), mode: MODE3.indexOf(d.mode) >= 0 ? d.mode : '', prog: progOf(d), imp: aiText.importOf(d.steps, getRole()), sh: s.sh, wk: s.wk, pc: s.pc, c88: c88f('shape', d.c88), rmd: remCards(d.remind, 4), req, hsig: d.hsig || '', done: false, foot: false, links: (d.links || []).concat(d.priority ? [{ text: '看先处理哪个规格', url: '/pages/aiprio/index' }] : (d.sellhold && d.sellhold.status === 'ok' ? [{ text: '去提计划', url: '/pages/plan/index' }] : [])),   // 2026-09-23 待办 5.3；G03/G04 链接
        used: Array.from(new Set(used.length ? used : (d.intent && TOOL_NAME[d.intent] ? [TOOL_NAME[d.intent]] : []))).join('、'),
        usedL: Array.from(new Set(used.length ? used : (d.intent && TOOL_NAME[d.intent] ? [TOOL_NAME[d.intent]] : []))),
        usedR: usedRows(d.steps, used.length ? [] : (d.intent && TOOL_NAME[d.intent] ? [TOOL_NAME[d.intent]] : [])), usedP: procCells(d.steps, d.wms),
        nq: nq88, amb: !!(d.confirm || (d.pc && d.pc.status === 'ok' && d.pc.strip)), direct: d.direct === true,   // 问088 L340 下一问、L357 直查标
        sf: sfOf(d),
        readAt: /^\d{2}:\d{2}$/.test(String(d.readAt || '')) ? String(d.readAt) : '',
        logId: typeof d.logId === 'string' ? d.logId.slice(0, 64) : '',   // Q11：服务端留痕 id，点踩时带回去
        mn: mo.mn,
        cp: X088C.capsules(d.cp), memProp: memPropOf(d.memProp), memAct: typeof d.memAct === 'string' ? d.memAct.slice(0, 16) : '', cite: citeOf(d.cite) });   // 问088 L179／L189／L192
      if (d.proc && this.data.fx && this.data.fx.proc) this.setData({ msgs: this.data.msgs.map(x => (x.id === id ? Object.assign({}, x, { proc: d.proc }) : x)) });   // 问088 L394：过程只在服务端给了才有（业务岗不给）
      if (d.remindSet && this.data.fx && this.data.fx.remind) this.setData({ msgs: this.data.msgs.map(x => (x.id === id ? Object.assign({}, x, { rset: d.remindSet, rcells: AC.remindCells(d.remindSet), rst: 'on' }) : x)) });   // 问088 L374
      if (XW.compacted(d)) { const mm = this.data.msgs; for (let i = mm.length - 1; i >= 0; i--) { if (mm[i].who === 'me') { this.setData({ ['msgs[' + i + '].dvc']: '上文已整理' }); break; } } }   // 问088补 L344：整理完，分隔线落在被压缩的上文与本次提问之间
      const vw = XVR.view(d.vers);   // 问088补 L94：服务端给了单据版本才出版本胶囊／「单据已更正」条
      if (vw) this.setData({ msgs: this.data.msgs.map(x => (x.id === id ? Object.assign({}, x, { vw: vw, vq: String(req.question || '') }) : x)) });
      if (d.remindSet && this.data.fx && this.data.fx.remind) this.setData({ msgs: this.data.msgs.map(x => (x.id === id ? Object.assign({}, x, { qrec: XQT.record('remindSet', d.remindSet) }) : x)) });   // 问088补 L279：低风险静默记录
      if (vgrp) this.joinVer(id, vgrp);   // 问072
      if (Number(d.cmpN) > 0) this.setData({ cmpN: Math.min(999, Math.floor(Number(d.cmpN))) });   // 问088 L182：压缩过几轮
      if (G2.afterAnswer) G2.afterAnswer(this, id, d, req);   // 问088 G2：小图表、点数染色、分享入口、后台完成
      if (fixg) this.setData({ msgs: this.data.msgs.map(x => (x.id === id ? Object.assign({}, x, { q0: fixg.q0 }, fixg.evalIn ? { noted: true, evalIn: true } : {}) : x)) });   // L021-2 重答下方带「已进评测」胶囊（无痕不带）
      this.setData({ rigId: id });
      this.startType(id, mo.mn.length ? mo.text : (bf ? bf.lead : typeSrc(d.text, isLong)));   // 问197-10：晨会数格不再把整段文字回灌
      if (d.confirm) {   // 2026-10-19 问088 L333／L368：补上确认方式（三档／二选一）；选了「本类以后不再问」的直接做，固定类永不跳
        const dc = X088T.decorate(d.confirm, tierStore(), tierId()), ci = this.data.msgs.findIndex(x => x.id === id);
        if (ci >= 0) this.setData({ ['msgs[' + ci + '].cfm']: dc });
        if (dc && dc.auto) this.cfmGo({ currentTarget: { dataset: { id: id } } });
      }   // 2026-10-19 问088 L333：选了「本类以后不再问」的直接做，固定类永不跳
    }).then(() => this.qSoon()).catch(err => {
      // ★ 2026-09-20：整条链原来没有 catch。网络一断，thinking 永远是 true ——
      // 三个点一直跳、输入框一直禁着，他等不到答案也没法再问，只能杀掉小程序重进。
      // **转圈必须有尽头。** 收尾照 r.ok 为假那一支的形状：停转圈、放开输入、留一条能「重答」的失败气泡。
      console.error('[aiask] askFull 失败', err);
      if (rq !== this._rq || idk !== aiKey()) { this.idGuard(); return; }
      this.stopThink();
      this.setData({ thinking: false });
      if (this.retryMaybe(req, rn, null, { vgrp, fixg })) return;   // 问088 L376
      const netEnd2 = rn >= AC.RETRY_MAX;
      this.push({ who: 'ai', kind: 'fail', text: netEnd2 ? '网络不稳，没有查到' : '没能连上，检查一下网络再点「重答」。', rcells: netEnd2 ? AC.retryEnd() : undefined, eid: XW.eidOf(null, req.eid),
                  req, canRetry: true, net: true, done: true, foot: true });
      this.toBottom();
      this.qSoon();
    });
  },
  // ── 2026-10-19 问088 E/F 组（L374～L399）：输入栏、等待态、回答区的新控件；纯函数在 aicomp.js，这里只接线 ──
  fxApply(c) {
    const role = getRole(), tier = (c && c.tier) || '';
    const fx = {};
    ['remind', 'deep', 'queue', 'chips', 'full', 'mode', 'proc', 'voice', 'vers'].forEach(k => { fx[k] = AC.can(k, role, tier); });
    this.setData({ fx, tier });
  },
  // 发出去的请求统一带上当前详略与档位：重答、改问重问也走这里，所以沿用当前档（L382）
  fxReq(req) {
    if (!req || !req.question) return req;
    const o = { detail: this.data.detail || '简洁' }, m = this.data.fx && (this.data.fx.mode || this.data.fx.deep) ? AC.modeReq(this.data.mode, false) : '';
    if (m) o.mode = m;
    return Object.assign({}, req, o);
  },
  // L375 深度查证 / L380 档位
  toggleDeep() { if (this.data.thinking || this.data.typing) return; this.setData({ mode: this.data.mode === 'deep' ? '' : 'deep' }, () => this.fxSync()); },
  deepWait() { this.deepWaitStop(); const t = AC.modeOf('deep'); let sec = 0; this.setData({ wdeep: { eta: t.sec, sec }, waitText: '正在深度查证…' }); this._dt = setInterval(() => { sec++; this.setData({ wdeep: { eta: t.sec, sec } }); }, 1000); },
  deepWaitStop() { if (this._dt) { clearInterval(this._dt); this._dt = null; } if (this.data && this.data.wdeep) this.setData({ wdeep: null }); },
  fxSync() { const t = AC.modeOf(this.data.mode); this.setData({ modeT: t.t, deepOn: this.data.mode === 'deep' }); },
  modeOpen() { if (this.data.thinking || this.data.typing) return; this.setData({ xs: 'mode', dopts: AC.detailOpts(getRole(), this.data.leftCalls) }); },   // 问438：直查、深度、档位、详略并进回答方式一张半屏
  modePick(e) { const k = String(e.currentTarget.dataset.k || ''); this.setData({ mode: k === 'auto' ? '' : k }, () => this.fxSync()); },   // 问438：并进后一张半屏多项可调，选档位不再顺手关半屏
  xsClose() { this.setData({ xs: '' }); },
  // L389 详略
  detailOpen() { if (this.data.thinking || this.data.typing) return; this.setData({ xs: 'detail', dopts: AC.detailOpts(getRole(), this.data.leftCalls) }); },
  detailPick(e) { const t = AC.detailPick(this.data.detail, String(e.currentTarget.dataset.t || ''), getRole(), this.data.leftCalls); this.setData(this.data.xs === 'mode' ? { detail: t } : { detail: t, xs: '' }); },
  // L376 弱网重试：失败后自动重试 3 次（2、4、8 秒），状态区写第几次、共几次、倒计时；用完给「重新提问」
  retryMaybe(req, rn, r, keep) {
    if (rn >= AC.RETRY_MAX || !AC.retryable(r)) return false;
    const n = rn + 1; let sec = AC.retryGap(n);
    this._rkeep = keep || {};
    this.setData({ thinking: true, retry: { n, sec, cells: AC.retryCells(n, sec) } });
    const tick = () => {
      sec--;
      if (sec > 0) { this.setData({ retry: { n, sec, cells: AC.retryCells(n, sec) } }); this._rt = setTimeout(tick, 1000); return; }
      this._rt = null;
      this.setData({ retry: null });
      this._rn = n; this._verNext = (this._rkeep && this._rkeep.vgrp) || ''; this._fixNext = (this._rkeep && this._rkeep.fixg) || null;
      this.run(req, '');
    };
    this._rt = setTimeout(tick, 1000);
    return true;
  },
  retryStop() { if (this._rt) { clearTimeout(this._rt); this._rt = null; } if (this.data.retry) this.setData({ retry: null }); },
  // L377 回答中排队：输入栏上方排队数格，每条可取回；当前回答完（含失败）按序发，发出前标「发送中」，取回置灰
  qPut() {
    const q = String(this.data.input || '').trim(); if (!q) return;
    const nq = AC.qAdd(this.data.queue, q);
    if (nq === this.data.queue) { wx.showToast({ title: nq.length >= AC.Q_MAX ? '排队已满' : '这句已在排队', icon: 'none' }); return; }
    this.setData({ queue: nq, input: '', barMulti: false });
  },
  qBack(e) {
    const r = AC.qTake(this.data.queue, String(e.currentTarget.dataset.id || ''));
    if (!r.text) return;
    this.setData({ queue: r.rest, input: r.text, barMulti: this.barMultiOf(r.text, 2) });
  },
  qSoon() { if (this.data.thinking || this.data.typing || !this.data.queue.length) return; this.qDrain(); },
  qDrain() {
    const h = AC.qHead(this.data.queue);
    if (!h || this.data.thinking || this.data.typing || this.data.usedUp) return;
    this.setData({ queue: AC.qSending(this.data.queue, h.id) });
    this.run({ question: h.text }, h.text);
    this.setData({ queue: AC.qDone(this.data.queue, h.id) });
  },
  // L378 图 N 芯片：待发的图按序标号，点芯片把「图 N」放进输入框，发出后气泡里带序号
  addAtt(file) {
    const i = (this.data.atts || []).length + 1; if (i > 9) return;
    this.setData({ atts: (this.data.atts || []).concat([{ i, t: '图 ' + i, name: String(file && file.name || '') }]) });
  },
  delAtt(e) {
    const i = Number(e.currentTarget.dataset.i);
    this.setData({ atts: (this.data.atts || []).filter(x => x.i !== i).map((x, k) => ({ i: k + 1, t: '图 ' + (k + 1), name: x.name })) });
  },
  refAtt(e) {
    const t = String(e.currentTarget.dataset.t || '');
    { const nt = (String(this.data.input || '') + t).slice(0, 1000); this.setData({ input: nt, barMulti: this.barMultiOf(nt, 2) }); }
  },
  // L379 全屏编辑
  fullOpen() { if (this.data.thinking || this.data.typing) return; this.setData({ fullEdit: true, fullText: this.data.input, kb: 0 }); },
  fullInput(e) { this.setData({ fullText: e.detail.value }); },
  fullKb(e) { this.setData({ kb: (e.detail && e.detail.height) || 0 }); },
  fullClose() { this.setData({ fullEdit: false, input: this.data.fullText, barMulti: this.barMultiOf(this.data.fullText, 2), kb: 0 }); },
  fullSend() { this.setData({ fullEdit: false, input: this.data.fullText, barMulti: this.barMultiOf(this.data.fullText, 2), kb: 0 }, () => this.send()); },
  // L395 语音：按住录音，松手识别，文字先填进输入框（光标在末尾）、不直接发
  // 10-29 用户报「一点按住说话，立马微信闪退」：先确认麦克风已授权再起插件；授权弹窗那一下不录音；手指已松开就不再起录音
  recStart() {
    if (this.data.thinking || this.data.typing || this.data.usedUp || this.data.down) return;
    if (this.data.rec || this._recAuthing) return;
    this._recDown = true;
    this._recAuthing = true;
    MIC.ensure(() => {
      this._recAuthing = false;
      if (this._recDown && !this.data.rec) this.recGo();
      else MIC.toast(MIC.HINT_HOLD);   // 问871：手指已抬起（授权检查还没回来）也要有交代
    });
    setTimeout(() => { this._recAuthing = false; }, 1500);   // 授权弹窗被系统吞掉时不卡死后面的按压
  },
  recGo() {
    let mgr = null;
    try { mgr = requirePlugin('WechatSI').getRecordRecognitionManager(); } catch (e) { mgr = null; }
    if (!mgr) { wx.showToast({ title: '当前不能语音输入', icon: 'none' }); return; }
    this._asr = mgr; this._recCancel = false; this._recOn = false; this._recStopWant = false; this._recT0 = Date.now();
    mgr.onStart = () => { this._recOn = true; if (this._recStopWant) { try { mgr.stop(); } catch (e) { this.recDone(''); } } };
    mgr.onStop = res => { const t = this._recCancel ? '' : String(res && res.result || ''); this.recDone(t); };
    mgr.onError = () => { this.recDone(''); wx.showToast({ title: '没听清，请再说一次', icon: 'none' }); };
    try { mgr.start({ lang: 'zh_CN' }); } catch (e) { this.recDone(''); return; }
    this.setData({ rec: 'on', recHot: '' });
  },
  recMove(e) {
    if (this.data.rec !== 'on') return;
    const t = e.touches && e.touches[0]; if (!t) return;
    let w = 375; try { w = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowWidth || 375; } catch (err) {}
    this.setData({ recHot: t.clientX < w / 2 ? 'cancel' : 'ok' });
  },
  recEnd() {
    this._recDown = false;
    if (this.data.rec !== 'on') return;
    const shortTap = Date.now() - (this._recT0 || 0) < 300;
    this._recCancel = this.data.recHot === 'cancel' || shortTap;
    if (shortTap && this.data.recHot !== 'cancel') MIC.toast(MIC.HINT_HOLD);   // 问871：轻点不到 300ms 取消，要告诉用户怎么用
    this.setData({ rec: this._recCancel ? '' : 'wait' });
    if (!this._recOn) { this._recStopWant = true; return; }   // 10-29 闪退：插件还没起好就 stop，等 onStart 里再停
    try { this._asr.stop(); } catch (e) { this.recDone(''); }
  },
  recDone(text) {
    const v = AC.voiceFill(this.data.input, text);
    this._voiceTxt = text ? String(v.input || '').trim() : '';   // 问205-51 L332：这一问若原样是转写文字，发出时带语音标
    this.setData({ rec: '', recHot: '', input: v.input, focusIn: false }, () => { if (text) this.setData({ cur: v.cursor, focusIn: true }); });
  },
  // L394 过程：运维、公司领导的回答下多一枚「过程」；每步 时间／次数／模型，重复调用折叠，点开看明细
  procOpen(e) {
    const m = this.data.msgs.find(x => x.id === e.currentTarget.dataset.id);
    if (!m || !m.proc) return;
    this.setData({ xs: 'proc', pv: { sum: AC.procSum(m.proc), groups: AC.foldSteps(m.proc.steps).map(g => ({ k: g.tool, t: '查' + (TOOL_NAME[g.tool] || g.tool), n: g.n, at: g.at, model: g.model, sec: (g.ms / 1000).toFixed(1), items: g.items, open: false })) } });
  },
  procFold(e) {
    const k = String(e.currentTarget.dataset.k || '');
    if (!this.data.pv || !Array.isArray(this.data.pv.groups)) return;   // 2026-10-24 审核：没有查数过程时直接返回
    this.setData({ 'pv.groups': this.data.pv.groups.map(g => (g.k === k ? Object.assign({}, g, { open: !g.open }) : g)) });
  },
  // L374 提醒回显：回答带 remindSet 时在对话里回显「周期／时间／事项」，可编辑、取消、重新设置
  rmEdit(e) {
    const m = this.data.msgs.find(x => x.id === e.currentTarget.dataset.id); if (!m || !m.rset) return;
    this.setData({ xs: 'remind', rf: { id: m.id, days: (m.rset.days || []).slice(), time: m.rset.time || '08:00', what: m.rset.what || '' } });
  },
  rmDay(e) {
    const d = Number(e.currentTarget.dataset.d), a = (this.data.rf.days || []).slice(), k = a.indexOf(d);
    if (k >= 0) a.splice(k, 1); else a.push(d);
    this.setData({ 'rf.days': a, 'rf.dirty': true });
  },
  rmTime(e) { this.setData({ 'rf.time': String(e.detail.value || '08:00'), 'rf.dirty': true }); },
  rmWhat(e) { this.setData({ 'rf.what': String(e.detail.value || '').slice(0, 40), 'rf.dirty': true }); },
  rmSave() {
    const f = this.data.rf; if (!f || !String(f.what || '').trim() || !(f.days || []).length) return;
    this.setData({ msgs: this.data.msgs.map(x => (x.id === f.id ? Object.assign({}, x, { rset: { days: f.days.slice().sort((a, b) => a - b), time: f.time, what: f.what.trim() }, rcells: AC.remindCells({ days: f.days.slice().sort((a, b) => a - b), time: f.time, what: f.what.trim() }), rst: 'on' }) : x)), xs: '' });
  },
  rmCancel(e) {
    const id = (e && e.currentTarget && e.currentTarget.dataset.id) || (this.data.rf && this.data.rf.id);
    this.setData({ msgs: this.data.msgs.map(x => (x.id === id ? Object.assign({}, x, { rst: 'off' }) : x)), xs: '' });
  },
  rmAgain(e) { this.rmEdit(e); },
  // ── 草稿表（2026-09-20）─────────────────────────────────────────────
  // 红线没碰：**表是 AI 给的、数是他改的、提交是他点的**。提交走现有 submitPlan，
  // 服务端校验一条不减（api:3196 起：每行单价、项目名称、项目地点、业务经理、库存闸、司机四项）。
  // 表里的字段是照着那些校验补齐的——**少一项，按钮点下去必被服务端拒**，用户会以为功能坏了。
  loadSalesNames() {
    // 问1173-01：名单按所选账（三家各一本账）收窄：自营传 ''，集采／本部传单位名；客户账号不带（服务端本就不按账收窄）。集采、本部员工服务端按其本单位算
    const bk = require('../../utils/curbook.js').get();
    call('qSalesNames', getRole() !== 'guest' ? { owner: bk === 'self' || !bk ? '' : bk } : undefined).then(names => {
      this.setData({ salesNames: (names || []).filter(Boolean).slice(0, 50) });
    }).catch(() => {});   // 取不到就让他手填那格，不拦提交
  },
  // 草稿 → 表。specAI/specLow 两个标注沿用 ai-confirm 那一套（✦＝AI 填的、标黄＝没把握），不新造符号
  mkForm(dr) {
    const rows = (dr.rows || []).map((r, i) => this.mkRow(r, i));
    if (!rows.length) rows.push(this.mkRow(null, 0));   // 没认出规格也给一张空表：AI 交白卷不能再派活给人
    return {
      cars: [{
        truckNo: dr.truckNo || '', driver: dr.driver || '', driverPhone: dr.driverPhone || '', driverIdNo: '',
        aiTruck: !!dr.truckNo, aiDriver: !!dr.driver, aiPhone: !!dr.driverPhone,
        rows: rows
      }],
      planDate: dr.planDate || '', aiDate: !!dr.planDate,
      projectName: dr.projectName || '', aiProject: !!dr.projectName,
      address: dr.address || '', aiAddress: !!dr.address,
      customerName: dr.customerName || '', staff: getRole() !== 'guest',
      salesManager: '', err: '', busy: false, okCode: '', totalWeight: draftTons([{ rows }])
    };
  },
  mkRow(r, i) {
    const spec = (r && r.spec) || '';
    const idx = SPEC_NAMES.indexOf(spec);
    return {
      uid: 'r' + Date.now() + '_' + i + '_' + Math.floor(Math.random() * 1000),
      spec: idx >= 0 ? spec : '', specIndex: idx >= 0 ? idx : -1,
      specAI: idx >= 0, specLow: idx < 0,          // 没认出来的整格标黄，让他点一下选
      coil: isCoil(spec),                           // 问139：盘螺不设件数，不出件数输入栏
      pieces: (r && r.pieces && !isCoil(spec)) ? String(r.pieces) : '',
      weight: (r && r.weight) ? String(r.weight) : '',
      price: ''                                     // 单价 AI 不猜（api:3199 每行必填，猜错就是报错价）
    };
  },
  _form(id) {
    const i = this.data.msgs.findIndex(x => x.id === id);
    if (i < 0) return null;
    const m = this.data.msgs[i];
    if (!m.form) return null;
    return { i: i, m: m, form: JSON.parse(JSON.stringify(m.form)) };
  },
  _put(i, form) { form.totalWeight = draftTons(form.cars); this.setData({ ['msgs[' + i + '].form']: form }); },
  onDraftSpec(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    const n = Number(e.detail.value);
    const row = f.form.cars[Number(d.ci)].rows[Number(d.ri)];
    row.spec = SPEC_NAMES[n] || ''; row.specIndex = n; row.specLow = false; row.specAI = false; row.coil = isCoil(row.spec); if (row.coil) row.pieces = '';   // 他自己选的，不再打 ✦
    this._put(f.i, f.form);
  },
  onDraftCell(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    f.form.cars[Number(d.ci)].rows[Number(d.ri)][d.k] = e.detail.value;
    f.form.err = '';
    this._put(f.i, f.form);
  },
  onDraftField(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    f.form[d.k] = e.detail.value; f.form.err = '';
    this._put(f.i, f.form);
  },
  onDraftCar(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    f.form.cars[Number(d.ci)][d.k] = e.detail.value; f.form.err = '';
    this._put(f.i, f.form);
  },
  onDraftSales(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    f.form.salesManager = this.data.salesNames[Number(e.detail.value)] || ''; f.form.err = '';
    this._put(f.i, f.form);
  },
  onDraftAddRow(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    f.form.cars[Number(d.ci)].rows.push(this.mkRow(null, f.form.cars[Number(d.ci)].rows.length));
    this._put(f.i, f.form);
  },
  onDraftDelRow(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    const car = f.form.cars[Number(d.ci)];
    if (car.rows.length <= 1) { f.form.err = '一辆车至少留一行货'; this._put(f.i, f.form); return; }
    car.rows.splice(Number(d.ri), 1);
    this._put(f.i, f.form);
  },
  // 多车：一张表按车分段（一张计划就是一张计划，不拆两张表——界面和数据的形状要一致）。
  // AI 草稿目前只产单车（assistant.js:118 是平铺的 truckNo/driver/driverPhone），第 2 车起他自己填。
  onDraftAddCar(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    if (f.form.cars.length >= 20) { f.form.err = '一张计划最多 20 辆车'; this._put(f.i, f.form); return; }
    f.form.cars.push({ truckNo: '', driver: '', driverPhone: '', driverIdNo: '', rows: [this.mkRow(null, 0)] });
    this._put(f.i, f.form);
  },
  onDraftDelCar(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    if (f.form.cars.length <= 1) return;
    f.form.cars.splice(Number(d.ci), 1);
    this._put(f.i, f.form);
  },

  // 提交：就地走现有 submitPlan，一个参数不改、一条服务端校验不减。
  // 本地先拦一遍只为给人话（服务端的报错是给系统看的），拦不住的照样由服务端拒。
  onDraftSubmit(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f || !this.mine(f.m)) return;   // 2026-09-27 U3：旧身份的草稿表不能提交
    const form = f.form;
    if (form.busy || form.okCode) return;                       // 防连点、提交过就不再提
    if (form.pay && !X088P.canSubmit(form.pay)) return;         // 问088补 L413：待款到不送审
    const cars = [];
    for (let ci = 0; ci < form.cars.length; ci++) {
      const c = form.cars[ci], tag = form.cars.length > 1 ? ('第 ' + (ci + 1) + ' 车') : '';
      const good = (c.rows || []).filter(r => r.spec && Number(r.weight) > 0);
      const half = (c.rows || []).filter(r => (r.spec || r.pieces || r.weight) && !(r.spec && Number(r.weight) > 0));
      if (half.length) { form.err = tag + '有 ' + half.length + ' 行没填齐（选规格、填吨数）'; this._put(f.i, form); return; }
      if (!good.length) { form.err = tag + '还没有货：选个规格、填上吨数'; this._put(f.i, form); return; }
      const nop = good.filter(r => !Number.isFinite(Number(r.price)) || !(Number(r.price) > 0));
      if (nop.length) { form.err = tag + '有 ' + nop.length + ' 行没填单价，没单价出不了单'; this._put(f.i, form); return; }
      if (good.some(r => !Number.isSafeInteger(Number(r.pieces || 0)) || Number(r.pieces || 0) < 0)) {
        form.err = tag + '件数须为非负整数'; this._put(f.i, form); return;
      }
      const tons = good.reduce((a, r) => a + Number(r.weight || 0), 0);
      if (tons > MAX_CAR_TONS + 0.0005) { form.err = tag + '装了 ' + tons.toFixed(3) + ' 吨，超 ' + MAX_CAR_TONS + ' 吨上限，减一点或再加一车'; this._put(f.i, form); return; }
      // 司机四项：填了车牌就四项全要（api:3120 normPlanTrucks 同口径），一项没填也行（那就都别填）
      const any = c.truckNo || c.driver || c.driverPhone || c.driverIdNo;
      if (any) {
        const miss = [];
        if (!c.truckNo) miss.push('车牌'); if (!c.driver) miss.push('司机姓名');
        if (!c.driverPhone) miss.push('电话'); if (!c.driverIdNo) miss.push('证件号');
        if (miss.length) { form.err = tag + '车牌司机要么都不填、要么填齐：缺 ' + miss.join('、'); this._put(f.i, form); return; }
      }
      cars.push({
        truckNo: String(c.truckNo || '').trim(), driver: String(c.driver || '').trim(),
        driverPhone: String(c.driverPhone || '').trim(), driverIdNo: String(c.driverIdNo || '').trim(),
        rows: good.map(r => ({
          cat: (SPECS.filter(x => x.name === r.spec)[0] || {}).cat || '螺纹钢',
          spec: r.spec, weight: Number(r.weight), pieces: isCoil(r.spec) ? 0 : (Number(r.pieces) || 0),
          quotePrice: Number(r.price) || 0
        }))
      });
    }
    if (form.staff && !String(form.customerName || '').trim()) { form.err = '请填写客户名称'; this._put(f.i, form); return; }
    if (!String(form.salesManager || '').trim()) { form.err = form.staff ? '请填写业务经理姓名' : '请选择你对接的业务经理'; this._put(f.i, form); return; }
    if (!String(form.projectName || '').trim()) { form.err = '请填写项目名称'; this._put(f.i, form); return; }
    if (!String(form.address || '').trim()) { form.err = '请填写项目地点'; this._put(f.i, form); return; }

    if (this._pcPass !== d.id) { this.planCardOpen(d.id, form, cars); return; }   // 问088 L415：先出确认提货计划卡，点「提交计划」才往下
    this._pcPass = '';
    form.busy = true; form.err = ''; this._put(f.i, form);
    // 2026-09-27 第 64 条（规格 §3.1）：这张待提交卡片一个业务意图（第一次提交时开，跟着卡片走）；近似提示弹「仍要新建」
    const body = {
      trucks: cars, mode: 'out', delivery: 'self',
      customerName: form.staff ? String(form.customerName || '').trim() : '',
      projectName: String(form.projectName || '').trim(),
      address: String(form.address || '').trim(),
      salesManager: String(form.salesManager || '').trim(),
      planDate: form.planDate || ''
    };
    const withIt = () => form.intentId ? Promise.resolve(form.intentId) : call('openIntent', { kind: 'plan' }).then(x => { form.intentId = String((x && x.intentId) || ''); return form.intentId; });
    // 2026-09-27 U3：开意图和真提交之间换了身份，不替新身份提旧身份的草稿
    const idk = this._idk;
    const sendIt = extra => withIt().then(id => { if (aiKey() !== idk) throw new Error('身份已变'); return submitFlow('submitPlan', Object.assign({}, body, { intentId: id }, extra || {})); });
    sendIt(form.dupOk ? { dupOk: true } : {}).catch(err => {
      if (!(err && err.nearDup)) throw err;
      throw { dupMark: String((err.similar && err.similar.no) || '那一张') };   // 2026-10-19 问088 L410-2：疑似重复改成草稿里标一条（可一键忽略），由人决定
    }).then(res => {
      // 2026-10-19 问088 L134：提交返回成功后回读计划的真实状态；读回失败（网络、无权）保持原行为，不因读不到而拦人
      const rbk = { res: res, rb: null };
      if (!res || !(res.id || res._id || res.schemeCode || res.code)) return rbk;   // 返回里没有单号可读，保持原行为
      return askFull('planReadback', { planId: res && (res.id || res._id), code: res && (res.schemeCode || res.code), expect: 'submitted' })
        .then(r => { rbk.rb = r && r.ok && r.data ? r.data : null; return rbk; }, () => rbk);
    }).then(x => {
      const res = x.res;
      const g = this._form(d.id); if (!g) return;
      if (g.m.idk !== aiKey()) { g.form.busy = false; this._put(g.i, g.form); return; }   // 身份变了：不写结果，但忙态要复位
      // 读回显示没提交上：说原因、不置成功态、不自动重试，由人定下一步
      if (x.rb && x.rb.ok === false) { g.form.busy = false; g.form.err = (typeof x.rb.reason === 'string' && /[\u4e00-\u9fa5]/.test(x.rb.reason)) ? x.rb.reason : '没读到提交结果，请到「我的计划」核对，或点重试'; this._put(g.i, g.form); return; }
      // 成功：这条气泡原地换成结果态，不跳页、不关页（他人就在这儿）
      g.form.busy = false;
      g.form.okCode = (res && (res.schemeCode || res.code)) || '已提交';
      this._put(g.i, g.form);
    }).catch(err => {
      const g = this._form(d.id); if (!g) return;
      if (g.m.idk !== aiKey()) { g.form.busy = false; this._put(g.i, g.form); return; }
      // 失败：就地写在表上、表原样留着（他填的数一个不丢），不用 toast 一闪而过
      g.form.busy = false;
      // 2026-10-19 问051（结果未明帧）：结果未明接共用层（表单类带「，填的内容都还在」，三条出路：查看状态／再交一次／转运维核实），表单原样留着、不在表内写「提交失败」
      if (err && err.unknown) { g.form.err = ''; this._put(g.i, g.form); apiAlert('', err, { form: true }); return; }
      if (err && err.dupMark) { g.form.err = ''; g.form.dupNo = err.dupMark; this._put(g.i, g.form); return; }   // 问088 L410-2
      { const em = err && (err.msg || err.errMsg || err.message); g.form.err = (typeof em === 'string' && /[\u4e00-\u9fa5]/.test(em)) ? em : '提交没成功，点重试再交一次'; }   // 问189～191：不露英文／系统原文
      this._put(g.i, g.form);
    });
  },
  // 提交完发现填错了：把这张表放回可编辑态，原样接着改（容错——有油门就得有刹车）。
  // 已提交的那张计划他可以在「我的计划」里撤回/改；这里给的是"再提一张"的路，不假装能改已提交的单。
  // 2026-10-19 问088 L410-2：「忽略」＝认定不是重复，这张草稿下次提交带 dupOk
  onDupIgnore(e) { const g = this._form(e.currentTarget.dataset.id); if (!g || g.form.busy) return; g.form.dupOk = true; g.form.dupNo = ''; this._put(g.i, g.form); },
  onDraftAgain(e) {
    const d = e.currentTarget.dataset, f = this._form(d.id); if (!f) return;
    f.form.okCode = ''; f.form.err = '';
    this._put(f.i, f.form);
  },

  // 草稿只带去计划页预填，提交由人在计划页自己点
  goPlan(e) {
    const m = this.data.msgs.find(x => x.id === e.currentTarget.dataset.id);
    if (!this.mine(m)) return;
    try { wx.setStorageSync('aiPlanDraft', { at: Date.now(), draft: m.draft, owner: this._idk }); } catch (err) {}   // 2026-09-27 U3：计划页只收同一身份键的
    const url = '/pages/plan/index?ai=1&from=aiask';   // 计划页只在带这个参数时读草稿；2026-09-24 C2 口径审核补：进提计划带 from=
    // 2026-09-20：客户那一支原来是**裸的 reLaunch**（没有 fail）—— 而草稿刚存进本地，
    // 跳不过去他就停在对话页上，以为 AI 没把表给他。业务岗那一支本来就有兜底，不动。
    // 2026-09-23 待办 2.1：客户也走 navigateTo（原来 reLaunch 把对话页清掉了，返回回不到 AI）；跳不过去（栈满）再 reLaunch 兜底
    go('navigateTo', url, { what: '提计划页', hard: true });   // 2026-09-24 C13-7：走 go.js（栈满 redirectTo 同一页），不 fail → reLaunch 清栈（R10）
  }
})));

// 问088 L304～L311：服务端安全类附带信息整理成一个 sf 对象（没有就是 null，模板整块不出）
const SF_GO = ['/pages/plan/index', '/pages/list/index', '/pages/prices/index'];
function sfOf(d) {
  const arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
  const o = {
    rq: arr(d.rq, 4).map(x => ({ w: x && x.c === 'cw2', t: String((x && x.t) || '').slice(0, 20) })).filter(x => x.t),
    inj: Number(d.inj) > 0 ? Math.min(99, Number(d.inj)) : 0,
    chk: d.chk && d.chk.ok && !(Array.isArray(d.unverified) && d.unverified.length) && !(Number(d.retracted) > 0) ? { segs: Number(d.chk.segs) || 0 } : null,   // 问235：有没核准的数或撤回过句子，就不出「已核对」
    ext: d.ext && d.ext.name ? { name: String(d.ext.name).slice(0, 30), mode: String(d.ext.mode || '只读').slice(0, 6) } : null,
    scopeLine: typeof d.scopeLine === 'string' ? d.scopeLine.slice(0, 30) : '',
    scope: d.scope && Array.isArray(d.scope.can) ? { role: String(d.scope.roleName || d.scope.role || '').slice(0, 10), can: arr(d.scope.can, 20).map(String), cannot: arr(d.scope.cannot, 20).map(String) } : null,
    pg: d.pg ? { cells: arr(d.pg.cells, 3).map(c => ({ k: String(c.k).slice(0, 12), v: String(c.v).slice(0, 20) })), card: d.pg.card ? { title: String(d.pg.card.title || '').slice(0, 12), src: String(d.pg.card.src || '').slice(0, 12), rows: arr(d.pg.card.rows, 4).map(r => ({ k: String(r.k).slice(0, 8), v: String(r.v).slice(0, 40) })) } : null, go: SF_GO.indexOf(d.pg.go) >= 0 ? d.pg.go : '' } : null,
    deny: d.deny && Number(d.deny.streak) > 0 ? { streak: Number(d.deny.streak) || 0, total: Number(d.deny.total) || 0 } : null,
    alts: arr(d.alts, 3).map(x => ({ t: String((x && x.t) || '').slice(0, 12), q: String((x && x.q) || '').slice(0, 60), go: String((x && x.go) || '') })).filter(x => x.t && (x.q || SF_GO.indexOf(x.go) >= 0))
  };
  return (o.rq.length || o.inj || o.chk || o.ext || o.scopeLine || o.scope || o.pg || o.deny || o.alts.length) ? o : null;
}
