// AI 贸易 · 详情的岗位块（2026-10-04 待办 T07；审核 10-04 依据用户已通过的 22 号预览扩，照规格名的先例）：
// 预览里业务经理的客户块、物采的方案约束、库管的核实项、客户的订单块、运维的诊断块——回包原来没有的字段在这里补。
// 规则：只给对应岗位本人；取不到的写「—」，不造数据；读业务单据一律只读、按本人名下／本公司取；全程 try/catch，读不到不影响详情主体。
'use strict';
const store = require('./store');
const view = require('./view');
const DASH = '—';
const isI = n => typeof n === 'number' && Number.isSafeInteger(n);
const txt = (v, n) => typeof v === 'string' && v.trim().length > 0 && v.length <= (n || 40) && !/[\u0000-\u001f{}<>]/.test(v) ? v.trim() : DASH;
const md = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.slice(5) : DASH);
const tons = m => (isI(m) && m >= 0 ? view.fmt('milli', m) : DASH);
const row = (k, label, display, extra) => Object.assign({ k: k, label: label, display: display }, extra || {});
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

async function planOf(cs) {
  const id = cs && cs.primaryBusinessRef;
  if (typeof id !== 'string' || !ID_RE.test(id)) return null;
  try { return await store.biz.findOne('plans', { _id: id }); } catch (e) { return null; }
}
const firstRow = p => (p && Array.isArray(p.rows) && p.rows[0] && typeof p.rows[0] === 'object' ? p.rows[0] : null);
const mine = (actor, p) => !!p && typeof p.salesOpenid === 'string' && p.salesOpenid.length > 0 && p.salesOpenid === actor.currentOpenid;

async function sales(actor, task, cs, ex, sources) {
  const p = await planOf(cs), ok = mine(actor, p) ? p : null;   // 客户名只给本人名下的计划
  const r = firstRow(ok);
  let last = DASH, qty = DASH;
  if (ok && typeof ok.companyKey === 'string' && ok.companyKey && ok.companyKey.charAt(0) !== '#') {
    try {   // 最近成交日、成交吨数：只算本人名下这一个客户的已出库订单（先数单数，超过 100 单就写「—」，只做显示）
      const where = { companyKey: ok.companyKey, salesOpenid: actor.currentOpenid, mode: 'out' };
      if (!(await store.biz.count('orders', where) <= 100)) throw new Error('TOO_MANY');   // 10-04 审核裁定：超过 100 单不算偏小的数，最近成交日、成交吨数都写「—」（store 单次最多读 100 行，所以先数）
      const os = await store.biz.list('orders', where, 100);
      let day = '', sum = 0, n = 0;
      os.forEach(o => { if (!o || o.voided === true || typeof o.date !== 'string' || !Array.isArray(o.items)) return; n++; if (o.date > day) day = o.date; o.items.forEach(it => { const w = Number(it && it.weight); if (isFinite(w) && w > 0) sum += Math.round(w * 1000); }); });
      if (n) { last = md(day); qty = tons(sum); }
    } catch (e) { /* 读不到写「—」 */ }
  }
  const q = r ? Math.round(Number(r.weight) * 1000) : NaN;
  // 2026-10-09 22号定稿「客户从授权名单里选」：候选只取本人名下计划里的客户（salesOpenid＝本人，最多 20 家）；提交时 writes 再按本人名下重算
  const custOpts = [];
  try {
    const ps = await store.biz.list('plans', { salesOpenid: actor.currentOpenid }, 100);
    ps.filter(x => !(x && x.stockOwner)).forEach(x => { const k = x && x.companyKey, n = x && txt(x.company || x.companyName); if (typeof k === 'string' && k && k.length <= 60 && k.charAt(0) !== '#' && n !== DASH && custOpts.length < 20 && !custOpts.some(c => c.key === k)) custOpts.push({ key: k, name: n }); });
  } catch (e) { /* 读不到：客户行不出可选项 */ }
  return { cust: [row('own', '客户归属', '你'), row('last', '最近成交日', last), row('deal', '成交吨数', qty)],
    rows: [row('customer', '客户', ok ? txt(ok.company || ok.companyName) : DASH, custOpts.length ? { edit: true, pick: 'cust' } : {}), row('spec', '规格', ex.view.specName || DASH), row('qty', '吨数', isI(q) && q > 0 ? tons(q) : DASH, { edit: true }),
      row('day', '需要日期', ok ? md(ok.neededBy) : DASH, { edit: true }), row('price', '意向价（非报价）', DASH)],
    custOpts: custOpts,
    pre: { cust: ok && custOpts.some(c => c.key === ok.companyKey) ? ok.companyKey : '', qty: isI(q) && q > 0 ? String(q / 1000) : '', day: ok && /^\d{4}-\d{2}-\d{2}$/.test(String(ok.neededBy || '')) ? ok.neededBy : '' },
    plan: sources.filter(s => s.kind === 'plan')[0] || null };
}

function purchase(actor, task, cs, ex, sources) {
  const pick = (field) => { for (const s of ex.view.scenarios) { const f = s.facts.filter(x => x.field === field)[0]; if (f) return f.display; } return DASH; };
  return { limits: [row('q', '数量上限', pick('quantityMilli')), row('p', '单价上限', pick('maxBuyPriceFenPerTon'))], origin: sources[0] || null };
}

async function keeper(actor, task, cs, ex, sources) {
  const lay = ex.view.facts.filter(f => f.field === 'layerMilli')[0];
  let ref = DASH, wh = DASH;
  if (typeof cs.primaryBusinessRef === 'string' && ID_RE.test(cs.primaryBusinessRef) && sources.length) {
    try {
      const o = await store.biz.findOne('orders', { _id: cs.primaryBusinessRef });
      if (o && typeof o.orgUnit === 'string' && o.orgUnit && o.orgUnit === actor.orgUnit) { ref = txt(o.no || o.orderNo || o.sn); wh = txt(o.warehouse); }   // 10-04 审核裁定：原单的单位要和库管所在单位一致，别的单位的单号不给；10-09 库房取同一张原单的库房（同一判据）
    } catch (e) { /* 写「—」 */ }
  }
  return { rows: [row('spec', '规格', ex.view.specName || DASH), row('wh', '库房', wh), row('sys', '系统数量', lay ? lay.display : DASH), row('ref', '原单', ref, sources[0] ? { route: sources[0].route } : {})] };
}

const PSTAT = { pending: '审核中', approved: '已通过', locked: '已锁定', rejected: '已驳回', returned: '已退回' };
async function guest(actor, task, cs, ex) {
  const p = await planOf(cs);
  if (!p || typeof p.companyKey !== 'string' || !actor.companyKey || p.companyKey !== actor.companyKey) return { order: [row('st', '订单状态', DASH), row('pos', '当前岗位', DASH), row('next', '你的下一步', DASH)], progress: [] };
  const back = p.status === 'rejected' || p.status === 'returned';   // 只有被退回／驳回的才轮到客户自己
  const days = Math.max(0, Math.floor((Date.now() - Date.parse(task.createdAt || '')) / 86400e3));
  const subm = typeof p.date === 'string' ? md(p.date) : DASH;
  // 10-04 审核裁定：按计划现有状态映射（映射表见 06）；映射不了写「—」，不造数据
  const pos = back ? '你' : p.status === 'pending' ? '业务经理' : p.status === 'approved' ? '库管' : DASH;
  const next = back ? '补充后重新提交' : p.status === 'pending' ? '等待业务经理审核' : p.status === 'approved' ? (md(p.neededBy) !== DASH ? '提货日 ' + md(p.neededBy) : '等待提货') : DASH;
  return { order: [row('st', '订单状态', PSTAT[p.status] || DASH), row('pos', '当前岗位', pos), row('next', '你的下一步', next)],
    progress: [{ t: '已提交', sub: subm }].concat(back ? [{ t: '等你补充', sub: isFinite(days) ? '已等 ' + days + ' 天' : '' }] : []) };
}

async function admin(actor, task, cs) {
  const tf = ((await store.getDoc(store.trade('ai_trade_versions'), require('./ids').versionId(task.caseId, cs.currentVersion)).catch(() => null)) || {}).facts;
  const trig = (tf && tf.trigger) || {};
  let scan = null, send = null;
  try { scan = await store.getDoc(store.trade('ai_trade_runs'), 'RUN_scan'); send = await store.getDoc(store.trade('ai_trade_runs'), 'RUN_send'); } catch (e) { /* 写「—」 */ }
  const sentAt = send && typeof send.lastCompletedAt === 'string' ? send.lastCompletedAt.slice(5, 16).replace('T', ' ') : '';
  return { diag: [row('run', 'runid', scan ? 'RUN_scan' : DASH), row('cat', '类别', txt(trig.code)), row('src', '源完整性', txt(trig.source)),
    row('retry', '重试', scan && scan.state ? (scan.state === 'running' ? '进行中' : '已重试') : DASH), row('send', '发送', send ? (sentAt ? '已发送 ' + sentAt : '未发送') : DASH)] };
}

// 2026-10-09 22号定稿「分公司／科室领导」帧：本单位汇总三格＋按库龄三行。只用单位领导投影里已有的事实（可售量、库龄档），
// 投影不给单位领导最老层天数、距上次出库天数，也没有分档吨数——这些写「—」，不造数据
function unit(actor, task, cs, ex) {
  const f = k => ex.view.facts.filter(x => x.field === k)[0];
  const av = f('availableMilli') || f('layerMilli') || f('physicalMilli'), ab = f('ageBand');
  return { sum: [row('stock', '本单位在库', av ? av.display : DASH), row('age', '库龄', ab ? ab.display : DASH), row('out14', '近 14 天出库', DASH)],
    bands: [row('b60', '60 天以上', DASH), row('b30', '30–59 天', DASH), row('b0', '30 天内', DASH)],
    prog: [{ t: '等你决定', sub: (function () { const n = Math.floor((Date.now() - Date.parse(task.createdAt || '')) / 86400e3); return isFinite(n) && n >= 0 ? '已等 ' + n + ' 天' : ''; })() }] };
}

// 返回该岗位自己的块；非这些岗位、或任务种类对不上返回 null
async function roleViewOf(actor, task, cs, ex, sources) {
  try {
    if (actor.role === 'sales' && task.taskKind === 'verify') return await sales(actor, task, cs, ex, sources);
    if (actor.role === 'purchase' && task.taskKind === 'quote') return purchase(actor, task, cs, ex, sources);
    if (actor.role === 'keeper' && task.taskKind === 'verify') return await keeper(actor, task, cs, ex, sources);
    if (actor.role === 'guest' && task.taskKind === 'verify') return await guest(actor, task, cs, ex);
    if (actor.role === 'boss' && task.taskKind === 'decide' && view.viewRole(actor) === 'unit') return unit(actor, task, cs, ex);
    if (actor.role === 'admin' && task.taskKind === 'diagnose') return await admin(actor, task, cs);
  } catch (e) { console.error('[aitrade] roleview', e && e.message); }
  return null;
}
module.exports = { roleViewOf: roleViewOf };
