// d750 状态迁移图一致性（R2，2026-10-04）
// 静态解析 cloudfunctions 里所有 status 写点，跟 docs/全局状态迁移图-20261004.md 的 mermaid 边比对：
//   图漏：代码有、图里没有的迁移（目标态＋动作＋原态都对不上）
//   图多：图里有、代码里找不到写点的边
//   动态：status 是变量、解析不出的写点（列出来，不计失败）
//   岗位提示：permtable 规则里有、图上该动作的岗位标注没写到的岗位（不计失败）
// 只读源码，不连库、不跑云函数。用法：perl -e 'alarm 300; exec @ARGV' node lab/d750_state_graph_consistency.js
'use strict';
const fs = require('fs');
const path = require('path');
const S = require('./r2scan');
const ROOT = S.ROOT;
const DOC = path.join(ROOT, 'docs/全局状态迁移图-20261004.md');
const API = 'cloudfunctions/api/index.js';

// ---------- 1. 读图 ----------
function parseDoc() {
  const txt = fs.readFileSync(DOC, 'utf8');
  const g = {};
  const re = /<!-- coll: ([\w]+) -->\s*```mermaid\n([\s\S]*?)```/g; let x;
  while ((x = re.exec(txt))) {
    const coll = x[1]; g[coll] = [];
    x[2].split('\n').forEach(function (l, i) {
      const m = /^\s*(\[\*\]|\w+)\s*-->\s*(\w+)\s*:\s*(.*)$/.exec(l);
      if (!m) return;
      const lab = m[3];
      const k = lab.indexOf('〔');
      const acts = (k >= 0 ? lab.slice(0, k) : lab).split('/').map(function (s) { return s.trim(); }).filter(Boolean);
      const roles = k >= 0 ? lab.slice(k + 1, lab.lastIndexOf('〕')) : '';
      g[coll].push({ from: m[1], to: m[2], acts: acts, roles: roles, raw: l.trim(), hit: false });
    });
  }
  const nc = /<!-- orders-nochange: ([^>]*) -->/.exec(txt);
  return { g: g, noChange: nc ? nc[1].trim().split(/\s+/) : [] };
}

// ---------- 2. 代码写点 ----------
const D = S.dispatch(API);
const ALIAS = { holdInbound: ['addOrder'] };   // index.js:16678 `action === 'addOrder' && mode==='in'` 走 holdInbound，dispatch 扫不到带条件的分支
function actsOf(w) {
  if (w.file === API) return D.actionsOf(w.fn).concat(ALIAS[w.fn] || [], [w.fn]);
  const cf = w.file.split('/')[1];
  return [cf + ':' + w.fn, w.fn];
}
// 解析不出字面量的目标态：人工对照（每条写明依据）
const DYN = {
  'actResubmitPlan:back': { to: ['customer_submitted', 'pending'], why: "index.js:6954 const back = guest ? 'customer_submitted' : 'pending'" }
};

const files = S.listFiles();
const writes = [];
files.forEach(function (f) { S.scanFile(f).writes.forEach(function (w) { writes.push(w); }); });

const GENERIC = ['plans', 'requests', 'users', 'diff_cases', 'inbound_holds', 'reqVerify'];
const code = {};   // coll → [{from:[]|null, to, acts, at, method}]
const dyn = [];
function push(coll, e) { (code[coll] = code[coll] || []).push(e); }

writes.forEach(function (w) {
  if (GENERIC.indexOf(w.coll) < 0 || !w.status.length) return;
  const isAdd = w.method === 'add' || w.method === 'set';
  const from = isAdd ? ['[*]'] : (w.from && w.from.lits && w.from.lits.length ? w.from.lits : null);
  w.status.forEach(function (s) {
    let tos = s.lits;
    if (!tos.length) {
      const k = w.fn + ':' + String(s.expr || '').trim();
      if (DYN[k]) tos = DYN[k].to;
      else { dyn.push(w.coll + ' ' + w.file + ':' + w.line + ' ' + w.fn + ' status=' + s.expr); return; }
    }
    tos.forEach(function (t) { push(w.coll, { from: from, to: t, acts: actsOf(w), at: w.file + ':' + w.line + ' ' + w.fn, isAdd: isAdd }); });
  });
});

// ---- customer_stock_jobs：CUST.transition 调用点 × FLOW 表 ----
const PT = require(path.join(ROOT, 'cloudfunctions/api/permtable.js'));
const CS_SRC = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/custstock.js'), 'utf8');
const FLOW = {};
(function () {
  const blk = /const FLOW = \{([\s\S]*?)\n\};/.exec(CS_SRC)[1];
  const re = /'(in|out)\|(\w+)\|(\w+)':\s*'(\w+)'/g; let x;
  while ((x = re.exec(blk))) FLOW[x[1] + '|' + x[2] + '|' + x[3]] = { dir: x[1], from: x[2], act: x[3], to: x[4] };
})();
const INIT = (function () {
  const m = /function initialStatus[\s\S]*?\n\}/.exec(CS_SRC)[0];
  const out = []; const re = /return '(\w+)'/g; let x; while ((x = re.exec(m))) out.push(x[1]); return out;
})();
function ptStates(kind, acts) {
  const st = new Set(); let found = false;
  PT.RULES.forEach(function (r) { if (r.kind === kind && acts.indexOf(r.action) >= 0) { found = true; r.states.forEach(function (s) { st.add(s); }); } });
  return found ? [...st] : null;
}
const API_SRC = fs.readFileSync(path.join(ROOT, API), 'utf8');
const API_M = S.mask(API_SRC);
const API_FNS = S.functions(API_M);
function fnAt(idx) { let best = null; API_FNS.forEach(function (f) { if (f.name && f.start <= idx && idx < f.end && (!best || f.start > best.start)) best = f; }); return best; }
(function () {
  const re = /CUST\.transition\(([^,;]*?),\s*(?:'(\w+)'|(\w[\w.]*)),\s*([^)]*)\)/g; let x;
  while ((x = re.exec(API_SRC))) {
    const line = S.lineOf(API_SRC, x.index);
    const pre = API_SRC.slice(Math.max(0, x.index - 14), x.index);
    if (/prevState:\s*$/.test(pre)) continue;   // index.js 上传凭证（异常中）只改 prevState，不改 status
    const f = fnAt(x.index); const fn = f ? f.name : '';
    const acts = D.actionsOf(fn).concat([fn]);
    const FA = new Set(Object.keys(FLOW).map(function (k) { return FLOW[k].act; }).concat(['resolve']));
    const fas = (x[4].match(/'(\w+)'/g) || []).map(function (q) { return q.slice(1, -1); }).filter(function (a) { return FA.has(a); });
    if (!fas.length) { dyn.push('customer_stock_jobs ' + API + ':' + line + ' ' + fn + ' transition 动作是变量'); continue; }
    for (const flowAct of fas) {
    let froms;
    if (x[2]) froms = [x[2]];
    else {
      const ps = ptStates('custstock', acts);
      froms = ps || null;
    }
    if (x[3] && x[3] !== 'j.status' && x[3] !== 'x.status') {
      // 变量原态（如 pauseCancel 的 w0 = keeper_confirm 时先 returnWenxi）：把能经一步 FLOW 到达该原态的也算进来
      const ext = new Set(froms || []);
      Object.keys(FLOW).forEach(function (k) { const e = FLOW[k]; if ((froms || []).indexOf(e.to) >= 0 && e.act === 'returnWenxi') ext.add(e.from); });
      froms = [...ext];
    }
    if (flowAct === 'resolve') {
      const ok = ptStates('custstock', ['markCustException']) || [];
      Object.keys(FLOW).forEach(function (k) { const e = FLOW[k]; if (e.act === 'markException' && ok.indexOf(e.from) >= 0) push('customer_stock_jobs', { from: ['exception'], to: e.from, acts: acts, at: API + ':' + line + ' ' + fn + ' resolve' }); });
      continue;
    }
    let n = 0;
    Object.keys(FLOW).forEach(function (k) {
      const e = FLOW[k]; if (e.act !== flowAct) return;
      if (froms && froms.indexOf(e.from) < 0) {
        // 变量原态 w0：pauseCancel 在 keeper_confirm 时先 returnWenxi 再 cancelAgreed，整体是 keeper_confirm → canceled
        return;
      }
      n++;
      push('customer_stock_jobs', { from: [e.from], to: e.to, acts: acts, at: API + ':' + line + ' ' + fn + ' FLOW ' + e.dir + '|' + e.from + '|' + flowAct });
    });
    if (x[3] === 'w0') {   // index.js pauseCancel：const w0 = keeper_confirm ? transition(returnWenxi) : j.status; next = transition(w0,'cancelAgreed')
      push('customer_stock_jobs', { from: ['keeper_confirm'], to: 'canceled', acts: acts, at: API + ':' + line + ' ' + fn + ' 复合 returnWenxi→cancelAgreed' });
    }
    if (!n && x[3] !== 'w0') dyn.push('customer_stock_jobs ' + API + ':' + line + ' ' + fn + ' transition(' + flowAct + ') 没对上 FLOW');
    }
  }
  // 字面量写点（不经 transition 的）
  const csStates = new Set(['applying', 'pending_approval', 'keeper_export', 'wenxi_pending', 'keeper_confirm', 'completed', 'rejected', 'canceled', 'exception']);
  writes.forEach(function (w) {
    if (w.coll !== 'customer_stock_jobs' || !w.status.length) return;
    w.status.forEach(function (s) {
      if (/CUST\.transition/.test(s.expr || '')) return;   // 经状态机的另算（上面）
      if (!s.lits.length && /CUST\.initialStatus/.test(s.expr || '')) {
        INIT.forEach(function (t) { push('customer_stock_jobs', { from: ['[*]'], to: t, acts: actsOf(w), at: w.file + ':' + w.line + ' ' + w.fn + ' initialStatus', isAdd: true }); });
        return;
      }
      s.lits.filter(function (t) { return csStates.has(t); }).forEach(function (t) {
        const isAdd = w.method === 'add' || w.method === 'set';
        const from = isAdd ? ['[*]'] : (w.from && w.from.lits && w.from.lits.length ? w.from.lits : null);
        push('customer_stock_jobs', { from: from, to: t, acts: actsOf(w), at: w.file + ':' + w.line + ' ' + w.fn + ' 字面量', isAdd: isAdd });
      });
    });
  });
})();

// ---- unit_stock_jobs：transition(j,me,X) × revision(j,e,[...]) × action 块 ----
(function () {
  const U = 'cloudfunctions/api/unitstock.js', C = 'cloudfunctions/api/unitstock-contract.js';
  const us = fs.readFileSync(path.join(ROOT, U), 'utf8');
  const US_ST = new Set(['purchase_check', 'keeper_confirm', 'returned', 'pending_approval', 'keeper_export', 'wenxi_pending', 'completed', 'rejected', 'canceled']);
  const lits = function (s) { const o = []; const re = /'(\w+)'/g; let x; while ((x = re.exec(s))) if (US_ST.has(x[1])) o.push(x[1]); return o; };
  // 起单
  const sub = /status:direction==='in'\?'(\w+)':'(\w+)'/.exec(us);
  if (sub) {
    push('unit_stock_jobs', { from: ['[*]'], to: sub[1], acts: ['submitUnitIn'], at: U + ':' + S.lineOf(us, sub.index) + ' submit' });
    push('unit_stock_jobs', { from: ['[*]'], to: sub[2], acts: ['submitUnitOut'], at: U + ':' + S.lineOf(us, sub.index) + ' submit' });
  } else dyn.push('unit_stock_jobs 起单状态没解析到');
  // 主流程
  const re = /transition\(j,me,([^;]*?)(?:,[^,;]*)?\);/g; let x;
  while ((x = re.exec(us))) {
    if (/function transition/.test(us.slice(Math.max(0, x.index - 10), x.index))) continue;
    const before = us.slice(0, x.index);
    // 最近的 action 块头：if(action==='A'||action==='B') / else if(...)
    const heads = [...before.matchAll(/(?:if|else if)\s*\(\s*((?:action==='\w+'\s*\|\|\s*)*action==='\w+')\s*\)/g)];
    const h = heads[heads.length - 1];
    const acts = h ? (h[1].match(/'(\w+)'/g) || []).map(function (q) { return q.slice(1, -1); }) : [];
    const revs = [...before.slice(h ? h.index : 0).matchAll(/revision\(j,e,([^;]*?)\);/g)];
    const from = revs.length ? lits(revs[revs.length - 1][1]) : null;
    const arg = x[1];
    let tos = lits(arg);
    if (!tos.length) { dyn.push('unit_stock_jobs ' + U + ':' + S.lineOf(us, x.index) + ' transition(' + arg + ')'); continue; }
    // 方向限定：action 名带 In/Out 的只取同向原态（revision 三元两支都会被取到）
    tos.forEach(function (t) { push('unit_stock_jobs', { from: from, to: t, acts: acts, at: U + ':' + S.lineOf(us, x.index) }); });
  }
  // 合同扩展（关单 / 补拍 / 更正）
  const cs = fs.readFileSync(path.join(ROOT, C), 'utf8');
  const REQ = (/REQ_STATES\s*=\s*\[([^\]]*)\]/.exec(cs) || [, "'wenxi_pending','keeper_confirm','completed'"])[1];
  const reqStates = lits(REQ);
  const CF = { handle: ['proposeUnitClose', 'reviewUnitClose', 'proposeUnitRetake', 'reviewUnitRetake'], proposeRefix: ['confirmUnitOut'], reviewRefix: ['reviewUnitFix'] };
  const cm = S.mask(cs), cfns = S.functions(cm);
  const re2 = /transition\(j,me,([^;]*?),[^,;]*\);/g;
  while ((x = re2.exec(cs))) {
    let fn = ''; cfns.forEach(function (f) { if (f.name && f.start <= x.index && x.index < f.end && CF[f.name]) fn = f.name; });
    const acts = CF[fn] || [];
    const at = C + ':' + S.lineOf(cs, x.index) + ' ' + fn;
    let arg = x[1].trim();
    if (arg === 'next') { const d0 = /const next = ([^;]*);/.exec(cs.slice(0, x.index).split('\n').slice(-4).join('\n')); arg = d0 ? d0[1] : arg; }
    const tos = lits(arg);
    const self = /j\.status/.test(arg);
    const froms = fn === 'handle' ? reqStates : ['keeper_confirm', 'completed'];
    tos.forEach(function (t) { push('unit_stock_jobs', { from: froms, to: t, acts: acts, at: at }); });
    if (self) froms.forEach(function (s) { push('unit_stock_jobs', { from: [s], to: s, acts: acts, at: at + ' 不改态' }); });
    if (!tos.length && !self) dyn.push('unit_stock_jobs ' + at + ' transition(' + arg + ')');
  }
})();

// ---- orders：驱动字段写点 ----
const DRIVE = ['voided', 'exception', 'exported', 'ticketNo', 'wbConfirmed', 'wxStatus', 'wbWaived', 'saleSettleStatus', 'settleStatus', 'retakes'];
const orderActs = {};
writes.forEach(function (w) {
  if (w.coll !== 'orders') return;
  const ks = DRIVE.filter(function (k) { return w.keys.indexOf(k) >= 0; });
  if (!ks.length) return;
  const as = w.file === API ? D.actionsOf(w.fn).concat(ALIAS[w.fn] || []) : [w.file.split('/')[1] + ':' + w.fn];
  if (!as.length) as.push(w.fn);
  as.forEach(function (a) { (orderActs[a] = orderActs[a] || []).push(w.file + ':' + w.line + ' ' + w.fn + ' [' + ks.join(',') + ']'); });
});

// ---------- 3. 比对 ----------
const { g: G, noChange } = parseDoc();
const miss = [], extra = [], tips = [];
function inter(a, b) { return a.some(function (x) { return b.indexOf(x) >= 0; }); }
Object.keys(code).forEach(function (coll) {
  const edges = G[coll] || [];
  if (!G[coll]) miss.push(coll + '：图里没有这个集合');
  code[coll].forEach(function (c) {
    const ok = edges.filter(function (e) {
      if (e.to !== c.to || !inter(e.acts, c.acts)) return false;
      if (e.from === '[*]') return !c.from || c.from.indexOf('[*]') >= 0 || c.isAdd;
      if (c.isAdd) return false;
      return !c.from || c.from.indexOf(e.from) >= 0;
    });
    ok.forEach(function (e) { e.hit = true; });
    if (!ok.length) miss.push(coll + '：' + (c.from ? c.from.join('|') : '*') + ' → ' + c.to + '　动作 ' + c.acts.filter(function (a) { return !/^act[A-Z]/.test(a); }).join('/') + '　@ ' + c.at);
  });
});
['plans', 'requests', 'users', 'diff_cases', 'inbound_holds', 'reqVerify', 'customer_stock_jobs', 'unit_stock_jobs'].forEach(function (coll) {
  (G[coll] || []).forEach(function (e) { if (!e.hit) extra.push(coll + '：' + e.raw); });
});
// orders
const oEdges = G.orders || [];
const oDocActs = new Set(); oEdges.forEach(function (e) { e.acts.forEach(function (a) { oDocActs.add(a); }); });
Object.keys(orderActs).forEach(function (a) {
  if (!oDocActs.has(a) && noChange.indexOf(a) < 0) miss.push('orders：动作 ' + a + ' 写驱动字段但图里没有　@ ' + orderActs[a].join('；'));
});
oDocActs.forEach(function (a) { if (!orderActs[a]) extra.push('orders：图里动作 ' + a + ' 在代码里没找到写驱动字段的写点'); });
// 岗位提示
const KIND = { plans: 'plan', orders: 'order', customer_stock_jobs: 'custstock', requests: 'request' };
const ROLE_WORD = { boss: 'boss', admin: 'admin', keeper: 'keeper', sales: 'sales', purchase: 'purchase', wenxi: 'wenxi', guest: 'guest' };
Object.keys(KIND).forEach(function (coll) {
  const byAct = {};
  (G[coll] || []).forEach(function (e) { e.acts.forEach(function (a) { byAct[a] = (byAct[a] || '') + ' ' + e.roles; }); });
  PT.RULES.filter(function (r) { return r.kind === KIND[coll] && byAct[r.action] !== undefined; }).forEach(function (r) {
    const lack = Object.keys(r.roles).filter(function (k) { return byAct[r.action].indexOf(ROLE_WORD[k]) < 0; });
    if (lack.length) tips.push(coll + '：' + r.action + ' permtable 有 ' + lack.map(function (k) { return k + '(' + r.roles[k] + ')'; }).join('、') + '，图上标注没写');
  });
});

// ---------- 4. 输出 ----------
let nCode = 0; Object.keys(code).forEach(function (k) { nCode += code[k].length; });
let nEdge = 0; Object.keys(G).forEach(function (k) { nEdge += G[k].length; });
console.log('d750 扫描：' + files.length + ' 个文件，状态写点展开 ' + nCode + ' 条（不含订单），订单驱动字段动作 ' + Object.keys(orderActs).length + ' 个；图上 ' + Object.keys(G).length + ' 个集合 ' + nEdge + ' 条边');
console.log('\n—— 图漏（代码有、图没有）' + miss.length + ' 条');
miss.forEach(function (s) { console.log('❌ ' + s); });
console.log('\n—— 图多（图有、代码找不到）' + extra.length + ' 条');
extra.forEach(function (s) { console.log('❌ ' + s); });
console.log('\n—— 动态写点（status 是变量、未解析，不计失败）' + dyn.length + ' 条');
dyn.forEach(function (s) { console.log('⚠️ ' + s); });
console.log('\n—— 岗位提示（permtable 有、图标注没写，不计失败）' + tips.length + ' 条');
tips.forEach(function (s) { console.log('· ' + s); });
const bad = miss.length + extra.length;
console.log('\n' + (bad ? '❌' : '✅') + ' d750 状态图一致性：图漏 ' + miss.length + '、图多 ' + extra.length + '、动态未解析 ' + dyn.length + '、岗位提示 ' + tips.length);
process.exitCode = bad ? 1 : 0;
