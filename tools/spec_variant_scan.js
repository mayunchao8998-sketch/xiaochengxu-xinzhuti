// 2026-10-03 V1-1 A2-2（Codex 任务书 §2 A2-2「历史异写只读盘点」，审核 10-03）：规格异写只读盘点。
// 只读、离线：只吃本地 JSON 导出文件（orders、plans 各一份数组），不连云、不写库、不进 cloudfunctions。
// 规格键与云函数同一份（cloudfunctions/api/stockagg.js 的 key → shared/speckey.js），不另写。
// 列出：同一规格键下出现过不止一种原串的组——每种原串的入库吨、出库吨、直发吨、占用吨（plans 未完结）、单数；
//   以及「旧算法（按原串）客户可用」与「新算法（按键合并）客户可用」的差，供审核判断上线后哪些规格的现货数会变。
// 用法：node tools/spec_variant_scan.js --orders <orders.json> --plans <plans.json> --out <结果.csv> [--force]
//   导出文件由审核 / 运维用现有只读方式取得，本脚本不负责取数。结果 CSV（UTF-8 带 BOM）不含人名、电话、openid。
// 退出码：0 没有异写组；3 有异写组（清单在 --out）；1 用法或文件错。
const path = require('path'), fs = require('fs');
const SA = require(path.join(__dirname, '..', 'cloudfunctions', 'api', 'stockagg.js'));

function arg(n) { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : ''; }
function readArr(f) { const v = JSON.parse(fs.readFileSync(f, 'utf8')); if (!Array.isArray(v)) throw new Error(f + ' 不是数组'); return v; }
const r3 = v => Math.round(v * 1000) / 1000;
// 2026-10-03 190补 5（审核 190 核后意见）：= + - @ 开头的格前加 ' ，表格软件打开不当公式（规格原串来自用户输入）；
//   数字列（负的差、负吨）按数原样写，不加——它们是本脚本算出来的数，不是用户串
const csvCell = v => { if (typeof v === 'number') return String(v); let s = String(v === undefined || v === null ? '' : v); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

function scan(orders, plans) {
  const g = {};   // key → raw → {in,out,direct,occ,n}
  const at = (raw) => { raw = String(raw === undefined || raw === null ? '' : raw); const k = SA.key(raw); if (!k) return null;
    g[k] = g[k] || {}; return (g[k][raw] = g[k][raw] || { in: 0, out: 0, direct: 0, occ: 0, n: 0 }); };
  orders.forEach(o => {
    if (!o || o.voided === true) return;
    (o.items || []).forEach(it => { const c = at(it.spec); if (!c) return; const w = Number(it.weight) || 0;
      if (o.mode === 'in') c.in += w; else if (o.mode === 'out') c.out += w; else if (o.mode === 'direct') c.direct += w; c.n++; });
  });
  // 占用：与 stockagg.occMatch 同一条件（直发不占；locked，或 issuing 且待审批 / 已批准且还没有 orderId）
  const occ = p => p.mode !== 'direct' && (p.status === 'locked' ||
    (p.issuing === true && (p.status === 'pending' || p.status === 'approved') && (p.orderId === undefined || p.orderId === '' || p.orderId === null)));
  plans.forEach(p => {
    if (!p || !occ(p)) return;
    (p.rows || []).forEach(r => { const c = at(r.spec); if (!c) return; c.occ += Number(r.weight) || 0; c.n++; });
  });
  const out = [];
  Object.keys(g).sort().forEach(k => {
    const raws = Object.keys(g[k]); if (raws.length < 2) return;
    let inA = 0, outA = 0, occA = 0, oldAvail = 0;
    raws.forEach(raw => { const c = g[k][raw]; inA += c.in; outA += c.out; occA += c.occ;
      oldAvail += Math.max(0, c.in - c.out - c.occ); });   // 旧算法：每种原串各自 结存 − 占用，负的不出
    const newAvail = Math.max(0, inA - outA - occA);
    raws.forEach(raw => { const c = g[k][raw];
      out.push([k, raw, r3(c.in), r3(c.out), r3(c.direct), r3(c.occ), c.n, r3(oldAvail), r3(newAvail), r3(newAvail - oldAvail)]); });
  });
  return out;
}

if (require.main === module) {
  const fo = arg('orders'), fp = arg('plans'), fout = arg('out');
  if (!fo || !fp || !fout) { console.log('用法：node tools/spec_variant_scan.js --orders <orders.json> --plans <plans.json> --out <结果.csv>'); process.exit(1); }
  // 190补 5：--out 指到任一输入文件（含经符号链接、相对路径写法不同）一律拒，免得把导出数据覆盖掉
  // 2026-10-03 193 尾巴（1）（审核 86ee033 核后意见）：realpath 认不出硬链接、大小写不敏感盘上的大小写异写——
  //   目标已存在一律拒，除非带 --force；带 --force 也按 dev＋ino 比输入，同一个文件照拒；写用 wx（目标被别人抢先建了也不覆盖）
  const force = process.argv.indexOf('--force') > 0;
  const stat = f => { try { return fs.statSync(f); } catch (e) { return null; } };
  const so = stat(fout);
  if (so && !force) { console.log('--out 已存在，不覆盖（确要覆盖加 --force）：' + fout); process.exit(1); }
  const sameIno = (a, b) => !!(a && b && a.dev === b.dev && a.ino === b.ino);
  const same = (a, b) => { try { return fs.realpathSync(a) === fs.realpathSync(b); } catch (e) { return path.resolve(a) === path.resolve(b); } };
  if (same(fout, fo) || same(fout, fp) || sameIno(so, stat(fo)) || sameIno(so, stat(fp))) { console.log('--out 不能和输入文件是同一个：' + fout); process.exit(1); }
  let rows;
  try { rows = scan(readArr(fo), readArr(fp)); } catch (e) { console.log('读不了：' + e.message); process.exit(1); }
  const head = ['规格键', '原串', '入库吨', '出库吨', '直发吨', '占用吨', '行数', '旧算法客户可用', '新算法客户可用', '差'];
  const body = '﻿' + [head].concat(rows).map(r => r.map(csvCell).join(',')).join('\n') + '\n';
  try {
    if (so) fs.unlinkSync(fout);   // --force 且已核过不是输入文件：先删再 wx 新建（不顺着硬链接写进别的文件）
    fs.writeFileSync(fout, body, { flag: 'wx' });
  } catch (e) { console.log('写不了：' + e.message); process.exit(1); }
  const keys = new Set(rows.map(r => r[0])).size;
  console.log(keys ? ('异写组 ' + keys + ' 个、原串 ' + rows.length + ' 种，清单：' + fout) : '没有异写组');
  process.exit(keys ? 3 : 0);
}
module.exports = { scan: scan, csvCell: csvCell };
