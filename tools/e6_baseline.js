// 2026-09-27 U14（第十一轮落实单；Codex X20）：E6 只读基线——云端资金、库存、在途 / 冻结 / 可用、客户存货件吨，对正式总表同一水位。
//  稳定水位：开扫前数条数 → 第一遍读全、算指纹 → 第二遍读全、算指纹 → 扫完再数条数；两遍指纹不同（条数不变、内容改了也算）、
//  前后条数不同、总表跑前跑后 sha256 不同，一律作废重跑（退出 2），不拿不同时刻各集合硬凑零差异。
//  比对：① 库存按规格（in − out，不含作废，直发不进结存）；② 单号锚点（入库 ticketNo 对建龙发货单号，出库 / 直发 ticketNo 对提货单号）逐单比吨、件、销售金额，
//  一边有一边没有记缺单，云端没单号、没照片记缺凭证；③ 预付对总表「资金与额度」B4；④ 客户存货按公司列账面 / 占用 / 在途 / 冻结 / 可用（总表没有客户存货页，只列小程序侧），
//  可用为负、未核清记差异。采购金额不比（小程序按指导价现算，不存采购价）。
//  只读：本文件不许出现写库调用（d444 按源码核），总表只读。不输出车牌、司机、电话、openid、备注、供货 / 购货单位。
// 用法：TENCENTCLOUD_SECRETID=… TENCENTCLOUD_SECRETKEY=… node tools/e6_baseline.js --env <云环境 ID> --xlsx <总表.xlsx> --dir <输出目录> [--until YYYY-MM-DD]
//   密钥用数据库只读子账号，和 E1 同一把、同一次跑，跑完停用；依赖同 halfdone_check.js（cd tools && npm ci），读总表要 python3 + openpyxl
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const CUST = require(path.join(__dirname, '..', 'cloudfunctions', 'api', 'custstock.js'));
const LEDGER = require('./cust_ledger_check.js');
const SC = require('./scan_common.js');
const NEED = ['orders', 'customer_stock_jobs', 'customer_stock_ledger', 'diff_cases', 'millstock'];
const readAll = LEDGER.readAll;
const REPAIR_KIND = '状态与台账不一致';

const csv = v => { const s = String(v === undefined || v === null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const row = a => a.map(csv).join(',') + '\n';
const r3 = x => Number(Number(x || 0).toFixed(3));
const r2 = x => Math.round(Number(x || 0) * 100) / 100;
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const fileSha = p => { try { return sha(fs.readFileSync(p)); } catch (e) { return ''; } };
// 规格统一编码：和 api normSpecStr 同一套（全角转半角、去空白、Φ / × 统一、去 mm、大写）
const normSpec = s => String(s || '').replace(/[\uFF01-\uFF5E]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\s+/g, '')
  .replace(/[ФΦφфΦ⌀∅]/g, 'Φ').replace(/[×xXхХ*]/g, '×').replace(/[mM][mM]$/, '').toUpperCase();
const normTicket = s => String(s || '').replace(/[\uFF01-\uFF5E]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\s+/g, '').toUpperCase();

// 读一遍：每个集合读全（按 _id 升序翻页），算指纹
async function readPass(db0, errs, missing, pass) {
  const T = SC.track(db0), db = T.db, data = {}, fp = {};
  const t0 = Date.now();
  const one = async (col, q) => {
    try { data[col] = await readAll(q); fp[col] = sha(JSON.stringify(data[col])); }
    catch (err) { data[col] = null; if (SC.missingCol(err)) { if (missing.indexOf(col) < 0) missing.push(col); } else errs.push(['第' + pass + '遍', col, SC.errText(err)]); }
  };
  await one('orders', db.collection('orders').where({}));
  await one('customer_stock_jobs', db.collection('customer_stock_jobs').where({}));
  await one('customer_stock_ledger', db.collection('customer_stock_ledger').where({}));
  await one('diff_cases', db.collection('diff_cases').where({}));
  await one('millstock', db.collection('millstock').where({ _id: 'CONFIG' }));
  return { data, fp, water: T.water, start: t0, end: Date.now() };
}

// ③ 云端预付：有批次按批次合计，没批次按手填总数（等于 480 万 + 130 万时按两批算，合计一样）
function cloudPrepaid(cfgRows) {
  const d = (cfgRows || [])[0];
  if (!d) return null;
  const bs = (Array.isArray(d.fundBatches) ? d.fundBatches : []).filter(b => String(b.date || '').slice(0, 10) && Number(b.amount || 0) !== 0);
  if (bs.length) return r2(bs.reduce((a, b) => a + Number(b.amount || 0), 0));
  return Number(d.fundLimit) > 0 ? r2(Number(d.fundLimit)) : 0;
}

function compare(data, sheet, until) {
  const diffs = [], custRows = [];
  const add = (item, key, mini, tab, dw, dp, dm, avail, who) => diffs.push([item, key, mini, tab, dw, dp, dm, avail, who, '待填']);
  const inDay = d => !until || String(d || '').slice(0, 10) <= until;
  const orders = (data.orders || []).filter(o => o && o.voided !== true && inDay(o.date));
  const inRows = (sheet.in_rows || []).filter(x => inDay(x.date));
  const outRows = (sheet.out_rows || []).filter(x => inDay(x.date));
  // ① 库存按规格
  if (data.orders) {
    const st = {};
    const cell = (k) => st[k] = st[k] || { cw: 0, cp: 0, sw: 0, sp: 0 };
    orders.forEach(o => { if (o.mode !== 'in' && o.mode !== 'out') return; const sg = o.mode === 'in' ? 1 : -1;
      (o.items || []).forEach(it => { const c = cell(normSpec(it.spec)); c.cw += sg * Number(it.weight || 0); c.cp += sg * Number(it.pieces || 0); }); });
    inRows.forEach(x => { const c = cell(normSpec(x.spec)); c.sw += Number(x.weight); c.sp += Number(x.pieces); });
    outRows.filter(x => x.type === '出库').forEach(x => { const c = cell(normSpec(x.spec)); c.sw -= Number(x.weight); c.sp -= Number(x.pieces); });
    Object.keys(st).sort().forEach(k => { const c = st[k], dw = r3(c.cw - c.sw), dp = Math.round(c.cp - c.sp);
      if (Math.abs(dw) > 0.0005 || dp) add('库存按规格', k, r3(c.cw) + ' 吨 / ' + Math.round(c.cp) + ' 件', r3(c.sw) + ' 吨 / ' + Math.round(c.sp) + ' 件', dw, dp, '', '是', '库管'); });
  }
  // ② 单号锚点
  if (data.orders) {
    const side = (dir) => {
      const m = {}, cell = t => m[t] = m[t] || { cw: 0, cp: 0, cm: 0, codes: [], sw: 0, sp: 0, sm: 0, rows: [], c: false, s: false };
      orders.filter(o => dir === 'in' ? o.mode === 'in' : (o.mode === 'out' || o.mode === 'direct')).forEach(o => {
        const t = normTicket(o.ticketNo);
        const who = o.mode === 'in' ? '库管' : '业务经理';
        if (!t) { add('缺凭证（小程序没填单号）', o.code || '', (o.mode === 'in' ? '入库 ' : o.mode === 'direct' ? '直发 ' : '出库 ') + r3(o.totalWeight) + ' 吨', '', '', '', '', o.mode === 'direct' ? '否' : '是', who); return; }
        if (!(Array.isArray(o.photos) && o.photos.length)) add('缺凭证（小程序没传照片）', o.code || '', t, '', '', '', '', '否', who);
        const c = cell(t); c.c = true; c.codes.push(o.code || '');
        (o.items || []).forEach(it => { c.cw += Number(it.weight || 0); c.cp += Number(it.pieces || 0); if (dir !== 'in') c.cm += r2(Number(it.weight || 0) * Number(it.salePrice || 0)); });
      });
      (dir === 'in' ? inRows : outRows).forEach(x => { const t = normTicket(x.ticket); if (!t) return; const c = cell(t); c.s = true; c.rows.push(x.row);
        c.sw += Number(x.weight); c.sp += Number(x.pieces); if (dir !== 'in') c.sm += r2(Number(x.weight) * Number(x.price || 0)); });
      const lab = dir === 'in' ? '入库单号（建龙发货单号）' : '出库单号（提货单号）';
      Object.keys(m).sort().forEach(t => { const c = m[t];
        const mini = c.c ? c.codes.join(' ') + ' ' + r3(c.cw) + ' 吨 / ' + Math.round(c.cp) + ' 件' + (dir !== 'in' ? ' / ' + r2(c.cm) + ' 元' : '') : '';
        const tab = c.s ? '第 ' + c.rows.join('、') + ' 行 ' + r3(c.sw) + ' 吨 / ' + Math.round(c.sp) + ' 件' + (dir !== 'in' ? ' / ' + r2(c.sm) + ' 元' : '') : '';
        const who = dir === 'in' ? '库管' : '业务经理';
        if (!c.s) return add(lab + '：总表缺单', t, mini, '', r3(c.cw), Math.round(c.cp), dir !== 'in' ? r2(c.cm) : '', '是', who);
        if (!c.c) return add(lab + '：小程序缺单', t, '', tab, r3(-c.sw), -Math.round(c.sp), dir !== 'in' ? r2(-c.sm) : '', '是', who);
        const dw = r3(c.cw - c.sw), dp = Math.round(c.cp - c.sp), dm = dir !== 'in' ? r2(c.cm - c.sm) : 0;
        if (Math.abs(dw) > 0.0005 || dp || Math.abs(dm) >= 0.005) add(lab + '：吨件金额不符', t, mini, tab, dw, dp, dir !== 'in' ? dm : '', '是', who);
      });
    };
    side('in'); side('out');
  }
  // ③ 预付
  if (data.millstock) {
    const cp = cloudPrepaid(data.millstock), sp = sheet.prepaid;
    if (cp === null || sp === null || sp === undefined || Math.abs(cp - sp) >= 0.005)
      add('预付', '已预付合计', cp === null ? '没有 CONFIG' : cp + ' 元', sp === null || sp === undefined ? '读不出' : sp + ' 元', '', '', cp !== null && typeof sp === 'number' ? r2(cp - sp) : '', '否（影响额度）', '物采');
  }
  // ④ 客户存货（总表没有客户存货页，只列小程序侧）
  if (data.customer_stock_jobs && data.customer_stock_ledger && data.diff_cases) {
    const coOf = x => typeof x.companyKey === 'string' && x.companyKey ? x.companyKey : x.customerOpenid ? 'o:' + String(x.customerOpenid) : '';
    const g = {}, grp = k => g[k] = g[k] || { lg: [], jobs: [], dc: [], name: '' };
    data.customer_stock_ledger.forEach(x => { const k = coOf(x); if (k) grp(k).lg.push(x); });
    data.customer_stock_jobs.forEach(j => { const k = coOf(j); if (!k) return; const c = grp(k); c.jobs.push(j); if (!c.name && j.company) c.name = String(j.company); });
    const live = data.diff_cases.filter(d => d && ['open', 'review'].indexOf(String(d.status || '')) >= 0 && d.bizType !== 'order');
    live.forEach(d => { const k = coOf(d); if (k) grp(k).dc.push(d); else if (d.bizType === 'custstock') add('客户存货：归属不明的差异', d.code || d._id, String(d.kind || ''), '', '', '', '', '是', '库管'); });
    const orphan = live.filter(d => !coOf(d));
    let anon = 0;
    Object.keys(g).sort().forEach(k => { const c = g[k];
      const name = c.name || (/^o:/.test(k) ? '个人客户 #' + (++anon) : k);
      const out = c.jobs.filter(j => j.direction === 'out');
      // 未核清和 api custHoldOf 同一口径：本家已完成的单 + 差异指着的本家单（没完成也补进来）、本家「状态与台账不一致」差异，再叠归属不明的那类差异
      const gap = c.dc.filter(d => d.kind === REPAIR_KIND && d.bizType === 'custstock'), gid = {};
      gap.forEach(d => { gid[String(d.bizId || '')] = 1; });
      const hold = CUST.orphanDiffHold(CUST.holdOf(c.jobs.filter(j => j.status === 'completed' || gid[String(j._id)]), c.lg, gap), orphan, data.customer_stock_jobs);
      const av = CUST.availOf(c.lg, out, c.dc, hold);
      Object.keys(av).sort().forEach(sp => { const a = av[sp];
        custRows.push([name, sp, a.book, a.bookPieces, a.reserved, a.inTransit, a.frozen, a.avail, a.availPieces, a.held ? '是' : '']);
        if (a.held) add('客户存货：未核清', name + ' ' + sp, '账面 ' + a.book + ' 吨', '（总表无客户存货页）', '', '', '', '是', '库管');
        else if (a.avail < -0.0005 || a.availPieces < 0) add('客户存货：可用为负', name + ' ' + sp, '可用 ' + a.avail + ' 吨 / ' + a.availPieces + ' 件', '（总表无客户存货页）', a.avail, a.availPieces, '', '是', '库管');
      });
    });
  }
  return { diffs, custRows };
}

// sheet：总表快照（sheet_snapshot.py 的输出）；opt.sheetShaAfter()：扫完后再算一次总表 sha256；opt.between()：两遍之间调（演练用）
async function scan(db0, opt) {
  opt = opt || {};
  const sheet = opt.sheet || { in_rows: [], out_rows: [], prepaid: null, unreadable: [{ sheet: '（整份）', row: 0, ticket: '', why: '没给总表' }] };
  const start = Date.now(), pre = await SC.counts(db0, NEED);
  const errs = [], missing = [];
  const p1 = await readPass(db0, errs, missing, 1);
  if (typeof opt.between === 'function') await opt.between();
  const p2 = await readPass(db0, errs, missing, 2);
  const post = await SC.counts(db0, NEED), end = Date.now();
  const unstable = [];
  const fpDiff = NEED.filter(n => p1.fp[n] && p2.fp[n] && p1.fp[n] !== p2.fp[n]);
  if (fpDiff.length) unstable.push('两遍读数不一致（' + fpDiff.join('、') + '），需停写后重跑');
  const shaAfter = typeof opt.sheetShaAfter === 'function' ? opt.sheetShaAfter() : sheet.sha256;
  if (shaAfter !== sheet.sha256) unstable.push('总表在扫描期间有改动，需关表后重跑');
  (sheet.unreadable || []).forEach(u => errs.push(['总表', u.sheet + (u.row ? ' 第 ' + u.row + ' 行' : ''), u.why]));
  const cmp = compare(p2.data, sheet, opt.until || '');
  const v = SC.verdict({ need: NEED, pre: pre, post: post, missing: missing, errTotal: errs.length, hits: cmp.diffs.length, water: p2.water, start: start, end: end, unstable: unstable.join('；') });
  const H = ['项目', '键（规格 / 单号）', '小程序', '总表', '差吨', '差件', '差元', '影响可用量', '责任人', '处置 / 隔离状态'];
  let t = '\uFEFF' + row(H);
  cmp.diffs.forEach(r => { t += row(r); });
  t += '\n没读出来\n' + row(['对象', '位置', '报错原文']);
  errs.forEach(e => { t += row(e); });
  missing.forEach(c => { t += row(['集合不存在', c, '不具备完整扫描条件']); });
  let c = '\uFEFF' + row(['客户', '规格', '账面吨', '账面件', '占用吨', '在途吨', '冻结吨', '可用吨', '可用件', '未核清']);
  cmp.custRows.forEach(r => { c += row(r); });
  const src = opt.src || {};
  let s = 'E6 只读基线汇总\n';
  s += row(['取数截至（稳定窗口）', SC.bj(p1.start) + ' ～ ' + SC.bj(p2.end)]);
  s += row(['单据日期截至', opt.until || '全部']);
  s += row(['来源版本', '小程序 ' + (src.mini || '') + '；脚本提交号 ' + (opt.commit || '') + '；总表 ' + (sheet.file || '') + ' sha256 ' + String(sheet.sha256 || '').slice(0, 12) + ' 修改于 ' + (sheet.mtime || '')]);
  s += '\n两遍读取\n' + row(['遍', '集合', '首次读取', '末次读取', '读出条数', '指纹']);
  [p1, p2].forEach((p, i) => NEED.forEach(n => { const w = p.water[n]; s += row([i + 1, n, w ? SC.bj(w.first) : '', w ? SC.bj(w.last) : '', w ? w.rows : 0, p.fp[n] ? p.fp[n].slice(0, 12) : '读不出']); }));
  const by = {};
  cmp.diffs.forEach(r => { const k = r[0].replace(/：.*$/, ''); by[k] = (by[k] || 0) + 1; });
  s += '\n差异 ' + cmp.diffs.length + ' 条\n';
  Object.keys(by).forEach(k => { s += row([k, by[k] + ' 条']); });
  s += '没读出来,' + errs.length + '\n';
  s += '不比的项,采购金额（小程序按指导价现算、不存采购价）；已用额度（总表是公式、只读取不到值）；客户存货只列小程序侧（总表无客户存货页）；已受理未翻的申请不算占用（见 84 ① / ⑤）\n';
  s += v.text;
  s += '\n交审核：E6 ' + v.label + '  ' + SC.bj(p1.start).slice(11) + '～' + SC.bj(p2.end).slice(11) + '  差异 ' + cmp.diffs.length + ' 条  没读出来 ' + errs.length + '\n';
  const files = { 'e6-差异清单.csv': t, 'e6-客户存货.csv': c, 'e6-汇总.txt': '\uFEFF' + s };
  return { diffs: cmp.diffs, custRows: cmp.custRows, errs, missing, unstable, passes: [p1, p2], files, exit: v.exit, verdict: v };
}

// 总表快照：跑 sheet_snapshot.py（只读）
function snapshot(xlsx) {
  const r = require('child_process').spawnSync('python3', [path.join(__dirname, 'sheet_snapshot.py'), xlsx], { encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.status !== 0) throw new Error('总表读不出：' + String(r.stderr || '').trim());
  return JSON.parse(r.stdout);
}
function srcVersion() {
  const f = n => fileSha(path.join(__dirname, '..', 'cloudfunctions', 'api', n)).slice(0, 12);
  return 'api/index.js ' + f('index.js') + ' proj.js ' + f('proj.js') + ' custstock.js ' + f('custstock.js');   // 2026-10-23 问092-18：纯投影函数搬进 proj.js，版本标记要带上
}
function gitCommit() {
  try { return require('child_process').execSync('git rev-parse --short HEAD', { cwd: __dirname }).toString().trim(); } catch (e) { return ''; }
}
// CLI 和 h4_shadow 共用：准备 opt（总表快照、跑后 sha、来源版本）
function cliOpt(xlsx, until) {
  const sheet = snapshot(xlsx);
  return { sheet: sheet, sheetShaAfter: () => fileSha(xlsx), until: until, commit: gitCommit(), src: { mini: srcVersion() } };
}
module.exports = { scan, compare, snapshot, cliOpt, cloudPrepaid, NEED };

if (require.main === module) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ''; };
  const dir = arg('--dir'), xlsx = arg('--xlsx'), until = arg('--until');
  const db = dir && xlsx && (!until || /^\d{4}-\d\d-\d\d$/.test(until)) ? LEDGER.initDb(arg('--env')) : null;
  if (!db) { console.error('用法：TENCENTCLOUD_SECRETID=… TENCENTCLOUD_SECRETKEY=… node tools/e6_baseline.js --env <云环境 ID> --xlsx <总表.xlsx> --dir <输出目录> [--until YYYY-MM-DD]（密钥用数据库只读子账号，跑完停用）'); process.exit(1); }
  Promise.resolve().then(() => scan(db, cliOpt(xlsx, until))).then(r => {
    fs.mkdirSync(dir, { recursive: true });
    Object.keys(r.files).forEach(f => fs.writeFileSync(path.join(dir, f), r.files[f]));
    console.log(r.files['e6-汇总.txt'].replace(/^\uFEFF/, ''));
    process.exit(r.exit);
  }).catch(e => { console.error('没跑完，作废重跑：', e && (e.errMsg || e.message)); process.exit(2); });
}
