// R2 全局字段字典生成器（2026-10-04）：从 cloudfunctions 写点静态扫出字段，生成 docs/全局字段字典-20261004.md
// 字段来源：lab/r2scan.js 扫出的每一处 add/update/set({data}) 的键（含展开 spread / Object.assign / 变量）＋ unitstock.js FIELDS 白名单。
// 下发/可见岗位：cloudfunctions/api/fieldreg.js REG（order/plan/request/custstock/task）＋ unitstock.js jobDto 的 pick 清单；其余集合标「未登记」。
// 敏感：fieldreg COST_KEY 正则（成本类）＋ 字段名规则（openid / 手机号 / 车牌 / 证件 / 单价金额 / 姓名）。
// 用法：node lab/r2_field_dict.js [--check]（--check 只核文档与扫描一致，不写文件）
'use strict';
const fs = require('fs');
const path = require('path');
const S = require('./r2scan');
const ROOT = S.ROOT;
const OUT = path.join(ROOT, 'docs/全局字段字典-20261004.md');
const API = 'cloudfunctions/api/index.js';
const D = S.dispatch(API);
const FR = require(path.join(ROOT, 'cloudfunctions/api/fieldreg.js'));
const frSrc = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/fieldreg.js'), 'utf8');
const COST_KEY = new RegExp(/var COST_KEY = \/(.*)\/i;/.exec(frSrc)[1], 'i');
const KIND = { orders: 'order', plans: 'plan', requests: 'request', customer_stock_jobs: 'custstock' };

const files = S.listFiles();
const srcCache = {};
function src(f) { return srcCache[f] || (srcCache[f] = fs.readFileSync(path.join(ROOT, f), 'utf8')); }
const writes = [];
files.forEach(function (f) { S.scanFile(f).writes.forEach(function (w) { writes.push(w); }); });

function actsOf(w) {
  if (w.file === API) { const a = D.actionsOf(w.fn); return a.length ? a : [w.fn || '（顶层）']; }
  return [w.file.split('/')[1] + ':' + (w.fn || '（顶层）')];
}
function typeOf(f, line, key) {
  const L = src(f).split('\n').slice(line - 1, line + 40).join('\n');
  const m = new RegExp('(?:^|[\\s{,])' + key.replace(/\$/g, '\\$') + '\\s*:\\s*([^,\\n]{0,40})').exec(L);
  if (!m) return '';
  const v = m[1].trim();
  if (/^['"`]|^String\(|\.slice\(|\.trim\(\)|^c8Note|^text\(/.test(v)) return 'string';
  if (/^(true|false)\b|^!|^Boolean\(/.test(v)) return 'bool';
  if (/^-?\d|^Number\(|^Math\.|^_\.inc|toFixed|^cents|^round/.test(v)) return 'number';
  if (/serverDate|new Date|d\.now\(\)|Date\.now/.test(v)) return v.indexOf('Date.now') >= 0 ? 'number(ms)' : 'date';
  if (/^\[|^_\.push|\.map\(|\.filter\(|\.concat\(|^Array/.test(v)) return 'array';
  if (/^\{|^Object\./.test(v)) return 'object';
  if (/^null\b/.test(v)) return 'null|…';
  return '';
}
function sens(k) {
  const o = [];
  if (COST_KEY.test(k)) o.push('成本');
  if (/openid|Openid|^_openid$|Ids$|^byIds$/.test(k)) o.push('openid');
  if (/[pP]hone|mobile/.test(k)) o.push('手机号');
  if (/^truck|Truck|plate|vehicle|^trucks$|carInfo/.test(k)) o.push('车牌');
  if (/idNo|IdNo|idCard/.test(k)) o.push('证件号');
  if (!COST_KEY.test(k) && /[pP]rice|[aA]mount|[tT]otal(Sale|Cost|Amt)|freight|[mM]oney|[fF]und|[pP]repay|[cC]redit|[bB]alance|cents|Cents/.test(k)) o.push('单价金额');
  if (/^(driver|contactor|customerName|name|realName)$|Name$/.test(k)) o.push('姓名');
  return o.join('、');
}

// 汇总：coll → field → {types,set,acts,lines}
const T = {};
const unresolved = [];
// 集合名是变量的写点：按源码里的取值表展开（每条附依据）
const BIZ4 = ['orders', 'plans', 'requests', 'customer_stock_jobs'];
const DYNCOLL = {
  'cloudfunctions/api/index.js|stCol(kind)': BIZ4,                                   // index.js:1236 stCol
  'cloudfunctions/api/index.js|col': ['orders', 'plans'],                            // index.js actReassignOne：e.kind==='order'?ORDERS:PLANS
  'cloudfunctions/api/reqcore.js|col': BIZ4, 'cloudfunctions/settle/reqcore.js|col': BIZ4,   // reqEnd 回写业务单 doneReqs
  'cloudfunctions/api/unitstock.js|COL[col]': [],                                    // unit_stock_* 走 FIELDS 白名单（下面）
  'cloudfunctions/migrateCompanyKey0923/index.js|UCOLS[c0]': ['customer_stock_jobs', 'customer_stock_ledger', 'plans', 'orders', 'users'],
  'cloudfunctions/migrateCompanyKey0923/index.js|x.col': ['customer_stock_jobs', 'customer_stock_ledger', 'plans', 'orders'],
  'cloudfunctions/migrateLineIds0924/index.js|col': ['orders', 'customer_stock_jobs'],
  'cloudfunctions/migrateOrgUnit0923/index.js|cols[c0]': ['orders', 'plans', 'requests'],
  'cloudfunctions/migrateOrgUnit0923/index.js|col': ['orders', 'plans', 'requests'],
  'cloudfunctions/migrateSalesOwner0923/index.js|COLS[c0]': ['orders', 'plans'],
  'cloudfunctions/migrateSalesOwner0923/index.js|col': ['orders', 'plans']
};
const expanded = [];
writes.forEach(function (w) {
  if (w.coll) return expanded.push(w);
  const k = w.file + '|' + String(w.collExpr || '').trim();
  if (DYNCOLL[k]) DYNCOLL[k].forEach(function (c) { expanded.push(Object.assign({}, w, { coll: c })); });
  else expanded.push(w);
});
expanded.forEach(function (w) {
  if (w.file === 'cloudfunctions/api/unitstock.js' && /COL\[/.test(w.collExpr || '')) return;
  const coll = w.coll || ('?' + w.collExpr);
  if (w.method === 'remove') return;   // 删除不写字段
  if (!w.keys.length) { unresolved.push(coll + '　' + w.file + ':' + w.line + ' ' + w.fn + '（' + w.method + '）'); return; }
  const c = T[coll] = T[coll] || {};
  w.keys.forEach(function (k) {
    if (!k || /^\$|^\d/.test(k)) return;
    const top = k.split('.')[0];
    const r = c[top] = c[top] || { types: new Set(), acts: new Set(), at: [] };
    const t = typeOf(w.file, w.line, top); if (t) r.types.add(t);
    actsOf(w).forEach(function (a) { r.acts.add(a); });
    if (r.at.length < 3) r.at.push(w.file.replace('cloudfunctions/', '') + ':' + w.line);
  });
});
// unitstock FIELDS
const us = src('cloudfunctions/api/unitstock.js');
const USCOL = { jobs: 'unit_stock_jobs', ledger: 'unit_stock_ledger', bal: 'unit_stock_bal', fixes: 'unit_stock_fixes', diffs: 'unit_stock_diffs' };
const usFields = {};
(function () {
  const blk = /const FIELDS = \{([\s\S]*?)\n\};/.exec(us)[1];
  blk.split('\n').forEach(function (l) { const m = /^\s*(\w+):\[(.*)\]/.exec(l); if (m) usFields[m[1]] = (m[2].match(/'(\w+)'/g) || []).map(function (q) { return q.slice(1, -1); }); });
  const re = /FIELDS\.(\w+)\.push\(([^)]*)\)/g; let x; while ((x = re.exec(us))) usFields[x[1]] = (usFields[x[1]] || []).concat((x[2].match(/'(\w+)'/g) || []).map(function (q) { return q.slice(1, -1); }));
  const all = /for \(const keys of Object\.values\(FIELDS\)\) keys\.push\(([^)]*)\)/.exec(us);
  const extra = all ? (all[1].match(/'(\w+)'/g) || []).map(function (q) { return q.slice(1, -1); }) : [];
  Object.keys(usFields).forEach(function (k) {
    const coll = USCOL[k]; const c = T[coll] = T[coll] || {};
    usFields[k].concat(extra).forEach(function (f) {
      const r = c[f] = c[f] || { types: new Set(), acts: new Set(), at: [] };
      r.acts.add('unitstock（' + k + ' 白名单）'); if (!r.at.length) r.at.push('api/unitstock.js FIELDS.' + k);
    });
  });
})();
const usDto = (function () { const m = /function jobDto\(me,j\) \{const o=pick\(j,\[([^\]]*)\]\)/.exec(us); const o = m ? (m[1].match(/'(\w+)'/g) || []).map(function (q) { return q.slice(1, -1); }) : []; return o.concat(['driverPhone', 'billNo', 'reviewNote', 'rows', 'actualRows', 'logs', 'qtyPending']); })();

// 读点：每个集合哪些动作读
const collOfExpr = {};
writes.forEach(function (w) { if (w.coll && w.collExpr) collOfExpr[w.collExpr.trim()] = w.coll; });
const readers = {};
files.forEach(function (f) {
  const s = src(f), m = S.mask(s), fns = S.functions(m);
  const re = /\.collection\(\s*([^)]*?)\s*\)\s*\.\s*(where|doc|get|count|aggregate|orderBy|limit|field|skip)\b/g; let x;
  while ((x = re.exec(m))) {
    const ex = s.slice(x.index + x[0].indexOf('(') + 1, x.index + x[0].indexOf(')')).trim();
    const coll = collOfExpr[ex] || (/^'(\w+)'$/.exec(ex) || [])[1]; if (!coll) continue;
    const tail = m.slice(x.index, x.index + 600);
    if (/^[^;]*?\.(update|remove|set)\(/.test(tail.split('\n').slice(0, 4).join(' ')) && !/\.get\(/.test(tail.split('\n')[0])) continue;
    let fn = null; fns.forEach(function (q) { if (q.name && q.start <= x.index && x.index < q.end && (!fn || q.start > fn.start)) fn = q; });
    const acts = f === API ? (fn ? D.actionsOf(fn.name) : []) : [f.split('/')[1] + ':' + (fn ? fn.name : '')];
    const r = readers[coll] = readers[coll] || new Set();
    (acts.length ? acts : [fn ? fn.name : '（顶层）']).forEach(function (a) { r.add(a); });
  }
});
// 前端引用
const mpFiles = [];
(function walk(p) { for (const f of fs.readdirSync(p)) { const q = path.join(p, f); if (fs.statSync(q).isDirectory()) { if (f !== 'node_modules') walk(q); } else if (/\.(js|wxml)$/.test(f)) mpFiles.push(fs.readFileSync(q, 'utf8')); } })(path.join(ROOT, 'miniprogram'));
const mpRef = {};
function feRefs(k) {
  if (mpRef[k] !== undefined) return mpRef[k];
  const re = new RegExp('[.{\\s,\'"]' + k.replace(/\$/g, '\\$') + '\\b');
  let n = 0; mpFiles.forEach(function (t) { if (re.test(t)) n++; });
  return (mpRef[k] = n);
}

function visCol(coll, k) {
  const kind = KIND[coll];
  if (kind) {
    const r = FR.REG[kind] && FR.REG[kind][k];
    if (!r) return ['未登记', '未登记'];
    const send = r.c === 'D' ? '下发' : r.c === 'M' ? '打码/收窄后下发' : '不下发（S）';
    const who = r.c === 'S' ? '—' : (r.only ? r.only.join('/') : '能看到该单的岗位（按单据隔离）');
    return [send + (FR.ENFORCE[kind] ? '｜白名单强制' : ''), who];
  }
  if (coll === 'unit_stock_jobs') return usDto.indexOf(k) >= 0 ? ['下发（jobDto）', 'sales/purchase/keeper/boss/admin/wenxi（按单位）' + (k === 'driverPhone' ? '；非本人打码' : '')] : ['不下发', '—'];
  return ['未登记', '未登记'];
}

const colls = Object.keys(T).sort();
let out = [];
let nField = 0;
colls.forEach(function (c) { nField += Object.keys(T[c]).length; });
out.push('# 全局字段字典（R2，2026-10-04）');
out.push('');
out.push('本文由 `node lab/r2_field_dict.js` 从源码生成，请勿手改。要改就改生成器，再跑一遍。');
out.push('');
out.push('- **字段来源**：`lab/r2scan.js` 扫描 cloudfunctions 下 ' + files.length + ' 个 js 文件中全部 ' + writes.length + ' 处 `.collection(X)…add/update/set({data})` 写点，取出写入的键。会展开对象字面量、spread、三元、`||`、Object.assign、newRev/withRev 等包装，以及同函数内的变量赋值。unit_stock_* 另取 `unitstock.js` 的 FIELDS 白名单。键名带点（`items.0.x`）的只记顶层字段。');
out.push('- **类型**：取写点附近 `字段: 值` 的写法推断，留空表示推断不出（变量或函数返回值）。');
out.push('- **谁写**：写点所在函数沿调用链往上找到的云函数 action。`settle:xxx` 指 settle 云函数里的函数。每个字段最多附 3 个写点。');
out.push('- **谁读**：集合级的读动作列在每个集合表头。字段级只给「前端引用文件数」，即 miniprogram 下 .js/.wxml 文件里出现该字段名的文件数。这是字面量匹配，status、code 这类通用名会偏高。');
out.push('- **下发前端 / 可见岗位**：');
out.push('  - orders、plans、requests、customer_stock_jobs 按 `fieldreg.js` REG：D 下发，M 打码或收窄后下发，S 不下发，`only` 表示只许这些岗位收到。request 和 task 是 ENFORCE 白名单强制。');
out.push('  - unit_stock_jobs 按 `jobDto` 的 pick 清单。');
out.push('  - 其余集合 fieldreg 没覆盖，标「未登记」。这些集合的下发取决于各读接口自己挑字段，本字典没有逐个接口核，见文末「没覆盖到」。');
out.push('- **敏感**：成本类按 fieldreg 的 COST_KEY 正则；openid、手机号、车牌、证件号、单价金额、姓名按字段名规则。');
out.push('');
out.push('共 ' + colls.length + ' 个集合、' + nField + ' 个字段。');
out.push('');
out.push('## 目录');
colls.forEach(function (c) { out.push('- [' + c + '](#' + c.replace(/[^\w]/g, '').toLowerCase() + ')（' + Object.keys(T[c]).length + ' 字段）'); });
colls.forEach(function (c) {
  out.push('');
  out.push('## ' + c);
  out.push('');
  const rd = readers[c] ? [...readers[c]].sort() : [];
  out.push('读这个集合的动作（' + rd.length + '）：' + (rd.length ? rd.slice(0, 60).join('、') + (rd.length > 60 ? ' …等 ' + rd.length + ' 个' : '') : '（静态没扫到读点）'));
  out.push('');
  out.push('| 字段 | 类型 | 谁写（action） | 写点 | 前端引用 | 下发前端 | 可见岗位 | 敏感 |');
  out.push('|---|---|---|---|---|---|---|---|');
  Object.keys(T[c]).sort().forEach(function (k) {
    const r = T[c][k]; const v = visCol(c, k); const acts = [...r.acts].sort();
    out.push('| `' + k + '` | ' + [...r.types].join('/') + ' | ' + (acts.slice(0, 8).join('、') + (acts.length > 8 ? ' …共 ' + acts.length : '')) + ' | ' + r.at.join('<br>') + ' | ' + feRefs(k) + ' | ' + v[0] + ' | ' + v[1] + ' | ' + sens(k) + ' |');
  });
});
out.push('');
out.push('## 登记缺口（fieldreg 管辖的 4 类集合里，有写库字段但 REG 没登记）');
out.push('');
Object.keys(KIND).forEach(function (c) {
  if (!T[c]) return;
  const miss = Object.keys(T[c]).filter(function (k) { return !(FR.REG[KIND[c]] || {})[k]; }).sort();
  out.push('- ' + c + '（REG.' + KIND[c] + '）未登记 ' + miss.length + ' 个：' + (miss.length ? miss.map(function (k) { return '`' + k + '`'; }).join(' ') : '无'));
});
out.push('');
out.push('说明：未登记的字段不一定会下发，因为很多读接口自己挑字段。但 fieldreg 的规则是「新增写库字段必须登记」（fieldreg.js:7），上面这些字段属于登记欠账。');
out.push('');
out.push('## 没覆盖到');
out.push('');
out.push('1. 键名解析不出的写点（写入对象来自参数或函数返回值）共 ' + unresolved.length + ' 处，这些字段没有进字典：');
unresolved.forEach(function (u) { out.push('   - ' + u); });
out.push('2. 前端直写数据库：小程序端如果有 `db.collection().add()`，不在本扫描范围。本次只扫 cloudfunctions。');
out.push('3. 「谁读」只做到集合级。字段级只给前端引用计数，没有逐个读接口追到具体字段。');
out.push('4. fieldreg 不覆盖的集合，下发和可见岗位都标「未登记」，没有逐个接口核。');
out.push('5. 类型是从写法推断的。同一个字段在不同写点类型不一致时会并列显示，例如 `string/number`，这本身就是口径疑点。');
const md = out.join('\n') + '\n';
if (process.argv.includes('--check')) {
  const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  console.log(old === md ? '✅ 字段字典与源码一致' : '❌ 字段字典过期，重跑 node lab/r2_field_dict.js');
  process.exitCode = old === md ? 0 : 1;
} else {
  fs.writeFileSync(OUT, md);
  console.log('写出 ' + path.relative(ROOT, OUT) + '：' + colls.length + ' 个集合、' + nField + ' 个字段、未解析写点 ' + unresolved.length);
}
