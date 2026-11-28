// 2026-10-04 R11-R5-d54（任务书 R5：新旧口径匿名快照并行对照，上线门槛）。
// 同一份匿名快照（本地 JSON：orders、prices），分别过旧口径和新口径的计算函数，逐字段比数，出差异表。只读、离线、不连云库。
//   旧口径 = tools/_legacy/kpi.legacy.js（FIFO 改造前一版 cloudfunctions/api/kpi.js，SHA 见该文件头）：加权均价 × 出库吨。
//   新口径 = cloudfunctions/api/fifo.js（先进先出，层按入库行，取价同 price.lineCost）＋ kpi.fifoWin 同一套算法。
// 非匿名输入拒绝运行（反向校验：白名单字段以外的字符串只要不是占位格式，或出现手机号 / 车牌 / openid 形的值，就退出码 1）；
//   确实要在原始数据上跑才加 --i-know-raw，此时差异表一律写文件（权限 600，缺省在系统临时目录）、stdout 只出摘要。输出文件一律 600。
// 匿名快照仍含真实金额、吨数、单价、日期，不得外发。
// 用法：node tools/parallel_compare.js <快照目录或单个 JSON> [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--out 报告] [--json] [--force]
//        [--tol-yuan 元] [--tol-ton 吨] [--i-know-raw]
//   快照：目录里要有 orders.json、prices.json（都是数组），或一个 {orders:[...], prices:[...]} 的 JSON 文件。先过 tools/anonymize.js。
//   --from / --to 缺省取全部出库行的最早、最晚业务日。结存、货值按 --to 当日。
//   --tol-yuan / --tol-ton：差异容忍度。**本工具不设默认值**（通过标准待用户定）：不给就只出差异表、退出码 0；
//     给了，任何金额差异 > tol-yuan 或吨差异 > tol-ton 的行标「超」，退出码 4。
// 对照的字段（总表 + 按规格键 + 按业务经理）：
//   销售额（计入）  旧 periodKpi.sale          新 fifoSum 计入收入（okSale）
//   成本            旧 periodKpi.cost          新 okCogs
//   毛利            旧 sale − cost             新 okSale − okCogs
//   出库吨          旧 outW + directW          新 计入吨 + 待核吨
//   待核吨 / 待核收入  旧口径没有这一概念（恒 0）  新：同日待定、此前无货、缺价、无售价
//   期末结存吨      旧 balAsOf 合计（含卖超负数）新 剩余层吨合计（不含负）
//   在库货值        旧 Σ max(结存,0)×均价      新 剩余层成本合计（取到价的层）
// 退出码：0 出了表（未给容忍度，或都在容忍内）；4 有超容忍；1 用法或文件错。
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const API = path.join(__dirname, '..', 'cloudfunctions', 'api');
const OLD = require('./_legacy/kpi.legacy.js');
const PRICE = require(path.join(API, 'price.js'));
const FIFO = require(path.join(API, 'fifo.js'));
const { specKey } = require(path.join(API, 'speckey.js'));
const ANON = require('./anonymize.js');
const SAFE = require('./_safeio.js');
const crypto = require('crypto');
const tagOf = f => 'file-' + crypto.createHash('sha256').update(String(f)).digest('hex').slice(0, 16);   // 报错里只出文件名的哈希

const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const mgrOf = o => String(o.salesManager || o.operator || '未指定');

function loadSnap(p) {
  const st = fs.statSync(p);
  const rd = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { throw new Error(ANON.parseErr(tagOf(path.basename(f)), e)); } };   // 只报文件名和位置，不带原文片段
  let j;
  if (st.isDirectory()) {
    const fo = path.join(p, 'orders.json'), fp = path.join(p, 'prices.json');
    if (!fs.existsSync(fo)) throw new Error('缺 ' + fo); if (!fs.existsSync(fp)) throw new Error('缺 ' + fp);
    j = { orders: rd(fo), prices: rd(fp) };
  } else j = rd(p);
  if (!Array.isArray(j.orders) || !Array.isArray(j.prices)) throw new Error('快照里 orders、prices 都必须是数组');
  return j;
}

// 旧口径某经理的区间数：别经理的出库、直发打 _other（旧 periodKpi 对 _other 钱不算），均价、结存仍用全量
function oldPeriod(orders, prices, a, b, mgr) {
  const os = mgr === undefined ? orders : orders.map(o => (o.mode === 'out' || o.mode === 'direct') && mgrOf(o) !== mgr ? Object.assign({}, o, { _other: true }) : o);
  return OLD.periodKpi(os, prices, a, b);
}

function compare(snap, from, to) {
  const orders = snap.orders.filter(o => o && !o.voided), prices = snap.prices;
  const dates = orders.filter(o => o.mode === 'out' || o.mode === 'direct').map(o => String(o.date || '')).filter(Boolean).sort();
  const a = from || dates[0] || '', b = to || dates[dates.length - 1] || '';
  if (!a || !b) throw new Error('快照里没有出库行，无从对照');
  const R = FIFO.fifoBuild(orders, (it, x) => PRICE.lineCost(it, x.date, prices));
  const inWin = X => X.date >= a && X.date <= b;
  const newSum = (pred) => { const s = FIFO.fifoSum(R, X => inWin(X) && (!pred || pred(X.src))); return s; };
  const rows = [];
  const add = (scope, name, unit, o, n) => rows.push({ scope, name, unit, old: unit === '吨' ? r3(o) : r2(o), new: unit === '吨' ? r3(n) : r2(n), diff: unit === '吨' ? r3(n - o) : r2(n - o) });

  const block = (scope, mgr) => {
    const k = oldPeriod(orders, prices, a, b, mgr), s = newSum(mgr === undefined ? null : x => mgrOf(x) === mgr);
    add(scope, '销售额（计入）', '元', k.sale, s.saleFen / 100);
    add(scope, '成本', '元', k.cost, s.cogsFen / 100);
    add(scope, '毛利', '元', k.gross, s.grossFen / 100);
    // 旧 periodKpi 对 _other 的出库仍累计吨（周转看全公司），按经理比时要把别经理的出库吨扣掉
    const otherW = mgr === undefined ? 0 : orders.filter(o => o.mode === 'out' && mgrOf(o) !== mgr && String(o.date || '') >= a && String(o.date || '') <= b).reduce((t, o) => t + (o.items || []).reduce((u, it) => u + Number(it.weight || 0), 0), 0);
    add(scope, '出库吨', '吨', k.outW + k.directW - otherW, (s.quantityMilli + s.pendingMilli) / 1000);
    add(scope, '待核吨', '吨', 0, s.pendingMilli / 1000);
    add(scope, '待核收入', '元', 0, s.pendSaleFen / 100);
  };
  block('总计');
  const mgrs = Array.from(new Set(orders.filter(o => o.mode === 'out' || o.mode === 'direct').filter(o => String(o.date) >= a && String(o.date) <= b).map(mgrOf))).sort();
  if (mgrs.length > 1) mgrs.forEach(m => block('经理 ' + m, m));

  // 期末结存吨、在库货值（--to 当日）
  const bal = OLD.balAsOf(orders, b), avg = OLD.avgAsOf(orders, prices, b);
  const oldBy = {}; let oldTons = 0, oldVal = 0;
  Object.keys(bal).forEach(k => { const key = specKey(k) || k, v = Math.max(bal[k], 0) * (avg[k] || 0); const g = (oldBy[key] = oldBy[key] || { tons: 0, val: 0 }); g.tons += bal[k]; g.val += v; oldTons += bal[k]; oldVal += v; });
  const R2 = FIFO.fifoBuild(orders, (it, x) => PRICE.lineCost(it, x.date, prices), { asOf: b });
  const left = FIFO.fifoLeft(R2); let nt = 0, nv = 0; Object.keys(left).forEach(k => { nt += left[k].milli / 1000; nv += left[k].costFen / 100; });
  add('总计', '期末结存吨', '吨', oldTons, nt);
  add('总计', '在库货值', '元', oldVal, nv);
  const keys = Array.from(new Set(Object.keys(oldBy).concat(Object.keys(left)))).sort();
  keys.forEach(k => { const o = oldBy[k] || { tons: 0, val: 0 }, n = left[k] || { milli: 0, costFen: 0 };
    add('规格 ' + k, '期末结存吨', '吨', o.tons, n.milli / 1000); add('规格 ' + k, '在库货值', '元', o.val, n.costFen / 100); });
  return { from: a, to: b, fifoVer: R.ver, issues: (R.issues || []).length, rows };
}

function judge(rep, tolYuan, tolTon) {
  let over = 0;
  rep.rows.forEach(r => { r.over = null; const t = r.unit === '吨' ? tolTon : tolYuan; if (t !== null && t !== undefined) { r.over = Math.abs(r.diff) > t; if (r.over) over++; } });
  rep.over = over; return rep;
}

function render(rep) {
  const L = ['新旧口径并行对照  区间 ' + rep.from + ' ～ ' + rep.to + '  新口径 ' + rep.fifoVer + '  引擎记录的问题行 ' + rep.issues, ''];
  const w = (s, n) => { s = String(s); return s + ' '.repeat(Math.max(0, n - Array.from(s).reduce((m, c) => m + (c.charCodeAt(0) > 255 ? 2 : 1), 0))); };
  L.push(w('范围', 22) + w('字段', 16) + w('旧', 16) + w('新', 16) + w('差(新-旧)', 16) + '超容忍');
  rep.rows.forEach(r => L.push(w(r.scope, 22) + w(r.name, 16) + w(r.old + ' ' + r.unit, 16) + w(r.new + ' ' + r.unit, 16) + w((r.diff > 0 ? '+' : '') + r.diff, 16) + (r.over === null ? '—（未给容忍度）' : r.over ? '超' : '内')));
  if (rep.over !== undefined && rep.rows.some(r => r.over !== null)) L.push('', '超容忍行数：' + rep.over);
  return L.join('\n') + '\n';
}

function main(argv) {
  const a = argv.slice(2), pos = [], opt = {};
  for (let i = 0; i < a.length; i++) { if (/^--(json|force|i-know-raw)$/.test(a[i])) opt[a[i].slice(2)] = true; else if (/^--(from|to|out|tol-yuan|tol-ton)$/.test(a[i])) opt[a[i].slice(2)] = a[++i]; else pos.push(a[i]); }
  if (pos.length !== 1) { console.error('用法：node tools/parallel_compare.js <快照目录或 JSON> [--from d] [--to d] [--out 文件] [--json] [--force] [--tol-yuan 元] [--tol-ton 吨]'); return 1; }
  try {
    const num = (k) => { if (opt[k] === undefined) return null; const v = Number(opt[k]); if (!isFinite(v) || v < 0) throw new Error('--' + k + ' 须是非负数'); return v; };
    const snapPath = path.resolve(pos[0]);
    const snap = loadSnap(snapPath);
    if (!opt['i-know-raw']) { const raw = ANON.looksRaw({ orders: snap.orders, prices: snap.prices }); if (raw.length) throw new Error('输入看着不是匿名快照（' + raw.join('、') + '），先过 tools/anonymize.js；确要在原始数据上跑加 --i-know-raw'); }
    const rep = judge(compare(snap, opt.from, opt.to), num('tol-yuan'), num('tol-ton'));
    const text = opt.json ? JSON.stringify(rep, null, 2) + '\n' : render(rep);
    const raw = !!opt['i-know-raw'];   // 原始（未匿名）数据：差异表里有真名，一律写文件、stdout 只出摘要
    if (opt.out || raw) {
      const o = SAFE.realOf(opt.out || path.join(os.tmpdir(), 'parallel_compare-' + new Date().toISOString().replace(/[:.]/g, '-') + (opt.json ? '.json' : '.txt')));   // 整条 realpath
      if (SAFE.insideDir(o, snapPath)) throw new Error('输出不许写进快照目录（或覆盖快照文件）');
      if (fs.existsSync(o) && !opt.force) throw new Error(o + ' 已存在，加 --force');
      SAFE.writeSafe(opt.out ? path.resolve(opt.out) : o, text);   // 600；符号链接、硬链接数 > 1 拒绝
      if (raw) {
        const tol = rep.rows.some(r => r.over !== null);
        console.log('对照摘要（原始数据模式，不含任何名字）：差异行 ' + rep.rows.length + '；' + (tol ? '超容忍行数 ' + rep.over : '未给容忍度') + '\n完整差异表（含原始名，权限 600）：' + o);
      } else console.log('已写 ' + o);
    } else process.stdout.write(text);
    return rep.over > 0 ? 4 : 0;
  } catch (e) { console.error('错误：' + e.message); return 1; }
}

module.exports = { compare, judge, render, loadSnap };
if (require.main === module) process.exit(main(process.argv));
