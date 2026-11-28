// d6140 · 问768 扩范围：导出与下载提速（服务端读库并行＋返回带直链＋前端少两趟往返＋防重复点）
//   A 新旧对照：同一批数据，改前（git 4b1bc0744 的 export/index.js）与改后各导一遍，十种导出的返回字段与生成的表逐字节一致；
//     字节不同时退到逐单元格（值、类型、样式、合并、列宽）比，并写明差异来源
//   B 往返延迟（0／60／150ms 三档）：给读库、上传、取链接、写记录都加延迟并计数，改后读次数不多于改前，
//     150ms 档 finrecon 总耗时不超过上限（约 5 个往返），改前至少 8 个往返；逐档打出对照表
//   C 语义：各类导出返回带 https 直链；取链接抛错不影响 ok；写记录失败被吞；exports 恰好记 1 条且 fileID 与返回一致；上传失败 ok:false
//   D 前端 xls.js（vm 真跑）：有直链走 wx.downloadFile 且直接落规范名、不复制、不走 cloud.downloadFile；直连失败退回 fileID；
//     无直链走 fileID；同一请求在途时再点只发一次云函数，完成后可再发；失败照旧弹窗
//   E 变异（子进程改一刀，撤修必红）：M1 去掉读库预取 → B 红；M2 写记录与取链接改串行 → B 红；M3 不返直链 → C 红；
//     M4 去掉前端在途复用 → D 红；M5 去掉直连下载 → D 红
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module'), cp = require('child_process');
const MUT = process.env.D6140_MUT ? JSON.parse(process.env.D6140_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(MUT.file)) return s;
    const t = String(s);
    if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
    const u = t.split(MUT.from).join(MUT.to);
    return enc ? u : Buffer.from(u);
  };
}
const XLSX = require('xlsx-js-style');
const { stub, ROOT, S } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const EXP = path.join(ROOT, 'cloudfunctions/export/index.js');
const BASE_REV = '4b1bc0744';   // 问768 开工时的提交（改前）
const sleep = ms => new Promise(r => setTimeout(r, ms));

function loadEx(src) {
  const m = new Module(EXP, null);
  m.filename = EXP;
  m.paths = Module._nodeModulePaths(path.dirname(EXP)).concat([path.join(__dirname, 'node_modules')]);
  const STUBS = { 'adm-zip': function () {}, jszip: {}, 'iconv-lite': { decode: x => String(x) } };
  // 问1184-03：改前版（4b1bc0744）调 orgunits.unitNoMoney（两单位当时都带钱＝恒 false）；现行 orgunits 已删该函数，给改前版垫一个恒 false 的等价函数，现行版不垫
  const oldSrc = !!src;
  const req = id => (id === 'wx-server-sdk' ? stub : Object.prototype.hasOwnProperty.call(STUBS, id) ? STUBS[id] : (oldSrc && /(^|\/)orgunits(\.js)?$/.test(id)) ? Object.assign({}, m.require(id), { unitNoMoney: () => false }) : m.require(id));
  vm.runInThisContext(Module.wrap(src || fs.readFileSync(EXP, 'utf8')), { filename: EXP }).call(m.exports, m.exports, req, m, EXP, path.dirname(EXP));
  return m.exports;
}

// ---- 数据（沿用 d66 的一套种子：入库两张、销售出库、直发、作废、无价）----
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-p', _openid: 'o-p', name: '李物采', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', orgUnit: '物资贸易总部', phoneVerified: true }
  ];
  S.prices = [{ _id: 'p1', date: '2026-09-07', spread: 103, createTime: '2026-09-07T01:00:00Z', items: [{ diameter: 14, category: '螺纹钢', mill: 3200 }] }];
  const T = '2026-09-1';
  S.orders = [
    { _id: 'in1', code: 'RK-01', mode: 'in', date: '2026-09-07', party: '山西建龙', truck: '晋M001', voided: false, photos: ['p'], createTime: new Date(T + '0T01:00:00Z'), noticeNo: 'DH-202609-001',
      items: [{ spec: 'Φ14×9000', weight: 30, pieces: 12, settled: true, costPrice: 3000, costAmount: 90500 }] },
    { _id: 'in2', code: 'RK-02', mode: 'in', date: '2026-09-12', party: '山西建龙', truck: '晋M002', voided: false, photos: [], createTime: new Date(T + '0T02:00:00Z'), noticeNo: 'DH-202609-001',
      items: [{ spec: 'Φ14×9000', weight: 20, pieces: 8 }] },
    { _id: 'out1', code: 'SJTH-202609-001', mode: 'out', date: '2026-09-13', party: '山西立昂', projectName: '立昂二期', truck: '晋LC4355', driver: '王泽', voided: false, channel: 'external',
      salesOpenid: 'o-s', salesManager: '杨晓锋', createTime: new Date(T + '0T03:00:00Z'), saleSettleStatus: 'settled', saleSettleNo: 'XS-001',
      items: [{ spec: 'Φ14×9000', weight: 10, pieces: 4, salePrice: 3250, saleAmount: 32500 }] },
    { _id: 'dir1', code: 'ZF-01', mode: 'direct', date: '2026-09-10', party: '中铁十二局', truck: '晋M003', voided: false, createTime: new Date(T + '0T05:00:00Z'), channel: 'internal',
      saleSettleStatus: 'settled', salesOpenid: 'o-s', items: [{ spec: 'Φ14×9000', weight: 5, pieces: 2, salePrice: 3300, saleAmount: 16500 }] }
  ];
  S.exportLogs = []; S.oplogs = []; S.exports = []; S.__uploads = [];
}
const R = { start: '2026-09-01', end: '2026-09-15' };
// [名称, 事件, 谁导]
const CASES = [
  ['flow', Object.assign({ type: 'flow' }, R), 'o-k'], ['ledger', Object.assign({ type: 'ledger' }, R), 'o-k'], ['inbill', Object.assign({ type: 'inbill' }, R), 'o-p'],
  ['arrival', { type: 'arrival', noticeNo: 'DH-202609-001' }, 'o-k'], ['pickup', Object.assign({ type: 'pickup' }, R), 'o-k'], ['outbill', { type: 'outbill', orderId: 'out1' }, 'o-k'],
  ['salebill', { type: 'salebill', orderId: 'out1' }, 'o-s'], ['jtoutbill', { type: 'jtoutbill', orderId: 'dir1' }, 'o-s'], ['finrecon', { type: 'finrecon', orderId: 'out1' }, 'o-s'],
  ['salebilldata', { type: 'salebilldata', orderId: 'out1' }, 'o-s']
];

// 截上传内容；可加延迟、计数
const ctr = { rtt: 0, gets: 0, up: 0, url: 0, add: 0 };
let upThrow = false, urlThrow = false, addThrow = false;
const files = [];
stub.uploadFile = async (o) => { ctr.up++; if (ctr.rtt) await sleep(ctr.rtt); if (upThrow) throw new Error('上传失败(演练)'); files.push({ path: o.cloudPath, buf: o.fileContent }); return { fileID: 'cloud://lab/' + o.cloudPath, statusCode: 200 }; };
stub.getTempFileURL = async (o) => { ctr.url++; if (ctr.rtt) await sleep(ctr.rtt); if (urlThrow) throw new Error('取链接失败(演练)'); return { fileList: (o.fileList || []).map(f => ({ fileID: f, tempFileURL: 'https://lab/' + f })) }; };
{
  const QP = Object.getPrototypeOf(stub.database().collection('orders'));
  const og = QP.get, oadd = QP.add, odoc = QP.doc;
  QP.get = async function () { ctr.gets++; if (ctr.rtt) await sleep(ctr.rtt); return og.apply(this, arguments); };
  QP.add = async function () { ctr.add++; if (ctr.rtt) await sleep(ctr.rtt); if (addThrow) throw new Error('写记录失败(演练)'); return oadd.apply(this, arguments); };
  QP.doc = function () { const o = odoc.apply(this, arguments); const dg = o.get; o.get = async function () { ctr.gets++; if (ctr.rtt) await sleep(ctr.rtt); return dg.apply(this, arguments); }; return o; };
}
async function run(ex, c, rtt) {
  seed(); files.length = 0; ctr.rtt = rtt || 0; ctr.gets = ctr.up = ctr.url = ctr.add = 0;
  stub.__setOpenid(c[2]);
  const t0 = Date.now(); let r;
  try { r = await ex.main(c[1]); } catch (e) { r = { ok: false, msg: '抛错：' + e.message }; }
  const ms = Date.now() - t0; ctr.rtt = 0;
  return { r, ms, f: files.slice(), n: { gets: ctr.gets, up: ctr.up, url: ctr.url, add: ctr.add }, logs: (S.exports || []).slice() };
}
function cells(buf) {
  const wb = XLSX.read(buf, { type: 'buffer', cellStyles: true });
  return wb.SheetNames.map(nm => { const ws = wb.Sheets[nm]; const o = {}; Object.keys(ws).forEach(k => { o[k] = /^!/.test(k) ? ws[k] : { v: ws[k].v, t: ws[k].t, f: ws[k].f, s: ws[k].s }; }); return [nm, o]; });
}
const strip = p => String(p || '').replace(/\d{9,}/g, '#');

(async () => {
  let baseSrc = null;
  try { baseSrc = cp.execFileSync('git', ['-C', ROOT, 'show', BASE_REV + ':cloudfunctions/export/index.js'], { encoding: 'utf8', maxBuffer: 64 << 20 }); } catch (e) { baseSrc = null; }
  ok(!!baseSrc && baseSrc.indexOf('finishExport') < 0, 'A0 改前版（' + BASE_REV + '）取到且不含 finishExport');
  const exOld = loadEx(baseSrc), exNew = loadEx();
  // 2026-11-14 问1081-26 重钉 A 段基线（同 d3720 问1081-13 的做法，不只换哈希，也不放宽「逐字节」判据）：
  //   改前版 4b1bc0744 之后 cloudfunctions/export 又有 64 个提交（下面 EXPORT_AFTER 逐号钉死，多一个、少一个、未提交修改都判红），
  //   差异文件 15 个、共 +1004 −383（问1104-33 重钉：又多 6 个提交——问1093-06 255a359ad／52971b266 库存台账多「入库单号」「库龄(天)」两列（声明④）、问1093-07 656982960／82c99b262 经营报告表4去平均成本列（不在 A 段十种导出内）、问1081-45-26 068b8146c 价差常量收一处、问1081-45-22 4de297e53 撤销单位哨兵 orgdoc +1；）（问1081-35 e0fbcb825 index.js +6：贸易分公司领导导库存台账／收发存同公司领导；问1081-37 f0d1e348e index.js +4 −2：经营报告额度节闸改 FULL_UNITS；均为 10-03 用户令，只动权限闸，不改 A 段产物；原 56 提交 +956 −371）（EXPORT_NUMSTAT 的文件名与行数逐行钉死）。这些后续提交里只有三处会改变 A 段对照的产物，逐处声明且各只准一种形状：
  //     ① 到货通知单／提货申请单：sheet 名多「-山晋自营」后缀（问1004-10/-11/-12/-17/-18，5beebc288 导出按账本分表）；
  //     ② 出入库流水表：行 6 末尾不再多生成一个无字无色的空格 Y6（旧版 Y6＝{v:'',t:'s'} 空串）；
  //     ③ salebilldata 返回的每行多 weightShow 显示格，且必须恰等于该行 weight（问941，a626a6e98：没数留空、有数同 weight）。
  //   除这三处外，十种导出的返回字段与表内容仍须与改前版逐单元格一致；声明之外的任何差异判红。
  const EXPORT_AFTER = '068b8146c,0759c3c4f,0aa2bcf79,1055f9577,124c2a1c4,16ce63988,1c7f415ec,255a359ad,25a5a22d1,29b124e64,30d9b5810,36390d87f,3a1b1d181,3b0633f87,3fde98b96,416279b54,4bbd14764,4be29ce99,4de297e53,52971b266,5367ea5d9,5beebc288,656982960,6d0903ff3,6deab62f8,71c5f451d,7799369d7,7aa306c36,7b92d27d6,800739b54,8161acc97,81b70d748,82c99b262,8418362e4,8646a584a,877a216a6,904e4ebf0,96b464739,98aa673cb,9b560de70,9b847394c,9c2f62b1d,9cec0ce07,9cff72d36,a0f3acf18,a149bbfa2,a4a4551e8,a4b7db493,a4d0e9b23,a626a6e98,b7f34f190,b8ac85948,bab5557ec,c56f891ec,cc77e4456,d15f06c40,d752dcd86,dbd374c18,e0fbcb825,eb8951a91,efe72cd3f,f0d1e348e,f3e6070b6,f8a39647d';
  const EXPORT_NUMSTAT = 'cloudfunctions/export/arcalc.js|cloudfunctions/export/exportfmt.js|cloudfunctions/export/fifo.js|cloudfunctions/export/index.js|cloudfunctions/export/itk.js|cloudfunctions/export/listx.js|cloudfunctions/export/oprreport.js|cloudfunctions/export/oprtext.js|cloudfunctions/export/orgdoc.js|cloudfunctions/export/orgunits.js|cloudfunctions/export/periodempty.js|cloudfunctions/export/price.js|cloudfunctions/export/speckey.js|cloudfunctions/export/twobooks.js|cloudfunctions/export/writegate.js';
  const gitO = a => { try { return cp.execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }); } catch (e) { return 'ERR'; } };
  ok(gitO(['log', '--format=%H', BASE_REV + '..HEAD', '--', 'cloudfunctions/export']).trim().split('\n').filter(Boolean).map(x => x.slice(0, 9)).sort().join(',') === EXPORT_AFTER && gitO(['status', '--short', '--', 'cloudfunctions/export']).trim() === '', 'A0 改前版之后 cloudfunctions/export 只有声明过的 64 个提交且无未提交修改');
  { const ns = gitO(['diff', '--numstat', BASE_REV, 'HEAD', '--', 'cloudfunctions/export']).trim().split('\n').map(l => l.split('\t')); const tot = ns.reduce((a, x) => [a[0] + (+x[0]), a[1] + (+x[1])], [0, 0]);
    ok(ns.map(x => x[2]).sort().join('|') === EXPORT_NUMSTAT && tot[0] === 1004 && tot[1] === 383, 'A0 差异文件恰为 15 个、共 +1004 −383（' + tot[0] + '／' + tot[1] + '）'); }
  const SUF = '-山晋自营';
  // 把改前版的表套上声明的三处差异之一后再与新版逐单元格比；套用前先核旧版确有该形状，核不到就判红（不白套）
  const declare = (name, oldCells, newCells) => {
    const o = JSON.parse(JSON.stringify(oldCells)), notes = [];
    if (name === 'arrival' || name === 'pickup') {
      const want = name === 'arrival' ? '到货通知单' : '提货申请单';
      if (o.length === 1 && o[0][0] === want && newCells[0] && newCells[0][0] === want + SUF) { o[0][0] = want + SUF; notes.push('sheet 名加「' + SUF + '」'); }
    }
    if (name === 'flow') {
      const y = o[0] && o[0][1] && o[0][1].Y6, ny = newCells[0] && newCells[0][1] && newCells[0][1].Y6;
      if (y && y.v === '' && y.t === 's' && ny === undefined) { delete o[0][1].Y6; notes.push('行 6 少末尾空格 Y6'); }
    }
    if (name === 'ledger') {
      // 声明④（问1093-06/问887，255a359ad／52971b266）：库存台账每张表末尾多「入库单号」「库龄(天)」两列（K→M），其余逐单元格不变
      let good = o.length === newCells.length && o.length > 0;
      for (let i = 0; good && i < o.length; i++) {
        const os = o[i][1], ns = newCells[i][1];
        const rm = /^A1:K(\d+)$/.exec(os['!ref'] || ''), rn = /^A1:M(\d+)$/.exec(ns['!ref'] || '');
        if (!(o[i][0] === newCells[i][0] && rm && rn && rm[1] === rn[1])) { good = false; break; }
        if (Object.keys(os).some(k => /^[LM]\d+$/.test(k))) { good = false; break; }
        if (!(ns.L4 && ns.L4.v === '入库单号' && ns.M4 && ns.M4.v === '库龄(天)')) { good = false; break; }
        if (!(JSON.stringify((ns['!cols'] || []).slice(0, 11)) === JSON.stringify(os['!cols']) && (ns['!cols'] || []).length === 13)) { good = false; break; }
        os['!ref'] = ns['!ref'];
        os['!cols'] = ns['!cols'];
        os['!merges'] = (os['!merges'] || []).map(m => (m.e.c === 10 ? Object.assign({}, m, { e: Object.assign({}, m.e, { c: 12 }) }) : m));
        const ordered = {};   // 键序按新版排，逐字比较时顺序也算
        Object.keys(ns).forEach(k => { ordered[k] = /^[LM]\d+$/.test(k) ? ns[k] : os[k]; });
        o[i][1] = ordered;
      }
      if (good) notes.push('台账多「入库单号」「库龄(天)」两列');
    }
    return { cells: o, notes };
  };

  console.log('A 新旧对照');
  for (const c of CASES) {
    const a = await run(exOld, c), b = await run(exNew, c);
    if (!(a.r && a.r.ok && b.r && b.r.ok)) { ok(false, 'A ' + c[0] + ' 两版都应导出成功（旧 ' + JSON.stringify(a.r).slice(0, 60) + ' / 新 ' + JSON.stringify(b.r).slice(0, 60) + '）'); continue; }
    const kv = r => { const o = {}; Object.keys(r).filter(k => k !== 'url' && k !== 'fileID').sort().forEach(k => { o[k] = r[k]; }); return JSON.stringify(o); };
    // 声明③：salebilldata 每行 weightShow 必须恰等于 weight，核过后从新版返回里去掉再比；数据类返回的其余字段仍逐字一致
    let wsNote = '';
    if (c[0] === 'salebilldata' && b.r && b.r.data && Array.isArray(b.r.data.rows) && a.r.data && Array.isArray(a.r.data.rows) && b.r.data.rows.length === a.r.data.rows.length && b.r.data.rows.every((x, i) => x.weightShow !== undefined && a.r.data.rows[i].weightShow === undefined && x.weightShow === x.weight)) { b.r.data.rows.forEach(x => { delete x.weightShow; }); wsNote = '（除声明的 weightShow 一格外）'; }
    const keysOk = JSON.stringify(Object.keys(a.r).sort()) === JSON.stringify(Object.keys(b.r).filter(k => k !== 'url').sort());
    const retOk = kv(a.r) === kv(b.r);
    let how = '';
    if (a.f.length !== b.f.length) how = '上传份数不同';
    else if (!a.f.length) how = '无上传(' + (b.r.rows !== undefined ? '数据类' : '') + ')';
    else {
      const same = a.f.every((x, i) => strip(x.path) === strip(b.f[i].path) && Buffer.compare(x.buf, b.f[i].buf) === 0);
      if (same) how = '逐字节一致';
      else {
        let cellSame = true, noted = [];
        try { cellSame = a.f.every((x, i) => JSON.stringify(cells(x.buf)) === JSON.stringify(cells(b.f[i].buf))); } catch (e) { cellSame = false; }
        if (!cellSame) { try { cellSame = a.f.length === 1 && (() => { const nc = cells(b.f[0].buf), d = declare(c[0], cells(a.f[0].buf), nc); noted = d.notes; return d.notes.length === 1 && JSON.stringify(d.cells) === JSON.stringify(nc); })(); } catch (e) { cellSame = false; } }
        how = cellSame ? (noted.length ? '字节不同，除声明的一处（' + noted[0] + '）外逐单元格一致' : '字节不同但逐单元格（值／类型／样式／合并／列宽）一致，差异来自 zip 内时间戳') : '表内容不同';
      }
    }
    const fine = keysOk && retOk && /逐字节一致|逐单元格|无上传/.test(how);
    ok(fine, 'A ' + c[0] + '：返回字段' + (keysOk && retOk ? '一致（新版仅多 url）' + wsNote : '不一致') + '；文件：' + how);
  }

  console.log('B 往返延迟对照（本地桩，读库／上传／取链接／写记录各加一个往返）');
  const rows = [];
  let budgetOk = true, readsOk = true, oldSlow = true;
  const FR = CASES.filter(c => c[0] === 'finrecon')[0];
  for (const rtt of [0, 60, 150]) {
    const a = await run(exOld, FR, rtt), b = await run(exNew, FR, rtt);
    rows.push({ rtt, 旧ms: a.ms, 新ms: b.ms, 旧读: a.n.gets, 新读: b.n.gets, 旧上传: a.n.up, 新上传: b.n.up, 旧写记录: a.n.add, 新写记录: b.n.add, 旧取链接: a.n.url, 新取链接: b.n.url });
    if (b.n.gets > a.n.gets) readsOk = false;
    if (rtt === 150) {
      if (!(b.ms <= 5 * rtt + 100)) budgetOk = false;     // 5 个串行段＋计算余量
      if (!(a.ms >= 8 * rtt)) oldSlow = false;              // 改前 8 个往返全串行
    }
  }
  console.log('  往返 | 改前ms | 改后ms | 读库次数(前→后) | 上传 | 写记录 | 取链接(前→后)');
  rows.forEach(x => console.log('  ' + String(x.rtt).padStart(4) + ' | ' + String(x.旧ms).padStart(6) + ' | ' + String(x.新ms).padStart(6) + ' | ' + x.旧读 + '→' + x.新读 + ' | ' + x.旧上传 + '→' + x.新上传 + ' | ' + x.旧写记录 + '→' + x.新写记录 + ' | ' + x.旧取链接 + '→' + x.新取链接));
  ok(readsOk, 'B1 finrecon 改后读库次数不多于改前（0／60／150 三档）');
  ok(oldSlow, 'B2 150ms 档改前耗时 ≥ 8 个往返（' + rows[2].旧ms + 'ms）');
  ok(budgetOk, 'B3 150ms 档改后耗时 ≤ 5 个往返＋100ms（' + rows[2].新ms + 'ms ≤ ' + (5 * 150 + 100) + 'ms）');
  ok(rows[2].新ms <= rows[2].旧ms * 0.7, 'B4 150ms 档改后比改前至少快三成（' + rows[2].旧ms + '→' + rows[2].新ms + 'ms）');
  // 其余类型：150ms 下改后不慢于改前
  let notSlower = true; const slowList = [];
  for (const c of CASES) {
    if (c[0] === 'finrecon') continue;
    const a = await run(exOld, c, 100), b = await run(exNew, c, 100);
    if (b.ms > a.ms + 40) { notSlower = false; slowList.push(c[0] + ' ' + a.ms + '→' + b.ms); }
    console.log('  ' + c[0].padEnd(12) + ' 100ms 档 改前 ' + a.ms + 'ms → 改后 ' + b.ms + 'ms（读库 ' + a.n.gets + '→' + b.n.gets + '）');
  }
  ok(notSlower, 'B5 其余各类 100ms 档改后不慢于改前（容差 40ms）' + (slowList.length ? '：' + slowList.join('、') : ''));

  console.log('C 语义');
  let allUrl = true; const noUrl = [];
  for (const c of CASES) { if (c[0] === 'salebilldata') continue; const b = await run(exNew, c); if (!(b.r.ok && /^https:\/\//.test(String(b.r.url || '')))) { allUrl = false; noUrl.push(c[0]); } }
  ok(allUrl, 'C1 各类文件导出的返回都带 https 直链' + (noUrl.length ? '，缺：' + noUrl.join('、') : ''));
  { const b = await run(exNew, FR); ok(b.logs.length === 1 && b.logs[0].fileID === b.r.fileID, 'C2 exports 恰好记 1 条且 fileID 与返回一致（' + b.logs.length + ' 条）'); }
  urlThrow = true; { const b = await run(exNew, FR); ok(b.r.ok === true && b.r.url === '' && b.logs.length === 1, 'C3 取链接抛错：ok 仍为 true、url 为空、记录照写'); } urlThrow = false;
  addThrow = true; { const b = await run(exNew, FR); ok(b.r.ok === true && /^https:/.test(b.r.url), 'C4 写记录失败被吞：导出照成功、链接照返'); } addThrow = false;
  upThrow = true; { const b = await run(exNew, FR); ok(b.r.ok === false && b.logs.length === 0, 'C5 上传失败：ok:false、不记导出记录（' + JSON.stringify(b.r).slice(0, 60) + '）'); } upThrow = false;
  // 权限不放宽：库管导财务对账、访客导流水仍被拦
  { const x = await run(exNew, ['x', { type: 'finrecon', orderId: 'out1' }, 'o-k']); const y = await run(exNew, ['x', { type: 'flow', start: R.start, end: R.end }, 'o-nobody']); ok(x.r.ok === false && y.r.ok === false && x.f.length === 0 && y.f.length === 0, 'C6 库管导财务对账、陌生人导流水仍被拦，且没有生成文件'); }

  console.log('D 前端 xls.js');
  const xsrc = fs.readFileSync(path.join(ROOT, 'miniprogram/utils/xls.js'), 'utf8');
  function fe(cfg) {
    const calls = [], modals = [];
    let fcalls = 0;
    const wx = {
      env: { USER_DATA_PATH: '/u' },
      showLoading: o => calls.push('showLoading:' + o.title), hideLoading: () => calls.push('hideLoading'),
      cloud: {
        callFunction: () => { fcalls++; return new Promise(r => setTimeout(() => r({ result: cfg.result }), 20)); },
        downloadFile: o => { calls.push('cloud.downloadFile:' + o.fileID); return Promise.resolve({ tempFilePath: '/tmp/rand' }); }
      },
      downloadFile: o => { calls.push('wx.downloadFile:' + o.url + '>' + o.filePath); setTimeout(() => { if (cfg.dlFail) o.fail({ errMsg: cfg.dlFail }); else o.success({ statusCode: 200, filePath: o.filePath }); }, 5); },
      getFileSystemManager: () => ({ copyFileSync: (a, b) => calls.push('copy:' + a + '>' + b) }),
      openDocument: o => { calls.push('open:' + o.filePath); o.success({}); }
    };
    const m = { exports: {} };
    const req = id => /dlfile\.js$/.test(id) ? require(path.join(ROOT, 'miniprogram/utils/dlfile.js')) : /user\.js$/.test(id) ? { getName: () => 'T' } : /api\.js$/.test(id) ? { modal: o => modals.push(o) } : require(id);
    global.wx = wx;   // 问870 后 xls.js 经 dlfile.js 下载，dlfile 读全局 wx
    vm.runInNewContext('(function(module,exports,require,wx,setTimeout,console){' + xsrc + '\n})', {})(m, m.exports, req, wx, setTimeout, console);
    return { x: m.exports, calls, modals, fc: () => fcalls };
  }
  const R1 = { ok: true, fileID: 'cloud://a/f.xlsx', fileName: '规范名.xlsx', url: 'https://t.example/f.xlsx' };
  { const f = fe({ result: R1 }); await f.x.exportXls({ type: 'flow' });
    ok(f.calls.some(c => c === 'wx.downloadFile:https://t.example/f.xlsx>/u/规范名.xlsx') && !f.calls.some(c => /^(copy|cloud\.downloadFile)/.test(c)) && f.calls.indexOf('open:/u/规范名.xlsx') > 0,
      'D1 有直链：wx.downloadFile 直接落规范名、不复制、不走 cloud.downloadFile，再打开（' + f.calls.join(' → ') + '）'); }
  { const f = fe({ result: R1, dlFail: 'downloadFile:fail url not in domain list' }); await f.x.exportXls({ type: 'flow' });
    ok(f.calls.some(c => c === 'cloud.downloadFile:cloud://a/f.xlsx') && f.calls.some(c => c === 'copy:/tmp/rand>/u/规范名.xlsx') && f.calls.some(c => c === 'open:/u/规范名.xlsx') && f.modals.length === 0,
      'D2 直连被拒（域名不在合法域名）：退回 fileID 下载、复制成规范名、照常打开、不弹错');
    f.calls.length = 0; await f.x.exportXls({ type: 'flow' });
    ok(f.calls.some(c => /^wx\.downloadFile/.test(c)) && f.calls.some(c => /^cloud\.downloadFile/.test(c)) && f.calls.some(c => c === 'open:/u/规范名.xlsx') && f.modals.length === 0, 'D2b 再导一次：直连仍被拒也照常退回 fileID 下载并打开，不弹错'); }
  { const f = fe({ result: Object.assign({}, R1, { url: '' }) }); await f.x.exportXls({ type: 'flow' });
    ok(!f.calls.some(c => /^wx\.downloadFile/.test(c)) && f.calls.some(c => /^cloud\.downloadFile/.test(c)) && f.calls.some(c => /^copy:/.test(c)), 'D3 无直链：走 fileID 下载＋复制，同改前'); }
  { const f = fe({ result: R1 }); const opt = { type: 'flow', start: 'a' };
    const p1 = f.x.exportXls(opt), p2 = f.x.exportXls(opt), p3 = f.x.exportXls({ type: 'flow', start: 'b' });
    await Promise.all([p1, p2, p3]);
    ok(f.fc() === 2, 'D4 同一请求在途再点只发一次云函数，不同请求各发一次（共 ' + f.fc() + ' 次，应 2）');
    await f.x.exportXls(opt); ok(f.fc() === 3, 'D5 完成后可再导（共 ' + f.fc() + ' 次，应 3）'); }
  { const f = fe({ result: { ok: false, msg: '无权限或不存在' } }); await f.x.exportXls({ type: 'flow' });
    ok(f.modals.length === 1 && /无权限/.test(JSON.stringify(f.modals[0])) && f.calls[f.calls.length - 1] === 'hideLoading', 'D6 失败：照旧弹窗、关加载框');
    await f.x.exportXls({ type: 'flow' }); ok(f.fc() === 2 && f.modals.length === 2, 'D6b 失败后可立即再点'); }

  if (!MUT && !process.env.D6140_SKIPE) {
    console.log('E 变异反证（子进程）');
    const muts = [
      ['M1 去掉读库预取', { file: 'cloudfunctions/export/index.js', from: "fetchByMode = preWrap(fetchByMode, 'fetch');", to: '' }, /B[1-5]|A /],
      ['M2 写记录与取链接改串行', { file: 'cloudfunctions/export/index.js', from: 'await Promise.all([logExport(fileID, fileName, type, by, extra), tempUrl(fileID)]);', to: '[await logExport(fileID, fileName, type, by, extra), await tempUrl(fileID)];' }, /B3/],
      ['M3 不返直链', { file: 'cloudfunctions/export/index.js', from: '  return r[1];\n}', to: "  return '';\n}" }, /C1/],
      ['M4 去掉前端在途复用', { file: 'miniprogram/utils/xls.js', from: 'if (B[key]) return B[key];', to: '' }, /D4/],
      ['M5 去掉直连下载', { file: 'miniprogram/utils/xls.js', from: '(d.url ? new Promise', to: '(false ? new Promise' }, /D1/]
    ];
    for (const [nm, mu, want] of muts) {
      const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D6140_MUT: JSON.stringify(mu) }), encoding: 'utf8', timeout: 280000, maxBuffer: 64 << 20 });
      const out = String(r.stdout || '');
      const reds = out.split('\n').filter(l => /❌/.test(l));
      ok(r.status === 1 && reds.some(l => want.test(l)), 'E ' + nm + ' → 红（' + (reds[0] || '无红').trim().slice(0, 60) + '；rc=' + r.status + '）');
    }
  }
  console.log(bad === 0 ? '\n✅ d6140 全部通过' : '\n❌ d6140 有 ' + bad + ' 处不对');
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
