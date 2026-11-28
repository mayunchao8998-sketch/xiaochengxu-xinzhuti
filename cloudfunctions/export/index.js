// 导出 Excel：对账表 / 出入库流水 / 库存台账
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
// xlsx-js-style 是 xlsx 0.18.5 的同 API 分支，多出单元格样式写入（社区版 xlsx 写不了字体/边框）
const XLSX = require('xlsx-js-style');
const db = cloud.database();
const ITK = require('./itk.js');   // 问876：云函数互调的本人身份凭条（shared/itk.js 生成的镜像）
const WG = require('./writegate.js');   // 2026-10-10 T 路（Codex 终审 P1-2）：共同停写闸（shared/writegate.js 生成的镜像）
const _ = db.command;

// 每次导出都在 exports 集合记一条索引（马超 2026-09-16 ⑦：出库单等导出件自动同步到 Mac）。
// Mac 端的 daobiao-sync 每天按此查新增、凭 fileID 下载文件到本机。写失败不拖导出主流程。
async function logExport(fileID, fileName, type, by, extra) {
  try {
    await db.collection('exports').add({ data: Object.assign({}, extra && typeof extra === 'object' ? extra : {}, {   // 问205-11：运营报告多记期间、快照状态、版本、是否用了 AI、数据指纹
      fileID: String(fileID || ''), fileName: String(fileName || ''), type: String(type || ''),
      by: String(by || ''), at: db.serverDate(),
      ymd: new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)
    }) });
  } catch (e) { console.error('exports 索引写入失败（不影响导出）', e && e.message); }
}

// 问768：导出返回里直接带临时下载链接，前端不必再向云端换一趟链接。取不到就返空串，前端退回 wx.cloud.downloadFile(fileID)，不影响导出
async function tempUrl(fileID) {
  try {
    const r = await cloud.getTempFileURL({ fileList: [fileID] });
    const u = r && r.fileList && r.fileList[0] && r.fileList[0].tempFileURL;
    return /^https:\/\//.test(String(u || '')) ? String(u) : '';
  } catch (e) { return ''; }
}
// 问768：写导出记录与取临时链接互不依赖，同时发；两个都等完再返回（记录不丢，logExport 自己吞写失败、语义不变）
async function finishExport(fileID, fileName, type, by, extra) {
  const r = await Promise.all([logExport(fileID, fileName, type, by, extra), tempUrl(fileID)]);
  return r[1];
}

const ORG = '山晋国际贸易（海南）有限公司';
const WH = '闻喜库';
const MODE_TEXT = { in: '入库', out: '出库', direct: '直发' };
const STATUS_TEXT = { ok: '已匹配', diff: '数量不符', missing: '未登记', extra: '我方多出',
                      redflush: '红冲/退货', reversed: '被红冲的原行' };

// 与 api 的 showCode 逐字同一套：出库/直发对外一律用提货单号。
// 导出的单据和文件名是拿给库房、司机、客户看的，必须跟纸质提货单上印的号一致。
// 这一行有没有凭证。入库：照片；销售出库/直发：这辆车的盖章出库单（warehouseBills 按车一条，
// 老单只有单头 warehouseBill 时当整单的）。多车单只看本行车牌那一张，别的车传了不算这行的。
function hasVoucher(o, it) {
  if ((o.photos && o.photos.length)) return '有';
  if (o.mode === 'in') return '缺';
  const bills = (Array.isArray(o.warehouseBills) && o.warehouseBills.length)
    ? o.warehouseBills
    : (o.warehouseBill && o.warehouseBill.at ? [o.warehouseBill] : []);
  if (!bills.length) return '缺';
  const t = String((it && it.truck) || '').replace(/\s+/g, '');
  if (!t) return '有';
  const hit = bills.some(function (b) { return String((b && b.truck) || '').replace(/\s+/g, '').indexOf(t) >= 0; });
  return hit ? '有' : '缺';
}

// 2026-09-24 D25 ⑥：批次涨跌的服务端结果凭证——只认本人、30 分钟内的
// 2026-09-24 返修 29（审核 5e-29）：凭证挪出 exports（Mac 端同步线的文件索引），改存单独的 batchPnlVouchers（type voucher）
// 2026-09-27 第 71 条（规格-71 §2 导出）：读失败照抛，统一话术「暂时出不了，请稍后再试」（总 catch 见中文原样回）；按 _id 读只有「确实不存在」当空
function readDown(err) { console.error('[71] 导出读失败', err && (err.errCode + ' ' + (err.errMsg || err.message))); throw new Error('暂时出不了，请稍后再试'); }
function absentNull(err) { return /document.*(not exist|does not exist)|文档不存在/i.test(String((err && (err.errMsg || err.message)) || err || '')) ? null : readDown(err); }
const BATCH_VOUCHER_MS = 30 * 60000;
async function batchVoucher(id, openid) {
  const k = String(id || '');
  if (!k || !openid) return null;
  const r = await db.collection('batchPnlVouchers').doc(k).get().catch(absentNull);   // 2026-09-27 71（5cj）
  const v = r && r.data;
  if (!v || v.type !== 'voucher' || String(v.openid || '') !== String(openid)) return null;
  if (!(Date.now() - Number(v.atMs || 0) <= BATCH_VOUCHER_MS)) return null;
  return v;
}
function showCode(o) {
  if (!o) return '';
  const t = String(o.ticketNo || '').trim();
  if ((o.mode === 'out' || o.mode === 'direct') && /^SJTH-\d{6}-\d{3}$/.test(t)) return t;
  return String(o.code || '');
}

// 销售单号跟提货单号同期同序：SJTH-202608-001 → XS-202608-001；历史 CK 号仍按老规则。
function saleCodeOf(code) {
  const c = String(code || '');
  if (!c) return '';
  return c.indexOf('SJTH-') === 0 ? 'XS-' + c.slice(5) : 'XS' + c.slice(2);
}

function pad(n) { return String(n).padStart(2, '0'); }

// 云函数跑在 UTC，统一 +8 小时按北京时间输出，和小程序里显示的时间对齐
function stamp(d) {
  const base = d ? new Date(d) : new Date();
  const x = new Date(base.getTime() + 8 * 3600 * 1000);
  return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate());
}

function full(d) {
  if (!d) return '';
  const base = new Date(d);
  if (isNaN(base.getTime())) return '';
  const x = new Date(base.getTime() + 8 * 3600 * 1000);
  return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate())
    + ' ' + pad(x.getUTCHours()) + ':' + pad(x.getUTCMinutes());
}

function n3(v) { const x = Number(v); return (v === null || v === undefined || v === '' || !isFinite(x)) ? '' : Number(x.toFixed(3)); }   // 问894：没数不当 0，空着不显示
function n3v(v) { const x = Number(v); return isFinite(x) ? Number(x.toFixed(3)) : 0; }   // 问941：运算用，没数按 0 参与加减乘/Math.min/.toFixed（显示格用 n3，空串不能进运算）
// 2026-10-16 X02（D23 原文：用户 09-24「盘螺 6 闻喜库核对时，要用吨，不是件。盘螺是过磅」；落地见 docs/改动文件清单-20260918.md §117「导出各表盘螺那行件数格留空」）：
// 各表判盘螺只走这一个口子，口径同 api isCoilRow：有 cat 看 cat，没有再看规格名。
function isCoilRow(it) {
  if (!it) return false;
  return it.cat ? String(it.cat) === '盘螺' : String(it.spec || '').indexOf('盘螺') >= 0;
}
// 2026-10-16 X12：导出时间精确到分钟（北京时间）
function exportTime() { return full(new Date()); }
// 2026-10-16 X9：单据在表尾空一行写导出时间（只追加一行，不动模板里任何行列位置）
// 问869-X2：页名不许含 \ / ? * [ ] :，不超过 31 字；文件名去掉路径和保留字符
function safeSheet(n) { return String(n === undefined || n === null ? '' : n).replace(/[\\\/?*\[\]:]/g, '').slice(0, 31) || '导出'; }
function safeFile(n) { return String(n === undefined || n === null ? '' : n).replace(/[\\\/:*?"<>|\s]/g, '').slice(0, 60) || '导出'; }
function addStamp(ws) {
  const ref = ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']) : null;
  if (!ref) return ws;
  XLSX.utils.sheet_add_aoa(ws, [['导出时间：' + exportTime()]], { origin: { r: ref.e.r + 2, c: 0 } });
  return ws;
}
// 2026-10-16 X09：给"自己拼版式"的表加性补样式（只写 s / z / 列宽，不动合并、行列位置）。
// opt.hr：表头行（0 起）；opt.fit：true 才按内容重算列宽（模板表不要）；opt.maxW：列宽上限
const XF = require('./exportfmt.js');   // 问957：版式、重量格、流水结算状态文案两份导出共用一份（正本 shared/exportfmt.js）
function decorate(ws, opt) { return XF.decorate(XLSX, ws, opt); }
// 问869-12：数据行数＝表头之后、第一个空行之前的行，不含标题、表头、合计、注；没有冻结行（找不到表头）返回 null，调用方退回旧口径
function dataRowsOf(ws) {
  if (!ws || !ws['!ref'] || !Number.isFinite(ws['!freezeRows'])) return null;
  const hr = ws['!freezeRows'] - 1, rg = XLSX.utils.decode_range(ws['!ref']);
  let n = 0;
  for (let r = hr + 1; r <= rg.e.r; r++) {
    let any = false, first = '';
    for (let c = rg.s.c; c <= rg.e.c; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r: r, c: c })];
      if (cell && cell.v !== undefined && cell.v !== null && String(cell.v) !== '') { any = true; if (c === rg.s.c) first = String(cell.v); }
    }
    if (!any) break;   // 空行之后只剩合计、注，不再数
    if (/^(合计|暂无数据|期初应收|应收利息|期末应收|注：)/.test(first)) continue;
    n++;
  }
  return n;
}
// 2026-10-16 X10/X11/X12：厂边库列表表——标题行（带导出时间）、表头、数据、合计行；没数据写「暂无数据」
const LX_TOTAL = {
  settle_todo: /^吨数$/, settle_done: /^吨数$/, inv_todo: /^吨数$|金额/, inv_done: /含税金额|单数/,
  inventory: /^在库吨$|^超卖吨$|在库成本/, unit_bal: /件数$|吨$/, mill: /^库存（件）$/, profit: /^在库吨$/
};
function listxSheet(lx, kind) {
  const head = lx.head, rows = lx.rows || [];
  const aoa = [['厂边库　' + lx.name + '　导出时间：' + exportTime()], head];
  const merges = [{ s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(0, head.length - 1) } }];
  if (!rows.length) {
    aoa.push(['暂无数据']);
    merges.push({ s: { r: 2, c: 0 }, e: { r: 2, c: Math.max(0, head.length - 1) } });
  } else {
    rows.forEach(function (r) { aoa.push(r); });
    const re = LX_TOTAL[kind];
    if (re) {
      const tot = head.map(function (h, c) {
        if (!re.test(String(h))) return '';
        let sum = 0, any = false;
        const money = /金额|成本/.test(String(h)), K = money ? 100 : 1000;   // 问894续L1：整数分／毫吨累加
        for (let i = 0; i < rows.length; i++) { const v = rows[i][c]; if (typeof v === 'number') { sum += Math.round(v * K); any = true; } else if (v !== '' && v !== undefined && v !== null) return ''; }
        return any ? (money ? n2(sum / 100) : n3(sum / 1000)) : '';
      });
      if (tot.some(function (x) { return x !== ''; })) { tot[0] = '合计'; aoa.push(tot); }
    }
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = merges;
  return decorate(ws, { hr: 1 });
}
// 2026-11-03 问451 应收导出（集采分公司、物资贸易总部）：台账／对账单／账龄三张，样式照现有导出——宋体、标题加粗 14、第二行导出时间、空一行、表头 EFEAE0 加粗、末行合计
function sheetAr(kind, unit, data, ck) {
  const AC = require('./arcalc.js');
  const f2 = function (f) { return n2(Number(f || 0) / 100); };
  const stamp2 = ['导出时间：' + exportTime()];
  let aoa, tot;
  if (kind === 'ledger') {
    aoa = [[unit + ' · 应收台账'], stamp2, [], ['客户', '应收余额（元）', '其中逾期（元）', '最长逾期（天）', '近30天发货（元）', '近30天回款（元）', '应收利息（元）', '付款条件', '计划号']];
    data.rows.forEach(function (r) { aoa.push([r.customerName, f2(r.balanceFen), f2(r.overdueFen), r.maxOverdueDays, f2(r.recentShipFen), f2(r.recentPayFen), f2(r.interestFen), r.termsText || '', r.planCodes || '']); });
    const t = data.summary; tot = ['合计', f2(t.balanceFen), f2(t.overdueFen), '', f2(t.recentShipFen), f2(t.recentPayFen), f2(t.interestFen), '', ''];
  } else if (kind === 'statement') {
    aoa = [[unit + ' · 对账单 · ' + ck + ' · ' + data.month], stamp2, [], ['日期', '类型', '计划号', '出库单号', '规格', '吨数', '单价（元/吨）', '金额（元）', '付款条件', '说明']];
    data.lines.forEach(function (l) { aoa.push([l.date, l.kind === 'ship' ? '发货' : l.kind === 'fund' ? '扣客户资金' : l.kind === 'pay' ? '回款' : '调整', l.planCode || '', l.outCode, l.spec, l.weight || '', l.unitPrice || '', f2(l.amountFen), l.termsText || '', l.reason || l.way || '']); });
    aoa.push(['期初应收（元）', '', '', '', '', '', '', f2(data.openingFen), '', '']);
    aoa.push(['应收利息（元）', '', '', '', '', '', '', f2(data.interestFen), '', '']);
    tot = ['期末应收（元）', '', '', '', '', '', '', f2(data.closingFen), '', '本期发货 ' + f2(data.shipFen) + '　本期回款 ' + f2(data.payFen)];
  } else {
    aoa = [[unit + ' · 账龄分析'], stamp2, [], ['客户', '应收余额（元）', '其中逾期（元）', '最长逾期（天）'].concat(AC.BUCKETS.map(function (b) { return b + '（元）'; })).concat(['应收利息（元）', '付款条件', '计划号', '上次跟进', '下次跟进'])];
    data.overdue.forEach(function (r) { aoa.push([r.customerName, f2(r.balanceFen), f2(r.overdueFen), r.maxOverdueDays].concat(r.bucketsFen.map(f2)).concat([f2(r.interestFen), r.termsText || '', r.planCodes || '', r.lastFollowAt || '', r.nextFollowAt || ''])); });
    tot = ['合计', '', f2(data.overdue.reduce(function (a, r) { return a + r.overdueFen; }, 0)), ''].concat(data.bucketsFen.map(f2)).concat([f2(data.overdue.reduce(function (a, r) { return a + (r.interestFen || 0); }, 0)), '', '', '', '']);
  }
  aoa.push(tot);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(0, aoa[3].length - 1) } }];
  decorate(ws, { hr: 3 });
  const ref = XLSX.utils.decode_range(ws['!ref']);
  for (let r = ref.s.r; r <= ref.e.r; r++) for (let c = ref.s.c; c <= ref.e.c; c++) {
    const cell = ws[XLSX.utils.encode_cell({ r: r, c: c })]; if (!cell) continue;
    cell.s = Object.assign({}, cell.s || {}); cell.s.font = Object.assign({}, cell.s.font || {}, { name: '宋体' });
    if (r === ref.e.r) cell.s.font = Object.assign({}, cell.s.font, { bold: true });
  }
  return ws;
}
// 问701 公式注入防护：任何文本格以 = + - @ 开头，Excel 会当公式执行；落盘前统一补一个前导单引号（只动文本格，数字格和带公式的格不碰）
function safeCellText(v) { return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v; }
function writeXlsx(wb) {
  Object.keys(wb.Sheets || {}).forEach(function (n) {
    const ws = wb.Sheets[n] || {};
    Object.keys(ws).forEach(function (k) {
      if (k.charAt(0) === '!') return;
      const c = ws[k];
      if (!c || c.t !== 's' || c.f || typeof c.v !== 'string') return;
      const nv = safeCellText(c.v);
      if (nv !== c.v) { c.v = nv; if (typeof c.w === 'string') c.w = safeCellText(c.w); }
    });
  });
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}
// 冻结窗格：xlsx-js-style 1.2.0 不写 <pane>，落盘后改 sheet1.xml 补上。jszip 在本云函数 package.json 里（物流轨迹同款）；加载或改写失败就原样交，不拖垮导出
async function withFreeze(buf, wb) {
  try {
    const names = wb.SheetNames || [];
    const marks = names.map(function (n) { return Number((wb.Sheets[n] || {})['!freezeRows'] || 0); });
    if (!marks.some(function (x) { return x > 0; })) return buf;
    const JSZip = require('jszip');
    const zip = await JSZip.loadAsync(buf);
    for (let i = 0; i < marks.length; i++) {
      if (!(marks[i] > 0)) continue;
      const f = 'xl/worksheets/sheet' + (i + 1) + '.xml';
      const x = await zip.file(f).async('string');
      zip.file(f, injectFreeze(x, marks[i]));
    }
    return await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  } catch (e) { console.error('[X09] 冻结窗格没写成，原样交付', e && e.message); return buf; }
}
function injectFreeze(xml, rows) {
  const pane = '<pane ySplit="' + rows + '" topLeftCell="A' + (rows + 1) + '" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/>';
  if (/<sheetView\b[^>]*\/>/.test(xml)) return xml.replace(/<sheetView\b([^>]*)\/>/, '<sheetView$1>' + pane + '</sheetView>');
  return xml.replace(/<sheetView\b([^>]*)>/, '<sheetView$1>' + pane);
}
// 合计格：公式要留（人在 Excel 里增删行能自动跟着变），但缓存值必须写真数。
// 原来一律写 v:0 —— 桌面 Excel/WPS 打开会重算所以看不出来，可微信内置的文件预览
// 只渲染缓存值，库房收到的提货申请单合计就是 0。两个都写，哪种阅读器都对。
function sumCell(ws, addr, from, to, col, val, dp) {   // 问894续L3：金额列传 dp=2（元 2 位），吨、件默认 3 位
  ws[addr] = { t: 'n', v: Number(Number(val || 0).toFixed(dp === undefined ? 3 : dp)), f: 'SUM(' + col + from + ':' + col + to + ')' };
}
// 2026-09-24 定价技术修正 18（Y03）：舍入改用镜像 price.js 的 r2（原 toFixed(2) 遇浮点尾巴少一分）
function n2(v) { return require('./price.js').r2(v); }
// 问894续L1：元金额按整数分累加，不用浮点元相加（0.1+0.2 一类尾巴）
function sumY(arr, f) { return arr.reduce(function (a, x) { return a + Math.round(Number(f(x)) * 100); }, 0) / 100; }
// 问894续M9：销售结算单一行金额——单上存了 saleAmount 就用存额，并断言与 吨×单价 一致，不一致拒导（不自己重算顶替）
function billAmt(it, w, p) {
  const calc = saleLine(w, p), st = it && it.saleAmount;
  if (st === null || st === undefined || st === '' || !isFinite(Number(st))) return calc;
  const a = n2(Number(st));
  if (a !== calc) { const err = new Error('销售结算单：存的金额 ' + a.toFixed(2) + ' 与 吨×单价 ' + calc.toFixed(2) + ' 不一致（' + String((it && it.spec) || '') + '），请先核对单据'); err.billMismatch = true; throw err; }
  return a;
}
// 2026-10-16 X10：销售一行金额与 api saleLineYuan 同一算法（吨×价按整数分、一行四舍五入到分）；原来是浮点相乘再 r2，≥3 位小数价上会差一分
function saleLine(w, p) {
  const CT = require('./cents.js'), a = Number(w), b = Number(p);
  if (!isFinite(a) || !isFinite(b)) return 0;
  const c = CT.lineCents(a, b);
  return c === null ? n2(a * b) : CT.yuanOf(c);
}

// 取价：就近沿用（生效日≤发货日的最近一期），非工作日归前一个工作日——算法在取价正本（见下）
function diaOf(s) { const m = String(s || '').match(/(\d+(?:\.\d+)?)/); return m ? Number(m[1]) : 0; }
// 「线材」是高线在发票/报价单上的常见写法，settle 那边已经认了；这里不认的话
// 同一批货在两侧被归成两个品类、取两个价（差约 100 元/吨）。三份 catOf 必须一致。
function catOf(s) { s = String(s || ''); if (s.indexOf('盘螺') >= 0) return '盘螺'; if (s.indexOf('高线') >= 0 || s.indexOf('线材') >= 0) return '高线'; return '螺纹钢'; }
// 2026-09-24 定价技术修正 17（Y17，审核定稿）：原来这里自带一份 toCeil / isWeekend / priceOf，只认周末不认法定节假日、补班日，
// 注释却写「与小程序前端完全一致」。改成转调取价正本（镜像 price.js，它自带节假日日历，preflight【十二】逐字核）——这回是真一致
const PRICE = require('./price.js');
const { specKey } = require('./speckey.js');   // 2026-10-10 F2 A1：收发存、台账的规格分桶键与 App 同一个 specKey（原来用本文件 normSpecX，「×9米」「×9m」拆行）
function priceOf(prices, spec, date) { return PRICE.priceOf(prices, spec, date); }
// 全部报价期取回来（服务端一次可取 100 条），展开成扁平价目
async function loadPrices() {
  const docs = [];
  let skip = 0;
  while (true) {
    // 分页必须定序：无序 skip 在页与页之间顺序不保证，可能重复取或漏取。
    // 报价一天一期，五个月就越过 100 条这道坎；漏一期就整批取不到价。
    const r = await db.collection('prices').orderBy('_id', 'asc').skip(skip).limit(100).get();
    const d = r.data || [];
    docs.push.apply(docs, d);
    if (d.length < 100) break;
    skip += 100;
  }
  const out = [];
  docs.forEach(dc => {
    if (dc && Array.isArray(dc.items)) {
      dc.items.forEach(it => out.push({ date: dc.date, spread: dc.spread, createTime: dc.createTime, diameter: it.diameter, category: it.category, mill: it.mill }));
    } else if (dc && dc.diameter !== undefined) {
      out.push(dc);
    }
  });
  return out;
}
// 规格归一（与 api normSpecStr / utils/specs.js 同一套规则）：FIFO 归堆键必须一致
function normSpecX(s) {
  return String(s || '')
    // 全角→半角、西里尔 х 当乘号：与 miniprogram/utils/specs.js 同一套（2026-09-02 通篇查：
    // 前端加了这两条，服务端三份都没跟，「Φ３２×１２０００」「Φ32х12000」入库后看板/台账多一档）
    .replace(/[\uFF01-\uFF5E]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
    .replace(/\s+/g, '')
    .replace(/[ФΦφфΦ⌀∅]/g, 'Φ')
    .replace(/[×xXхХ*]/g, '×')
    .replace(/[mM][mM]$/, '')
    .toUpperCase();
}
// 在库结存与成本：与 miniprogram/utils/price.js 的 stockRemain 同一口径（全系统唯一）——
// 先进先出（2026-10-11 起），剩余入库层吨 × 该层进价。导出台账的「在库均价／货值」靠它和小程序
// 台账页、看板、库存页、经营报告对上同一个数。
// 2026-08-28 由 FIFO 批次成本改回加权平均：出库成本一直按加权均价结转，在库这头按 FIFO
// 留批次会让「采购总额 − 出库成本 = 在库货值」对不平，涨价期系统性虚高占用。
// 取价同 lineCost：已结算行用实际结算价(costPrice，缺则金额÷吨兜底)，未结算按发货当日指导价暂估。
// 2026-10-03 V1-1 A2-1（Codex 任务书 §2 A2-1，审核 10-03）：原来本文件自己抄了一份——日报这份用 w > 0 跳过负吨订正、
//   导出这份算进负吨但已结算负行取不到价（w > 0 才拿金额÷吨），两份都和小程序 price.js 的 stockRemain/lineCost 不同数。
//   改成直接调 price.js 正本（逐字镜像，preflight【十二】查）：负吨订正、voided、已结算负行单价取正/冲突进待核、无价吨不进均价分母，全同一份。
//   口径变化：日报邮件的在库吨/均价把负吨订正算进来；在库均价按正本到分取整后再除；取价走正本 priceOf（与小程序同一份节假日归一）。
function stockRemainX(orders, prices) { return PRICE.stockRemain(orders, prices); }

// 一行的采购单价：结算过用实际结算价，没结算用发货当日指导价暂估（建龙价−103）
// 2026-10-04 R6 B1（全计算台账）：已结算行的单价照取价正本 lineCost 已结算分支取（负数订正行单价取正、只有金额按 |金额|÷|吨|），
//   原来只认 w > 0 且金额 > 0，负数订正行退回了指导价；两列都没有的已结算行照旧退回指导价暂估
function purchasePrice(it, date, prices) {
  if (it.settled === true) {
    const lc = PRICE.lineCost(it, date, prices);
    if (Number(lc.price) > 0) return Number(lc.price);
  }
  return priceOf(prices, normSpecX(it.spec), date);
}
// 一行的采购金额（台账本期采购额）：已结算行照取价正本 lineCost（负数订正行取负金额；金额与单价冲突的记 0、进待核，不静默取其中一列），
//   与看板 / 报告 / 额度 / qUnitCost 同一个数。原来只认 costAmount > 0，负数订正行和冲突行都按 吨 × 单价 重算。
//   两列都没有的已结算行、未结算行照旧按 吨 × purchasePrice 暂估
function purchaseAmount(it, date, prices) {
  if (it.settled === true) {
    const lc = PRICE.lineCost(it, date, prices);
    if (lc.priced || lc.priceConflict) return Number(lc.amount || 0);
  }
  return n2(Number(it.weight || 0) * purchasePrice(it, date, prices));
}

// 把二维数组做成一张表，第一行大标题、第二行副信息
function build(title, sub, header, rows, widths, sub2) {   // 问869-14：sub2 有就占原来的空行位，台账抬头第二行（FIFO 口径＋数据截至）
  // 2026-10-16 X12：副标题统一带「导出时间」（分钟）；X09 加性样式见 decorate
  sub = String(sub || '');
  if (sub.indexOf('导出时间') < 0) sub = sub + (sub ? '　' : '') + '导出时间：' + exportTime();
  const aoa = [[title], [sub], sub2 ? [String(sub2)] : [], header].concat(rows);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const last = header.length - 1;
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: last } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: last } }
  ].concat(sub2 ? [{ s: { r: 2, c: 0 }, e: { r: 2, c: last } }] : []);
  ws['!cols'] = (widths || header.map(() => 14)).map(w => ({ wch: w }));
  return decorate(ws, { hr: 3 });
}

// ---------- 收发存报表（2026-09-18 马超：库管以后要填这张表，格式照「9月收发存报表.xlsx」一格不差）----------
// 一车一行（一条入库明细 = 一个批次）。口径（马超 09-18 定）：
//   · 出库按先进先出扣批次，出库单价 = 被扣那一车自己的进价；
//   · 出库单价是**进价**，不是销售价；
//   · 一车一行（马超 09-18 改口：「那个表上有什么就填什么」）：这一车本期分几次出库，合并成一个数填在这一行，
//     出库日期取最后一次，O 列按模板填这批货的入库日期；
//   · 没结算的车也列，按发货当日指导价暂估（同看板/台账），表尾注明是哪几车。
const SFC_COMPANY = '山晋国际贸易（海南）有限公司';

// ---------- 装订清单（2026-09-18 马超：单位要求每个自然月装订一本盖章的出库单、提货单）----------
// 一张单一行，序号就是装订顺序，跟纸质件一一对应；缺盖章件的行标出来，好知道还差哪几张。
function binderRows(orders, ym, book, range) {
  book = book === 'pickup' ? 'pickup' : 'out';   // out=出库单一本、pickup=提货单一本（2026-09-19 分开装）
  // 问1152：半屏可选「开始／结束」日期，带 range 时按起止日（含）取单；不带仍按自然月（装订看板、旧调用不变）
  const inMonth = range && range.start && range.end
    ? function (d) { const s = String(d || '').slice(0, 10); return s >= range.start && s <= range.end; }
    : function (d) { return String(d || '').slice(0, 7) === ym; };
  const list = (orders || []).filter(function (o) {
    return o && o.voided !== true && o.mode === 'out' && inMonth(o.date);
  }).sort(function (a, b) {
    const da = String(a.date || ''), db2 = String(b.date || '');
    if (da !== db2) return da < db2 ? -1 : 1;
    const ca = showCode(a), cb = showCode(b);
    return ca < cb ? -1 : ca > cb ? 1 : 0;
  });
  let miss = 0;
  const rows = list.map(function (o, i) {
    const items = o.items || [];
    const spec = items.map(function (it) { return String(it.spec || '') + ' ' + n3(it.weight) + ' 吨'; }).join('；');
    const trucks = items.map(function (it) { return String(it.truck || ''); })
      .concat([String(o.truck || '')])
      .filter(function (t, j, a) { return t && a.indexOf(t) === j; }).join('、');
    const wb = (Array.isArray(o.warehouseBills) && o.warehouseBills.length)
      ? o.warehouseBills : (o.warehouseBill && o.warehouseBill.at ? [o.warehouseBill] : []);
    const files = wb.reduce(function (a, b) { return a + (((b && b.files) || []).length); }, 0)
      + (Array.isArray(o.wenxiBills) ? o.wenxiBills.reduce(function (a, b) {
        return a + ((b.bill || []).length + (b.stamp || []).length + (b.head || []).length + (b.tail || []).length);
      }, 0) : 0);
    // 缺什么说清楚（设计 09-18）：出库单本列盖章件/车头照/车尾照；提货单本只看盖章提货单照片
    const wx = Array.isArray(o.wenxiBills) ? o.wenxiBills : [];
    const lack = [];
    let okStamp;
    if (book === 'pickup') {
      const pickupOk = wx.length > 0 && wx.every(function (b) { return (b.bill || []).length; });
      if (!pickupOk) lack.push('缺盖章提货单');
      okStamp = pickupOk;
    } else {
      if (!(wb.length > 0 || wx.some(function (b) { return (b.stamp || []).length || (b.bill || []).length; }))) lack.push('缺盖章件');
      if (wx.length && !wx.every(function (b) { return (b.head || []).length; })) lack.push('缺车头照');
      if (wx.length && !wx.every(function (b) { return (b.tail || []).length; })) lack.push('缺车尾照');
      okStamp = lack.length === 0 && files > 0;
    }
    if (!okStamp) miss++;
    return {
      no: i + 1,
      code: showCode(o),
      date: String(o.date || ''),
      truck: trucks,
      party: String(o.party || ''),
      spec: spec,
      weight: n3(items.reduce(function (a, it) { return a + Number(it.weight || 0); }, 0)),
      files: files,
      stamp: okStamp ? '齐' : '缺',
      // 2026-09-25 审核 5f F7：结束重拍的单永久标「证据未补齐」（还没被接受的带「待接受缺证」），装订时一眼看得出这张缺证
      cor: !!(o.correctsCode),   // 2026-10-16 X17：订正单标出来，合计里单列
      note: [o.correctsCode ? '订正单（订正 ' + String(o.correctsCode) + '）' : '', okStamp ? '' : (lack.length ? lack.join('、') : '凭证还没传，先补再装订'), o.evidenceGap === true ? (o.gapPending === true ? '证据未补齐（待接受缺证）' : '证据未补齐') : '',
        // 2026-09-25 审核 5i 4-1f：退给业务经理补资料还没补上的（含补不了的），这一张标「资料待补」
        // 2026-09-25 审核 5v 第 51 条（Codex 第九轮第 4 项）：带具体缺项（库管退回时勾的那几格），装订时知道缺什么
        sfxNote(o)].filter(Boolean).join('；')
    };
  });
  return { rows: rows, miss: miss, ym: ym, range: range && range.start && range.end ? range : null, book: book, cor: rows.filter(function (x) { return x.cor; }).length };
}
// 2026-09-25 审核 5v 第 51 条：资料待补的缺项（字段名同 api SALES_FIX_FIELDS）；没勾具体哪格的只标「资料待补」
function sfxLack(fx) {
  const L = { driver: '司机', driverPhone: '司机电话', driverIdNo: '证件号', truck: '车号' };
  const f = (Array.isArray(fx && fx.fields) ? fx.fields : []).map(function (k) { return L[k]; }).filter(Boolean);
  return f.length ? '：' + f.join('、') : '';
}
// 2026-09-25 审核 5aa 51b：出库单「资料待补」一格（装订清单、流水表、对账表同一句）
// 2026-09-25 审核 5an 51e：关键缺项已转异常的，同一格写「异常：资料缺失（缺：车号）」——缺项按名称表从 excFields 转，不印 excNote（库管手写，可能带电话、证件号）
function sfxNote(o) {
  if (o && o.exception === true && o.excType === '资料缺失' && Array.isArray(o.excFields) && o.excFields.length) { const t = sfxLack({ fields: o.excFields }); if (t) return '异常：资料缺失（缺' + t + '）'; }
  return o && o.salesFix && (o.salesFix.status === 'pending' || o.salesFix.status === 'cannot') ? '资料待补' + sfxLack(o.salesFix) : '';
}
function sfcSpec(it) {
  const cat = catOf(it.spec);
  const s = specKey(it.spec).replace(/^(盘螺|高线)/, '');
  const dia = diaOf(s);
  const m = /×(\d{4,5})$/.exec(s);
  return { cat: cat, text: 'Φ' + dia + (cat === '螺纹钢' && m ? '×' + m[1] : '') };  // 2026-09-19：西里尔Ф(U+0424)→希腊Φ(U+03A6)，与全系统(大表/看板/落库)统一；纯显示、不影响数、sync 的 norm_spec 两者本就归一
}
async function loadOrdersTo(end) {
  let all = [], skip = 0;
  for (;;) {
    const r = await db.collection('orders')
      .where({ voided: _.neq(true), mode: _.in(['in', 'out']), date: _.lte(end) })
      .orderBy('_id', 'asc').skip(skip).limit(1000).get();
    all = all.concat(r.data || []);
    if (!r.data || r.data.length < 1000) break;
    skip += 1000;
  }
  return all;
}
// 纯计算（lab 可直接测）：返回表行和提示
// 2026-10-10 F2 A3：原来这里自带第三套 FIFO（同日出入按先入后出、先出后进扣后到的批），与 kpi / 报告 / 日报 / AI 不同数。
//   改为复用 shared/fifo（fifo.js 镜像）：层、出库分配、订正并回原单、同日待核、此前无货都由引擎给；本函数只把分配结果摆成「一车一行」。
//   出库列＝引擎判 ok 的分配（金额按层成本累计分到分，与 kpi 出库成本同一个数）；同日进出（SAME_DAY）、缺价层（UNPRICED）按引擎的待核处理：
//   出库吨列照实记（一车一行吨数平衡），金额列只计 ok 的成本、不计待核；期末结存与 fifoLeft 同数，并在 pend 里记吨；此前无货（UNMATCHED）记 over。
function sfcRows(orders, prices, start, end, owner) {   // 问452：owner＝导出人所属寄存单位（集采、本部），只算该单位寄存货；空＝山晋自营
  const FIFO = require('./fifo.js');
  const lcOf = new Map();
  const docs = (orders || []).filter(o => o && bookOwnOk(o, owner) && o.voided !== true && (o.mode === 'in' || o.mode === 'out')).map(o => Object.assign({}, o, { date: String(o.date || '').slice(0, 10), code: String(o.code || o._id || '') }));
  const R = FIFO.fifoBuild(docs, function (it, o) {
    const lc = PRICE.lineCost(it, o.date, prices);
    lcOf.set(it, lc);
    return lc;
  }, { asOf: (function (cap) { return end > cap ? cap : end; })(require('./bjday.js').bjDay(Date.now())) });   // 问834：未来单不算在库，期末在今天之后的按今天截止（同 sheetLedger）
  const byLot = {}, over = {}, pend = {};
  R.outs.forEach(X => {
    X.allocs.forEach(a => {
      if (a.kind === 'UNMATCHED') { over[X.key] = n3v((over[X.key] || 0) + a.milli / 1000); return; }
      if (a.kind === 'SAME_DAY' || a.kind === 'UNPRICED') pend[X.key] = n3v((pend[X.key] || 0) + a.milli / 1000);
      (byLot[a.lot || a.ref] = byLot[a.lot || a.ref] || []).push({ date: X.date, milli: a.milli, fen: a.fen === null ? 0 : a.fen, kind: a.kind });
    });
  });
  Object.keys(over).forEach(k => { if (over[k] <= 0.0005) delete over[k]; });
  const rows = [], est = [], cz = {};
  FIFO.coilClear(R, end).forEach(x => { cz[x.id] = x; });   // 问941：盘螺 COIL_TOL 内余量清零，期末同库存台账（单源 fifo.coilClear）
  R.layers.forEach(L => {
    const al = byLot[L.id] || [];
    const inPeriod = L.date >= start;
    const lc = lcOf.get(L.item) || {};
    const price = Number(lc.price) > 0 ? Number(lc.price) : 0;
    let preM = 0, preF = 0, okM = 0, okF = 0, holdM = 0, holdF = 0;
    const ds = [];
    al.forEach(m => {
      if (m.date < start && L.date < start) { preM += m.milli; preF += m.fen; }
      else if (FIFO.okKind(m.kind)) { okM += m.milli; okF += m.fen; ds.push(m.date); }
      else { holdM += m.milli; holdF += m.fen; ds.push(m.date); }
    });
    const costNull = L.costFen === null;   // 问894续M1：这一批没取到成本，金额一路带 null 印「待核」，不当 0 进合计
    const costFen = costNull ? 0 : L.costFen;
    const openM = inPeriod ? 0 : L.milli - preM;
    const z = cz[L.id];
    if (!inPeriod && (openM <= 0 || (z && z.u < start))) return;          // 期初前就出完了（含上期已按容差清零的），不列
    const sp = sfcSpec(L.item);
    const baseM = inPeriod ? L.milli : openM, baseF = inPeriod ? costFen : costFen - preF;
    const closeM = z ? 0 : baseM - okM - holdM, closeF = z ? 0 : baseF - okF - holdF;
    const r = { cat: sp.cat, grade: String(L.item.grade || 'HRB400E'), spec: sp.text, unit: '吨' };
    const Y = f => (costNull ? null : f / 100);
    if (inPeriod) { r.inW = L.milli / 1000; r.inP = price; r.inAmt = Y(costFen); r.inF = costNull ? null : costFen; r.inDate = L.date; }
    else { r.openP = price; r.openW = openM / 1000; r.openAmt = Y(costFen - preF); r.openF = costNull ? null : costFen - preF; r.openDate = L.date; }   // openDate：新版收发存 E 列「期初入库日期」（2026-10-15 新样表），只加字段不动算法
    // 本车这一期出掉的合计。O 列＝出库日期（2026-09-18 马超）：一车可能分几天拉走，所以填区间「几号到几号」，只出过一次就只写那一天。
    ds.sort();
    const span = ds.length ? (ds[0] === ds[ds.length - 1] ? ds[0] : (ds[0] + ' 至 ' + ds[ds.length - 1])) : '';
    // 问894续H2：同日待定（holdM）的出库成本不确定——出库金额印「待核」、旁注待核吨，期末金额已按吨扣掉；其余行四列金额逐行恒等，不等整表拒导
    if (okM + holdM > 0) { r.outP = price; r.outW = (okM + holdM) / 1000; r.outAmt = (costNull || holdM > 0) ? null : okF / 100; r.outF = (costNull || holdM > 0) ? null : okF; if (holdM > 0) r.outHoldW = holdM / 1000; r.outDate = span; r.lotDate = L.date; r.outMonths = Array.from(new Set(ds.map(d3 => String(d3).slice(0, 7)))); }   // 装订状态列：本行出库落在哪几个月（装订按 月份×单据本）
    r.closeP = price; r.closeW = closeM / 1000; r.closeAmt = Y(closeF); r.closeF = costNull ? null : closeF;
    if (costNull) r.amtPend = true;
    if (!costNull && !z && holdM === 0 && (inPeriod ? 0 : baseF) + (inPeriod ? costFen : 0) - okF !== closeF) throw new Error('收发存金额不平：' + sp.text + ' ' + L.date + ' 期初＋入库−出库≠期末，拒绝导出');
    rows.push(r);
    if (L.est || !(price > 0)) est.push(L.date + ' ' + sp.text + (price > 0 ? '' : '（当日无指导价）'));
  });
  return { rows: rows, est: est, over: over, pend: pend, issues: R.issues, coil: FIFO.coilDiffs(R, start, end) };   // 问820：coil＝盘螺出多于入的磅差（每规格）
}
// 收发存「装订状态」列（2026-10-10 用户令）：一行＝一车入库批次×规格，装订对象＝月份×单据本（出库单、提货单），
// 所以按这一行本期出库落在的月份取那个月两本的装订标记；没有出库的行不对应任何一本，留空。
// 口径同 api qBinder / AI getBinderStatus：本月出库单张数 n（不作废、mode=out、整月，不受统计期间截断）、标记 marked/count，
// 标记后又新增 n>count 只提示不改状态。集合没建（-502005）当没标；别的读失败写「待核」，绝不写成没标。
function binderBookSay(name, n, mk) {
  if (mk && mk.marked === true) { const c = Number(mk.count || 0); return name + '已装订' + (n > c ? '（标记后新增 ' + (n - c) + ' 张）' : ''); }
  return name + '还没标装订';
}
function binderMonthSay(n, outMk, pkMk) { return binderBookSay('出库单', n, outMk) + '；' + binderBookSay('提货单', n, pkMk); }
async function binderMonthText(ym) {
  try {
    const list = await readById('orders', { voided: _.neq(true), mode: 'out', date: _.gte(ym + '-01').and(_.lte(ym + '-31')) }, { _id: true, date: true });
    const n = list.filter(function (o) { return String(o.date || '').slice(0, 7) === ym; }).length;
    const rd = async function (type) {
      try { const r = await db.collection('binder_marks').doc(ym + '_' + type).get(); return (r && r.data) || null; }
      catch (err) {
        const m = String((err && (err.errMsg || err.message)) || err || '');
        if (/document.*(not exist|does not exist)|文档不存在/i.test(m) || Number(err && err.errCode) === -502005) return null;
        throw err;
      }
    };
    return binderMonthSay(n, await rd('out'), await rd('pickup'));
  } catch (err) { console.error('[sfc装订状态] 读失败', ym, err && (err.errCode + ' ' + (err.errMsg || err.message))); return '—'; }
}
async function sfcBinderCol(rows) {
  const months = {};
  (rows || []).forEach(function (r) { (r.outMonths || []).forEach(function (m) { months[m] = true; }); });
  const text = {};
  for (const m of Object.keys(months)) text[m] = await binderMonthText(m);
  (rows || []).forEach(function (r) {
    const ms = (r.outMonths || []).slice().sort();
    r.bind = ms.length ? (ms.length === 1 ? text[ms[0]] : ms.map(function (m) { return Number(m.slice(5, 7)) + '月 ' + text[m]; }).join('\n')) : '';
  });
}
// 装订清单的表：一张单一行，序号＝装订顺序（2026-09-18）
function sheetBinder(calc, company) {   // 问1226：company＝所导单位（集采、本部），空＝山晋
  const S = (sz, b) => ({
    font: { name: '宋体', sz: sz, bold: !!b },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } }
  });
  const ws = {};
  const put = (r, c, v, st) => {
    const addr = XLSX.utils.encode_cell({ r: r, c: c });
    ws[addr] = (typeof v === 'number') ? { t: 'n', v: v, s: st } : { t: 's', v: String(v === undefined || v === null ? '' : v), s: st };
  };
  const ym = String(calc.ym || '');
  const y = ym.slice(0, 4), m = Number(ym.slice(5, 7));
  const bookName = calc.book === 'pickup' ? '提货单' : '出库单';   // 分开两本，标题、列名各自写清
  const okCol = calc.book === 'pickup' ? '提货单' : '盖章件';
  put(0, 0, (company || SFC_COMPANY) + '　' + (calc.range ? calc.range.start + ' 至 ' + calc.range.end : y + ' 年 ' + m + ' 月') + '　' + bookName + '装订清单', Object.assign(S(16, true), { border: undefined }));
  put(1, 0, '导出时间：' + exportTime(),   // 2026-10-16 X12
    Object.assign(S(10), { border: undefined, font: { name: '宋体', sz: 10 }, alignment: { horizontal: 'left', vertical: 'center' } }));
  const head = ['装订序号', '单号', '日期', '车牌', '客户', '规格与吨数', '合计吨数', '凭证张数', okCol, '备注'];
  head.forEach((h, i) => put(2, i, h, S(11, true)));
  // 缺件的整行底色用浅琥珀（同页面提示的语义色）
  const WARN = { patternType: 'solid', fgColor: { rgb: 'FDF1DC' } };
  (calc.rows || []).forEach((r, i) => {
    const row = 3 + i;
    const st = r.stamp === '齐' ? S(11) : Object.assign(S(11), { fill: WARN });
    [r.no, r.code, r.date, r.truck, r.party, r.spec, r.weight, r.files, r.stamp, r.note]
      .forEach((v, c) => put(row, c, v, st));
  });
  const last = 3 + (calc.rows || []).length;
  put(last, 0, '合计', S(11, true));
  // 2026-10-16 X17：订正单单列（「订正 1 张」），张数不把订正混进正常单；合计吨数仍是净吨（订正为负），有订正时标明含订正
  const nCor = (calc.rows || []).filter(function (x) { return x.cor; }).length;
  put(last, 1, ((calc.rows || []).length - nCor) + ' 张' + (nCor ? '；订正 ' + nCor + ' 张' : ''), S(11, true));
  if (nCor) put(last, 5, '净吨数（含订正）', S(11, true));
  put(last, 6, n3((calc.rows || []).reduce((a, x) => a + Number(x.weight || 0), 0)), S(11, true));
  put(last, 9, calc.miss ? ('还有 ' + calc.miss + ' 张缺' + (calc.book === 'pickup' ? '盖章提货单' : '盖章件') + '，补齐再装订') : ((calc.book === 'pickup' ? '提货单' : '盖章件') + '已齐'), S(11, true));
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: last, c: 9 } });
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 9 } }];
  ws['!cols'] = [{ wch: 10 }, { wch: 18 }, { wch: 12 }, { wch: 14 }, { wch: 24 }, { wch: 40 }, { wch: 10 }, { wch: 10 }, { wch: 8 }, { wch: 28 }];
  return decorate(ws, { hr: 2, fit: false });   // 2026-10-16 X09：只加数字格式、冻结表头；列宽已按内容定，不重算
}

// noMoney：库管导出（2026-10-10 M2 路）——表头照样表不动，单价、金额格与合计留空，吨数照印；暂估、进价的说明行不印
// 2026-10-15 版式换新样表（用户：「收发存报表的格式改成这个，这个是样表，内容还是按照原来既定的填写」）：
// 样表 20 列 A–T（没有「填报单位」格了）；2026-10-10 用户令加的「装订状态」仍留作样表之外的最后一列 U（不进样表区，A1:T1 标题合并不含它）；字体、边框、列宽、行高、数字格式照样表（宋体 12、不加粗、居中、细线边框、General）。
// 填法：A–D 品名材质规格单位；E–H 期初（E＝这一车的入库日期，仅期初有量时填）；I–L 本期入库；
// M–P 出库（M 表头样表印「入库日期」，按 2026-09-18 既定填这一车的出库日期区间）；Q–T 期末（Q＝统计截止日，期末有量时填）。
const SFC_COL_PX = [110, 69, 87, 69, 111, 69, 69, 69, 103, 103, 69, 69, 111, 102, 69, 103, 103, 93, 86, 110];   // 样表 A–T 列宽（像素）
function sheetSfc(calc, start, end, noMoney, company) {   // 问454：company＝所导单位（集采、本部），空＝山晋
  const NC = 20, BIND = 20;   // BIND：样表之外的第 21 列（U）＝装订状态
  const S = (noBorder) => ({
    font: { name: '宋体', sz: 12 },
    alignment: { horizontal: 'center', vertical: 'center' },
    border: noBorder ? undefined : { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } }
  });
  const ws = {};
  const put = (r, c, v, st, f) => {
    const addr = XLSX.utils.encode_cell({ r: r, c: c });
    const cell = { s: st };
    if (f) { cell.f = f; cell.t = 'n'; cell.v = v; }
    else if (v === undefined || v === null || v === '') { cell.t = 's'; cell.v = ''; }
    else if (typeof v === 'number') { cell.t = 'n'; cell.v = v; }
    else { cell.t = 's'; cell.v = String(v); }
    ws[addr] = cell;
  };
  const d = String(end).split('-');
  const title = ' '.repeat(52) + (company || SFC_COMPANY) + '收发存报表' + ' '.repeat(64) + '日期：' + Number(d[0]) + '年' + Number(d[1]) + '月' + Number(d[2]) + '日';
  const plain = S(true), cell = S(false);
  put(0, 0, title, plain);
  for (let c = 1; c < NC; c++) put(0, c, '', plain);
  for (let r = 1; r <= 2; r++) for (let c = 0; c <= BIND; c++) put(r, c, '', cell);
  put(1, 1, '期初库存', Object.assign({}, cell, { alignment: { horizontal: 'center', vertical: 'center', wrapText: true } }));
  put(1, 8, '入库', cell); put(1, 12, '出库', cell); put(1, 16, '期末库存', cell);
  // 表头一律照样表原样，一个字不改（2026-09-18 马超：「表格里的任何固定内容不要修改」）。
  // M 列样表印的是「入库日期」，但下面填的是这一车的出库日期区间（马超同日定）。
  ['产品名称', '材质', '规格型号', '单位', '入库日期', '入库数量', '单价', '库存金额',
   '入库日期', '入库数量', '单价', '入库金额', '入库日期', '出库数量', '单价', '出库金额',
   '期末日期', '库存数量', '单价', '库存金额', '装订状态'].forEach((t, c) => put(3, c, t, cell));
  let r = 4, nOutPend = 0;
  const sum = { F: 0, H: 0, J: 0, L: 0, N: 0, P: 0, R: 0, T: 0 };   // 吨累加毫吨、金额累加分（问894续L1：整数累加）
  let nAmtPend = 0, amtPendMilli = 0, holdMilli = 0;
  const m = v => (noMoney ? '' : v);
  const mm = x => Math.round(Number(x || 0) * 1000), ff = v => (v === null || v === undefined ? null : Math.round(v * 100));
  const wrapCell = Object.assign({}, cell, { alignment: { horizontal: 'center', vertical: 'center', wrapText: true } });
  calc.rows.forEach(x => {
    put(r, 0, x.cat, cell); put(r, 1, x.grade, cell); put(r, 2, x.spec, cell); put(r, 3, x.unit, cell);
    const ap = !noMoney && x.amtPend === true;   // 这一批成本取不到：期初、入库、出库、期末金额都印「待核」
    const pc = (v, has) => (ap && has ? '—' : m(v));
    if (ap) { nAmtPend++; amtPendMilli += mm(x.inW || x.openW); }
    put(r, 4, x.openW > 0 ? (x.openDate || '') : '', cell); put(r, 5, x.openW, cell); put(r, 6, pc(x.openP, x.openW !== undefined), cell); put(r, 7, pc(x.openAmt, x.openW !== undefined), cell);
    put(r, 8, x.inDate || '', cell); put(r, 9, x.inW, cell); put(r, 10, pc(x.inP, x.inW !== undefined), cell); put(r, 11, pc(x.inAmt, x.inW !== undefined), cell);
    // M 列＝出库日期区间（马超 09-18：一批货可能分几天出，写「几号到几号」）
    // 区间「起 至 止」比样表 M 列宽，自动换成两行
    put(r, 12, x.outDate || '', String(x.outDate || '').indexOf(' 至 ') > 0 ? wrapCell : cell); put(r, 13, x.outW, cell);
    // 2026-10-16 X08：出库有量而没有单价的行，单价、金额印「待核」，不印 0（合计旁注说明）
    const outHold = !noMoney && Number(x.outHoldW) > 0;   // 问894续H2：含同日待定吨的出库行，金额印「待核」
    if (outHold) holdMilli += mm(x.outHoldW);
    const outPend = !noMoney && Number(x.outW) > 0 && (!(Number(x.outP) > 0) || outHold || ap); if (outPend) nOutPend++;
    put(r, 14, outPend ? '—' : m(x.outP), cell); put(r, 15, outPend ? '—' : m(x.outAmt), cell);
    put(r, 16, x.closeW > 0 ? end : '', cell); put(r, 17, x.closeW, cell); put(r, 18, pc(x.closeP, true), cell); put(r, 19, pc(x.closeAmt, true), cell);
    put(r, BIND, x.bind || '', wrapCell);   // 装订状态：calc 里没带（读不到的调用方）就留空
    sum.F += mm(x.openW); sum.H += ff(x.openAmt) || 0; sum.J += mm(x.inW); sum.L += ff(x.inAmt) || 0;
    sum.N += mm(x.outW); sum.P += ff(x.outAmt) || 0; sum.R += mm(x.closeW); sum.T += ff(x.closeAmt) || 0;
    r++;
  });
  const first = 5, last = r;   // Excel 行号
  for (let c = 0; c <= BIND; c++) put(r, c, '', cell);
  put(r, 0, '合计', cell);
  [['F', 5, 3], ['H', 7, 2], ['J', 9, 3], ['L', 11, 2], ['N', 13, 3], ['P', 15, 2], ['R', 17, 3], ['T', 19, 2]].forEach(a => {
    // 这一期一行都没有时，first > last，SUM(F5:F4) 是个坏公式，Excel 打开会报错：直接写 0，不写公式
    const f = last >= first ? ('SUM(' + a[0] + first + ':' + a[0] + last + ')') : undefined;
    if (noMoney && a[2] === 2) put(r, a[1], '', cell);
    else put(r, a[1], sum[a[0]] / (a[2] === 3 ? 1000 : 100), cell, f);
  });
  r++;
  const notes = [];
  if (calc.est.length && !noMoney) notes.push('注：以下入库未结算，单价按发货当日建龙指导价暂估，结算单回来后重新导出即为实价：' + calc.est.join('；'));
  const ov = Object.keys(calc.over);
  if (ov.length) notes.push('注意：以下规格本期出库超过在库，超出部分没有对应入库批次，请核对：' + ov.map(k => sfcSpec({ spec: k }).text.replace(/^/, /^盘螺/.test(k) ? '盘螺' : (/^高线/.test(k) ? '高线' : '')) + ' ' + calc.over[k].toFixed(3) + ' 吨').join('；'));
  // 问1166：不再写盘螺磅差、‰、待核说明（用户令）
  if ((calc.issues || []).length) notes.push('注意：有 ' + calc.issues.length + ' 行单据明细未能计入先进先出（吨数、规格、日期不合规或订正找不到原单），请核对。');
  if (nOutPend) notes.push('注：有 ' + nOutPend + ' 行出库取不到单价或含同日待定吨，单价、金额印「—」，出库金额合计不含这些行' + (holdMilli > 0 ? '（其中同日待定 ' + (holdMilli / 1000).toFixed(3) + ' 吨）' : '') + '。');   // 2026-10-16 X08；问894续H2
  if (nAmtPend) notes.push('注：有 ' + nAmtPend + ' 行批次成本取不到（合计 ' + (amtPendMilli / 1000).toFixed(3) + ' 吨），期初、入库、出库、期末金额印「—」，金额合计不含这些行。');   // 问894续M1
  notes.push('统计期间：' + start + ' 至 ' + end + (noMoney ? '。' : '。出库按先进先出扣入库批次，出库单价为该批次进价。') + '导出时间：' + exportTime());   // 2026-10-16 X12
  notes.forEach(t => { put(r, 0, t, Object.assign(S(true), { alignment: { horizontal: 'left', vertical: 'center', wrapText: true } })); r++; });
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: r - 1, c: BIND } });
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: NC - 1 } }, { s: { r: 1, c: 0 }, e: { r: 2, c: 0 } },
    { s: { r: 1, c: 1 }, e: { r: 2, c: 7 } }, { s: { r: 1, c: 8 }, e: { r: 2, c: 11 } },
    { s: { r: 1, c: 12 }, e: { r: 2, c: 15 } }, { s: { r: 1, c: 16 }, e: { r: 2, c: 19 } }
  ].concat(notes.map((_n, i) => ({ s: { r: r - notes.length + i, c: 0 }, e: { r: r - notes.length + i, c: NC - 1 } })));
  ws['!cols'] = SFC_COL_PX.map(px => ({ wpx: px })).concat([{ wch: 36 }]);
  // 2026-10-16 X4：收发存吨数格 0.000，单价、金额格 #,##0.00（只写格式，不动值）
  for (let rr = 4; rr < r; rr++) for (let cc = 0; cc < NC; cc++) { const ce = ws[XLSX.utils.encode_cell({ r: rr, c: cc })]; if (!ce || ce.t !== 'n') continue; ce.z = [5, 9, 13, 17].indexOf(cc) >= 0 ? '0.000' : ([6, 7, 10, 11, 14, 15, 18, 19].indexOf(cc) >= 0 ? '#,##0.00' : ce.z); }
  ws['!freezeRows'] = 4;   // 2026-10-16 X09：只冻结表头四行（标题＋两层表头），样表版式不动
  ws['!rows'] = [{ hpt: 32 }].concat(Array.from({ length: r - 1 }, () => ({ hpt: 21 })));
  calc.rows.forEach((x, i) => { if (String(x.outDate || '').indexOf(' 至 ') > 0) ws['!rows'][4 + i] = { hpt: 32 }; });
  calc.rows.forEach((x, i) => { if (String(x.bind || '').indexOf('\n') >= 0) ws['!rows'][4 + i] = { hpt: Math.max(21 * (String(x.bind).split('\n').length), (ws['!rows'][4 + i] || {}).hpt || 0) }; });   // 跨月的行装订状态分行显示，行高随行数
  return ws;
}

// ---------- 结算对账表 ----------
// 2026-09-25 审核 5al 51d：对账表不带「资料待补」——settle 只认入库、资料待补只挂在出库单上，这一格正常不会亮；
// 按前端传的 orderId 查任何单又不看单位归属，塞别人的出库单号能看到缺项（隔离审查员），去掉
// 2026-10-16 X5：对账表内容来自页面上传的整份数据——服务端先整理：只认已知状态、数字一律转有限数、文字截 60 字、差异列自己重算（不信前端传的 diff），行数封顶
function cleanSettle(data) {
  // 问894续M4：空格子按没有（0），写了内容却认不出的（如「32.5吨」、NaN）整次拒导并报行号，不悄悄当 0
  let curRow = 0;
  const num = v => { if (v === null || v === undefined || v === '') return 0; const x = Number(v); if (!isFinite(x)) throw new Error('结算对账表第 ' + curRow + ' 行有认不出的数字「' + String(v).slice(0, 20) + '」，拒绝导出'); return x; };
  const txt = v => (v === null || v === undefined) ? '' : String(v).slice(0, 60);
  const list = Array.isArray(data && data.result) ? data.result.slice(0, 5000) : [];
  const result = list.filter(x => x && typeof x === 'object' && Object.prototype.hasOwnProperty.call(STATUS_TEXT, x.status)).map((x, xi) => {
    curRow = xi + 1;
    const r = x.row || {}, idx = Number.isInteger(x.itemIndex) ? x.itemIndex : -1;
    const row = { qty: num(r.qty), priceTax: num(r.priceTax), amountTax: num(r.amountTax), tax: num(r.tax), truck: txt(r.truck), date: txt(r.date), project: txt(r.project), area: txt(r.area), spec: txt(r.spec), grade: txt(r.grade) };
    const our = idx >= 0 ? num(x.ourQty) : 0;
    return { status: x.status, code: txt(x.code), itemIndex: idx, ourQty: our, row: row,
      diff: x.status === 'ok' ? 0 : (idx >= 0 ? Number((row.qty - our).toFixed(3)) : row.qty) };
  });
  const extra = (Array.isArray(data && data.extra) ? data.extra.slice(0, 5000) : []).filter(e => e && typeof e === 'object').map(e => ({ code: txt(e.code), truck: txt(e.truck), date: txt(e.date), spec: txt(e.spec), qty: num(e.qty) }));
  return { result: result, extra: extra };
}
function sheetSettle(data, operator) {
  data = cleanSettle(data);
  const rows = [];
  let i = 0, qSum = 0, ourSum = 0, aSum = 0, tSum = 0, dSum = 0;

  (data.result || []).forEach(x => {
    const r = x.row || {};
    i++;
    qSum += Number(r.qty || 0);
    ourSum += Number(x.ourQty || 0);
    aSum += Number(r.amountTax || 0);
    tSum += Number(r.tax || 0);
    dSum += (x.status === 'ok') ? 0 : (x.itemIndex >= 0 ? Number(x.diff || 0) : Number(r.qty || 0));
    rows.push([
      i, STATUS_TEXT[x.status] || x.status, x.code || '',
      r.truck || '', r.date || '', r.project || '', r.area || '',
      r.spec || '', r.grade || '',
      // 差异列：匹配上的按 diff；「未登记」我方登记量为 0，差异就是结算数量本身
      // （原来一律印 x.diff，而服务端给 missing 写死 diff:0 —— 31.2 吨的差异印成 0，
      //   跟钢厂对账时这一行会被当成没问题翻过去）。
      n3(r.qty), x.itemIndex >= 0 ? n3(x.ourQty) : '',
      x.status === 'ok' ? 0 : (x.itemIndex >= 0 ? n3(x.diff) : n3(r.qty)),
      n2(r.priceTax), n2(r.amountTax), n2(r.tax),
      x.status === 'missing' ? '我方无登记记录' : (x.status === 'diff' ? '数量需核实' : '')
    ]);
  });

  (data.extra || []).forEach(e => {
    i++;
    ourSum += Number(e.qty || 0);   // extra=我方有登记结算单无，其数量也是登记数量，要计入登记数量合计
    rows.push([
      i, STATUS_TEXT.extra, e.code || '', e.truck || '', e.date || '', '', '',
      e.spec || '', '', '', n3(e.qty), '', '', '', '', '本期结算单无对应记录'
    ]);
  });

  rows.push([]);
  rows.push(['合计', '', '', '', '', '', '', '', '', n3(qSum), n3(ourSum), n3(dSum), '', n2(aSum), n2(tSum), '']);

  return build(
    ORG + '　' + WH + '　结算对账表',
    '制表人：' + (operator || '') + '　制表日期：' + stamp() + '　结算单行数：' + (data.result || []).length,
    ['序号', '对账状态', '单据编号', '车牌号', '发货日期', '项目单位', '所在地', '规格', '牌号',
     '结算数量(吨)', '登记数量(吨)', '数量差异(吨)', '含税单价(元/吨)', '含税金额(元)', '税额(元)', '备注'],
    rows,
    [6, 10, 16, 12, 12, 14, 18, 16, 10, 13, 13, 13, 15, 14, 12, 20]
  );
}

// ---------- 出入库流水 ----------
// 2026-09-23 待办 1.7：按所属单位隔开（同 api unitScope/inUnit）：只隔领导，所属单位=「公司领导」或没填看全部；
// 单据没有 orgUnit 的归「公司领导」范围
const TOP_UNIT = '公司领导';
function unitScopeOf(u) {
  if (!u || u.role !== 'boss') return null;
  return require('./orgdoc.js').docScopeOf(u);   // 2026-11-03 问499 修补三：与 api unitScope 同源（orgunits.docScopeOf）
}
// 2026-10-02 待办 1.7 补丁乙第 3 条（审核 10-02，76675f9，审核 10-02 对 D9 1.7 第 3 条的解读：汇总成本可给，入库单据层面（单号、供应商、车牌、逐批进价，以及能把日期对上批次成本的批次明细）不给）：入库单不论库里 orgUnit 写的什么，一律归「公司领导」——导入、迁移脚本给入库单写了 orgUnit 也不算本单位的单
function inUnitOf(scope, o) {
  if (!scope) return true;
  if (o && o.mode === 'in') return false;
  if (String((o && o.orgUnit) || TOP_UNIT) === scope) return true;
  // 2026-11-03 问499 修补三：贸易分公司领导（无 bookAll）看自营账——货主空或内部公司的单归贸易（同 api inUnit）；没填单位哨兵 EMPTY_SCOPE 什么都不归
  const so = String((o && o.stockOwner) || '');
  return scope === '贸易分公司' && (!so || so === require('./orgunits.js').INTERNAL_COMPANY);
}
// 2026-10-17 外部单位寄存：货主不是内部单位名的单据，归属权威字段固定为 stockHost（入库、出库一视同仁），缺了当无归属（同 api docUnit）；其余走上面原口径
function inUnitExt(scope, o) {
  if (!scope) return true;
  const so = String((o && o.stockOwner) || '');
  if (so) { const OUX = require('./orgunits.js'); if (so !== OUX.INTERNAL_COMPANY && OUX.ORG_UNITS.indexOf(so) < 0 && (OUX.ORG_EVER || []).indexOf(so) < 0) return !!o.stockHost && String(o.stockHost) === scope; }
  return inUnitOf(scope, o);
}

const CN = require('./custname.js');
// 2026-09-24 个人信息出口 #31～#33（审核定）：打码同一份 pii.js（miniprogram/utils/pii.js 镜像）。
// 提货申请单：**只有库管导出给全号**（交闻喜库核验提货人身份），领导、运维导出打码版；备注、免磅 / 封账原因这类人写的字跑 maskText。
// 这次导出的人的岗位按**每次请求**带（审核定：不许放模块级变量——同一实例并发时会串）：main 用 AsyncLocalStorage 包住整次请求，
// 深处的出表函数用 expRole() 取；没在请求里（演练直调出表函数）当作不是库管、一律打码
const PII = require('./pii.js');
const { AsyncLocalStorage } = require('async_hooks');
const EXP_CTX = new AsyncLocalStorage();
function expRole() { const s = EXP_CTX.getStore(); return (s && s.role) || ''; }
function expTxt(s) { return PII.maskText(String(s || '')); }   // 2026-09-23 待办 1.8：客户只显示公司名（与小程序 utils/custname.js 逐字镜像）
// 2026-09-23 待办 1.10（D13）：经办、业务经理、改单人一律「单位 · 姓名」/「公司 · 姓名」——单据上只存了姓名，导出时按账号名录补（同 api loadPeople）
let PEOPLE = {};
// 2026-10-03 A2-4：按 _id 游标读全（不用 skip，中途有人改不漏不重）；读满 200 页（二十万条）再探一条，还有就照抛——不拿部分当全量
async function readById(coll, where, field) {
  const out = [];
  let last = '';
  const q = function (n) { let c = db.collection(coll).where(last ? (where ? _.and([where, { _id: _.gt(last) }]) : { _id: _.gt(last) }) : (where || {})); if (field) c = c.field(field); return c.orderBy('_id', 'asc').limit(n).get(); };
  for (let pg = 0; pg < 200; pg++) {
    const d = ((await q(1000)) || {}).data || [];
    out.push.apply(out, d);
    if (d.length < 1000) return out;
    last = String(d[d.length - 1]._id);
  }
  if ((((await q(1)) || {}).data || []).length) { const err = new Error(coll + ' 超过二十万条没读全'); err.tooMany = true; throw err; }
  return out;
}
async function loadPeople() {
  try {
    // 2026-10-03 A2-4：名录分页读全（原 limit 1000，过千人后面的人显示成光名字）；到二十万条还没读完按读失败（同原来 catch：不带单位）
    const r = { data: await readById('users', null, { _id: true, name: true, role: true, orgUnit: true, company: true }) };
    PEOPLE = CN.buildPeople(r.data || []);
  } catch (err) { PEOPLE = {}; }
}
function pn(v, co) {
  const s = String(v || '').trim();
  const m = /^(.+?)（代(.+)）$/.exec(s);
  if (m) return pn(m[1], co) + '（代' + CN.nameLabel(m[2], PEOPLE) + '）';
  return CN.opLabel(s, co, '', PEOPLE);
}
// noMoney：库管导出（2026-10-10 M 路 K-5，同 api 的 keeperNoMoney）——表头不动，采购／销售单价、金额格与合计留空
async function sheetFlow(start, end, operator, modes, salesOwner, unitScope, noMoney, narrow, noBuy, csOwner, pickCols) {   // 问774c：pickCols＝{ provider(o, it, book) } 能看成本的岗位才传；不传或 noMoney／noBuy 一律整列不出   // 2026-11-01 两审：csOwner＝集采、本部四岗只取本单位寄存单；2026-10-16 X3 noBuy：分公司业务经理不给进价（采购单价、采购金额格留空，同台账 branchSales）
  // 分页拉全，避免超过 1000 单被静默截断、流水少行
  const where = { voided: _.neq(true), date: _.gte(start).and(_.lte(end)) };
  if (modes) where.mode = _.in(modes);
  let orders = [], skip = 0;
  for (;;) {
    const r = await db.collection('orders').where(where)
      .orderBy('date', 'asc').orderBy('createTime', 'asc')
      // 2026-09-26 审核 5el ⑤ 77b：skip 翻页一律带 orderBy('_id') 兜底排序（不排序两页之间顺序不定，会漏会重）
      .orderBy('_id', 'asc').skip(skip).limit(1000).get();
    orders = orders.concat(r.data || []);
    if (!r.data || r.data.length < 1000) break;
    skip += 1000;
  }
  // 2026-10-16 审核裁定：经营金额只算公司自营，寄存货（stockOwner 非空）的入库、出库不进采购额、销售额与台账结存（寄存数量账另有单位寄存货数量表）
  orders = orders.filter(function (o) { return csOwner ? !!o && o.stockOwner === csOwner : !(o && o.stockOwner); });   // 2026-11-01 两审：集采、本部只导本单位寄存单，同 api ownedByCsu，不再导出自营、别家的行
  if (unitScope && !csOwner) orders = orders.filter(function (o) { return inUnitExt(unitScope, o); });   // 2026-09-23 待办 1.7
  if (salesOwner) {
    orders = orders.filter(function (o) {
      // 2026-09-23 待办 0.9：只认 salesOpenid，不按名字认（同 api.ownsSales）
      const oid = String(o.salesOpenid || '');
      if (salesOwner.inbound && o.mode === 'in') return true;   // 2026-10-10 G1：入库流水（入库采购价）公司领导单位的业务经理可看，同 api salesSeesInbound
      return !!oid && salesOwner.openids.indexOf(oid) >= 0;
    });
  }

  // 2026-10-15 E03：客户、规格只在上面已按身份划好的可见集上再收窄（只会变少，不会越出本人范围）
  const nCust = narrow && typeof narrow.cust === 'string' ? narrow.cust.trim() : '';
  const nSpec = narrow && typeof narrow.spec === 'string' ? narrow.spec.trim() : '';
  if (nCust) orders = orders.filter(function (o) { return String(o.party || '') === nCust; });

  const prices = await loadPrices();
  const rows = [];
  let i = 0, nSalePend = 0, salePendMilli = 0;
  const byM = {};   // 问869-13：按入库／出库／直发各记一份，合计分类型出，不混加；w 毫吨、c／s 分（问894续L1：整数累加）
  // 问774c：盈利方案／保本方案两列。整列有无只看权限（pickCols 在、且不是不看钱的路径），不看这张表有没有出库行
  const PK = (pickCols && typeof pickCols.provider === 'function' && !noMoney && !noBuy) ? pickCols.provider : null;
  const pickOf = {};
  if (PK) {
    for (const o of orders) {
      if (o.mode === 'in') continue;
      const its = o.items || [];
      for (let k = 0; k < its.length; k++) {
        if (nSpec && String(its[k].spec || '') !== nSpec) continue;
        let r = null;
        try { r = await PK(o, its[k], csOwner || ''); } catch (e) { r = null; }
        pickOf[String(o._id) + '#' + k] = r || null;
      }
    }
  }

  orders.forEach(o => {
    (o.items || []).forEach((it, k) => {
      if (nSpec && String(it.spec || '') !== nSpec) return;
      i++;
      // 采购成本只归进货侧（入库/直发）；纯出库行不摊采购额，否则「采购金额合计」会把出库吨
      // 也按当日指导价算进去，与看板(仅in/direct)、台账(仅in)口径打架、虚高。
      const isBuy = o.mode === 'in' || o.mode === 'direct';
      // 采购单价：结算过用真实价，没结算用发货当日指导价暂估（建龙价−103），不再留空
      const cPrice = isBuy ? purchasePrice(it, o.date, prices) : 0;
      // 已结算判定与小程序 lineCost 统一：只看 settled + 有含税金额，不再卡 costPrice>0
      // （结算单缺单价列时 costPrice 可能为0但 costAmount>0，不能因此回退暂估还标已结算）
      // 问894续M2：已结算行与台账同走 lineCost／purchaseAmount——负数订正行取负金额，单价与金额冲突的行印「待核」，不再落到 吨×单价
      const lcF = isBuy && it.settled === true ? PRICE.lineCost(it, o.date, prices) : null;
      const conflict = !!(lcF && lcF.priceConflict);
      const settledOk = !!(lcF && lcF.priced);
      // 已结算行用存下来的真实结算金额（和小程序 lineCost 一致，避免磅差/尾差导致导出对不上），
      // 未结算才按 重量×暂估单价 计
      const cAmt = (!isBuy || conflict) ? 0 : purchaseAmount(it, o.date, prices);
      const est = isBuy && !settledOk && !conflict && cPrice > 0;
      // 采购单价列：已结算行显示含税单价(=含税金额÷重量)，保证「单价×吨=金额」逐行对得上；
      // 否则会出现 costPrice(不含税)×吨 ≠ costAmount(含税) 的对不上
      const cPriceShow = (settledOk && Number(it.weight) !== 0)
        ? n2(cAmt / Number(it.weight)) : cPrice;
      const bm = byM[o.mode] || (byM[o.mode] = { w: 0, p: 0, c: 0, s: 0, pkP: 0, pkB: 0, pkAny: false });
      bm.w += Math.round(Number(it.weight || 0) * 1000);
      if (!isCoilRow(it)) bm.p += Number(it.pieces || 0);
      // 2026-10-16 X01：盘螺件数格是空的（D23），合计也不能把它的件数加进来
      bm.c += Math.round(cAmt * 100);
      // 销售额口径（已定）：出库 + 直发全算，不分对内保供还是对外销售。
      // 与经营报告一致。原来这里只加对外，导致同一个月报表 65 万、这张表 20 万。
      const isSale = (o.mode !== 'in');
      // 问894续M3：出库行没录售价或金额（缺或 0，引擎里是 NO_SALE 待定）印「待核」，不印 0.00 也不按 0 进销售合计
      const salePend = isSale && !noMoney && (!(Number(it.salePrice) !== 0 && isFinite(Number(it.salePrice))) || !(Number(it.saleAmount) !== 0 && isFinite(Number(it.saleAmount))));
      if (salePend) { nSalePend++; salePendMilli += Math.round(Number(it.weight || 0) * 1000); }
      bm.s += (isSale && !salePend) ? Math.round(Number(it.saleAmount || 0) * 100) : 0;
      rows.push([
        i, showCode(o), MODE_TEXT[o.mode] || '',
        o.channel === 'internal' ? '对内保供' : (o.channel === 'external' ? '对外销售' : ''),
        // 车号/司机按行印：多车单的行级车牌才是权威，单头只是「晋A 等 N 车」（2026-09-02）
        o.date || '', o.opTime || '', it.truck || o.truck || '', it.driver || o.driver || '',
        o.party || '', o.ticketNo || '',
        it.spec || '', it.grade || '', it.heat || '',
        // 2026-09-24 待办 D23：盘螺按过磅吨，件数格留空（不写换算出来的假件数）
        (isCoilRow(it) ? '' : Number(it.pieces || 0)), n3(it.weight),
        // 2026-10-09 K 路 5：取不到价（未结算且当日没指导价、结算单两列都没有）的进货行印「待核」，不印 0
        (isBuy && !noMoney && !noBuy) ? (!conflict && (Number(cPriceShow) > 0 || settledOk) ? n2(cPriceShow) : '—') : '', (isBuy && !noMoney && !noBuy) ? (!conflict && (Number(cPriceShow) > 0 || settledOk) ? n2(cAmt) : '—') : '',
        (isSale && !noMoney) ? (salePend ? '—' : n2(it.salePrice)) : '', (isSale && !noMoney) ? (salePend ? '—' : n2(it.saleAmount)) : '',
      ].concat(PK ? (function () {   // 问774c：两列紧跟销售金额；每格「编号×吨」逐批换行＋末行「净盈亏 元」，不出任何均价
        const pk = pickOf[String(o._id) + '#' + k];
        if (!pk) return ['', ''];
        const a = pkCell(pk.profit, pk.verdict), b = pkCell(pk.breakeven, pk.verdict);
        if (pk.profit && Number.isFinite(Number(pk.profit.netFen))) { bm.pkP += Math.round(Number(pk.profit.netFen)); bm.pkAny = true; }
        if (pk.breakeven && Number.isFinite(Number(pk.breakeven.netFen))) { bm.pkB += Math.round(Number(pk.breakeven.netFen)); bm.pkAny = true; }
        return [a, b];
      })() : []).concat([
        // 凭证：入库看照片；销售出库的凭证是库房盖章出库单（按车一张，新老结构都认），
        // 以前只看 photos，出库单这一列恒为「缺」
        hasVoucher(o, it),
        // 结算状态必须按**这一行**判，不能用整单的 settleStatus：
        // 部分结算的单会出现「这行是真金实价却印未结算」，或更糟——
        // 「这行是按指导价暂估的，却盖章说已结算」，拿去跟钢厂核就是错账。
        // 2026-10-16 X1：出库单的结算状态看销售结算（saleSettleStatus），不看进货侧行 settled——否则已结算的出库永远印「未结算」
        XF.flowSettleText(o, it, est),   // 问358：内部寄存入库不结算，状态列留空
        pn(o.operator, o.party), full(o.createTime),   // 2026-09-23 待办 1.8（D11）：经办「客户自助（姓名）」→「{公司}（客户自助）」
        k === 0 ? expTxt(o.remark) : '',   // 个人信息出口 #32
        // 「改过」列（2026-09-18）：这单在小程序里被改过没有。
        // 大表那边按 提货单号+规格 配对，遇到数值对不上的行要先看这一列——
        // 是小程序改过（照小程序的改），还是两边本来就不一致（拿盖章单核）。
        k === 0 ? editedNote(o) : '',
        k === 0 ? sfxNote(o) : ''   // 2026-09-25 审核 5aa 51b：「资料待补」带缺项（同装订清单）
      ]));
    });
  });

  rows.push([]);
  // 问869-13：合计按入库／出库／直发各出一行，不混加（吨数、件数、金额各算各的）
  ['in', 'out', 'direct'].forEach(function (m) {
    const t = byM[m]; if (!t) return;
    const totRow = ['合计（' + MODE_TEXT[m] + '）', '', '', '', '', '', '', '', '', '', '', '', '',
      t.p, n3(t.w / 1000), '', (noMoney || noBuy) ? '' : n2(t.c / 100), '', noMoney ? '' : n2(t.s / 100)];
    if (PK) { totRow.push(t.pkAny ? n2(t.pkP / 100) : '', t.pkAny ? n2(t.pkB / 100) : ''); }
    rows.push(totRow.concat(['', '', '', '', '']));
  });
  if (nSalePend) rows.push(['注：有 ' + nSalePend + ' 行出库没录售价或金额（合计 ' + n3v(salePendMilli / 1000).toFixed(3) + ' 吨），单价、金额印「—」，销售金额合计不含这些行。']);   // 问894续M3

  const head = ['序号', '单据编号', '类型', '渠道', '业务日期', '装卸时间', '车牌号', '司机',
     '供货/收货单位', '提货通知单号', '规格', '牌号', '炉批号',
     '件数', '理论重量(吨)', '采购单价(元/吨)', '采购金额(元)', '销售单价(元/吨)', '销售金额(元)'];
  const wid = [6, 16, 8, 10, 12, 10, 12, 10, 18, 16, 16, 10, 14, 8, 13, 15, 14, 15, 14];
  if (PK) { head.push('盈利方案', '保本方案'); wid.push(26, 26); }
  head.push('凭证', '结算状态', '登记人', '登记时间', '备注', '改过', '资料待补');
  wid.push(7, 10, 10, 17, 18, 22, 18);
  const ws = build(
    (csOwner || ORG) + '　' + WH + '　出入库流水表',
    '统计期间：' + start + ' 至 ' + end + '　制表人：' + (operator || '') + '　制表日期：' + stamp(),
    head, rows, wid
  );
  if (PK) pkStyle(ws, 19, rows.length);
  return ws;
}

// 问774c：出库表两列的单元格文字与样式。金额元 2 位千分位、吨 3 位；allocs 逐批换行；不出均价
function fmtYuanFen(fen) {
  const f = Math.round(Number(fen) || 0), neg = f < 0, a = Math.abs(f);
  const y = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg ? '-' : '') + y + '.' + String(a % 100).padStart(2, '0');
}
function pkCell(pl, verdict) {
  if (!pl || !Array.isArray(pl.allocs) || !pl.allocs.length) return (verdict === 'pending' || verdict === 'unavailable') ? '—' : '';
  const ln = pl.allocs.map(function (x) { return String(x.code || '') + '×' + (Number(x.milli) / 1000).toFixed(3); });
  ln.push('净盈亏 ' + fmtYuanFen(pl.netFen));
  return ln.join('\n');
}
function pkStyle(ws, c0, nRows) {   // 表头：盈利方案淡绿、保本方案淡黄（照定稿预览）；数据格同色浅底、合计格千分位
  const hr = 3, last = hr + nRows;
  const fills = [['DFEBDD', 'EFF6EE'], ['F6E3B4', 'FBF3DD']];
  for (let j = 0; j < 2; j++) {
    for (let r = hr; r <= last; r++) {
      const cell = ws[XLSX.utils.encode_cell({ r: r, c: c0 + j })];
      if (!cell) continue;
      const st = Object.assign({}, cell.s || {});
      if (r === hr) st.fill = { patternType: 'solid', fgColor: { rgb: fills[j][0] } };
      else if (r < last - 0 && cell.t === 's') { st.fill = { patternType: 'solid', fgColor: { rgb: fills[j][1] } }; st.alignment = Object.assign({}, st.alignment || {}, { vertical: 'center', wrapText: true, horizontal: 'left' }); }
      if (r === last && cell.t === 'n') cell.z = '#,##0.00';
      cell.s = st;
    }
  }
}

// 问774c：盈利方案／保本方案两列的岗位闸（同 api 接口约定 §1：admin、boss（含贸易分公司领导、集采／本部各自账本）、业务经理）。
// 其余分公司／科室领导、客户、库管、物采不给；不看钱的路径（NOMONEY）整列不出。
function pickColsAllowed(role, u, csu, noMoney) {
  if (noMoney) return false;
  if (role === 'admin' || role === 'sales') return true;
  if (role === 'boss') return !!csu || [null, '贸易分公司'].indexOf(unitScopeOf(u)) >= 0;
  return false;
}
// provider(o, it, book) → { profit:{allocs:[{code,milli}],netFen}, breakeven:{…}, same, verdict }（形状同接口约定 §3 pickPlans 返回）；
// 未接上（planpick.js 未并入）时为 null，两列整列不出。
let flowPickProvider = null;
function setFlowPickProvider(fn) { flowPickProvider = typeof fn === 'function' ? fn : null; }
// 问774c 并入后接上的真 provider：读出库单所属计划 plans.decision.offered（提交当时 planpick 算好的两案，事后只记不重算）。
// 单据没有计划、计划没存两案（外部寄存、直发、旧计划）、账本对不上、规格对不上——该格留空，不自己重算
function makeFlowPickReal() {
  const cache = {};
  return async function (o, it, book) {
    const pid = String((o && o.planId) || ''); if (!pid) return null;
    if (!(pid in cache)) cache[pid] = await db.collection('plans').doc(pid).get().then(function (r) { return r && r.data || null; }).catch(function () { return null; });
    const plan = cache[pid], off = plan && plan.decision && plan.decision.offered;
    if (!off || !Array.isArray(off.specs)) return null;
    if (String(plan.stockOwner || '') !== String((o && o.stockOwner) || '') || String(plan.stockOwner || '') !== String(book || '')) return null;
    const key = specKey(it && it.spec); if (!key) return null;
    const s = off.specs.find(function (x) { return specKey(x && x.spec) === key; });
    if (!s || !s.profit || !s.breakeven || !Array.isArray(s.profit.allocs) || !s.profit.allocs.length) return null;
    return { profit: { allocs: s.profit.allocs, netFen: s.profit.netFen }, breakeven: { allocs: s.breakeven.allocs, netFen: s.breakeven.netFen }, same: !!s.same, verdict: String(off.status || 'ok') };
  };
}

// 「改过」列的文字：改过几次、最近谁改谁批、要不要重导
function editedNote(o) {
  // ★ 订正笔的留痕出口（2026-09-20）。摸底里最狠的一句：大表那头会多出一行 −28.5 吨的
  // 「正常出库 / 已回款」，**人看不出它是一笔订正** —— 合计层面数学是对的，账面上却多了一行
  // 看起来正常的负数出库，半年后翻账没人能解释。**这一列是脚本和人唯一可能认出它的地方**，
  // 所以它是前提、不是配套。两头都写：订正笔写「订正 原单号」，被订正的原单写「已订正 订正单号」。
  // 封账关闭（2026-09-20）：大表那头要看得见它为什么不在待办里，否则又是一个「人看不出它是什么」的东西
  // 豁免盖章出库单（2026-09-20）：大表那头要一眼看出这一车的凭证是被放行的、不是传齐的
  if (o && o.wbWaived === true) {
    return '已豁免盖章单' + (o.wbWaivedWhy ? ' ' + expTxt(String(o.wbWaivedWhy).slice(0, 40)) : '')
      + (o.wbWaivedBy ? '（' + pn(o.wbWaivedBy) + '）' : '');
  }
  if (o && o.todoSealed === true) {
    return '封账关闭' + (o.todoSealedWhy ? ' ' + expTxt(String(o.todoSealedWhy).slice(0, 40)) : '')
      + (o.todoSealedBy ? '（' + pn(o.todoSealedBy) + '）' : '');
  }
  if (o && String(o.correctsCode || '')) return '订正 ' + o.correctsCode;
  const n = Number(o && o.editCount) || 0;
  if (!n) return (o && o.correctedBy) ? ('已订正 ' + o.correctedBy) : '';
  const le = (o && o.lastEdit) || {};
  const who = [pn(le.by), le.approvedBy ? (pn(le.approvedBy) + ' 批') : ''].filter(Boolean).join(' 改 · ');
  const when = le.at ? stamp(le.at) : '';   // 2026-09-19：原用 UTC 切片，凌晨 0-8 点会差一天；改走 stamp() 统一北京日
  return '改过 ' + n + ' 次' + (when ? '，最近 ' + when : '') + (who ? '（' + who + '）' : '')
    + (o.reexportNeeded ? '；此表需重导' : '')
    + (o.correctedBy ? '；已订正 ' + o.correctedBy : '');
}

// ---------- 库存台账 ----------
// noMoney：库管导出（2026-10-10 M 路 K-5）——在库均价、本期采购金额两列留空，吨数照印
// showDates：是否出「进货日期」列（2026-10-10 领导问：台账显示进货日期（F4）；能把日期对上批次成本，只给 admin／keeper／purchase／无单位范围 boss／全单位 sales，调用处判）
// 问452（用户：集采、山晋、本部自营各自的库存各自的账，以人员为基础隔离）：账本归属。owner 空＝山晋自营（只算 stockOwner 为空），非空＝该寄存单位
function bookOwnOk(o, owner) { return owner ? !!o && String(o.stockOwner || '') === String(owner) : !(o && o.stockOwner); }
function ledOwnQ(owner) { return owner ? { stockOwner: String(owner) } : _.or([{ stockOwner: _.exists(false) }, { stockOwner: _.in(['', null]) }]); }
// 导出人的寄存单位：集采、本部的业务经理、物采、库管、领导＝本单位（同 api consignUnitOf）；其余空
function csuOfUser(u, role) { return u && ['sales', 'purchase', 'keeper', 'boss'].indexOf(role) >= 0 && require('./orgunits.js').isConsignUnit(String(u.orgUnit || '')) ? String(u.orgUnit) : ''; }
// 入库单、到货通知单的货主过滤（问452 漏洞 2）：集采、本部的人只出本单位寄存货；
//   库管（非寄存单位）例外——库房共用，库管看三家，依据 api ownerReadOk「keeper → true」（api/index.js:1226）与同文件 :1352 库房共用不隔那一行，用户 11-02「库管用的一个」；
//   运维、公司级领导照 api ownerReadOk 全看；山晋自营物采只出自营（不带集采、本部及其他内部单位寄存货），外部单位寄存货照旧
function inDocOwnerOk(o, role, csu, bookCan, ku) {
  const so = String((o && o.stockOwner) || '');
  if (csu) return so === csu;
  // 问1004-68：贸易分公司库管不看集采账（同 api keeperBookDenied）；运维明发「提」「读」授权的放行；单位为空的共用库管照旧三家
  // 问1082-04／问1085-02 白名单（同 api keeperBookDenied）：只放 集采分公司／贸易分公司／物资贸易总部／未填单位；其余单位名（仓储物流等已撤单位）的库管拒集采和本部账；海南山晋归一成贸易分公司
  if (role === 'keeper' && ku) { const _ou = require('./orgunits.js'), _ku = _ou.canonUnit(ku.orgUnit); if (_ku !== '' && _ku !== '贸易分公司' && !_ou.isConsignUnit(_ku) && _ou.isConsignUnit(so)) return false; }
  if (role === 'keeper' && ku && require('./orgunits.js').canonUnit(ku.orgUnit) === '贸易分公司' && so === '集采分公司' && !((ku.unitStockSubmitUnits || []).indexOf(so) >= 0 || (ku.unitStockReadUnits || []).indexOf(so) >= 0)) return false;
  // 问1004-10：领导只有公司领导单位或 bookAll 的才看三家（且一家一页）；贸易分公司领导、空单位老领导同山晋自营物采，只出自营
  if (role === 'admin' || role === 'keeper' || (role === 'boss' && bookCan === true)) return true;
  if (role !== 'keeper' && ku && require('./twobooks.js').tradeTwo(ku) && so === '集采分公司') return false;
  if (role !== 'keeper' && role !== 'sales' && ku && require('./twobooks.js').hqOk(ku, so)) return true;   // 问1025：贸易全岗另得本部一本（页由 ADMIN_BOOKS 分开）
  const OUx = require('./orgunits.js');
  return !so || (so !== OUx.INTERNAL_COMPANY && OUx.ORG_UNITS.indexOf(so) < 0 && (OUx.ORG_EVER || []).indexOf(so) < 0);
}
// 问454（用户「运维需要要看到全部的」）：运维导台账、流水、收发存、入库单、到货通知单三家全给。选单位沿用问163 的 event.unit：
//   集采分公司、物资贸易总部＝只出该单位；山晋（「山晋自营」或公司全称）＝只出自营；不传＝三家合并，一家一页、各页抬头照本页单位（不把一家账写成另一家抬头）
//   只放运维；其他岗位不认 unit（照问452 按本人单位）
const SELF_BOOK = '山晋自营';
function adminBooksOf(unit) {
  const u = String(unit || ''), OUb = require('./orgunits.js');
  if (OUb.isConsignUnit(u)) return [u];
  if (u === SELF_BOOK || u === ORG) return [''];
  return [''].concat(OUb.CONSIGN_UNITS);
}
// 入库单、到货通知单分页用：货主是集采、本部的归该单位，其余（自营、外部单位寄存）归山晋页，同问452 前运维看到的范围
function inBookOf(o) { const so = String((o && o.stockOwner) || ''); return require('./orgunits.js').isConsignUnit(so) ? so : ''; }
// 问1226：本人能导哪几本账（按 event.unit 的叫法：山晋自营／集采分公司／物资贸易总部）。问1233-02 选账闸与逐单导出账本闸共用这一张表（同 api bookKeysOf）：
//   运维、公司领导档（真单位是公司领导，或 bookAll）＝三家；集采、本部的人＝只本单位；贸易分公司四岗＝自营＋本部（库管有运维明发的集采提／读授权才加集采）；没填单位的库管＝三家；其余＝只自营。
//   d0.orgUnitOrig：台账、收发存里贸易分公司领导被换成公司领导算成本口径（问1081-35），选账范围仍按真单位判
function bookAllowOf(role, d0, csu) {
  const OB = require('./orgunits.js'), TBx = require('./twobooks.js'), own = String(d0.orgUnitOrig || d0.orgUnit || '');
  const topReal = role === 'boss' && ((String(d0.orgUnit || '') === OB.TOP_UNIT && !d0.orgUnitOrig) || d0.bookAll === true);
  if (role === 'admin' || topReal) return [SELF_BOOK].concat(OB.CONSIGN_UNITS);
  if (csu) return [csu];
  if (TBx.tradeTwo({ role: role, orgUnit: own })) {
    const a = [SELF_BOOK, TBx.HQ_UNIT];
    if (role === 'keeper' && ((d0.unitStockSubmitUnits || []).indexOf('集采分公司') >= 0 || (d0.unitStockReadUnits || []).indexOf('集采分公司') >= 0)) a.push('集采分公司');
    return a;
  }
  if (role === 'keeper' && !own) return [SELF_BOOK].concat(OB.CONSIGN_UNITS);
  return [SELF_BOOK];
}
// 问1226：导出文件名里的账本简称（同每日邮件附件名 mailbook.tag：山晋／集采／本部）
const BOOK_TAG = { [SELF_BOOK]: '山晋', 集采分公司: '集采', 物资贸易总部: '本部' };
async function sheetLedger(start, end, operator, noMoney, showDates, owner) {   // 问452：owner＝导出人所属寄存单位（集采、本部），出该单位的账；空＝山晋自营
  // 2026-10-10 用户令「未来单不算在库」：台账结存（期初、期末、在库均价）只计业务日 ≤ 今天北京日的单；期间终点在今天之后的，按今天截止。
  const cap = require('./bjday.js').bjDay(Date.now()), endQ = end > cap ? cap : end;
  const grp = {
    _id: '$items.spec',
    inW: _.aggregate.sum(_.aggregate.cond({ if: _.aggregate.eq(['$mode', 'in']), then: '$items.weight', else: 0 })),
    outW: _.aggregate.sum(_.aggregate.cond({ if: _.aggregate.eq(['$mode', 'out']), then: '$items.weight', else: 0 })),
    inAmt: _.aggregate.sum(_.aggregate.cond({ if: _.aggregate.eq(['$mode', 'in']), then: '$items.costAmount', else: 0 })),
    inP: _.aggregate.sum(_.aggregate.cond({ if: _.aggregate.eq(['$mode', 'in']), then: '$items.pieces', else: 0 })),
    outP: _.aggregate.sum(_.aggregate.cond({ if: _.aggregate.eq(['$mode', 'out']), then: '$items.pieces', else: 0 }))
  };

  const pre = await db.collection('orders').aggregate()
    .match(_.and([{ voided: _.neq(true), mode: _.in(['in', 'out']), date: _.lt(start).and(_.lte(cap)) }, ledOwnQ(owner)]))
    .unwind('$items').group(grp).limit(1000).end();

  const cur = await db.collection('orders').aggregate()
    .match(_.and([{ voided: _.neq(true), mode: _.in(['in', 'out']), date: _.gte(start).and(_.lte(endQ)) }, ledOwnQ(owner)]))
    .unwind('$items').group(grp).limit(1000).end();
  // 2026-10-03 A2-4：聚合只回前 1000 组，到 1000 组按没读全明确失败（同 ai/stockagg GROUP_MAX），不拿截掉的规格出台账
  if ((pre.list || []).length >= 1000 || (cur.list || []).length >= 1000) { const err = new Error('台账按规格超过 1000 组没读全'); err.tooMany = true; throw err; }

  // 本期采购金额按暂估口径（结算过用实际、没结算按当日指导价暂估），与流水表/APP台账一致；
  // 不再用聚合里的 costAmount（未结算恒 0）导致导出台账金额偏小、和另两处对不上
  const prices = await loadPrices();
  // 2026-10-16 审核裁定：经营金额只算公司自营，寄存货（stockOwner 非空）的入库、出库不进采购额、销售额与台账结存（寄存数量账另有单位寄存货数量表）
  const buyWhere = _.and([{ voided: _.neq(true), mode: 'in', date: _.gte(start).and(_.lte(endQ)) }, ledOwnQ(owner)]);
  let buys = [], bskip = 0;
  for (;;) {
    const br = await db.collection('orders').where(buyWhere).orderBy('_id', 'asc').skip(bskip).limit(1000).get();
    buys = buys.concat(br.data || []);
    if (!br.data || br.data.length < 1000) break;
    bskip += 1000;
  }
  const estAmt = {};
  const buyDates = {};   // 2026-10-10 领导问：台账显示进货日期（F4）：规格 → 本期入库单业务日集合（同 buyWhere 口径）
  buys.forEach(o => (o.items || []).forEach(it => {
    if (o.date) { const dk = specKey(it.spec); (buyDates[dk] || (buyDates[dk] = {}))[o.date] = 1; }
    // 2026-10-04 R6 B1：行金额走 purchaseAmount（已结算行同取价正本 lineCost，含负数订正行、金额与单价冲突行）
    const a = purchaseAmount(it, o.date, prices);
    const ek = specKey(it.spec);   // 2026-10-10 F2 A1：改 specKey 分组（同 App 桶键）；2026-09-24 定价技术修正 20（Y27）：按规格归一分组（Φ12×9000 / φ12x9000 合成一行）
    estAmt[ek] = n2((estAmt[ek] || 0) + a);
  }));

  // 2026-09-24 定价技术修正 20（Y27）：聚合按原文规格出来的，这里再按 normSpec 合并；显示用头一个见到的写法
  const shown = {};
  const mergeN = function (list) {
    const m = {};
    (list || []).forEach(function (r) {
      const k = specKey(r._id);
      if (!shown[k]) shown[k] = r._id;
      const x = m[k] || (m[k] = { _id: k, inW: 0, outW: 0 });
      x.inW += Number(r.inW || 0); x.outW += Number(r.outW || 0);
    });
    return Object.keys(m).map(function (k) { return m[k]; });
  };
  pre.list = mergeN(pre.list); cur.list = mergeN(cur.list);

  const begin = {};
  pre.list.forEach(r => { begin[r._id] = (r.inW || 0) - (r.outW || 0); });

  // 在库均价：与小程序台账页同一先进先出口径（2026-10-11 起）（在库成本 ÷ 取到价的在库吨）。
  // 2026-10-11 起全系统在库改先进先出，见上面 stockRemainX 的注释。
  // 需要截至期末的全量 in/out 单据（结存靠提货单扣减，只取本期或只取入库都算不对）。
  let allIO = [], askip = 0;
  for (;;) {
    const ar = await db.collection('orders')
      .where(_.and([{ voided: _.neq(true), mode: _.in(['in', 'out']), date: _.lte(endQ) }, ledOwnQ(owner)]))
      .orderBy('_id', 'asc').skip(askip).limit(1000).get();
    allIO = allIO.concat(ar.data || []);
    if (!ar.data || ar.data.length < 1000) break;
    askip += 1000;
  }
  const pool = PRICE.stockLayers(allIO, prices, undefined, owner || '');   // 问1299-11：显式传本账（不传＝只留自营、寄存账整片空白）。问894续H3：allIO 已按本账本取单（ledOwnQ），去掉货主再排层，否则 stockLayers 把寄存单整批滤掉、批次行与在库成本整片空白（同 api 8360 写法）。问448：台账不再给均价，期末结存按先进先出拆到每个没出完的入库批次
  const rem = PRICE.stockShape(pool);
  const unitOfLot = {};   // 层号 → 该批进价（元/吨，fifo 层自带；取不到价为 null）
  require('./fifo.js').fifoLayerLeft(pool.R).forEach(L => { unitOfLot[L.id] = L.unit; });
  const remOfX = spec => rem[specKey(spec)] || null;   // 2026-10-09 K 路 5：无价吨、超卖吨照正本

  const map = {};
  cur.list.forEach(r => {
    map[r._id] = { spec: shown[r._id] || r._id, begin: begin[r._id] || 0, inW: r.inW || 0, outW: r.outW || 0, inAmt: estAmt[r._id] || 0 };
    delete begin[r._id];
  });
  Object.keys(begin).forEach(k => {
    if (Math.abs(begin[k]) > 0.0001) map[k] = { spec: shown[k] || k, begin: begin[k], inW: 0, outW: 0, inAmt: 0 };
  });

  // 2026-10-10 领导问：台账显示进货日期（F4）
  const crossYear = String(start).slice(0, 4) !== String(endQ).slice(0, 4);
  const dfmt = d => crossYear ? d : String(d).slice(5);
  const datesText = k => {
    const ds = Object.keys(buyDates[k] || {}).sort();
    if (!ds.length) return '';
    if (ds.length <= 3) return ds.map(dfmt).join('、');
    return dfmt(ds[0]) + '～' + dfmt(ds[ds.length - 1]) + ' 共' + ds.length + '天';
  };
  // 问1093-06（问887）：库存导出按批次再列「入库单号」「库龄(天)」两列（末尾；noMoney 也留，单号和库龄不是金额）
  const ageOf = d => { const t = Date.parse(String(d || '') + 'T00:00:00+08:00'), n = Date.parse(endQ + 'T00:00:00+08:00'); return isNaN(t) || isNaN(n) ? '' : Math.max(0, Math.round((n - t) / 86400000)); };
  const withD = (arr, v, ex, nm) => { ex = ex || ['', '']; if (noMoney) arr.length = Math.min(arr.length, 10); arr.push(ex[0], ex[1]); if (noMoney) arr.splice(10, 0, nm === undefined ? '' : nm); if (showDates) arr.splice(4, 0, v); return arr; };   // 「本期入库」后插一列；noMoney 不印末尾「有价在库吨」「在库成本」两列（问088 L420 说明如此，d1653）
  const rows = [];
  let i = 0, b = 0, iw = 0, ow = 0, e = 0, amt = 0, uwT = 0, ovT = 0, pwT = 0, costT = 0, amtF = 0;   // amt、costT 累加整数分（问894续L1）
  Object.keys(map).sort().forEach(k => {
    const r = map[k];
    const end2 = r.begin + r.inW - r.outW;
    i++; b += r.begin; iw += r.inW; ow += r.outW; e += end2; amtF += Math.round(r.inAmt * 100);
    // 无价在库吨、超卖吨照正本 stockRemain 的 unpricedW、over；有结存却一吨价都取不到的，批次行印「待核」，不印 0
    const rr = remOfX(r.spec), uw = rr ? Number(rr.unpricedW || 0) : 0, ov = rr ? Number(rr.over || 0) : 0;
    uwT += uw; ovT += ov;
    const lots = ((pool.specs[specKey(r.spec)] || {}).layers || []);
    const fxOn = !noMoney && rr && rr.pricedW > 0;   // 问894续M6：规格行与批次行同一判据（有取到价的层就印），不再另要求结存>0 而与批次行、合计对不上
    if (fxOn) { pwT += rr.pricedW; costT += Math.round(rr.cost * 100); }
    rows.push(withD([i, r.spec, n3(r.begin), n3(r.inW), n3(r.outW), n3(end2),
      '', noMoney ? '' : n2(r.inAmt), uw > 0.0005 ? n3(uw) : '', ov > 0.0005 ? n3(ov) : '',
      fxOn ? Number(rr.pricedW.toFixed(3)) : '', fxOn ? Math.round(rr.cost * 100) / 100 : (!noMoney && end2 > 0.0005 && !lots.length ? '—' : '')], datesText(k)));
    // 问448：先进先出批次行——一张有效入库单的一行算一批，写入库日期、该批进价、剩余吨、该批成本
    lots.forEach((L, li) => {
      const priced = L.leftFen !== null && L.leftFen !== undefined;
      const unit = unitOfLot[L.id];
      rows.push(withD(['', '　第' + (li + 1) + '批' + (L.est && !noMoney ? '（暂估价）' : ''), '', '', '', '',   // 问869-14：批次行不写「期末结存」（规格行已有，纵向求和会翻倍）；有金额岗位由「有价／无价在库」列承载，无金额岗位由末尾「该批剩余（吨）」列承载
        noMoney ? '' : (priced && unit > 0 ? n2(unit) : '—'), '', priced ? '' : n3(L.leftMilli / 1000), '',
        priced && !noMoney ? n3(L.leftMilli / 1000) : '', priced && !noMoney ? n2(L.leftFen / 100) : ''], L.date || '更早', [L.code || '', L.date ? ageOf(L.date) : ''], n3(L.leftMilli / 1000)));   // 问869-14 补（b）：无金额岗位的批次剩余吨单开「该批剩余（吨）」一列，只批次行有、规格行与合计行为空，纵向求和＝在库吨，不与「期末结存」重复
    });
  });
  rows.push([]);
  rows.push(withD(['合计', '', n3(b), n3(iw), n3(ow), n3(e), '', noMoney ? '' : n2(amtF / 100), uwT > 0.0005 ? n3(uwT) : '', ovT > 0.0005 ? n3(ovT) : '', noMoney ? '' : (pwT > 0.0005 ? n3(pwT) : ''), noMoney ? '' : (pwT > 0.0005 ? n2(costT / 100) : '')], ''));

  const ws = build(
    (owner || ORG) + '　' + WH + '　库存台账',
    '统计期间：' + start + ' 至 ' + endQ + (end > cap ? '（今天；之后的未来单不计入）' : '') + '　制表人：' + (operator || '') + '　直发货物不计入',   // 问869-14：期间写实际截止日；单位进列标题
    withD(['序号', '规格', '期初结存（吨）', '本期入库（吨）', '本期出库（吨）', '期末结存（吨）', '该批进价（元/吨）', '本期采购金额（元）', '无价在库（吨）', '超卖（吨）', '有价在库（吨）', '在库成本（元）'], '进货日期', ['入库单号', '库龄（天）'], '该批剩余（吨）'),
    rows,
    withD([6, 18, 16, 16, 16, 16, 18, 20, 14, 12, 16, 18], 26, [18, 12], 16)
  );
  // 问869-14：口径一行（写在表头上方的空行里，不动表头行位置）：FIFO 计价、审批后才核减、数据截至
  XLSX.utils.sheet_add_aoa(ws, [['库存按先进先出（FIFO）计价，出库在领导审批通过后才核减　数据截至：' + exportTime()]], { origin: { r: 2, c: 0 } });
  (ws['!merges'] || (ws['!merges'] = [])).push({ s: { r: 2, c: 0 }, e: { r: 2, c: ws['!merges'][0].e.c } });
  return ws;
}

// ---------- 按日单据：提货申请单(出库) / 到货通知单(入库) ----------
function cnDate(ymd) {
  return String(ymd || '');   // 2026-10-16 X9：日期一律 YYYY-MM-DD，不再写「X年X月X日」
}
function dateText(start, end) {
  return (start === end) ? cnDate(start) : (cnDate(start) + ' 至 ' + cnDate(end));
}
async function fetchByMode(start, end, mode) {
  const where = { voided: _.neq(true), mode: mode, date: _.gte(start).and(_.lte(end)) };
  // 问768：第一页满了才继续翻，之后每波三页同时发（原来一页一页串行）；拼接顺序仍按页序，结果与串行翻页逐条一致
  // 2026-09-26 审核 5el ⑤ 77b：skip 翻页一律带 orderBy('_id') 兜底排序（不排序两页之间顺序不定，会漏会重）
  const page = function (skip) { return db.collection('orders').where(where).orderBy('date', 'asc').orderBy('createTime', 'asc').orderBy('_id', 'asc').skip(skip).limit(1000).get(); };
  let orders = [];
  const r0 = await page(0);
  orders = orders.concat(r0.data || []);
  if (!r0.data || r0.data.length < 1000) return orders;
  for (let skip = 1000; ; skip += 3000) {
    const rs = await Promise.all([page(skip), page(skip + 1000), page(skip + 2000)]);
    let more = true;
    for (const r of rs) {
      orders = orders.concat(r.data || []);
      if (!r.data || r.data.length < 1000) { more = false; break; }
    }
    if (!more) break;
  }
  return orders;
}
// 到货通知单(入库)专用排版。直发不进出承岳库，不含。
// 提货申请单已全部改走 sheetPickupForm（14 列、逐行车号司机），不再走这里；
// kind/isOut 保留只为不动到货通知单那半边的措辞，别再把 pickup 接回来。
function sheetForm(kind, orders, start, end, noticeNo, org) {   // 问454：org＝这页的货主单位（运维分单位出），空＝山晋
  const isOut = kind === 'pickup';
  const title = isOut ? '提货申请单' : '到货通知单';
  const intro = isOut
    ? '　　我公司于' + dateText(start, end) + '将有一批物资将从闻喜承岳出库，请贵司做好出库准备，具体货物明细如下：'
    : '　　我公司采购的钢材，于' + dateText(start, end) + '将有一批物资抵达闻喜承岳库，该批钢材将存放于贵公司仓库。请贵司做好验收准备，具体货物明细如下：';
  const unitLabel = isOut ? '提货单位户名称' : '客户名称';
  const header = ['序号', unitLabel, '品名', '材质', '规格', '数量(件/盘)', '重量(吨)', '车号', '备注'];
  const rows = [];
  let i = 0, wSum = 0;
  orders.forEach(o => {
    (o.items || []).forEach((it, k) => {
      i++; wSum += Number(it.weight || 0);
      rows.push([i, org || ORG, catOf(it.spec), it.grade || '', it.spec || '',
        // 2026-09-24 待办 D23：盘螺按过磅吨，件数格留空（不写换算出来的假件数）
        (isCoilRow(it) ? '' : Number(it.pieces || 0)), n3(it.weight), o.truck || '', k === 0 ? expTxt(o.remark) : '']);   // 个人信息出口 #33
    });
  });
  // 到货通知单印上我们自己的编号 DH-…（用户 2026-09-05「注意编号」）：整批一个号，
  // 放在收件方与正文之后、表头之前，落在右侧「申请日期」那一列，一眼能对上。
  const head = [[title], ['闻喜县承岳商贸有限公司：'], [intro]];
  // 2026-10-14 寄存货并进主流程：这批是寄存货的，通知单上写明货源归属（自营不加这一行）
  const ownersOf = Object.keys(orders.reduce(function (m, o) { if (o && o.stockOwner) m[String(o.stockOwner)] = 1; return m; }, {}));
  if (ownersOf.length) head.push(['货源：' + ownersOf.join('、') + '寄存货']);
  if (noticeNo) head.push(['', '', '', '', '', '', '', '编号：' + noticeNo, '']);
  head.push(header);
  const aoa = head.concat(rows);
  aoa.push(['合计', '', '', '', '', '', n3(wSum), '', '']);
  aoa.push(['', '', '', '', '', '', '', '申请日期：' + dateText(start, end), '']);
  aoa.push(['', '', '', '', '', '', '', '申请单位盖章：', '']);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  // 2026-10-16 X4：重量格 0.000
  XF.weightFmt(XLSX, ws, aoa);
  const last = header.length - 1;
  const nRows = aoa.length;
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: last } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: last } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: last } },
    { s: { r: nRows - 2, c: 7 }, e: { r: nRows - 2, c: 8 } },
    { s: { r: nRows - 1, c: 7 }, e: { r: nRows - 1, c: 8 } }
  ];
  ws['!cols'] = [6, 26, 10, 10, 15, 12, 12, 12, 16].map(w => ({ wch: w }));
  return addStamp(ws);
}


// ==================== 提货单 / 销售单 / 入库单（用户 2026-08 模板） ====================
// 模板抬头用户模板原文是「山晋国际」，与本文件 ORG(建投物贸)不同——单据以用户模板为准。
const BILL_TITLE_ORG = '山晋国际';
const BILL_TITLE_SELF = BILL_TITLE_ORG;   // 问454：入库单默认抬头（sheetInBill 里按页货主换）
const BILL_ORG_SELF = '山晋国际贸易（海南）有限公司';
// 问1226-03／问1226-14：「我方」跟 inBookOf 那本账走——集采、本部＝本单位名；自营、空、外部单位（货主不是三家内部账的）一律写山晋全称，外部单位名只出现在库存单位那一栏，不当「我方」
function billOrgOf(order) { return inBookOf(order) || BILL_ORG_SELF; }
// 单据上的规格显示：螺纹钢 → 牌号/Φ直径/米数(HRB400E/Φ16/12)；盘螺/高线 → 品类/Φ直径。与模板下拉一致。
function billSpec(it) {
  const s = String(it.spec || '');
  const cat = catOf(s);
  const dia = diaOf(s);
  if (cat === '螺纹钢') {
    const m = s.match(/×(\d{4,5})/);
    const len = m ? (Number(m[1]) / 1000) : '';
    return (it.grade || 'HRB400E') + '/Φ' + dia + (len ? ('/' + len) : '');
  }
  return cat + '/Φ' + dia;
}
// 出入库单样式：宋体、细边框、垂直居中——照模板的纸质单据版式
const BILL_THIN = { style: 'thin', color: { rgb: '000000' } };
const BILL_BOX = { top: BILL_THIN, bottom: BILL_THIN, left: BILL_THIN, right: BILL_THIN };
// o: { sz 字号(默认 11), b 加粗, h 水平对齐(默认 left), box:false 去边框 }
function billStyle(o) {
  o = o || {};
  const s = {
    font: { name: '宋体', sz: o.sz || 11, bold: !!o.b },
    alignment: { horizontal: o.h || 'left', vertical: 'center', wrapText: !!o.wrap }
  };
  if (o.box !== false) s.border = BILL_BOX;
  return s;
}
// 逐格补空单元格：没有 cell 对象就写不上边框
function billFill(ws, rows, cols) {
  for (let r = 1; r <= rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = XLSX.utils.encode_cell({ r: r - 1, c: c });
      if (!ws[a]) ws[a] = { t: 's', v: '' };
    }
  }
}
// 提货单：一单一张（发货/收货单位、单据编号、发货时间、车号、司机签字、明细自动扩行、合计公式、双方签章）
// 提货申请单：发给闻喜承岳（库方）的出库申请，版式照《山晋国际贸易提货申请单》。
// 与老的「出库明细」最大的不同是——车号/司机/电话/证件号是**逐行**列的：
// 一辆车拉两个规格就是两行同车同司机，两辆车分拉就是两行不同司机。
// 单子上的两个日期（正文那句「我公司于X年X月X日」和落款「申请日期」）取**导出那一刻**
// 的北京日期：这张单子是当天发给库方的提货通知，写的就该是当天。
// 编号 SJTH-年月-序号 另算，取单据自身的年月，重复导出同一张单编号不变、不跳号。
function cnDateText(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
  if (!m) return '';
  return m[0];   // 2026-10-16 X9：YYYY-MM-DD
}
// 规格写成提货单的样子：Φ32×12000 → Φ32*12000
function pickupSpec(it) {
  const raw = String((it && it.spec) || '');
  return raw.replace(/[×xX]/g, '*');
}
// 单头车号：多车时 actMarkPlanExported 会写成「晋A12345 等 2 车」，那是给列表看的，
// 不能当成某一行的车号往单子上填。老单据没有逐行车号时才回落到单头。
function headTruck(order) {
  const t = String((order && order.truck) || '');
  if (!t || t === '待补' || /等\s*\d+\s*车/.test(t)) return '';
  return t;
}
// 把一张提货单摊成提货申请单的明细行。逐单导和按区间批量导都走这里，
// 排版函数只认这一种行形状——版式只留一份，免得两处各改各的又长出两种单子。
// 2026-09-27 第 83 条 §五 8（审核 5ew）：多车单（行上车号去重 >1，或单头写成「等 N 车」）——司机、电话、证件号只取本车行上的，
// 没有留空、不回退单头（回退会印成别车的）；单车老单照旧回退单头，历史导出一个字不变
function multiTruckOrder(order) {
  if (/等\s*\d+\s*车/.test(String((order && order.truck) || ''))) return true;
  const ts = [];
  ((order && order.items) || []).forEach(function (it) { const t = String((it && it.truck) || '').trim(); if (t && t !== '待补' && ts.indexOf(t) < 0) ts.push(t); });
  return ts.length > 1;
}
function pickupRowsOf(order) {
  const ht = headTruck(order);
  const mt = multiTruckOrder(order);
  return (order.items || []).map(function (it) {
    const cat = catOf(it.spec);
    return {
      // 项目名和地址跟着行走：一张计划可以跨几个项目、几个交付地点，
      // 全套单头那一个值会把后面几行的地址覆盖成第一行的，货就拉错地方了（2026-09-02 修）。
      // 行上没有（老单据）才退回单头，历史导出一个字不变。
      proj: it.projectName || order.projectName || '',
      addr: it.projectAddress || it.address || order.projectAddress || '',
      party: order.party || '',
      cat: cat,
      grade: cat === '螺纹钢' ? (it.grade || 'HRB400E') : (it.grade || ''),
      spec: pickupSpec(it),
      pieces: isCoilRow(it) ? '' : (Number(it.pieces || 0) || ''),   // 2026-10-16 X02：盘螺件数格留空（D23）
      weight: n3(it.weight),
      truck: it.truck === '待补' ? '' : (it.truck || ht),
      driver: it.driver || (mt ? '' : order.driver) || '',
      driverPhone: typeof it.driverPhone === 'string' ? it.driverPhone.trim() : ((mt ? '' : order.driverPhone) || ''),   // 2026-09-27 U8（第十一轮落实单；Codex E16）：行上字段在（含明确清空）认行上，缺字段的老单才退单头
      driverIdNo: it.driverIdNo || (mt ? '' : order.driverIdNo) || '',
      note: it.note || (order.stockOwner ? String(order.stockOwner) + '寄存货' : '')   // 2026-10-14 寄存货并进主流程：货源归属印在备注，自营不写
    };
  });
}
// 排版：A1:N17 起步，明细少于 8 行按模板补空行，多了往下扩。
// code 传空串则「编号：」后留白，由人手填。
// 编号行右边跟着的两项：业务经理、回款方式。
// 放进**既有的编号行**是故意的——不新起一行，就不动行数、不动合并、不动列宽，
// 14 列表体、合计公式(H/I)、落款盖章的行号全是原样。要单独占一行的话，
// 下面 first/last/totalRow 和 !merges 里每个行坐标都得跟着 +1，风险大得多。
function pickupMetaOf(order) {
  let s = '';
  const mgr = String((order && order.salesManager) || '').trim();
  if (mgr) s += '　　业务经理：' + CN.whoLabel(mgr, 'sales', '', (PEOPLE[mgr] || {}).orgUnit);   // 2026-09-23 待办 1.10（D13）
  if (order && order.stockOwner) s += '　　货源：' + String(order.stockOwner) + '寄存货';   // 2026-10-14
  if (order && order.payMode) s += '　　回款方式：' + (order.payMode === 'credit' ? '先货后款' : '先款后货');
  return s;
}
function sheetPickupForm(rows, code, dayText, meta, org) {
  const BILL_ORG = org || BILL_ORG_SELF;   // 问1226-03
  const n = Math.max(rows.length, 8);          // 模板留 8 行明细，货多了往下扩

  const aoa = [];
  aoa.push([BILL_ORG + '提货申请单']);
  aoa.push(['编号：' + (code || '') + (meta || '')]);
  aoa.push(['闻喜县承岳商贸有限公司：']);
  aoa.push(['    我公司于' + dayText + '将有一批物资将从闻喜承岳出库，请贵司做好出库准备，具体货物明细如下：']);
  aoa.push(['序号', '项目名称', '项目地址', '提货单位名称', '品名', '材质', '规格',
            '数量\n(件/盘)', '重量(吨)', '车号', '司机姓名', '电话', '证件号', '备注']);
  for (let i = 0; i < n; i++) {
    const r = rows[i];
    if (!r) { aoa.push(['', '', '', '', '', '', '', '', '', '', '', '', '', '']); continue; }
    aoa.push([i + 1, r.proj, r.addr, r.party, r.cat, r.grade, r.spec,
              r.pieces, r.weight, r.truck, r.driver,
              expRole() === 'keeper' ? r.driverPhone : PII.maskPhone(r.driverPhone), expRole() === 'keeper' ? r.driverIdNo : PII.maskId(r.driverIdNo), expTxt(r.note)]);   // 个人信息出口 #31
  }
  const first = 6, last = 5 + n, totalRow = last + 1;
  aoa.push(['合计']);
  aoa.push([]);                                   // 空行
  aoa.push([null, '申请单位：' + BILL_ORG, null, null, null, null, null, null, null, '申请日期：' + dayText]);
  aoa.push([null, null, null, null, null, null, null, null, null, '申请单位盖章：']);

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const sumPc = rows.reduce(function (a, r) { return a + (Number(r && r.pieces) || 0); }, 0);
  const sumWt = rows.reduce(function (a, r) { return a + (Number(r && r.weight) || 0); }, 0);
  sumCell(ws, 'H' + totalRow, first, last, 'H', sumPc);
  sumCell(ws, 'I' + totalRow, first, last, 'I', sumWt);

  // 列宽照模板：A5 B14 C20 D24 E10 F10 G13 H8 I9 J12 K10 L13 M20 N10
  // （xlsx 的 wch 会 +0.83 存盘，故这里反算）
  // F（材质）与 E 同宽 9.17——早先按「模板没设宽度」留了 null，与真本比对后更正
  ws['!cols'] = [{ wch: 4.17 }, { wch: 13.17 }, { wch: 19.17 }, { wch: 23.17 }, { wch: 9.17 },
                 { wch: 9.17 }, { wch: 12.17 }, { wch: 7.17 }, { wch: 8.17 }, { wch: 11.17 },
                 { wch: 9.17 }, { wch: 12.17 }, { wch: 19.17 }, { wch: 9.17 }];
  const rowsH = [{ hpt: 63.75 }, { hpt: 21.75 }, { hpt: 33.75 }, { hpt: 45.75 }, { hpt: 42 }];
  for (let i = 0; i < n; i++) rowsH.push({ hpt: 33.75 });
  rowsH.push({ hpt: 33.75 });                     // 合计
  rowsH.push(null);                               // 空行，跟着默认高度
  rowsH.push({ hpt: 69.75 });                     // 申请单位 / 申请日期
  rowsH.push({ hpt: 79.5 });                      // 盖章
  ws['!rows'] = rowsH;
  // 十四列宽，页边距收到最小，A4 横向才印得下
  ws['!margins'] = { left: 0.12, right: 0.12, top: 0.4, bottom: 0.4, header: 0.3, footer: 0.3 };

  const lastRow = totalRow + 3;
  billFill(ws, lastRow, 14);
  for (let r = 1; r <= lastRow; r++) {
    for (let c = 0; c < 14; c++) {
      const a = XLSX.utils.encode_cell({ r: r - 1, c: c });
      let st;
      if (r === 1) st = billStyle({ sz: 20, b: true, h: 'center', box: false, wrap: true });
      else if (r === 2) st = billStyle({ h: 'right', box: false });
      else if (r === 3) st = billStyle({ b: true, sz: 12, box: false, wrap: true });
      else if (r === 4) st = billStyle({ sz: 12, box: false, wrap: true });
      else if (r === 5) st = billStyle({ sz: 10, b: true, h: 'center', wrap: true });
      else if (r >= first && r <= last) st = billStyle({ sz: 10, h: 'center', wrap: true });
      else if (r === totalRow) st = billStyle({ b: true, h: 'center', wrap: true });
      else st = billStyle({ box: false });
      ws[a].s = st;
      if (c === 8 && ((r >= first && r <= last) || r === totalRow)) ws[a].z = '0.000';
    }
  }

  const M = function (r1, c1, r2, c2) { return { s: { r: r1, c: c1 }, e: { r: r2, c: c2 } }; };
  const tr = totalRow - 1, br = totalRow + 1, sr = totalRow + 2;
  ws['!merges'] = [
    M(0, 0, 0, 13), M(1, 0, 1, 13), M(2, 0, 2, 13), M(3, 0, 3, 13),
    M(tr, 0, tr, 6),                              // 合计跨 A:G
    M(br, 1, br, 4), M(br, 9, br, 13),            // 申请单位 / 申请日期
    M(sr, 9, sr, 13)                              // 申请单位盖章
  ];
  return addStamp(ws);
}
// 逐单导：领导批准后库管在待导出页点「确认无误」出的那张
function sheetPickupBill(order, seq) {
  // 编号优先取这张单**已经存下来的**提货单号（ticketNo，或新规则下的 code）。
  // 现算的 seq 只在从来没编过号的老单上兜底。
  // 为什么不能一律现算：seq 是「按同月出库单排序、这是第几张」，
  // 只要中间作废一张、或补录一张历史单，后面的序号就整体前移——
  // 重新导出一张旧单会得到跟客户手里那张纸不一样的编号，对账时谁也说不清。
  // 编号一旦发出去就该钉死在单据上，不该随集合变化重算。
  const stored = showCode(order);
  const ym = String(order.date || '').replace(/-/g, '').slice(0, 6);
  const code = /^SJTH-\d{6}-\d{3}$/.test(stored)
    ? stored
    : 'SJTH-' + (ym || '') + '-' + String(seq || 1).padStart(3, '0');
  return sheetPickupForm(pickupRowsOf(order), code, cnDateText(stamp()), pickupMetaOf(order), billOrgOf(order));
}
// 批量导：流水页选日期区间，把这段时间的提货单合并成一张提货申请单。
// 编号留白由人手填——一张单涵盖多张提货单，系统编不出一个不与逐单导重号的号。
function sheetPickupBatch(orders) {
  const rows = [];
  (orders || []).forEach(function (o) { rows.push.apply(rows, pickupRowsOf(o)); });
  return sheetPickupForm(rows, '', cnDateText(stamp()), undefined, billOrgOf((orders || [])[0]));   // 批量导：同一份只含一个账本（运维分账本出）
}
// 销售单（2026-08-30 重做）：版式照建投物贸《销售结算单》原样——甲方换成我方、乙方是客户。
// 为什么照抄别人的版式：这张单发出去、客户签回来，就是将来销售结算回填的依据；
// 两边字段一模一样才能逐单核对。原来那版是 6 列的简版销售明细，对不上账，已废。
//
// **导出即结算（2026-08-30 用户定）**：我方开出这张单就是正式结算，不再等客户签回来回填。
// 所以这里**只读库、不接受任何覆盖参数**——吨数和单价在开单那一步（api 的 issueSaleBill）
// 就已经写进单据了，纸上印的必然等于账上记的。
// 早先设计成「导出时可改、只改纸不改账」，那会造出纸账两张皮：
// 账上 27 吨、客户按 26.03 吨付钱，那 1 吨成糊涂账。已废。
const TAX_RATE = 0.13;
// 2026-10-16 X05：结算日期＝这张单自己的结算日，没有就用开单日（order.date），都没有才退导出日——不能让同一张单今天导、明天导日期不同
function saleSettleOf(order) {
  return String(order.saleSettleDate || '').trim() || String(order.date || '').trim().slice(0, 10) || stamp();
}
// 金额大写：单据上「价格合计（大写）」那一栏
function cnMoney(v) {
  // 2026-10-16 X03：负数（订正单）大写前加「负」，不再一律「零元整」
  if ((require('./cents.js').toCents(v) || 0) < 0) return '负' + cnMoney(-Number(v));
  const N = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'];
  const U = ['', '拾', '佰', '仟'];
  const G = ['', '万', '亿', '万亿'];
  let n = (require('./cents.js').toCents(v) || 0);
  if (!(n > 0)) return '零元整';
  const jiao = Math.floor(n / 10) % 10, fen = n % 10;
  let yuan = Math.floor(n / 100);
  let out = '', gi = 0, prevSec = null;
  while (yuan > 0) {
    const sec = yuan % 10000;
    let str = '', zero = false, t = sec, ui = 0;
    while (t > 0) {
      const d = t % 10;
      // 只有「中间的零」才补一个零字；末位的零（个位是 0）不补——
      // 否则 4280 会读成「肆仟贰佰捌拾零」（2026-08-30 演练当场抓到）
      if (d === 0) { if (str) zero = true; } else {
        if (zero) { str = N[0] + str; zero = false; }
        str = N[d] + U[ui] + str;
      }
      t = Math.floor(t / 10); ui++;
    }
    if (str) {
      // 低一节不满四位、而这一节还有数 → 中间要补一个零：100005 读「壹拾万零伍元」。
      // 判的是**上一节**（低节）够不够四位，不是当前这一节——循环是从低位节往高位节走的，
      // 处理低节时更高的节还没拼上，那时判 out 永远是空的（第一版就栽在这）。
      if (out && prevSec !== null && prevSec > 0 && prevSec < 1000) out = N[0] + out;
      out = str + G[gi] + out;
    } else if (out && out.charAt(0) !== N[0]) {
      out = N[0] + out;
    }
    prevSec = sec;
    yuan = Math.floor(yuan / 10000); gi++;
  }
  out = out.replace(/^零+/, '') + '元';
  if (jiao === 0 && fen === 0) return out + '整';
  if (fen === 0) return out + N[jiao] + '角整';
  if (jiao === 0) return out + N[0] + N[fen] + '分';
  return out + N[jiao] + '角' + N[fen] + '分';
}
// 单据上的产品名称：三级/四级按牌号分，与建投物贸的写法一致
function billProduct(it) {
  const g = String((it && it.grade) || 'HRB400E').toUpperCase();
  const cat = catOf(String((it && it.spec) || ''));
  const lv = /500/.test(g) ? '四级抗震' : '三级抗震';
  return lv + cat;
}
// 一张单摊成销售结算单的明细行。**Excel 和 PDF 共用这一份**——
// 不含税单价、不含税金额、税额这三个数只算一处，两个出口不许各算各的。
function saleBillRows(order) {
  const date = String(order.date || '').replace(/-/g, '/');
  const truck = headTruck(order);
  const code = showCode(order);
  return (order.items || []).map(function (it, i) {
    const w = n3v(it.weight), p = n2(it.salePrice);
    const amtTax = saleLine(w, p);
    const priceNo = n2(p / (1 + TAX_RATE));
    const amtNo = n2(amtTax / (1 + TAX_RATE));
    return {
      no: i + 1, product: billProduct(it), spec: billSpec(it), brand: '建龙', unit: '吨',
      weight: w, weightShow: n3(it.weight), base: p, fee: 0, freight: 0, up: 0,
      priceTax: p, priceNo: priceNo, amtTax: amtTax, amtNo: amtNo,
      taxRate: '13%', tax: n2(amtTax - amtNo),
      shipDate: date, arriveDate: date, dueDate: date, wType: '理重',
      note: expTxt(it.note), code: code,   // 个人信息出口 #33
      truck: (it.truck && it.truck !== '待补') ? it.truck : truck
    };
  });
}
// 抬头三行 + 合计，Excel 和 PDF 也共用
function saleBillHead(order) {
  const BILL_ORG = billOrgOf(order);   // 问1226-03
  const code = showCode(order);
  const rows = saleBillRows(order);
  const totTax = rows.reduce(function (a, r) { return a + r.amtTax; }, 0);
  return {
    org: BILL_ORG, title: BILL_ORG + '销售结算单',
    party: order.party || '', project: order.projectName || '',
    saleNo: String(order.saleSettleNo || '').trim() || (order.saleCode || saleCodeOf(code)),
    code: code,
    settleDate: saleSettleOf(order).replace(/-/g, '/'),
    rows: rows,
    totW: n3(rows.reduce(function (a, r) { return a + r.weight; }, 0)),
    totTax: n2(totTax),
    totNo: n2(rows.reduce(function (a, r) { return a + r.amtNo; }, 0)),
    totTaxAmt: n2(rows.reduce(function (a, r) { return a + r.tax; }, 0)),
    cnTotal: cnMoney(totTax)
  };
}
function sheetSaleBill(order) {
  const BILL_ORG = billOrgOf(order);   // 问1226-03
  const src = (order.items || []).map(function (it) {
    return { it: it, w: n3v(it.weight), showW: n3(it.weight), p: n2(it.salePrice) };
  });
  const n = Math.max(src.length, 5);
  const date = String(order.date || '');
  const settleDate = saleSettleOf(order);
  const code = showCode(order);
  const saleNo = String(order.saleSettleNo || '').trim() || (order.saleCode || saleCodeOf(code));
  const truck = headTruck(order);

  const aoa = [];
  aoa.push([BILL_ORG + '销售结算单']);   // 2026-09-02 订正：PDF 版和建投那边的成品都叫「销售结算单」，Excel 这份一直少两个字
  // 抬头四项**照样表原样**：购货单位 / 项目名称 / 编号 / 系统编号。
  // 2026-08-30 一度把第四项写成「对应提货单」——样表里没有这个叫法，是自己加的，已改回。
  // 对应关系：样表的「编号」是销售方自己的结算单号（SCLH-…），我们是 XS-…；
  //          样表的「系统编号」是他们 ERP 的单据号，我们填系统里的提货单号（SJTH-…）。
  aoa.push(['购货单位：' + (order.party || '')
    + '　　　　项目名称：' + (order.projectName || '')
    + '　　　　编号：' + saleNo
    + '　　　　系统编号：' + code]);
  aoa.push(['结算日期：' + settleDate.replace(/-/g, '/')
    + '　　　　付款期限：0'
    + '　　　　发票种类：增值税专用发票']);
  aoa.push(['序号', '产品名称', '规格材质', '品牌', '单位', '数量', '基准价+浮动价（元）',
            '服务费（元）', '运费（元）', '上浮金额（元）', '结算单价（元）', null,
            '金额（元）', null, '税率', '税额（元）', '发货日', '到货日', '到期日',
            '计量方式', '备注', '提货单号', '车号']);
  aoa.push([null, null, null, null, null, null, null, null, null, null,
            '含税', '不含税', '含税', '不含税', null, null, null, null, null, null, null, null, null]);
  for (let i = 0; i < n; i++) {
    const r = src[i];
    if (!r) { aoa.push(new Array(23).fill('')); continue; }
    const amtTax = saleLine(r.w, r.p);
    const priceNo = n2(r.p / (1 + TAX_RATE));
    const amtNo = n2(amtTax / (1 + TAX_RATE));
    aoa.push([i + 1, billProduct(r.it), billSpec(r.it), '建龙', '吨', r.showW,
              r.p, 0, 0, 0, r.p, priceNo, amtTax, amtNo,
              '13%', n2(amtTax - amtNo), date.replace(/-/g, '/'), date.replace(/-/g, '/'),
              date.replace(/-/g, '/'), '理重', expTxt(r.it.note), code,   // 隔离审查：这一处 note 也打码
              (r.it.truck && r.it.truck !== '待补') ? r.it.truck : truck]);
  }
  const first = 6, last = 5 + n, subRow = last + 1;
  aoa.push(['小计']);
  const totTax = src.reduce(function (a, r) { return a + saleLine(r.w, r.p); }, 0);
  aoa.push(['价格合计（大写）：' + cnMoney(totTax) + '　　　　小写：' + n2(totTax).toFixed(2)]);
  aoa.push(['购货项目对账人：　　　　　　　电　话：', null, null, null, null, null, null, null, null, null, null,
            '销售单位对账人：　　　　　　　电　话：']);

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  // 合计用公式，不写死值——客户在 Excel 里改一个数，合计跟着变，看得出来
  sumCell(ws, 'F' + subRow, first, last, 'F', src.reduce(function (a, r) { return a + r.w; }, 0));
  sumCell(ws, 'M' + subRow, first, last, 'M', totTax);
  sumCell(ws, 'N' + subRow, first, last, 'N', src.reduce(function (a, r) { return a + n2(saleLine(r.w, r.p) / (1 + TAX_RATE)); }, 0));
  sumCell(ws, 'P' + subRow, first, last, 'P', src.reduce(function (a, r) {
    const t = saleLine(r.w, r.p); return a + n2(t - n2(t / (1 + TAX_RATE)));
  }, 0));

  const lastRow = subRow + 2;
  billFill(ws, lastRow, 23);
  for (let r = 1; r <= lastRow; r++) {
    for (let c = 0; c < 23; c++) {
      const a = XLSX.utils.encode_cell({ r: r - 1, c: c });
      let st;
      if (r === 1) st = billStyle({ sz: 16, b: true, h: 'center', box: false });
      else if (r === 2 || r === 3) st = billStyle({ sz: 10, box: false });
      else if (r === 4 || r === 5) st = billStyle({ sz: 9, b: true, h: 'center', wrap: true });
      else if (r >= first && r <= last) st = billStyle({ sz: 9, h: 'center' });
      else if (r === subRow) st = billStyle({ sz: 9, b: true, h: 'center' });
      else st = billStyle({ sz: 10, box: false });
      ws[a].s = st;
      if (r >= first && r <= last) {
        if (c === 5) ws[a].z = '0.000';
        if (c >= 10 && c <= 13) ws[a].z = '#,##0.00';
        if (c === 15) ws[a].z = '#,##0.00';
      }
      if (r === subRow && (c === 5 || (c >= 12 && c <= 13) || c === 15)) {
        ws[a].z = c === 5 ? '0.000' : '#,##0.00';
      }
    }
  }
  const M = function (r1, c1, r2, c2) { return { s: { r: r1, c: c1 }, e: { r: r2, c: c2 } }; };
  const merges = [M(0, 0, 0, 22), M(1, 0, 1, 22), M(2, 0, 2, 22),
                  M(subRow - 1, 0, subRow - 1, 4),       // 小计跨 A:E
                  M(subRow, 0, subRow, 22),              // 大写金额整行
                  M(subRow + 1, 0, subRow + 1, 10), M(subRow + 1, 11, subRow + 1, 22)];
  // 表头：两层，除了「结算单价」「金额」各跨两列，其余纵向合并
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16, 17, 18, 19, 20, 21, 22].forEach(function (c) {
    merges.push(M(3, c, 4, c));
  });
  merges.push(M(3, 10, 3, 11), M(3, 12, 3, 13));
  ws['!merges'] = merges;
  ws['!cols'] = [{ wch: 5 }, { wch: 14 }, { wch: 15 }, { wch: 7 }, { wch: 5 }, { wch: 9 },
                 { wch: 12 }, { wch: 9 }, { wch: 9 }, { wch: 10 }, { wch: 10 }, { wch: 11 },
                 { wch: 12 }, { wch: 12 }, { wch: 6 }, { wch: 11 }, { wch: 11 }, { wch: 11 },
                 { wch: 11 }, { wch: 8 }, { wch: 16 }, { wch: 17 }, { wch: 11 }];
  const rowsH = [{ hpt: 30 }, { hpt: 20 }, { hpt: 20 }, { hpt: 22 }, { hpt: 16 }];
  for (let i = 0; i < n; i++) rowsH.push({ hpt: 20 });
  rowsH.push({ hpt: 20 }, { hpt: 22 }, { hpt: 30 });
  ws['!rows'] = rowsH;
  ws['!margins'] = { left: 0.12, right: 0.12, top: 0.4, bottom: 0.4, header: 0.3, footer: 0.3 };
  return ws;
}
// 出库单（建投格式）：版式照《山西建投物资贸易有限公司出库单.xls》原样。
// 2026-09-01 用户定：销售最后一步导销售结算单的时候，这张也要能导，里面的东西要填对。
//
// 列位（18 列）：序号 | 项目名称 | 产品名称 | 材质规格 | 品牌 | 单位 | 数量 | 基准价 | 账期加价 | 运费 |
//              标准单价(含税/不含税) | 金额(含税/不含税) | 税率 | 税额 | 发货日 | 车牌号
// 三个价格列的拆法跟销售结算单同一个口径（saleBillRows）：基准价＝定案售价，账期加价、运费＝0，
// 标准单价＝三者之和——写成公式，客户或财务在 Excel 里改一格加价/运费，单价、金额、税额跟着变。
// 「编号」填我方销售结算单号，「系统编号」填系统里的提货单号（SJTH-…），与销售结算单的对应关系一致。
// 「项目名称」在样表里是跨明细行纵向合并的一格，这里照做。
// 客户简称：剥掉法律后缀和尾部行业词，剩下的就是业务员平时叫的那个名字。
// **保留地名前缀**（陕西 / 西安 / 闻喜县）——「五创」「承岳」这种字号单拎出来容易撞，
// 带着地名反而是他们手工命名时写的那个。剥不动就原样截断，绝不去猜哪几个字是字号。
// 2026-09-02 用户定：导出的出库单、销售结算单文件名要带客户和项目，业务员才分得清是哪一笔计划。
var PARTY_TAIL = ['有限责任公司', '股份有限公司', '集团有限公司', '有限公司', '分公司', '集团',
                  '建筑材料', '供应链管理', '供应链', '建材', '商贸', '贸易', '实业',
                  '物资', '钢铁', '工程', '科技', '建设'];
function partyShort(s) {
  var t = String(s || '').trim();
  if (!t) return '';
  for (var i = 0; i < 4; i++) {
    var cut = false;
    for (var k = 0; k < PARTY_TAIL.length; k++) {
      var w = PARTY_TAIL[k];
      if (t.length > w.length && t.slice(-w.length) === w) { t = t.slice(0, -w.length); cut = true; break; }
    }
    if (!cut) break;
  }
  return t.slice(0, 10);
}
// 文件名里不能出现的字符，连同换行一起清掉；再长的项目名也截住，别做出个打不开的名字
function safeSeg(s) {
  return String(s || '').replace(/[\\\/:*?"<>|\r\n\t]/g, '').trim().slice(0, 24);
}
// 「出库单（华欣创·房建项目）-XS-202609-001.xlsx」里括号那一段。项目名为空就只留客户。
function billTag(order) {
  var p = partyShort(order && order.party);
  var j = safeSeg(order && order.projectName);
  var t = j ? (p + '·' + j) : p;
  return t ? '（' + safeSeg(t) + '）' : '';
}

// ── 财务对账表（2026-09-02 用户定）──────────────────────────────────────────
// 跟建投格式出库单同一张版式，只是价格那几列换成**入库价**：给财务对成本用，
// 不是给客户的。所以标题写「财务对账表」、H 列表头写「入库价」，两张纸摆一起认得出，
// 免得把成本价那张发给客户。
//
// 三条口径都是用户当场定的：
//   一、亏不亏只看「售价 − 入库价 > 0」，不算 0.45×库龄的资金成本——
//       财务对账对的就是进销两个价，资金成本是经营测算的概念，不进这张表。
//   二、一行只认一个批次价，不做加权：他说的是「不亏损的那一批」，单数。
//       表上看得出这行走的是哪天入的货，对账好追。
//   三、账期加价、运费一律 0（"只有入库价，不要加价"），所以标准单价＝入库价。
//
// 选批规则（2026-09-29 用户令改，审核派 docs/派活-财务表入库价取批修正-20260929.md）：原先「不亏的里挑最老」不看剩余量，
// 老批早就出完了还拿它的价（XS-202609-034 Φ20 取成 08-29 的 2932，应为 09-22 的 2962）。改成按实际消耗取批：
//   一、公司出库单没有记实物批次，就按先进先出——和经营报告批次涨跌同一份分配（price.js batchLots，D25：
//       同规格入库批按入库日排，全部未作废出库单按出库日先后扣；只分到此前已入库的批），取本单分到的那几批；
//   二、跨两批就拆成两行，各写本批吨数和入库价，备注「N 吨 X 日批」；
//   三、分到的批取不到价、同日入库先后不明、此前结存不够（超卖）——那部分价格留空、备注「待核」，不估价；
//   四、亏不亏不再参与选批，只在备注里标。直发不进库，取本单自己的采购价。表头、版式、文件名不动，页脚以下不加字。
async function finReconRows(order) {
  const prices = await loadPrices();
  const end = String(order.date || '');
  const orders = order.mode === 'direct' ? [] : (await fetchByMode('2000-01-01', end, 'in')).concat(await fetchByMode('2000-01-01', end, 'out'));
  return finReconSplit(order, saleBillRows(order), orders, prices);
}
// 纯函数（d479 直接喂单子测）：rows 与 order.items 一一对应，按本单分到的批拆行
function finReconSplit(order, rows, orders, prices) {
  const PR = require('./price.js');
  const items = order.items || [], code = String(order.correctsCode || order.code || ''), out = [], q = {};
  const mk = function (r, w, inP, note) {
    const wt = n3v(w), amtTax = inP > 0 ? n2(wt * inP) : 0, amtNo = n2(amtTax / (1 + TAX_RATE));
    out.push(Object.assign({}, r, { no: out.length + 1, weight: wt, weightShow: wt, base: inP > 0 ? inP : null, fee: 0, freight: 0,
      priceTax: inP > 0 ? inP : 0, priceNo: inP > 0 ? n2(inP / (1 + TAX_RATE)) : 0, amtTax: amtTax, amtNo: amtNo, tax: n2(amtTax - amtNo), note: note,
      pend: !(inP > 0) }));   // 2026-10-16 X04：没价的行标 pend，导出时单价、金额印「待核」不印 0，合计旁注含待核行
  };
  const gap = function (r, inP) { return (r.base - inP > 0 ? '' : '亏损　') + '售价 ' + Number(r.base || 0).toFixed(2) + '　价差 ' + (r.base - inP).toFixed(2); };
  if (order.mode !== 'direct') {
    const all = orders.some(function (o) { return o && String(o._id) === String(order._id); }) ? orders : orders.concat([order]);
    PR.batchLots(all, prices, { end: String(order.date || ''), book: String(order.stockOwner || '') }).specs.forEach(function (sp) {
      const a = q[sp.spec] = [];
      sp.lots.forEach(function (L) { L.outs.forEach(function (y) { if (y.code === code) a.push({ date: L.inDate, p: (L.costPending || !(L.cost > 0)) ? 0 : L.cost, w: y.w, why: '这批取不到入库价' }); }); });
      sp.pending.forEach(function (u) { if (u.code === code) a.push({ p: 0, w: u.w, why: '同日入库先后不明' }); });
      sp.unmatched.forEach(function (u) { if (u.code === code) a.push({ p: 0, w: u.w, why: '此前入库结存不够' }); });
    });
  }
  rows.forEach(function (r, i) {
    const it = items[i] || {};
    if (order.mode === 'direct') {
      const lc = PR.lineCost(it, order.date, prices), p = lc.priced ? n2(lc.price) : 0;
      return mk(r, r.weight, p, p > 0 ? '直发·本单采购价　' + gap(r, p) : '直发本单取不到采购价，入库价留空');
    }
    const a = q[PR.specKey(it.spec)] || [], parts = [];   // 2026-10-10 F2 A1：batchLots 的规格桶是 specKey，这里同用 specKey
    let need = n3v(r.weight);
    while (need > 0.0005 && a.length) {
      const s = a[0], t = n3v(Math.min(need, s.w));
      parts.push({ s: s, w: t }); s.w = n3v(s.w - t); need = n3v(need - t);
      if (s.w <= 0.0005) a.shift();
    }
    if (need > 0.0005 || !parts.length) parts.push({ s: { p: 0, why: '没分到入库批次' }, w: need > 0.0005 ? need : r.weight });
    parts.forEach(function (x) {
      const head = parts.length > 1 ? x.w + ' 吨 ' + (x.s.date ? x.s.date + ' 日批　' : '') : (x.s.date ? x.s.date + ' 入库　' : '');
      mk(r, x.w, x.s.p > 0 ? n2(x.s.p) : 0, x.s.p > 0 ? head + gap(r, n2(x.s.p)) : head + x.s.why + '，入库价留空');
    });
  });
  return out;
}

function sheetJtOutbill(order, operator, rowsIn, isFin) {
  const BILL_ORG = billOrgOf(order);   // 问1226-03
  const rows = rowsIn || saleBillRows(order);
  const n = Math.max(rows.length, 2);
  const code = showCode(order);
  const saleNo = String(order.saleSettleNo || '').trim() || (order.saleCode || saleCodeOf(code));
  const project = String(order.projectName || '');

  const aoa = [];
  aoa.push([BILL_ORG + '出库单']);                                                       // r0
  // 2026-09-02 用户定：给财务那张「表里不能动任何东西」——标题、表头一律照样表，
  // 跟给客户那张只有价格数不同。区分放在文件名（-财务）和小程序按钮文案上。
  aoa.push(['购货单位： ' + (order.party || ''), null, null, null, null, null, null,
            '供应单位：' + BILL_ORG, null, null, null, null, null,
            '编号：' + saleNo]);                                                          // r1
  aoa.push(['发票种类：增值税专用发票']);                                                 // r2
  aoa.push(['序号', '项目名称', '产品名称', '材质规格', '品牌', '单位', '数量', '基准价（元）',
            '账期加价(元)', '运费（元）', '标准单价（元）', null, '金额（元）', null,
            '税率', '税额（元）', '发货日', '车牌号']);                                    // r3
  aoa.push(['序号', '项目名称', '产品名称', '材质规格', '品牌', '单位', '数量', '基准价（元）',
            '账期加价(元)', '运费（元）', '含税', '不含税', '含税', '不含税',
            '税率', '税额（元）', '发货日', '车牌号']);                                    // r4（样表纵向合并的格子里两行都写着字，照抄）
  for (let i = 0; i < n; i++) {
    const r = rows[i];
    if (!r) { aoa.push([i + 1]); continue; }
    aoa.push([r.no, i === 0 ? project : null, r.product, r.spec, r.brand, r.unit, (r.weightShow !== undefined ? r.weightShow : r.weight),
              r.base, r.fee, r.freight, r.priceTax, r.priceNo, r.amtTax, r.amtNo,
              r.taxRate, r.tax, r.shipDate, r.truck]);
  }
  const first = 6, last = 5 + n;          // Excel 行号（1 起）
  const subRow = last + 1, totRow = last + 2, footRow = last + 3;
  const totTax = rows.reduce(function (a, r) { return a + r.amtTax; }, 0);
  aoa.push(['小计']);                                                                     // subRow
  const nPend = rows.filter(function (r) { return r && r.pend === true; }).length;   // 2026-10-16 X04
  aoa.push(['价税合计', '金额大写', cnMoney(totTax) + (nPend ? '（含 ' + nPend + ' 行无价，未计入）' : ''), null, null, null, null, null, null,
            '金额小写', n2(totTax)]);                                                     // totRow
  aoa.push(['制单人(签字)：' + pn(String((order && order.salesManager) || '').trim() || operator || '', order && order.party), null, null, null, null,
            '验收人(签字)：', null, null, null, null,
            '打印时间：' + full(new Date()), null, null, null, null,
            '系统编号：' + code]);                                                        // footRow
  // 2026-09-02 用户定：给财务那张也严格照样表，页脚以下什么都不加——
  // 曾经在这里加过一行「取价说明」，被否了。取的哪一批只在演练和日志里看，不上表。

  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // 明细行里的派生格写公式，改一格全跟着动；同时给 v，微信预览不算公式也有数看
  for (let i = 0; i < rows.length; i++) {
    const er = first + i, r = rows[i];
    if (r.pend === true) {   // 2026-10-16 X04：没价的行印「待核」，不印 0；SUM 会略过文字格，合计旁注里说明
      ['K', 'L', 'M', 'N', 'P'].forEach(function (col) { ws[col + er] = { t: 's', v: '—' }; });
      continue;
    }
    ws['K' + er] = { t: 'n', v: r.priceTax, f: 'H' + er + '+I' + er + '+J' + er };
    ws['L' + er] = { t: 'n', v: r.priceNo,  f: 'ROUND(K' + er + '/' + (1 + TAX_RATE) + ',2)' };
    ws['M' + er] = { t: 'n', v: r.amtTax,   f: 'ROUND(G' + er + '*K' + er + ',2)' };
    ws['N' + er] = { t: 'n', v: r.amtNo,    f: 'ROUND(M' + er + '/' + (1 + TAX_RATE) + ',2)' };
    ws['P' + er] = { t: 'n', v: r.tax,      f: 'M' + er + '-N' + er };
  }
  sumCell(ws, 'G' + subRow, first, last, 'G', rows.reduce(function (a, r) { return a + r.weight; }, 0));
  sumCell(ws, 'M' + subRow, first, last, 'M', totTax);
  sumCell(ws, 'N' + subRow, first, last, 'N', rows.reduce(function (a, r) { return a + r.amtNo; }, 0));
  sumCell(ws, 'P' + subRow, first, last, 'P', rows.reduce(function (a, r) { return a + r.tax; }, 0));
  ws['K' + totRow] = { t: 'n', v: n2(totTax), f: 'M' + subRow };

  billFill(ws, footRow, 18);
  for (let r = 1; r <= footRow; r++) {
    for (let c = 0; c < 18; c++) {
      const a = XLSX.utils.encode_cell({ r: r - 1, c: c });
      let st;
      if (r === 1) st = billStyle({ sz: 16, b: true, h: 'center', box: false });
      else if (r === 2 || r === 3) st = billStyle({ sz: 10, box: false });
      else if (r === 4 || r === 5) st = billStyle({ sz: 9, b: true, h: 'center', wrap: true });
      else if (r >= first && r <= last) st = billStyle({ sz: 9, h: 'center', wrap: true });
      else if (r === subRow) st = billStyle({ sz: 9, b: true, h: 'center' });
      else if (r === totRow) st = billStyle({ sz: 9, b: true, h: 'center' });
      else st = billStyle({ sz: 10, box: false });
      ws[a].s = st;
      if (r >= first && r <= last) {
        if (c === 6) ws[a].z = '0.000';
        if (c >= 7 && c <= 13) ws[a].z = '#,##0.00';
        if (c === 15) ws[a].z = '#,##0.00';
      }
      if (r === subRow && (c === 6 || c === 12 || c === 13 || c === 15)) {
        ws[a].z = c === 6 ? '0.000' : '#,##0.00';
      }
      if (r === totRow && c === 10) ws[a].z = '#,##0.00';
    }
  }
  const M = function (r1, c1, r2, c2) { return { s: { r: r1, c: c1 }, e: { r: r2, c: c2 } }; };
  const merges = [
    M(0, 0, 0, 17),                                   // 标题
    M(1, 0, 1, 6), M(1, 7, 1, 12), M(1, 13, 1, 17),   // 购货单位 / 供应单位 / 编号
    M(2, 0, 2, 6),                                    // 发票种类
    M(3, 10, 3, 11), M(3, 12, 3, 13),                 // 标准单价 / 金额 各跨两列
    M(first - 1, 1, last - 1, 1),                     // 项目名称纵向合并
    M(totRow - 1, 2, totRow - 1, 8),                  // 金额大写
    M(totRow - 1, 10, totRow - 1, 17),                // 金额小写
    M(footRow - 1, 0, footRow - 1, 4), M(footRow - 1, 5, footRow - 1, 9),
    M(footRow - 1, 10, footRow - 1, 14), M(footRow - 1, 15, footRow - 1, 17)
  ];
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16, 17].forEach(function (c) { merges.push(M(3, c, 4, c)); });
  ws['!merges'] = merges;
  // 列宽、行高照样表
  ws['!cols'] = [{ wch: 7.8 }, { wch: 24.4 }, { wch: 23.4 }, { wch: 14.1 }, { wch: 7.8 }, { wch: 8.4 },
                 { wch: 11.7 }, { wch: 19.2 }, { wch: 16.1 }, { wch: 13.5 }, { wch: 14 }, { wch: 8.4 },
                 { wch: 12.4 }, { wch: 11.1 }, { wch: 7.8 }, { wch: 14.5 }, { wch: 11.7 }, { wch: 8.4 }];
  const rowsH = [{ hpt: 59 }, { hpt: 27 }, { hpt: 29 }, { hpt: 14.25 }, { hpt: 14.25 }];
  for (let i = 0; i < n; i++) rowsH.push({ hpt: 25 });
  rowsH.push({ hpt: 25 }, { hpt: 39 }, { hpt: 49 });
  ws['!rows'] = rowsH;
  ws['!margins'] = { left: 0.12, right: 0.12, top: 0.4, bottom: 0.4, header: 0.3, footer: 0.3 };
  return addStamp(ws);
}
// 入库单：区间内入库逐行（序号/日期/车号/货物/规格/件数/吨位/备注，20 行起，合计公式）
function sheetInBill(orders, titleOrg) {   // 问454：titleOrg＝这页的货主单位（运维分单位出），空＝山晋国际
  const BILL_TITLE_ORG = titleOrg || BILL_TITLE_SELF;   // 遮住同名常量，抬头那行原文不动
  const rows = [];
  orders.forEach(o => (o.items || []).forEach((it, k) => {
    rows.push({ date: o.date || '', truck: o.truck || '', name: catOf(it.spec), spec: billSpec(it),
      pieces: isCoilRow(it) ? '' : (Number(it.pieces || 0) || ''),   // 2026-10-16 X02：盘螺件数格留空（D23）
      tons: n3(it.weight), note: k === 0 ? expTxt(o.remark) : '' });   // 个人信息出口 #33
  }));
  const n = Math.max(rows.length, 20);
  const aoa = [];
  aoa.push([BILL_TITLE_ORG + ' · 闻喜库入库明细']);
  aoa.push(['序号', '日期', '车号', '货物名称', '规格', '件数', '吨位', '备注']);
  for (let i = 0; i < n; i++) {
    const r = rows[i] || {};
    aoa.push([i + 1, r.date || '', r.truck || '', r.name || '', r.spec || '',
      r.pieces == null ? '' : r.pieces, r.tons == null ? '' : r.tons, r.note || '']);
  }
  const first = 3, last = 2 + n, totalRow = aoa.length + 1;
  aoa.push(['合计']);
  aoa.push(['收货方（签字/盖章）：', null, null, null, '发货方（签字/盖章）：']);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  sumCell(ws, 'F' + totalRow, first, last, 'F',
    rows.reduce(function (a, r) { return a + (Number(r && r.pieces) || 0); }, 0));
  sumCell(ws, 'G' + totalRow, first, last, 'G',
    rows.reduce(function (a, r) { return a + (Number(r && r.tons) || 0); }, 0));

  // 列宽：照模板原值 6/13/15/13/18/8/10/12；xlsx 的 wch 会 +0.83 存盘，故这里反算
  ws['!cols'] = [{ wch: 5.17 }, { wch: 12.17 }, { wch: 14.17 }, { wch: 12.17 },
    { wch: 17.17 }, { wch: 7.17 }, { wch: 9.17 }, { wch: 11.17 }];

  // 行高：标题 37.5，表头 25.5，明细 24，合计 25.5，签章 45.75——照模板原值
  const rowsH = [{ hpt: 37.5 }, { hpt: 25.5 }];
  for (let i = 0; i < n; i++) rowsH.push({ hpt: 24 });
  rowsH.push({ hpt: 25.5 });
  rowsH.push({ hpt: 45.75 });
  ws['!rows'] = rowsH;

  // 页边距收窄：八列合计 95 字符，默认边距下 A4 纵向印不下
  ws['!margins'] = { left: 0.12, right: 0.12, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 };

  // 逐格样式：标题 18 号加粗无边框；表头加粗居中；明细序号 10 号，
  // 日期/车号/货名/规格居中，件数/吨位右对齐，备注左对齐；签章行无边框。
  const sigRow = totalRow + 1;
  billFill(ws, sigRow, 8);
  for (let r = 1; r <= sigRow; r++) {
    for (let c = 0; c < 8; c++) {
      const a = XLSX.utils.encode_cell({ r: r - 1, c: c });
      let st;
      if (r === 1) st = billStyle({ sz: 18, b: true, h: 'center', box: false });
      else if (r === 2) st = billStyle({ b: true, h: 'center' });
      else if (r >= first && r <= last) st = (c === 0) ? billStyle({ sz: 10, h: 'center' })
        : (c <= 4 ? billStyle({ h: 'center' }) : (c <= 6 ? billStyle({ h: 'right' }) : billStyle({})));
      else if (r === totalRow) st = (c === 0) ? billStyle({ b: true, h: 'center' })
        : (c === 5 || c === 6 ? billStyle({ b: true, h: 'right' }) : billStyle({}));
      else st = billStyle({ box: false });
      ws[a].s = st;
      if (c === 6 && ((r >= first && r <= last) || r === totalRow)) ws[a].z = '0.000';
    }
  }

  // 合并单元格：照模板——标题跨整行，合计跨 A:E，签章左右各一半
  const M2 = function (r1, c1, r2, c2) { return { s: { r: r1, c: c1 }, e: { r: r2, c: c2 } }; };
  ws['!merges'] = [M2(0, 0, 0, 7), M2(totalRow - 1, 0, totalRow - 1, 4),
    M2(sigRow - 1, 0, sigRow - 1, 3), M2(sigRow - 1, 4, sigRow - 1, 7)];
  return addStamp(ws);
}

// ==================== 经营报告 → Word(.docx) ====================
// 分析在小程序里做完，这里只负责排版成 Word。手工拼 OOXML：docx 就是个 zip，
// 三个必需部件（内容类型、根关系、document.xml）齐了 Word/微信预览都认。
// 不用把 HTML 改后缀冒充 doc——那种 Word 能开，微信自带预览经常打不开。
// 极简 zip 打包（STORE 不压缩）。docx 就是个 zip，报告只有几 KB，不压缩省掉一个依赖，
// 顺带保证 [Content_Types].xml 排在第一个部件（OPC 规范要求，adm-zip 会重排）。
const CRCT = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
  return t;
})();
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRCT[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function zipStore(files) {           // files: [{name, data:Buffer}]，顺序即包内顺序
  const locals = [], central = [];
  let off = 0;
  files.forEach(f => {
    const nm = Buffer.from(f.name, 'utf8'), d = f.data, crc = crc32(d);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); // UTF-8 名
    lh.writeUInt16LE(0, 8);  lh.writeUInt16LE(0, 10); lh.writeUInt16LE(0x2821, 12);        // 固定时间戳，输出可复现
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(d.length, 18); lh.writeUInt32LE(d.length, 22);
    lh.writeUInt16LE(nm.length, 26); lh.writeUInt16LE(0, 28);
    locals.push(lh, nm, d);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(0, 10); ch.writeUInt16LE(0, 12); ch.writeUInt16LE(0x2821, 14);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(d.length, 20); ch.writeUInt32LE(d.length, 24);
    ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);   // 42 = 本地头偏移
    central.push(ch, nm);
    off += 30 + nm.length + d.length;
  });
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([Buffer.concat(locals), cd, end]);
}

function xmlEsc(s) {
  return String(s == null ? '' : s)
    // XML 1.0 不允许这些控制字符（制表/换行/回车除外）。混进来一个，Word 就报「文件已损坏」。
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
// 一个段落：size 半磅值(24=12pt)，bold 粗体，color 十六进制不带#，after 段后间距(twips)
function wP(text, o) {
  o = o || {};
  const sz = o.size || 21;                       // 默认 10.5pt
  const col = o.color || '2A251C';
  const align = o.align ? '<w:jc w:val="' + o.align + '"/>' : '';
  const ind = o.indent ? '<w:ind w:left="' + o.indent + '"/>' : '';
  const rPr = '<w:rPr><w:rFonts w:ascii="PingFang SC" w:hAnsi="PingFang SC" w:eastAsia="PingFang SC"/>'
    + (o.bold ? '<w:b/>' : '') + '<w:color w:val="' + col + '"/><w:sz w:val="' + sz + '"/></w:rPr>';
  // w:pPr 的子元素顺序是 schema 里写死的 sequence：… spacing → ind → … → jc …
  // 反着写 Word 校验会判整份文件损坏。同文件的 wRule() 顺序是对的，只有这里反了。
  return '<w:p><w:pPr>'
    + '<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after == null ? 80 : o.after) + '" w:line="300" w:lineRule="auto"/>'
    + ind + align
    + '</w:pPr><w:r>' + rPr + '<w:t xml:space="preserve">' + xmlEsc(text) + '</w:t></w:r></w:p>';
}
function wRule() {
  return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="D8D2C6"/></w:pBdr>'
    + '<w:spacing w:after="120"/></w:pPr></w:p>';
}
function buildReportDocx(r) {
  const B = [];
  B.push(wP(r.title || '经营报告', { size: 36, bold: true, align: 'center', after: 40 }));
  B.push(wP(r.sub || '', { size: 18, color: '8C867C', align: 'center', after: 200 }));
  (r.sections || []).forEach(sec => {
    B.push(wP(sec.h, { size: 26, bold: true, before: 200, after: 60 }));
    B.push(wRule());
    (sec.lines || []).forEach(ln => {
      if (typeof ln === 'string') { B.push(wP(ln, { size: 21 })); return; }
      B.push(wP(ln.t, {
        size: ln.small ? 18 : 21,
        color: ln.small ? '8C867C' : (ln.warn ? 'A5443A' : '2A251C'),
        bold: !!ln.bold, indent: ln.indent ? 360 : 0
      }));
    });
  });
  if (r.foot) B.push(wP(r.foot, { size: 17, color: 'A8A199', before: 240 }));

  const doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
    + '<w:body>' + B.join('')
    + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>'
    + '<w:pgMar w:top="1440" w:right="1080" w:bottom="1440" w:left="1080"/></w:sectPr>'
    + '</w:body></w:document>';
  const ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    + '</Types>';
  const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
    + '</Relationships>';
  return zipStore([
    { name: '[Content_Types].xml', data: Buffer.from(ct, 'utf8') },
    { name: '_rels/.rels',         data: Buffer.from(rels, 'utf8') },
    { name: 'word/document.xml',   data: Buffer.from(doc, 'utf8') },
  ]);
}

// 与 api/index.js 的 missingSalePrice 逐字一致，settle 也一份。
// 提货申请单是库房放货的凭据，没价就不能导——否则货出了门价格还是空的。
// 2026-10-30 问199-己7：集采四岗导出的表，表头命中资金字眼（价、金额、成本、毛利、税、货款、应收、应付、元）的整列删掉；
//   表头只在前 8 行里找，且只认 16 字以内的单元格（标题长句不误伤）；删列后合并区清空、列宽跟着左移。
function csDropMoneyCols(ws) {
  if (!ws || !ws['!ref']) return ws;
  const RE = /价|金额|成本|毛利|税|货款|应收|应付|已收|未收|开票|资金|元/;
  const KEEP = /^(无价在库|超卖)/;   // 问869-16：「无价在库（吨）」是吨数不是钱，名里带「价」也不能删
  const rg = XLSX.utils.decode_range(ws['!ref']);
  // 问869-16：有「规格」表头行就只扫到这一行为止（数据行里的客户名、批次标签带「价」「元」不误删整列）；没有就照旧扫前 8 行
  let lastR = Math.min(rg.e.r, rg.s.r + 7);
  for (let r = rg.s.r; r <= lastR; r++) {
    let hit = false;
    for (let c = rg.s.c; c <= rg.e.c; c++) { const cl = ws[XLSX.utils.encode_cell({ r: r, c: c })]; if (cl && cl.v === '规格') { hit = true; break; } }
    if (hit) { lastR = r; break; }
  }
  const drop = {};
  for (let r = rg.s.r; r <= lastR; r++) {
    for (let c = rg.s.c; c <= rg.e.c; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r: r, c: c })];
      if (cell && typeof cell.v === 'string' && cell.v.length <= 16 && RE.test(cell.v) && !KEEP.test(cell.v)) drop[c] = 1;
    }
  }
  const keep = [];
  for (let c = rg.s.c; c <= rg.e.c; c++) if (!drop[c]) keep.push(c);
  if (keep.length === rg.e.c - rg.s.c + 1) return ws;
  const out = {};
  Object.keys(ws).forEach(function (k) { if (k.charAt(0) === '!') out[k] = ws[k]; });
  for (let r = rg.s.r; r <= rg.e.r; r++) {
    keep.forEach(function (c, i) {
      const cell = ws[XLSX.utils.encode_cell({ r: r, c: c })];
      if (cell) out[XLSX.utils.encode_cell({ r: r, c: rg.s.c + i })] = cell;
    });
  }
  out['!ref'] = XLSX.utils.encode_range({ s: rg.s, e: { r: rg.e.r, c: rg.s.c + Math.max(keep.length - 1, 0) } });
  if (Array.isArray(ws['!cols'])) out['!cols'] = keep.map(function (c) { return ws['!cols'][c]; });
  // 问869-16：合并区按保留列重映射（标题、副标题、注行照样横跨整表），不再整个删掉；删光或缩成单格的丢掉
  if (Array.isArray(ws['!merges'])) {
    out['!merges'] = [];
    ws['!merges'].forEach(function (m) {
      let a = -1, b = -1;
      keep.forEach(function (c, i) { if (c >= m.s.c && c <= m.e.c) { if (a < 0) a = i; b = i; } });
      if (a < 0) return;
      const mm = { s: { r: m.s.r, c: rg.s.c + a }, e: { r: m.e.r, c: rg.s.c + b } };
      if (mm.s.r === mm.e.r && mm.s.c === mm.e.c) return;
      out['!merges'].push(mm);
    });
  }
  return out;
}
function missingSalePrice(items, mode) {
  if (mode !== 'out' && mode !== 'direct') return '';
  var bad = [];
  (items || []).forEach(function (it) {
    if (!(Number(it.weight || 0) > 0)) return;
    if (Number(it.salePrice || 0) > 0) return;
    var sp = String(it.spec || '');
    if (bad.indexOf(sp) < 0) bad.push(sp);
  });
  if (!bad.length) return '';
  return (mode === 'direct' ? '直发单' : '提货单') + '不能没有销售单价：'
    + bad.join('、') + ' 这 ' + bad.length + ' 个规格还没有价。'
    + '请先让业务出定价单、把单价填进来再提交——系统不会替你估价。';
}

// 定时任务专用：只导出流水表工作表对象，给 dailyExportMail 用，
// 不走这里的 openid 鉴权 / cloud.uploadFile 那套（timer 触发没有用户上下文）。
exports.buildFlowSheet = sheetFlow;

// 2026-09-27 第 83 条（规格-83 §三）：同 api 的 gateOpen——switches/writeOpen 该字段 === true 才算开；读错、没建、文档不在一律按关；不缓存
async function gateOpen(key) {
  try { const g = await db.collection('switches').doc('writeOpen').get(); return !!(g && g.data && g.data[key] === true); }
  catch (err) { console.error('[83] 开关读不到，按关', key, err && (err.errCode + ' ' + (err.errMsg || err.message))); return false; }
}
// 2026-09-27 第 57b 条（规格-57b §2 / §4）：出库提货通知单闸口——总开关 switches.entry.pause.custStockOut（true / 读错按关，同 api）、
// 再按货主判未核清（CUST.holdOf，api 镜像）。货主范围按单上 companyKey 或 customerOpenid 读（api 那边按 loadCoIds 的全部 openid，这里近似）。空串 = 放行
const CUST = require('./custstock.js');
const CUST_STOCK_LEDGER = 'customer_stock_ledger';   // 2026-09-27 57b：本函数只读台账（d181 按常量名数写入处）
async function custNoticeHoldMsg(j, cars) {
  if (!j || j.direction !== 'out') return '';
  try { const sw = await db.collection('switches').where({ _id: 'entry' }).limit(1).get(); const v = ((sw && sw.data) || [])[0] || {}; if (v.pause && v.pause.custStockOut === true) return '系统维护中，稍后再试'; }
  catch (err) { if (!(err && Number(err.errCode) === -502005)) { console.error('[57b] 开关读不到，按停', err && (err.errCode + ' ' + (err.errMsg || err.message))); return '系统维护中，稍后再试'; } }
  if (!(await gateOpen('custOut'))) return '客户存货出库暂停办理，请联系库管';   // 2026-09-27 T5①（Codex 第十轮 §二.1）：同 api custOutOffMsg，没开 / 读不出按关
  let hold;
  try {
    const key = String(j.companyKey || ''), oid = String(j.customerOpenid || '');
    const who = key ? _.or([{ companyKey: key }, { customerOpenid: oid }]) : { customerOpenid: oid };
    const paged = async function (c, where) {
      let rows = [];
      for (let skip = 0; skip < 50000; skip += 1000) {
        const pg = await c.where(where).orderBy('_id', 'asc').skip(skip).limit(1000).get();
        rows = rows.concat(pg.data || []);
        if ((pg.data || []).length < 1000) return rows;
      }
      throw new Error('客户存货读不完');
    };
    const lg = await paged(db.collection(CUST_STOCK_LEDGER), who);
    const jobs = await paged(db.collection('customer_stock_jobs'), _.and([who, { status: 'completed' }]));
    // 2026-09-27 T1（Codex 第十轮 §二.2）：差异和台账同一把键读（没公司键的按 openid，原来直接当没有差异）；读到上限按没读全
    // 2026-09-27 U5 补（第十一轮落实单；审核 5hr）：出库单转人工的件不算进客户存货的 500 上限（同 api 客户存货读法）
    const dc = (await db.collection('diff_cases').where(_.and([who, { status: 'open', bizType: _.neq('order') }])).limit(500).get()).data || [];
    if (dc.length >= 500) throw new Error('差异读不全');
    const gap = dc.filter(function (d) { return d && d.kind === '状态与台账不一致' && d.bizType === 'custstock'; });
    const have = {};
    jobs.forEach(function (x) { have[String(x._id)] = 1; });
    const miss = gap.map(function (d) { return String(d.bizId || ''); }).filter(function (id, i, a) { return id && !have[id] && a.indexOf(id) === i; });
    for (let i = 0; i < miss.length; i += 100) {
      const g = await db.collection('customer_stock_jobs').where({ _id: _.in(miss.slice(i, i + 100)) }).limit(100).get();
      (g.data || []).forEach(function (x) { if ((key && String(x.companyKey || '') === key) || String(x.customerOpenid || '') === oid) jobs.push(x); });
    }
    hold = CUST.holdOf(jobs, lg, gap);
    // 2026-09-27 T1 返修 ③（审核 5gf）：公司键、openid 都空的差异（归属不明）每家都算上，按它涉及的规格（同 api custOrphanHold）
    const od = (await db.collection('diff_cases').where({ bizType: 'custstock', kind: '状态与台账不一致', status: 'open', companyKey: '', customerOpenid: '' }).limit(500).get()).data || [];
    if (od.length >= 500) throw new Error('归属不明差异读不全');
    if (od.length) {
      const oids = od.map(function (d) { return String(d.bizId || ''); }).filter(function (id, i, a) { return id && a.indexOf(id) === i; }), oj = [];
      for (let i = 0; i < oids.length; i += 100) {
        const g = await db.collection('customer_stock_jobs').where({ _id: _.in(oids.slice(i, i + 100)) }).limit(100).get();
        (g.data || []).forEach(function (x) { oj.push(x); });
      }
      hold = CUST.orphanDiffHold(hold, od, oj);
    }
  } catch (err) {
    console.error('[57b] 未核清读失败', err && (err.errCode + ' ' + (err.errMsg || err.message)));
    return '暂时办不了，请稍后再试';
  }
  if (hold.all) return '本车有规格在核对，先不导出';
  const rows = CUST.cleanRows([].concat.apply([], cars.map(function (x) { return x.rows || []; })));
  return rows.some(function (x) { return !!hold.specs[CUST.splitSpec(x.spec).real]; }) ? '本车有规格在核对，先不导出' : '';
}
// 2026-10-04 文件类 R2/R3 d732：只认本环境的文件——cloud://<本环境号>.<桶>/路径；环境号取 getWXContext().ENV（取不到退回 TCB_ENV，都取不到一律不认）；
// 非字符串、带 %（%2e%2e 之类编码）、..、?、#、反斜杠的回空串
function expFilePath(fileID) {
  if (typeof fileID !== 'string') return '';
  let env = '';
  try { env = String(((typeof cloud !== 'undefined' && cloud.getWXContext()) || {}).ENV || ''); } catch (err) { env = ''; }
  if (!env && typeof process !== 'undefined') env = String((process.env && process.env.TCB_ENV) || '');
  if (!/^[A-Za-z0-9-]{4,64}$/.test(env)) return '';
  const m = /^cloud:\/\/([A-Za-z0-9-]+)\.[A-Za-z0-9-]+\/([^?#%\\]+)$/.exec(fileID);
  if (!m || m[1] !== env || m[2].indexOf('..') >= 0) return '';
  return m[2];
}
// 问768 财务对账单计时：finReconRows 与 dailyExportMail 的镜像要逐字一致（d39 钉死），所以不改它和它调的三个函数，只在外面包一层——
//   没有计时回调（不是 finrecon 导出）时原样透传，返回值、抛错、同步或异步都不变
const TK_CTX = new AsyncLocalStorage();
function tkWrap(f, label) {
  return function () {
    const tk = TK_CTX.getStore(), args = arguments, r = f.apply(this, args);
    if (!tk) return r;
    if (r && typeof r.then === 'function') return r.then(function (v) { tk(label(args)); return v; });
    tk(label(args)); return r;
  };
}
loadPrices = tkWrap(loadPrices, function () { return 'loadPrices'; });
fetchByMode = tkWrap(fetchByMode, function (a) { return 'fetchByMode(' + a[2] + ')'; });
finReconSplit = tkWrap(finReconSplit, function () { return 'finReconSplit(batchLots)'; });
// 问768：finReconRows 在 dailyExportMail 里有逐字镜像（d39 钉死），不能改它；改成「它调的 loadPrices／fetchByMode 先被 main 提前同时发出去」——
//   main 对 finrecon 在这次请求里放一张 Map，提前发的读按「函数名＋参数」存 Promise，finReconRows 照旧串着调，命中缓存直接拿在途的结果。没有 Map（别的 type、定时邮件）原样透传
const PRE_CTX = new AsyncLocalStorage();
function preWrap(f, name) {
  return function () {
    const m = PRE_CTX.getStore();
    if (!m) return f.apply(this, arguments);
    const k = name + '|' + Array.prototype.join.call(arguments, '|');
    if (!m.has(k)) { const p = f.apply(this, arguments); p.catch(function () {}); m.set(k, p); }   // catch 空接：提前发的读万一失败、而请求已因别的原因返回，不留未处理的拒绝
    return m.get(k);
  };
}
loadPrices = preWrap(loadPrices, 'prices');
fetchByMode = preWrap(fetchByMode, 'fetch');

exports.main = async (event) => {
  try {
    // 问768：财务对账单（finrecon）分步计时，调试开关 EXPORT_TIMING=1（默认关），只打 console.log；其它 type 不打。_tk(步骤名) 打「距上一步」毫秒，_tk(步骤名, _t0) 打自 _t0 起的总毫秒
    const _T = process.env.EXPORT_TIMING === '1' && !!event && event.type === 'finrecon', _t0 = Date.now(); let _tp = _t0;   // 默认关；只有环境变量 EXPORT_TIMING=1 才打
    const _tk = function (s, a) { if (!_T) return; const n = Date.now(); console.log('[问768计时] ' + s + ' ' + (n - (a || _tp))); _tp = n; };
    PRE_CTX.enterWith(undefined);   // 同 TK_CTX：每次请求先清空，防同一执行上下文里上一次的缓存串过来
    TK_CTX.enterWith(_T ? _tk : undefined);   // 让下面包过的 loadPrices／fetchByMode／finReconSplit 在这次请求里也打点（按请求带，不放模块级变量；非 finrecon 显式清空，防同一执行上下文里上一次的回调串过来）
    // 门禁：导出等于把整本账（成本、毛利、往来单位）打成 Excel，必须已启用账号才行。
    // 缺这道判断，任何拿到 openid 的人都能 callFunction('export') 拖走全部台账——
    // 等于绕开了 api 那边「读全部走云函数 + isActive」的加固。
    let _openid = cloud.getWXContext().OPENID;
    // 问876：ai→export 互调拿不到 OPENID，凭调用方认完人后写下的一次性条认本人（规矩见 shared/itk.js；event 自报的身份字段不看；有平台 OPENID 的调用不看条）
    if (!_openid && event && typeof event._itk === 'string') {
      const _tk = await ITK.redeem(db, cloud.getWXContext(), 'export', event);
      if (_tk.ok) _openid = _tk.openid; else console.error('[问876] 互调凭条未过 why=' + _tk.reason);
    }
    if (!_openid) return { ok: false, msg: '账号未启用，无权导出' };
    let _proxyAdmin = '';
    let _u = await db.collection('users').where({ _openid: _openid, status: 'active' }).limit(1).get();
    // 换主体后认领的老账号，新 openid 记在 uid 上（同 api 的 findMe、settle 的 findActive）
    if (!_u.data || !_u.data[0]) {
      _u = await db.collection('users').where({ uid: _openid, status: 'active' }).limit(1).get();
    }
    if (!_u.data || !_u.data[0]) return { ok: false, msg: '账号未启用，无权导出' };
    // 问1054：运维代办——同 api 问353 写法：只有按 OPENID 查库确认真是运维才认 asUid，换成被代办人的身份走下面全部闸；
    //   非运维传 asUid 一律拒（不静默忽略）；被代办人须启用、岗位在 keeper／purchase／sales／boss（同 api findProxyTarget 的可代办岗位）
    if (event && event.asUid !== undefined && event.asUid !== null && event.asUid !== '') {
      if (_u.data[0].role !== 'admin') return { ok: false, msg: '没有权限导出' };
      const _pxR = await db.collection('users').doc(String(event.asUid)).get().catch(function () { return null; });
      const _px = _pxR && _pxR.data;
      if (!_px || _px.status !== 'active' || ['keeper', 'purchase', 'sales', 'boss'].indexOf(_px.role) < 0) return { ok: false, msg: '没有权限导出' };
      _proxyAdmin = String(_u.data[0].name || '运维');   // 留痕用：导出记录、通知单「谁生成」记成「被代办人（运维某某代办）」，制表人仍是被代办人本人
      _u = { data: [_px] };
      _openid = String(_px._openid || _px.uid || '');
      if (!_openid) return { ok: false, msg: '没有权限导出' };
    }
    // 2026-10-02 待办 1.7 补丁甲（审核 10-02，76675f9）：岗位只认库里的字符串原值，'boss '、'BOSS'、['boss']、null 这类脏值当未启用（同 api findMe、ai findActive）。
    // 下面 _role、_r4、unitScopeOf 都从这个原值取，不再各自 String() 一遍
    if (!(typeof _u.data[0].role === 'string' && ['keeper', 'purchase', 'sales', 'boss', 'admin', 'guest', 'wenxi', 'settle'].indexOf(_u.data[0].role) >= 0)) return { ok: false, msg: '账号未启用，无权导出' };
    // 光验「已启用」不够：客户账号也是 active。台账/流水里有成本、毛利、往来单位，
    // 客户一律不给导（前端不给入口，这里是服务端兜底，防直接 callFunction('export')）。
    EXP_CTX.enterWith({ role: String(_u.data[0].role || '') });   // 个人信息出口 #31：这次请求的导出人岗位（提货申请单按它给全号 / 打码）
    if (String(_u.data[0].role || '') === 'guest') {
      return { ok: false, msg: '客户账号无权导出台账' };
    }
    // 闻喜库只管提货任务，台账/流水/结算单一概不给（同 api 的 WENXI_ALLOW）
    if (String(_u.data[0].role || '') === 'wenxi') {
      return { ok: false, msg: '闻喜库账号无权导出' };
    }
    // 退出登录记在服务端（同 api），退出期间不给导
    if (_u.data[0].loggedOut === true && _u.data[0].role !== 'wenxi') {   // 2026-09-23 返修 B5：闻喜库不受退出标记影响（同 api）
      return { ok: false, msg: '已退出登录，请重新登录' };
    }
    // 手机号未经微信核验（运维除外）不给导，同 api（2026-09-17）
    if (_u.data[0].role !== 'admin' && _u.data[0].phoneVerified !== true) {
      return { ok: false, msg: '请先验证手机号' };
    }
    // 问1081-35：贸易分公司领导导库存台账、收发存与公司领导同权（依据 10-03 用户原话「贸易分公司的领导，公司领导，可以看到全部成本内容」，选项「全部同公司领导」，代码统一用 FULL_UNITS）。
    //   只放这两张表：把单位按公司领导算，后面各闸与取数照公司领导走，逐单元格一致；其余表（入库单、对账、流水等）口径不动。没填单位、已撤、拼错的单位名不在 FULL_UNITS，仍走原判。
    if (_u.data[0].role === 'boss' && (event.type === 'ledger' || event.type === 'sfc')) {
      const _ouF = require('./orgunits.js'), _unF = String(_u.data[0].orgUnit || '');
      if (_unF && _ouF.FULL_UNITS.indexOf(_ouF.canonUnit(_unF)) >= 0 && _ouF.canonUnit(_unF) !== _ouF.TOP_UNIT) _u = { data: [Object.assign({}, _u.data[0], { orgUnit: _ouF.TOP_UNIT, orgUnitOrig: _unF })] };
    }
    // 2026-10-04 文件类 R1 d732：type 只认字符串——数组 ['salebill'] 原来躲过 PER_ORDER.indexOf 的归属闸（=== 不中），拿去当表键又会被转成字符串
    if (event.type !== undefined && event.type !== null && typeof event.type !== 'string') return { ok: false, msg: '不认识的导出类型' };
    // 2026-10-15 E02：正式报告开关 switches/formalReport，只有 { open: true } 才放；文档 / 集合不存在、读出错一律按关（失败关闭）。
    // 且只放原来看得到这两页的岗位：经营报告 Word＝公司领导（boss）、运维（admin）；批次涨跌 Excel＝运维、没有单位范围的 boss。其余岗位无论开关怎样都拒。
    let formalOpen = false;
    if (event.type === 'report' || event.type === 'batchpnl' || event.type === 'oprreport') {
      const fr = String(_u.data[0].role || '');
      const frOk = (event.type === 'report' || event.type === 'oprreport') ? (fr === 'boss' || fr === 'admin') : (fr === 'admin' || (fr === 'boss' && !unitScopeOf(_u.data[0])));
      if (frOk) {
        try { const sw = await db.collection('switches').where({ _id: 'formalReport' }).limit(1).get(); formalOpen = !!(sw && sw.data && sw.data[0] && sw.data[0].open === true); }
        catch (err) { formalOpen = false; console.error('[E02] formalReport 开关读不到，按关处理', err && (err.errCode + ' ' + (err.errMsg || err.message))); }
      }
    }
    const type = event.type || 'flow';
    // 2026-09-27 T4（规格-65-上线过渡 §一，Codex 周一上线回复第二节 4）：正式周报（周 / 月 / 自定义 Word）、批次 Excel 写死拒——不排版、不上传、不回 fileID、不写 exports；65 快照落地后改读 formalReport 开关
    if ((type === 'report' || type === 'batchpnl') && !formalOpen) return { ok: false, msg: '正式报告暂停导出' };
    if (type === 'oprreport' && !formalOpen) return { ok: false, msg: '正式报告暂停导出' };   // 问205：运营报告同样失败关闭（单独一行，不动上一行的原文，旧演练按原文摘除）
    // 发给库房的两张正式文书，按接力链收口（2026-08-31 用户指出：业务经理视角下还看得见）。
    // 提货申请单是库管导了发库房的、到货通知单是入库那一头的；
    // 业务经理自己导一张发出去，库管那一环就被绕过去了，整条链会乱。
    // 前端不给入口，这里是兜底——谁直接 callFunction('export') 都绕不过。
    // 流水表 / 库存台账 / 结算对账表**不在此列**：里面有采购成本，
    // 但用户 2026-08-31 明确「能看」，业务经理知道成本才好报价。
    // outbill（逐单提货申请单）和 pickup（批量）出的是同一张纸，归岗必须一样——以前漏了 outbill。
    // 老结算岗 settle 已并入库管，api/settle/role.js 都归一了，这里也得认。
    const DOC_ROLE = { pickup: ['keeper', 'boss', 'admin'],
                       outbill: ['keeper', 'boss', 'admin'],
                       arrival: ['purchase', 'keeper', 'boss', 'admin'],
                       inbill: ['purchase', 'keeper', 'boss', 'admin'],
                       // 发给客户的销售单据带客户与售价，物采不看那一段（同 api scrubOrder）
                       // 2026-10-10 M2 路：库管不看钱——销售结算单、建投出库单、财务对账出库单整张都是售价／进价，去掉钱就没有内容，对库管不开放（原来 keeper 在名单里）
                       salebill: ['sales', 'boss', 'admin'],
                       salebilldata: ['sales', 'boss', 'admin'],
                       jtoutbill: ['sales', 'boss', 'admin'],
                       finrecon: ['sales', 'boss', 'admin'],
                       // 收发存报表、装订清单：库管出（马超 09-18），领导、运维可看
                       sfc: ['keeper', 'boss', 'admin'],
                       binder: ['keeper', 'boss', 'admin'] };
    DOC_ROLE.custstocknotice = ['keeper', 'admin'];
    let _role = _u.data[0].role;   // 上面已核过是白名单里的字符串原值
    _tk('用户校验');
    const _pplP = loadPeople();   // 2026-09-23 待办 1.10（D13）；问768：先发出去不等，下面的校验与预取同时跑，排版前再等它；loadPeople 自己吞错，不会拒绝
    if (_role === 'settle') _role = 'keeper';
    // hasOwnProperty：type 传 constructor 之类时别摸到对象原型上去
    if (Object.prototype.hasOwnProperty.call(DOC_ROLE, type) && DOC_ROLE[type].indexOf(_role) < 0) {
      const WHO = { pickup: '库管', outbill: '库管', arrival: '物采或库管', inbill: '物采或库管', sfc: '库管', custstocknotice: '库管' };   // 2026-09-24 隔离返修单 6：客户存货通知单被拒原来落成「销售单据由业务经理导出」
      if (!WHO[type]) return { ok: false, msg: '销售单据由业务经理导出' };
      return { ok: false, msg: '该单据由' + WHO[type] + '导出' };
    }
    // 2026-10-09 M2 路：结算对账表是进价、含税金额、税额的整张对账，对库管不开放（和不存在同一句）
    if (type === 'settle' && _role === 'keeper') return { ok: false, msg: '无权限或不存在' };
    // 2026-10-16 X5：对账表是物采对建龙那一头的活（settle 云函数 parse 系动作只给物采、运维），导出同样只放物采、运维、总公司领导；其余岗位和分公司领导同一句拒
    if (type === 'settle' && !(_role === 'purchase' || _role === 'admin' || (_role === 'boss' && [null, '贸易分公司'].indexOf(unitScopeOf(_u.data[0])) >= 0))) return { ok: false, msg: '无权限或不存在' };   // 2026-11-03 问499 修补三（存疑二）：运维、公司领导、bookAll、贸易分公司领导放；没填单位的领导、集采、本部等分公司领导拒
    // 2026-10-10 T 路：到货通知单（打已导出戳）、客户存货通知单（推进状态）是写业务单据的导出；全停或 pause.export_<类型> 时回维护中，其余导出是读，照常
    // 问768：按单导出的五类，单据读与归属校验、排版是同一份——请求内只读一次（_getOrd 记住第一次的 Promise）；finrecon 再把报价、入库／出库流水提前同时发出去（见 PRE_CTX）。
    //   只读、提前发；校验没过就照旧拒，已发出的读结果丢弃（失败已空接）
    const _ordMemo = {};
    const _getOrd = function (id) { const k = String(id || ''); if (!_ordMemo[k]) { const p = db.collection('orders').doc(k).get().catch(absentNull); p.catch(function () {}); _ordMemo[k] = p; } return _ordMemo[k]; };
    if (['outbill', 'salebill', 'salebilldata', 'jtoutbill', 'finrecon'].indexOf(type) >= 0 && event.orderId) {
      _getOrd(event.orderId);
      if (type === 'finrecon' && ['sales', 'boss', 'admin'].indexOf(_role) >= 0 && !(_role === 'boss' && unitScopeOf(_u.data[0]))) {
        PRE_CTX.enterWith(new Map());
        loadPrices();
        _getOrd(event.orderId).then(function (r) {
          const o = r && r.data;
          if (o && !o.voided && o.mode === 'out' && o.saleSettleStatus === 'settled') {
            const end = String(o.date || '');
            fetchByMode('2000-01-01', end, 'in'); fetchByMode('2000-01-01', end, 'out');
          }
        }).catch(function () {});
      }
    }
    if (await WG.stopped(db, 'export', type)) return { ok: false, msg: WG.MSG };
    // 2026-10-16 E01 补：问 AI 里「试一下能不能导」——结算对账表、客户存货通知单的内容来自页面（上传的对账单 / 具体一张单的版本），AI 手里没有；
    //   dryRun 只问到这里的岗位闸过没过，不排版、不上传、不写任何东西
    if (event.dryRun === true && (type === 'settle' || type === 'custstocknotice')) return { ok: true, dry: true };
    // 归属（2026-09-18 角色隔离）：业务经理只看自己名下的单，导出这条路原来一道没有——
    // 传别人客户的 orderId 就能把销售结算单、建投出库单、财务版对账单（带采购价）和物流轨迹导走。
    // 口径同 api 的 ownsSales：记了归属就按归属认（含搬家账号的 oldOpenid）；无归属老单默认拒绝。
    const PER_ORDER = ['salebill', 'salebilldata', 'jtoutbill', 'finrecon', 'outbill', 'tracks', 'arrival', 'inbill'];
    // 2026-10-02 待办 1.7（审核报越权）：收发存、库存台账、入库单、到货通知单都是全公司口径（loadOrdersTo 不分单位，带进价、供应商）。
    // 依据：待办总表 1.7 细则 D9 第 3 条（用户 09-23 定）——无业务经理的单（纯入库、调拨）归公司领导范围，只有公司领导和运维看；分公司领导只看本单位的单据、利润；库存不分单位。分公司/科室领导一律拒（另，审核 10-02 对 D9 1.7 第 3 条的解读：汇总成本可给，入库单据层面（单号、供应商、车牌、逐批进价，以及能把日期对上批次成本的批次明细）不给）。
    // 白名单：运维、库管（含老结算岗）、总公司领导（没填单位或「公司领导」）；物采导入库单、到货通知单（依据：上面 DOC_ROLE 原有配置）；业务经理、物采导台账（台账原就对内部各岗开放，这次不动）。
    // 08-31 只管放行，不是分公司领导收紧的依据（2026-10-02 待办 1.7，审核口径审）。
    // 角色就是上面 _role（库里原值，脏值在门口已当未启用）
    const _r4 = _role;
    const NOMONEY = _role === 'keeper';   // M 路 K-5：库管导流水、台账不带钱
    let CSU = csuOfUser(_u.data[0], _role);   // 问452：集采、本部四岗＝本单位寄存账（台账、流水、收发存、入库单、到货通知单都按它出）
    // 问1004-10：三家都能看的人（运维、公司领导单位领导、bookAll 领导）；贸易分公司领导、空单位老领导不算，只出自营
    const _uD = _u.data[0] || {};
    const BOOKCAN = _role === 'admin' || (_role === 'boss' && (String(_uD.orgUnit || '') === require('./orgunits.js').TOP_UNIT || _uD.bookAll === true));
    const TB2 = require('./twobooks.js'), TRADE2 = TB2.tradeTwo(_uD) && !CSU;   // 问1025：贸易分公司全岗＝自营＋本部两账（一本一页、不合计），集采不给；不并入 BOOKCAN（它还管三家全看）
    const PAGED_IN = ['inbill', 'arrival', 'pickup', 'binder'];   // 入库单、到货通知单、提货单、装订清单：三家一家一页，不合页
    let ADMIN_BOOKS = (_role === 'admin' || (_role === 'boss' && BOOKCAN && !CSU && PAGED_IN.indexOf(type) >= 0) || (_role === 'keeper' && !CSU && ['sfc', 'ledger', 'flow'].concat(PAGED_IN).indexOf(type) >= 0) || (TRADE2 && _role !== 'keeper' && _role !== 'sales' && ['flow'].concat(PAGED_IN).indexOf(type) >= 0)) ? adminBooksOf(event.unit) : null;   // 问487（依据问452／486「库管只有一个，看三家」）：自营或没填单位的唯一库管导台账、流水、收发存同运维开选单位；两单位库管（CSU 非空）不放宽。   // 问454：运维三家全给，按 event.unit 选单位或合并
    // 问1004-68：贸易分公司库管不给集采账（同 api keeperBookDenied；运维明发「提」「读」授权的放行；单位为空的共用库管照旧）
    if (ADMIN_BOOKS && _role === 'keeper' && !CSU) {   // 问1082-04／问1085-02：白名单外的单位名（已撤单位）的库管，集采、本部两本都不给
      const _ou2 = require('./orgunits.js'), _k2 = _ou2.canonUnit(_u.data[0].orgUnit);
      if (_k2 !== '' && _k2 !== '贸易分公司' && !_ou2.isConsignUnit(_k2)) { ADMIN_BOOKS = ADMIN_BOOKS.filter(function (bk) { return !_ou2.isConsignUnit(bk); }); if (!ADMIN_BOOKS.length) return { ok: false, msg: '没有权限导出这本账' }; }
    }
    if (ADMIN_BOOKS && (TRADE2 && _role !== 'keeper' && _role !== 'sales' || _role === 'keeper' && require('./orgunits.js').canonUnit(_u.data[0].orgUnit) === '贸易分公司' && (_u.data[0].unitStockSubmitUnits || []).indexOf('集采分公司') < 0 && (_u.data[0].unitStockReadUnits || []).indexOf('集采分公司') < 0)) {
      ADMIN_BOOKS = ADMIN_BOOKS.filter(function (bk) { return bk !== '集采分公司'; });
      if (!ADMIN_BOOKS.length) return { ok: false, msg: '没有权限导出这本账' };
    }
    // 问1233-02（审核裁 11-21）：导出点名某一本账（event.unit＝山晋自营／集采分公司／物资贸易总部）而本人这一档不在可选范围内，一律拒（不静默改成本人账）——
    //   同 api bookKeysOf 一张表：运维、公司领导档、bookAll＝三家；贸易分公司四岗＝自营＋本部（库管有运维明发的集采提／读授权才加集采）；集采、本部的人只本单位；没填单位库管三家；其余只自营。
    //   unitrecon 的 unit 是单位名另有口径，不在此判。
    if (type !== 'unitrecon' && event && (event.unit === '集采分公司' || event.unit === '物资贸易总部' || event.unit === SELF_BOOK)) {
      // 问1226：表抽成 bookAllowOf（逐单导出账本闸同用），判据逐条照原文未动
      if (bookAllowOf(_role, _u.data[0], CSU).indexOf(event.unit) < 0) return { ok: false, msg: '没有权限导出这本账' };
    }
    // 问1305-05：非 unitrecon 点名的 unit 不是三本账名（也不是空）＝不认识，直接拒，不再静默忽略后悄悄出默认账
    if (type !== 'unitrecon' && event && event.unit !== undefined && event.unit !== null && event.unit !== '' && event.unit !== '集采分公司' && event.unit !== '物资贸易总部' && event.unit !== SELF_BOOK) return { ok: false, msg: '没有权限导出这本账' };
    let sheets = null;   // 问454：运维多页时 [[ws, 页名], …]
    if (['sfc', 'ledger', 'inbill', 'arrival'].indexOf(type) >= 0
      && !(_r4 === 'admin' || _r4 === 'keeper' || (_r4 === 'boss' && !unitScopeOf(_u.data[0])) || (_r4 === 'boss' && unitScopeOf(_u.data[0]) === '贸易分公司' && !CSU && ['inbill', 'arrival'].indexOf(type) >= 0)   // 2026-11-08 d5603 修：贸易分公司领导同公司领导，入库单、到货通知单全看（公司级也放，依据 line 2226 settle 同口径）；仅限这两张表，台账、收发存仍照旧；CSU 非空（集采、本部）走下一行，客户、库管之外的其他分公司／科室领导仍拒
        || (_r4 === 'boss' && !!CSU && ['sfc', 'ledger'].indexOf(type) >= 0)
        || (_r4 === 'boss' && !!CSU && ['inbill', 'arrival'].indexOf(type) >= 0)   // 问524：集采领导照贸易开放入库单、到货通知单，货主由 inDocOwnerOk 钉死本单位；问753：本部领导同集采   // 问452 留项（11-03 问498）：集采、本部领导导本单位台账、收发存（账本由 CSU 钉死只出本单位寄存账），其余分公司／科室领导仍拒
        || (_r4 === 'purchase' && (type === 'inbill' || type === 'arrival'))
        || (type === 'ledger' && (_r4 === 'sales' || _r4 === 'purchase')))) return { ok: false, msg: '无权限或不存在' };
    // 问1226-12（审核裁 11-21）：不分页的路（台账、收发存、流水等）点了本人有权的另一本账，就真出那一本，不再悄悄出本人默认账；没权的在上面选账闸已拒（不静默改，同问1233-02）。
    //   放在权限判断之后才改：只换「出哪一本账」，不借此放宽谁能导哪张表。unitrecon 的 unit 是单位名，不在此列。
    if (type !== 'unitrecon' && !ADMIN_BOOKS && !CSU && event && (event.unit === '集采分公司' || event.unit === '物资贸易总部')) CSU = event.unit;
    // 2026-10-03 待办 1.7 清单 187 补 越B：财务对账表的「基准价 / 标准单价」是 FIFO 逐批进价（入库单据层面），分公司/科室领导一律拒，由公司领导或运维代导（代价记在闸清单）
    if (type === 'finrecon' && _role === 'boss' && unitScopeOf(_u.data[0])) return { ok: false, msg: '无权限或不存在' };
    // 2026-10-03 V1-3 甲④（Codex 定 B）：「本单位销售收款对账」白名单新表，只给分公司 / 科室领导（有单位范围的 boss）；其余岗位、单位为空、脏角色一律同一句拒
    // 2026-10-29 问163：运维可导任一内部单位的对账表——必须带 unit 且属于单位清单（ORG_UNITS 去「公司领导」「建投物贸用户」，与 settle 的 ADMIN_CONSIGN_UNITS 同文）；缺或不属于，同一句拒。
    //   领导照旧只按本人单位，传的 unit 一律忽略（不许借参数看别单位）；其他岗位照旧拒。
    const ADMIN_RECON_UNITS = require('./orgunits.js').ORG_UNITS.filter(function (x) { return x !== '公司领导' && x !== '建投物贸用户' && require('./orgunits.js').ORG_CANCELLED.indexOf(x) < 0 && !require('./orgunits.js').ORG_ALIAS[x]; });
    const _adminUnit = (type === 'unitrecon' && _role === 'admin' && typeof event.unit === 'string' && ADMIN_RECON_UNITS.indexOf(event.unit) >= 0) ? event.unit : '';
    if (type === 'unitrecon' && !((_role === 'boss' && unitScopeOf(_u.data[0]) && unitScopeOf(_u.data[0]) !== require('./orgdoc.js').EMPTY_SCOPE) ||   // 2026-11-11 问954：没填单位的领导得哨兵，不是单位领导，按无权限挡在门外（原来放进去再回「没有销售单」）
       (_role === 'admin' && _adminUnit))) return { ok: false, msg: '无权限或不存在' };
    // 2026-09-23 待办 1.7：分公司/科室领导逐单导出只认本单位的单
    if (_role === 'boss' && unitScopeOf(_u.data[0]) && PER_ORDER.indexOf(type) >= 0 && event.orderId) {
      const rU = await _getOrd(event.orderId);
      // 2026-09-24 隔离返修单 3：别单位的 / 不存在的，同一句（不说存在不存在）
      if (!rU || !rU.data) return { ok: false, msg: '无权限或不存在' };
      if (!inUnitExt(unitScopeOf(_u.data[0]), rU.data)) return { ok: false, msg: '无权限或不存在' };   // 2026-09-24 C7 批 E4：无权与不存在同一句
    }
    if (_role === 'sales' && PER_ORDER.indexOf(type) >= 0 && event.orderId) {
      const rOwn = await _getOrd(event.orderId);
      const oOwn = rOwn && rOwn.data;
      if (!oOwn) return { ok: false, msg: '无权限或不存在' };   // 2026-09-24 E4 4-1 / 4-2：不存在和别人的同一句
      // 2026-09-23 待办 0.9：只认 salesOpenid，无归属老单一律拒（不按名字认）
      const oid = String(oOwn.salesOpenid || '');
      const meOld = String(_u.data[0].oldOpenid || '');
      const mineOwn = !!oid && (oid === _openid || (!!meOld && oid === meOld) || (Array.isArray(_u.data[0].retiredOpenids) && _u.data[0].retiredOpenids.indexOf(oid) >= 0));   // 2026-09-26 审核 5cu 53b ①：换绑退役的旧微信也算本人
      if (!mineOwn) return { ok: false, msg: '无权限或不存在' };   // 2026-09-24 E4 4-1
    }
    // 2026-10-31 问348 返修 4：集采、本部的库管、物采、领导（业务经理上面已按名下单拦）逐单导出只认货主＝本单位的单；别家货主的、不存在的同一句（tracks 同走 PER_ORDER）
    if (['keeper', 'purchase', 'boss'].indexOf(_role) >= 0 && PER_ORDER.indexOf(type) >= 0 && event.orderId
      && require('./orgunits.js').isConsignUnit(String(_u.data[0].orgUnit || ''))) {
      const rCs = await _getOrd(event.orderId);
      if (!rCs || !rCs.data || String(rCs.data.stockOwner || '') !== String(_u.data[0].orgUnit)) return { ok: false, msg: '无权限或不存在' };
    }
    // 问1082-05：非寄存单位的库管逐单导出，与读口同一道账本闸（inDocOwnerOk＝api keeperBookDenied）：贸易分公司库管没有运维明发的「提」「读」授权，不能借导出拿集采单的明细。
    //   只收紧：别家账的、与不存在的同一句；单位为空的共用库管照旧（口径待定，未动）
    if (_role === 'keeper' && !CSU && PER_ORDER.indexOf(type) >= 0 && event.orderId) {
      const rKb = await _getOrd(event.orderId);
      if (rKb && rKb.data && !inDocOwnerOk(rKb.data, _role, CSU, BOOKCAN, _u.data[0])) return { ok: false, msg: '无权限或不存在' };
    }
    // 问1226：逐单导出（提货申请单、销售结算单、建投出库单、财务出库单、物流轨迹等 PER_ORDER）再过一道账本闸——
    //   这张单所属账本（货主集采／本部归该单位，其余归山晋自营，同 inBookOf）不在本人可导的账本里，或与点名的 event.unit 不是同一本，一律拒，与不存在同一句。只收紧。
    if (PER_ORDER.indexOf(type) >= 0 && event.orderId) {
      const rBk = await _getOrd(event.orderId), oBk = rBk && rBk.data ? (inBookOf(rBk.data) || SELF_BOOK) : '';
      if (oBk && (bookAllowOf(_role, _u.data[0], CSU).indexOf(oBk) < 0 || ([SELF_BOOK, '集采分公司', '物资贸易总部'].indexOf(event.unit) >= 0 && event.unit !== oBk))) return { ok: false, msg: '无权限或不存在' };
    }
    // 制表人取服务端认证到的真名，不信前端传的 operator——否则谁都能把别人的名字盖在导出表上。
    const operator = String((_u.data[0] && _u.data[0].name) || '');
    const byLog = _proxyAdmin ? operator + '（运维' + _proxyAdmin + '代办）' : operator;   // 问1054：只用于留痕，不进表格
    _tk('停写闸与归属校验');
    await _pplP;   // 名录（问768：校验期间已在途）；以下排版要用
    _tk('loadPeople');
    const start = event.start || (stamp().slice(0, 8) + '01');
    const end = event.end || stamp();

    // 经营报告：直接出 Word，不经 xlsx 那条路
    if (type === 'report') {
      // 经营报告全公司口径，只给领导/运维（同 report 页入口、api.qTrace）；内容是前端算好传来的，至少限人
      if (_role !== 'boss' && _role !== 'admin') return { ok: false, msg: '经营报告仅领导可导出' };
      if (event.dryRun === true) return { ok: true, dry: true };   // 2026-10-16 E01 补：只问闸过没过，不排版（经营报告内容是页面算好传来的，AI 手里没有）
      // 2026-09-24 批次价格涨跌（审核定 A）：这一节只给公司领导、运维——分公司领导的 Word 照旧给，服务端把这一节丢掉（防前端带进来）
      const rep = Object.assign({}, event.report || {});
      // 2026-09-24 隔离复核（审核）：改白名单——分公司领导只收已知节 key，其余一律丢（不再靠认 key / 标题文字）
      // 问1081-37：额度只给两类领导（公司领导、贸易分公司领导）和运维，与问1081-35 同口径用 FULL_UNITS 判；单位领导、没填单位、已撤、拼错的单位名仍丢掉额度节
      const _ouR = require('./orgunits.js'), _fullBoss = _role === 'boss' && _ouR.FULL_UNITS.indexOf(_ouR.canonUnit(String(_u.data[0].orgUnit || ''))) >= 0;
      if (_role === 'boss' && unitScopeOf(_u.data[0])) {
        const BRANCH_KEYS = ['sum', 'sales', 'attr', 'price', 'inv', 'stockcost', 'recon', 'points'].concat(_fullBoss ? ['fund'] : []);   // 2026-10-04 用户令额度收口：去掉 'fund'（预付额度那一节）
        rep.sections = (rep.sections || []).filter(function (sec) { return sec && BRANCH_KEYS.indexOf(String(sec.key || '')) >= 0; });
      } else {
        // 2026-09-24 D25 ⑥（Codex 第七八轮正式回复）：批次涨跌这一节不信前端带来的内容——按凭证换成服务端算好的那一节；凭证不对（别人的、过期、没有）整节丢掉
        const bv = await batchVoucher(event.batchVoucher, _openid);
        rep.sections = (rep.sections || []).map(function (sec) {
          if (!sec || String(sec.key || '') !== 'batchpnl') return sec;
          return bv && bv.doc ? Object.assign({}, bv.doc, { key: 'batchpnl', h: String(sec.h || bv.doc.h || '') }) : null;   // 标题沿用页面编好的节号
        }).filter(Boolean);
      }
      // 2026-10-11 用户定：运维看和改都放开——预付额度那一节只给运维、公司级领导（boss 且全单位，同 api fundSeeOk），其余丢掉（防前端带进来）
            if (!(_role === 'admin' || _fullBoss || (_role === 'boss' && !unitScopeOf(_u.data[0])))) rep.sections = (rep.sections || []).filter(function (sec) { return sec && String(sec.key || '') !== 'fund'; });
      const buf = buildReportDocx(rep);
      const fname = safeFile(String(event.fileName || '经营报告').replace(/\.docx$/i, '')) + '.docx';   // 问869-18：前端传来的文件名去路径和保留字符、去空白、限 60 字，再补 .docx
      const up = await cloud.uploadFile({
        cloudPath: 'exports/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.docx',
        fileContent: buf
      });
      const urlR = await finishExport(up.fileID, fname, type, byLog);
      return { ok: true, fileID: up.fileID, fileName: fname, url: urlR };
    }

    // 问205-01～12：运营报告一键导出。前端只传 {period,start,end}；数据、裁节、AI 都在服务端：api 按本人身份取（范围由它划），公司版才问 ai 要三段文字。
    if (type === 'oprreport') {
      const OPR = require('./oprreport.js'), OT = require('./oprtext.js');
      if (_role !== 'boss' && _role !== 'admin') return { ok: false, msg: '运营报告仅领导可导出' };
      // 问1226-13（审核裁 11-21）：运营报告跟着点的那本账——点了集采／本部（上面选账闸已验过有权）就按那本账出：api 周报带 book、范围同单位版（只销售侧）、不问 AI（AI 三段文字取的是全公司事实，套到单本账会数对不上，程序句照出）；点自营或没点＝原样
      const bookView = !!event && (event.unit === '集采分公司' || event.unit === '物资贸易总部') && !unitScopeOf(_u.data[0]) && bookAllowOf(_role, _u.data[0], csuOfUser(_u.data[0], _role)).indexOf(event.unit) >= 0;
      const unitMe = (_role === 'boss' && !!unitScopeOf(_u.data[0])) || bookView;
      const todayBJ = stamp().slice(0, 10), pin = event.period && typeof event.period === 'object' ? event.period : event;
      const kind = typeof pin.kind === 'string' ? pin.kind : (typeof event.period === 'string' ? event.period : '');
      const okKinds = unitMe ? ['lastWeek', 'month'] : ['lastWeek', 'lastMonth', 'month', 'custom'];
      if (okKinds.indexOf(kind) < 0) return { ok: false, msg: '该周期不可导出' };
      const per = { kind: kind };
      if (kind === 'custom') {
        const ds = String(pin.start || event.start || ''), de = String(pin.end || event.end || ''), okD = x => /^\d{4}-\d{2}-\d{2}$/.test(x) && !isNaN(Date.parse(x + 'T00:00:00Z'));
        if (!okD(ds) || !okD(de) || ds > de || de > todayBJ) return { ok: false, msg: '自选日期不合规' };
        if ((Date.parse(de + 'T00:00:00Z') - Date.parse(ds + 'T00:00:00Z')) / 86400000 + 1 > 31) return { ok: false, msg: '自选最多31天' };
        per.start = ds; per.end = de;
      }
      if (event.dryRun === true) return { ok: true, dry: true };
      let rep, callErr = '';
      try {
        const r = await ITK.callAs(cloud, db, 'api', Object.assign({ action: 'qWeeklyReport', period: per, reportExt: true, _fv: 2 }, bookView ? { book: event.unit } : {}), _openid);
        rep = r && r.result && r.result.ok ? r.result.data : null;
        if (!rep) callErr = 'API_NOT_OK';
      } catch (err) { rep = null; callErr = 'API_THROW'; }
      // 问839：原来五个条件合成一句「数据暂不可用」，用户和运维都分不出卡在哪一条。现在逐条各说各的，并把卡点（只记代码，不记任何业务数据）写进云函数日志。
      // 只拆话术、不放宽：缺 ready／complete／summary／ext.ver 任一仍然拒导；上周有待核不影响 complete（待核照实写进文件，不计入毛利）。
      const gateWhy = !rep ? callErr : !rep.ready ? 'NOT_READY:' + String(rep.code || '') : !rep.complete ? 'NOT_COMPLETE' : !rep.summary ? 'NO_SUMMARY' : !rep.ext ? 'NO_EXT' : !rep.ext.ver ? 'NO_EXT_VER:' + String(rep.ext.code || '') : '';
      if (gateWhy) {
        console.error('[问839] 运营报告取数被拒 kind=' + kind + ' why=' + gateWhy);
        if (/^NOT_READY:WEEK_NOT_SEALED/.test(gateWhy)) return { ok: false, msg: '该周报告还没封存（每周一凌晨 2:15 封存），请封存后再试' };
        if (gateWhy === 'NO_EXT' || /^NO_EXT_VER/.test(gateWhy)) return { ok: false, msg: '运营报告的数据接口还没更新到新版，请联系运维' };
        if (gateWhy === 'NOT_COMPLETE') return { ok: false, msg: '数据没读完整，请稍后再试' };
        return { ok: false, msg: '数据暂不可用，请稍后再试' };
      }
      const sealed = rep.snapshotStatus === 'sealed', ext = rep.ext;
      const f = OT.facts(rep, ext);
      let texts, aiUsed = false;
      if (f) {
        let raw = null;
        if (!unitMe) {
          try {
            const ar = await ITK.callAs(cloud, db, 'ai', { action: 'qOprReportAI', period: per, _fv: 2 }, _openid);
            const av = ar && ar.result && ar.result.ok ? ar.result.data : null;
            if (av && av.ready && av.raw && av.templateVersion === OT.TEMPLATE_VERSION) raw = av.raw;
          } catch (err) { raw = null; }
        }
        const mg = OT.merge(raw, f);
        aiUsed = !!(raw && (mg.ok.overall || mg.ok.problems || mg.ok.steps));
        texts = OT.filled(mg, f);
      } else texts = { overall: '本期数据暂不可用。', problems: ['暂不可用'], steps: ['暂不可用'] };
      const gen = new Date(Date.now() + 8 * 3600 * 1000).toISOString();
      const mdl = OPR.model({ doc: rep, ext: ext, unit: unitMe, orgName: bookView ? event.unit : unitMe ? String(unitScopeOf(_u.data[0])) : '闻喜厂边库', period: rep.period, sealed: sealed, revision: rep.revision, genAt: gen.slice(0, 10) + ' ' + gen.slice(11, 16), today: todayBJ, texts: texts });
      const buf = zipStore(OPR.parts(mdl));
      const up = await cloud.uploadFile({ cloudPath: 'exports/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.docx', fileContent: buf });
      const urlO = await finishExport(up.fileID, mdl.fileName, type, byLog, { period: rep.period.current.join('~'), periodKind: kind, snapshotStatus: rep.snapshotStatus, revision: sealed ? rep.revision : null, templateVersion: OT.TEMPLATE_VERSION, aiUsed: aiUsed, sourceHash: String(rep.sourceHash || '') });
      return { ok: true, fileID: up.fileID, fileName: mdl.fileName, sealed: sealed, url: urlO };
    }

    // 物流轨迹：把这单某辆车（传 truck）或全部车的司机轨迹截图打包成 zip。
    // 照抄 dailyExportMail/evidence.js 的做法：cloud.downloadFile 逐张下载 + JSZip 打包。
    if (type === 'tracks') {
      const rT = await db.collection('orders').doc(String(event.orderId || '')).get().catch(absentNull);
      const orderT = rT && rT.data;
      if (!orderT) return { ok: false, msg: '无权限或不存在' };   // 2026-09-24 E4 4-1 / 4-2：不存在和别人的同一句
      // 同 api.canSeeOrder：物采只看入库那一段；作废单不导
      // 2026-09-26 审核 5cl 58j ④：先判能不能碰、再判作废；物采碰出库单和不存在同一句（原来先说作废、再说「物采无权」，能试出单在不在、作没作废）
      if (_role === 'purchase' && orderT.mode !== 'in') return { ok: false, msg: '无权限或不存在' };
      if (orderT.voided === true) return { ok: false, msg: '该单据已作废' };
      const cm = orderT.carMedia || {};
      const onlyTruck = String(event.truck || '').trim();
      const JSZip = require('jszip');   // 懒加载：jszip 只在导物流轨迹时才用，没装也不拖垮其它四个表导出
      const zip = new JSZip();
      let nT = 0, badT = 0, offT = 0;   // badT 读失败 / 空文件；offT 不在 track/ 下（不替它取）
      const keysT = Object.keys(cm);
      for (let ki = 0; ki < keysT.length; ki++) {
        const k = keysT[ki];
        if (onlyTruck && k !== onlyTruck) continue;
        const tracks = (cm[k] && cm[k].tracks) || [];
        for (let i = 0; i < tracks.length; i++) {
          // 2026-10-04 文件类 R0 d732：只下载轨迹上传目录 track/ 下的文件——单上挂着的别处 fileID（老数据或构造调用塞进来的）不替它取，记一张缺
          // 2026-10-04 文件类 R2/R3 d732：只认本环境（cloud://<本环境号>.<桶>/track/…），带 % .. ? # 反斜杠的不认
          if (expFilePath(tracks[i]).indexOf('track/') !== 0) { offT++; continue; }
          try {
            const dl = await cloud.downloadFile({ fileID: tracks[i] });
            if (!dl || !dl.fileContent || !dl.fileContent.length) { badT++; continue; }   // 空文件不当一张图打进包
            const ext = /\.png(\?|$)/i.test(String(tracks[i])) ? 'png' : 'jpg';
            const safe = String(k).replace(/[\/\\:*?"<>|]/g, '_');
            zip.file(safe + '/轨迹-' + (i + 1) + '.' + ext, dl.fileContent);
            nT++;
          } catch (e2) { badT++; /* 单张坏了跳过，别因一张让整包导不出——但要记数、回给页面 */ }
        }
      }
      // 2026-10-04 文件类 R0 d732：原来张张都取不出来也回「该单暂无物流轨迹截图」——把读失败吞成了「没有」
      // 2026-10-04 文件类 R5 d732：取不出来和路径不对合成一句（原来两句话术能试出单上挂的文件 ID 在不在）
      if (!nT && (badT || offT)) return { ok: false, msg: '这单的物流轨迹截图取不出来，请重新上传或稍后再试' };
      if (!nT) return { ok: false, msg: '该单暂无物流轨迹截图' };
      const zbuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      const codeT = showCode(orderT);
      const fnameT = '物流轨迹-' + codeT
        + (onlyTruck ? '-' + onlyTruck.replace(/[\/\\:*?"<>|]/g, '_') : '') + '-' + BOOK_TAG[inBookOf(orderT) || SELF_BOOK] + '.zip';   // 问1226：带这单所属账本简称
      const upz = await cloud.uploadFile({
        cloudPath: 'exports/tracks-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.zip',
        fileContent: zbuf
      });
      return Object.assign({ ok: true, fileID: upz.fileID, fileName: fnameT, count: nT, url: await tempUrl(upz.fileID) }, (badT + offT) ? { missing: badT + offT } : {});   // 2026-10-04 文件类 R0 d732：缺几张如实带回
    }

    let ws, name, fileTag = '';
    if (type === 'custstocknotice') {
      // 2026-09-27 第 83 条 B①：请求只认 jobId 一辆；开关关着带多车数组的（要合并）拒，读单之前
      if ([event.jobIds, event.ids, event.cars].some(function (x) { return Array.isArray(x) && x.length > 1; }) && !(await gateOpen('mergeNotice'))) return { ok: false, msg: '合并通知单已停，请逐车重新生成' };
      const rc = await db.collection('customer_stock_jobs').doc(String(event.jobId || '')).get().catch(absentNull);
      const j = rc && rc.data;
      // 2026-09-26 审核 5dk 56d：从没受理过的车（applying，或撤回后带 neverAccepted 的 canceled）对内部岗不出，同「不存在」
      if (!j || j.status === 'applying' || (j.status === 'canceled' && j.neverAccepted === true)) return { ok: false, msg: '客户存货业务不存在' };
      if (j.status === 'canceled') return { ok: false, msg: '客户已撤单' };   // 2026-09-24 第 5 批 F5 2-7
      // 2026-09-24 第 5 批 F6 3-1：版本表——还没转闻喜库的（待库管导出）生成的都是第 1 版（重生成覆盖第 1 版文件）；
      // 已转闻喜库的只在当前版「现场已停用」（void）之后才能生成下一版，记成 draft，库管点「导出新版」才转闻喜库（api exportNoticeV2）
      const ns0 = (Array.isArray(j.notices) ? j.notices : []).filter(function (n) { return n && n.status !== 'draft'; });
      const curSt = ns0.length ? String(ns0[ns0.length - 1].status || '') : (j.exported === true ? 'active' : '');
      const nextVer = j.status === 'keeper_export' ? 1 : (ns0.length ? Math.max.apply(null, ns0.map(function (n) { return Number(n.ver || 1); })) + 1 : 2);
      if (!(j.status === 'keeper_export' || (j.status === 'wenxi_pending' && curSt === 'void' && j.cancelAgreed !== true))) return { ok: false, msg: '当前状态不能导出通知单' };
      // 2026-09-25 审核 5f F6：生成通知单算写点——带所见版本 seenRev，和库里不一样就拒（不生成文件）；没带的是老版本小程序，拒「请更新」
      if (event.seenRev === undefined || event.seenRev === null || event.seenRev === '') return { ok: false, msg: '请更新小程序后再试' };
      if (Number(event.seenRev) !== Number(j.rev || 0)) return { ok: false, msg: '这张单刚被改过（第 ' + Number(j.rev || 0) + ' 版），请刷新' };
      event.__csRev0 = j.rev === undefined || j.rev === null ? null : Number(j.rev);
      const title = (j.direction === 'in' ? '客户存货入库通知单' : '客户存货提货通知单') + (nextVer > 1 ? '（第 ' + nextVer + ' 版）' : '');
      // 2026-09-24 第 6 批 D2：一张申请多车——还在待库管导出、没有改单在等的各车出在同一份通知单上（每车一段），生成后同一份文件记到各车
      let cars = [j];
      // 2026-09-27 第 83 条 B①（审核 5ew）：合并通知单开关关着（读不到也按关）——不进合并块，只出本车，兄弟车不读不写
      if (j.applyCode && j.status === 'keeper_export' && await gateOpen('mergeNotice')) {
        const sb = await db.collection('customer_stock_jobs').where({ applyCode: String(j.applyCode), status: 'keeper_export' }).limit(20).get().catch(readDown);   // 2026-09-27 71（规格-59 同病）：读失败不出成单车纸
        cars = (sb.data || []).filter(function (x) { return x && !x.changePending && String(x.companyKey || '') === String(j.companyKey || ''); })
          .sort(function (a, b) { return Number(a.carSeq || 0) - Number(b.carSeq || 0); });
        if (!cars.some(function (x) { return String(x._id) === String(j._id); })) cars = [j].concat(cars);
      }
      { const hm = await custNoticeHoldMsg(j, cars); if (hm) return { ok: false, msg: hm }; }   // 2026-09-27 第 57b 条：一起出的各车都算
      event.__csCars = cars.map(function (x) { return String(x._id); });
      // 2026-09-27 U12（第十一轮落实单；Codex X9）：这份通知单上有几车记到 noticeCars，合并开关关着时 api 只放单车单
      // 2026-09-24 第 8 批 D5（3-2）/ D16：每车这一版的扫码码 scene（不可猜，二维码只带它，不带单号明文、客户信息）和核验码——
      // 同一版重新生成 / 重新下载沿用原来的（版本号、核验码、扫码码都不变）；新的一版才换
      const metaOf = function (x) {
        const ns = Array.isArray(x.notices) ? x.notices : [];
        const reuse = x.status === 'keeper_export' ? ns.filter(function (n) { return n && Number(n.ver) === 1 && n.status !== 'draft'; })[0] : ns.filter(function (n) { return n && n.status === 'draft'; })[0];
        const sc = (reuse && reuse.scene) || require('crypto').randomBytes(12).toString('hex');
        return { ver: nextVer, scene: sc, code: (reuse && reuse.code) || require('crypto').createHash('sha1').update(String(x._id) + '|' + nextVer + '|' + sc).digest('hex').slice(0, 8).toUpperCase() };
      };
      event.__csMeta = {};
      cars.forEach(function (x) { event.__csMeta[String(x._id)] = metaOf(x); });
      const aoa = [
        [title],
        ['业务编号', j.applyCode && cars.length > 1 ? j.applyCode + '（' + cars.length + ' 车）' : (j.code || ''), '日期', j.date || ''],
        // 2026-09-23 待办 1.10（D13，用户定，覆盖 D11）：客户这一格恢复「公司 · 姓名」
        ['客户', CN.whoLabel(j.customerName, 'guest', j.company)],
        ['版本', '第 ' + nextVer + ' 版', '核验码', event.__csMeta[String(j._id)].code]
      ];
      cars.forEach(function (x) {
        // D5：司机电话全号（闻喜库照着联系）；客户存货不收证件号（Codex 09-24 结案 2-15），没有这一栏
        aoa.push(['车号', x.truck || '', '司机', x.driver || '', '电话', x.driverPhone || '']);
        if (cars.length > 1) aoa.push(['按车单号', x.code || '', '核验码', event.__csMeta[String(x._id)].code]);
        // D5 / D1：出库按预分配逐批次一行（货位、批次，闻喜库照着去哪儿取）；入库照旧按规格
        const al = x.direction === 'out' && Array.isArray(x.alloc) && x.alloc.length ? x.alloc : null;
        aoa.push(al ? ['规格', '件数', '重量（吨）', '货位', '批次'] : ['规格', '件数', '重量（吨）']);
        // D23：盘螺只写吨（件数格留空）
        // 2026-09-24 待办 D23：盘螺按过磅吨，件数格留空（不写换算出来的假件数）
        (x.rows || []).forEach(function (y) {
          const coil = isCoilRow(y);
          const mine = al ? al.filter(function (a) { return (a.spec || (x.rows.length === 1 ? y.spec : '')) === y.spec; }) : [];
          if (!mine.length) { aoa.push([y.spec || '', coil ? '' : Number(y.pieces || 0), Number(y.weight || 0)]); return; }
          mine.forEach(function (a) { aoa.push([y.spec || '', coil ? '' : Number(a.pieces !== undefined ? a.pieces : ''), Number(a.weight || 0), String(a.slot || ''), String(a.batch || '')]); });
        });
      });
      aoa.push(['说明', '客户货权，独立存放，不进入公司经营库存']);
      ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }];
      ws['!cols'] = [{ wch: 24 }, { wch: 18 }, { wch: 18 }, { wch: 22 }, { wch: 10 }, { wch: 16 }];   // 2026-09-24 D5：多了电话 / 货位、批次两列
      name = j.direction === 'in' ? '入库通知单' : '提货通知单';
      fileTag = String(j.code || '').replace(/[^0-9A-Za-z\-]/g, '');
    } else if (type === 'sfc') {
      const ok = /^\d{4}-\d{2}-\d{2}$/;
      if (!ok.test(String(start)) || !ok.test(String(end)) || start > end) return { ok: false, msg: '统计期间不对，请重新选开始和结束日期' };
      const sfcOrd = await loadOrdersTo(end), sfcPr = await loadPrices();
      sheets = [];
      for (const bk of (ADMIN_BOOKS || [CSU])) {   // 问454：运维一家一页
        const calc = sfcRows(sfcOrd, sfcPr, start, end, bk);   // 问452
        await sfcBinderCol(calc.rows);   // 装订状态列（最后一列）
        sheets.push([sheetSfc(calc, start, end, NOMONEY, bk), bk || SELF_BOOK]);   // 问454：抬头照所导单位
      }
      ws = sheets[0][0];
      if (!ADMIN_BOOKS) sheets = null;
      name = '收发存报表';
      fileTag = String(start).replace(/-/g, '') + '-' + String(end).replace(/-/g, '');
    } else if (type === 'binder') {
      // 装订清单：出库单一本、提货单一本，分开导（2026-09-19 用户拍板分开装）
      const ym = String(event.ym || '');
      const _dOk = /^\d{4}-\d{2}-\d{2}$/;
      const bRange = event.start || event.end ? { start: String(event.start || ''), end: String(event.end || '') } : null;   // 问1152：按起止日导
      if (bRange && (!_dOk.test(bRange.start) || !_dOk.test(bRange.end) || bRange.start > bRange.end)) return { ok: false, msg: '统计期间不对，请重新选开始和结束日期' };
      if (!bRange && !/^\d{4}-\d{2}$/.test(ym)) return { ok: false, msg: '请选择要装订的月份' };
      const book = event.book === 'pickup' ? 'pickup' : 'out';
      const monthEnd = bRange ? bRange.end : ym + '-31';
      // 2026-09-23 返修 I 顺带：分公司 / 科室领导的装订清单只列本单位的单（清单上有客户）
      const bOrders = (await loadOrdersTo(monthEnd)).filter(function (o) { return (inUnitExt(_role === 'boss' ? unitScopeOf(_u.data[0]) : null, o) || (TRADE2 && String(o.stockOwner || '') === TB2.HQ_UNIT)) && (!CSU || String(o.stockOwner || '') === CSU) && (!ADMIN_BOOKS || ADMIN_BOOKS.indexOf(inBookOf(o)) >= 0) && !(_role === 'boss' && !BOOKCAN && !TRADE2 && !CSU && inBookOf(o)); });   // 问452c：集采、本部四岗只列本单位的单（清单上有客户、车号）；问1004-10：三家一家一页，贸易领导只自营
      const calc = binderRows(bOrders, ym, book, bRange);
      if (!calc.rows.length) return { ok: false, msg: (bRange ? bRange.start + ' 至 ' + bRange.end : ym.replace('-', ' 年 ') + ' 月') + '没有出库单，不用装订' };
      if (ADMIN_BOOKS) {
        sheets = ADMIN_BOOKS.map(function (bk) { return [binderRows(bOrders.filter(function (o) { return inBookOf(o) === bk; }), ym, book, bRange), bk]; }).filter(function (x) { return x[0].rows.length; }).map(function (x) { return [sheetBinder(x[0], x[1]), x[1] || SELF_BOOK]; });
        ws = sheets[0][0];
      } else ws = sheetBinder(calc, CSU);
      name = (book === 'pickup' ? '提货单' : '出库单') + '装订清单';
      fileTag = (bRange ? bRange.start.replace(/-/g, '') + '-' + bRange.end.replace(/-/g, '') : ym.replace('-', '')) + '-' + book;
    } else if (type === 'batchpnl') {
      // 2026-09-24 经营报告「批次价格涨跌」单出 Excel（规格 §六-3）：一行一次分摊。行是前端从 api.qBatchPnl（同样只给公司领导 / 运维）取来的，
      // 这里只排版；服务端照样核人：只放公司领导（boss 且没有单位范围）和运维，其余一律「无权限或不存在」
      if (!(_role === 'admin' || (_role === 'boss' && !unitScopeOf(_u.data[0])))) return { ok: false, msg: '无权限或不存在' };   // 2026-09-24 C7 批 E4：无权与不存在同一句
      // 2026-09-24 D25 ⑥（Codex 第七八轮正式回复）：不收前端给的行（event.rows 一律不看）——只认 api.qBatchPnl 存的服务端结果凭证：
      // 本人算的、30 分钟内、期间用凭证里的（前端改不了日期），行和表头都是服务端排好的；凭证不对就拒，不出貌似正式的表
      const bv = await batchVoucher(event.voucher, _openid);
      if (!bv) return { ok: false, msg: '数据已过期，请回到报告页刷新后再导出' };
      const H = Array.isArray(bv.header) ? bv.header.map(String) : [];
      const cell = function (v) { return (typeof v === 'number' && isFinite(v)) ? v : (v === null || v === undefined ? '' : String(v).slice(0, 60)); };
      const rowsB = (Array.isArray(bv.rows) ? bv.rows : []).slice(0, 20000).map(function (r) { return H.map(function (h, i) { return cell(Array.isArray(r) ? r[i] : ''); }); });
      if (!H.length || !rowsB.length) return { ok: false, msg: '这一段没有批次' };
      ws = build('批次价格涨跌', '统计期间：' + bv.start + ' 至 ' + bv.end + ' · 先进先出测算（不是实物批次）· 取数截至 ' + bv.asOf + ' · 版本 ' + bv.ver + (bv.rev ? ' · ' + bv.rev : '') + ' · 制表：' + operator,
        H, rowsB, H.map(function (h, i) { return i === 1 || i === 10 ? 18 : (h.length > 8 ? 16 : 11); }));
      name = '批次价格涨跌';
      fileTag = String(bv.start).replace(/-/g, '') + '-' + String(bv.end).replace(/-/g, '');
    } else if (type === 'settle') {
      ws = sheetSettle(event.data || {}, operator);
      name = '结算对账表';
    } else if (type === 'ar') {
      // 问451 应收导出：event.kind＝ledger／statement／aging；ownerUnit 只认集采、本部且须本人能看；业务经理只导自己客户的对账单；库管、物采、仓库岗不给
      const AC = require('./arcalc.js'), OUx = require('./orgunits.js');
      const kind = String(event.kind || ''), unit = String(event.ownerUnit || '').trim(), me2 = _u.data[0];
      if (['ledger', 'statement', 'aging'].indexOf(kind) < 0) return { ok: false, msg: '不认识的应收导出类型' };
      if (AC.AR_UNITS.indexOf(unit) < 0) return { ok: false, msg: '只能导集采分公司或物资贸易总部的应收' };
      const seeUnits = AC.arSeeUnits(Object.assign({}, me2, { role: _role }));   // 问499 复查5：与 api/arbook 同一函数；业务经理只导本单位（问502），领导只有公司领导单位或 bookAll 名单看两家
      if (seeUnits.indexOf(unit) < 0) return { ok: false, msg: '无权限或不存在' };
      const leader = _role === 'boss' || _role === 'admin';
      if (!leader && kind !== 'statement') return { ok: false, msg: '业务经理只能导自己客户的对账单' };
      const ck = AC.ckNorm(event.customerKey);
      if (kind === 'statement' && !ck) return { ok: false, msg: '请选客户' };
      let mine = null;
      if (!leader) {
        const oids = [me2._openid, me2.uid, me2.oldOpenid].concat(me2.retiredOpenids || []).filter(Boolean).map(String);
        const os = await db.collection('orders').where({ stockOwner: unit, mode: 'out', salesOpenid: _.in(oids) }).limit(1000).get();
        mine = (os.data || []).map(function (o) { return AC.ckNorm(o.party || o.customerName); });
        if (mine.indexOf(ck) < 0) return { ok: false, msg: '不是你的客户' };
      }
      const all = [];
      for (let pg = 0; pg < 200; pg++) {
        const w = { ownerUnit: unit }; if (ck && kind === 'statement') w.customerKey = ck;
        const r = await db.collection('ar_entries').where(w).orderBy('_id', 'asc').skip(pg * 1000).limit(1000).get();
        all.push.apply(all, r.data || []); if ((r.data || []).length < 1000) break;
      }
      const todayS = AC.ymd(new Date());
      // 问501：开票日起算的应收项，开票日取出库单的销项开票日（已开票才算）
      const invDates = {};
      { const codes = Array.from(new Set(all.filter(function (x) { return x.terms && x.terms.startBy === 'invoice' && x.outCode; }).map(function (x) { return x.outCode; })));
        for (let i = 0; i < codes.length; i += 100) { const r = await db.collection('orders').where({ stockOwner: unit, code: _.in(codes.slice(i, i + 100)) }).limit(1000).get(); (r.data || []).forEach(function (o) { if (o.saleInvoiceStatus === 'invoiced' && AC.isDate(o.saleInvoiceDate)) invDates[o.code] = String(o.saleInvoiceDate); }); } }
      const arOpts = { invDates: invDates };
      let data;
      if (kind === 'ledger') data = AC.summarize(all, todayS, 30, arOpts);
      else if (kind === 'statement') data = AC.statement(all, /^\d{4}-\d{2}$/.test(String(event.month || '')) ? String(event.month) : todayS.slice(0, 7), arOpts);
      else {
        data = AC.aging(all, todayS, arOpts);
        const fl = []; for (let pg = 0; pg < 200; pg++) { const r = await db.collection('ar_follow').where({ ownerUnit: unit }).orderBy('_id', 'asc').skip(pg * 1000).limit(1000).get(); fl.push.apply(fl, r.data || []); if ((r.data || []).length < 1000) break; }
        const lastF = {}; fl.filter(function (x) { return x.kind !== 'confirm'; }).sort(function (a, b) { return String(a.at).localeCompare(String(b.at)); }).forEach(function (x) { lastF[x.customerKey] = x; });
        data.overdue.forEach(function (x) { const f = lastF[x.customerKey]; x.lastFollowAt = f ? AC.ymd(f.at) : ''; x.nextFollowAt = f ? String(f.nextAt || '') : ''; });
      }
      ws = sheetAr(kind, unit, data, ck);
      name = (kind === 'ledger' ? '应收台账' : kind === 'statement' ? '对账单' : '账龄分析') + '-' + (unit.slice(0, 2) === '集采' ? '集采' : '本部') + (kind === 'statement' ? '-' + ck : '');
    } else if (type === 'ledger') {
      // 2026-10-10 领导问：台账显示进货日期（F4）：分公司业务经理整列不出
      const showDates = _role === 'admin' || _role === 'keeper' || _role === 'purchase'
        || (_role === 'boss' && !unitScopeOf(_u.data[0]))
        || _role === 'sales';   // 问736（11-07 用户令「所有金额对业务经理全部开放」）：业务经理一律出进货日期列（划界只看行不看列，审核裁）
      // 2026-10-10 隔离审查（审核代定 56）：分公司业务经理把起止设成同一天逐日导，「本期采购金额」「在库均价」就是当天那批的进价——
      //   按 10-02「能把日期对上批次成本的不给」，分公司业务经理导台账同库管：钱格留空，只给吨数（F3 已关入库单据、F4 已关进货日期列）
      const branchSales = false;   // 问736：业务经理台账钱格不再留空（含集采、本部：行仍钉本单位账，只放列）
      if (ADMIN_BOOKS) {   // 问454：运维一家一页，抬头各照本页单位
        sheets = [];
        for (const bk of ADMIN_BOOKS) sheets.push([await sheetLedger(start, end, operator, NOMONEY || branchSales, showDates, bk), bk || SELF_BOOK]);
        ws = sheets[0][0];
      } else ws = await sheetLedger(start, end, operator, NOMONEY || branchSales, showDates, CSU);   // 问452：本部导本部、集采导集采、山晋导自营
      name = '库存台账';
    } else if (type === 'outbill' || type === 'salebill' || type === 'salebilldata' || type === 'jtoutbill' || type === 'finrecon') {
      const r = await _getOrd(event.orderId);
      const order = r && r.data;
      _tk('订单读取');
      if (!order) return { ok: false, msg: '无权限或不存在' };   // 2026-09-24 E4 4-1 / 4-2：不存在和别人的同一句
      if (order.voided) return { ok: false, msg: '该单据已作废' };
      // 提货申请单只有出库单有（发库房）；销售结算单/出库单/财务那几张直发单也要能导（2026-09-11）
      if (type === 'outbill' ? order.mode !== 'out' : (order.mode !== 'out' && order.mode !== 'direct')) {
        return { ok: false, msg: type === 'outbill' ? '只有销售提货单有提货申请单' : '只有销售提货单或直发单可以导销售单据' };
      }
      // 提货申请单是库房放货的凭据——没销售单价就不能导，否则货出了门价格还是空的。
      // salebill/jtoutbill/finrecon 走的是 saleSettleStatus 闸（下面那道），不走这条。
      // 2026-10-16 X06：订正单是负数量的冲账单，不是要发库房的货——不出提货申请单（原来 mode=out 就放行，导出一张负吨数的「提货申请单」，编号还是现算出来的 SJTH-…-003，不是夹具带的）
      if (type === 'outbill' && String(order.correctsCode || '').trim()) {
        return { ok: false, msg: '订正单不出提货申请单（它是冲账用的，没有货要发）' };
      }
      if (type === 'outbill') {
        const noPrice = missingSalePrice(order.items, order.mode);
        if (noPrice) return { ok: false, msg: noPrice };
      }
      // 销售结算单（含 PDF 用的 salebilldata）必须先开单。
      // 单价和吨数是在 api 的 issueSaleBill 那一步定案的；没开就导，
      // 排版函数照样出一张纸——单价空白、吨数还是计划数，抬头却盖着我们公司。
      // 前端也拦了一道，这里是兜底：谁直接 callFunction('export') 都绕不过去。
      if ((type === 'salebill' || type === 'salebilldata' || type === 'jtoutbill' || type === 'finrecon') && order.saleSettleStatus !== 'settled') {
        return { ok: false, msg: '该单尚未开销售结算单，开单后方可导出' };
      }
      if (type === 'outbill') {
        // 提货申请单编号 SJTH-年月-当月序号：按同月提货单的先后现算，
        // 重复导出同一张单算出来的序号一样，不会跳号
        const ymPrefix = String(order.date || '').slice(0, 7);
        // 2026-10-03 A2-4：原来 limit 500，同月过 500 张后序号算错；改按 _id 游标读全（读失败、超二十万条照抛 readDown）
        const rM = { data: await readById('orders', { voided: _.neq(true), mode: 'out', date: _.gte(ymPrefix + '-01').and(_.lte(ymPrefix + '-31')) }, { _id: true, date: true, code: true, correctsCode: true }).catch(readDown) };   // 2026-09-27 71 ★：读失败照抛，不算错序号 / 不说筛不到
        const sameMonth = ((rM && rM.data) || []).filter(function (x) { return !String(x.correctsCode || '').trim(); });   // 2026-10-16 X06：订正单不占提货申请单的序号
        const sorted = sameMonth.slice().sort(function (a, b) {
          const ka = String(a.date || '') + String(a.code || ''), kb = String(b.date || '') + String(b.code || '');
          return ka < kb ? -1 : (ka > kb ? 1 : 0);
        });
        let seq = sorted.findIndex(function (x) { return String(x._id) === String(order._id); }) + 1;
        if (seq <= 0) seq = sorted.length + 1;
        ws = sheetPickupBill(order, seq);
        name = '提货申请单';
      } else if (type === 'salebilldata') {
        // PDF 用：只把排好的数据交给前端去画，版式数据跟 Excel 同源（saleBillHead）
        return { ok: true, data: saleBillHead(order) };
      } else if (type === 'finrecon') {
        // 给财务那张：同一张版式，价格填对应的入库（采购）价——finReconRows 按先进先出实际分到的批取（跨批拆行，取不到标待核）。
        // 马超 2026-09-11：「第四个，给财务那个。价格填的不是销售价，是对应的采购价格」（推翻 09-10 那条「也用销售价」）
        ws = sheetJtOutbill(order, operator, await finReconRows(order), true);
        _tk('sheet生成');
        name = '出库单';   // 名字就叫出库单，不叫对账单（2026-09-02 用户定）
      } else if (type === 'jtoutbill') {
        // 建投格式出库单：跟销售结算单同一批数（saleBillRows），只是版式换成建投那张
        ws = sheetJtOutbill(order, operator);
        name = '出库单';
      } else {
        // 导出即结算：库里的数在 issueSaleBill 那一步就定死了，这里只负责排版
        ws = sheetSaleBill(order);
        name = '销售结算单';
      }
      const wbB = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wbB, ws, name);
      const bufB = writeXlsx(wbB);
      _tk('writeXlsx+withFreeze');
      const codeRaw = type === 'outbill' ? showCode(order) : (order.saleCode || saleCodeOf(showCode(order)));
      const codeTag = (codeRaw || stamp().replace(/-/g, '')) + '-' + BOOK_TAG[inBookOf(order) || SELF_BOOK];   // 问1226：编号后缀这张单所属账本简称（山晋／集采／本部）
      // 出库单和销售结算单是业务员发给客户的，一笔计划一套，名字里带客户和项目才分得清哪笔；
      // 提货申请单是发库房的，库房不关心客户是谁，不加。
      const nameTag = (type === 'jtoutbill' || type === 'salebill' || type === 'finrecon') ? billTag(order) : '';
      // 两张出库单同名会互相覆盖、也分不清哪张是成本价那张，文件名末尾缀一个「-财务」
      const finTag = (type === 'finrecon') ? '-财务-FIFO' : '';   // 问088 L318：文件名带口径（基准价＝FIFO 逐批进价），拿到文件就知道用哪个口径
      const fnB = name + nameTag + '-' + (codeTag || stamp().replace(/-/g, '')) + finTag + '.xlsx';
      const upB = await cloud.uploadFile({ cloudPath: 'export/' + Date.now() + '_' + fnB, fileContent: bufB });
      _tk('cloud.uploadFile');
      const urlB = await finishExport(upB.fileID, fnB, type, byLog);
      _tk('logExport'); _tk('main总耗时', _t0);
      return { ok: true, fileID: upB.fileID, fileName: fnB, url: urlB };
    } else if (type === 'unitrecon') {
      // 2026-10-03 V1-3 甲④：按白名单一列一列建，不是从原表里删列。只出：单号、业务日期、客户、销售吨数、应收、已收、未收、开票状态和金额、结算状态。
      //   金额逐行整数分求和、到分，不取整；不出采购价、成本、毛利、资金成本、批次、供应商、入库时间；应收（销售额）出了，毛利就不出；没有公式、隐藏列、隐藏表，不写文件元数据；
      //   内部寄存单（集采、本部）在 orders 里按 stockOwner 归货主单位取，不按录入人单位；任何一单金额认不出、读不全，整次失败、一份不上传。
      const CT = require('./cents.js');
      const scope = _role === 'admin' ? _adminUnit : unitScopeOf(_u.data[0]);
      if (!scope) return { ok: false, msg: '无权限或不存在' };
      // 审核 10-03 审查员建议：日期坏格式整次拒（不拿坏日期去查）
      // O6：先要求是字符串（数组 ['2026-01-01'] 过得了正则却会原值传下去），再验格式，O7：再验是真实日期（2026-13-45 拒）；之后只用规整过的 ucS / ucE
      if (typeof start !== 'string' || typeof end !== 'string') return { ok: false, msg: '日期格式不对，没导出' };
      const realDay = function (t) { if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return false; const d = new Date(t + 'T00:00:00Z'); return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t; };
      const ucS = start, ucE = end;
      if (!realDay(ucS) || !realDay(ucE) || ucE < ucS) return { ok: false, msg: '日期格式不对，没导出' };
      const rows = [];
      for (const md of ['out', 'direct']) {
        // 问199 庚1：集采、本部（含本部，金额列照留）是内部寄存，按货主取单（运维代录的单 orgUnit 可能为空），不按录入人单位取
        // 问1226：非寄存单位（贸易分公司等）的对账只出山晋自营账的单——录入人单位是本单位、货主却是集采／本部的单归货主那本账（在该单位自己的对账里出），不混进来
        const part = (await fetchByMode(ucS, ucE, md).catch(readDown)).filter(function (o) { return require('./orgunits.js').isConsignUnit(scope) ? String(o.stockOwner || '') === scope : (String(o.orgUnit || '') === scope && inBookOf(o) === ''); });
        part.forEach(function (o) { rows.push(o); });
      }
      rows.sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')) || String(a._id).localeCompare(String(b._id)); });
      if (!rows.length) return { ok: false, msg: '这个日期区间（' + ucS + ' 至 ' + ucE + '）里本单位没有销售单，没导出。' };
      const isConsignScope = scope === '集采分公司' || scope === '物资贸易总部';   // 2026-11-01 问360：本部同集采，去金额列
      if (isConsignScope) {
        // 问363（用户：出库最后必须以闻喜库为准）：对账只列闻喜库已填数的出库单，数量就是闻喜库填的数（填完时已折进单据吨数）；没填的不算出库，不进对账
        const wxDone = function (o) { return o.mode !== 'out' || o.wxStatus === 'kconfirm' || o.wxStatus === 'done' || o.wbConfirmed === true; };
        for (let i = rows.length - 1; i >= 0; i--) { if (!wxDone(rows[i])) rows.splice(i, 1); }
        if (!rows.length) return { ok: false, msg: '这个日期区间（' + ucS + ' 至 ' + ucE + '）里闻喜库还没有填完数的出库单，没导出。' };
      }
      // 问451：集采、本部的出库对账多两列——台账未收（元）、回款状态，出自应收台账（ar_entries）；山晋自营没有台账，不加列
      const AC2 = require('./arcalc.js'), arScope = AC2.AR_UNITS.indexOf(scope) >= 0;
      let arSt = {};
      if (arScope) {
        const arAll = [];
        for (let pg = 0; pg < 200; pg++) { const r = await db.collection('ar_entries').where({ ownerUnit: scope }).orderBy('_id', 'asc').skip(pg * 1000).limit(1000).get(); arAll.push.apply(arAll, r.data || []); if ((r.data || []).length < 1000) break; }
        arSt = AC2.orderStatus(arAll, AC2.ymd(new Date()));
      }
      const body = [], tot = { w: 0, ar: 0, rc: 0, un: 0, arUn: 0, inv: 0 }, invSeen = {};   // 问869-17：inv＝开票金额合计（同一张票只算一次）
      for (const o of rows) {
        const cs = (o.items || []).map(function (it) { return CT.toCents(it && it.saleAmount); });
        const wt = (o.items || []).reduce(function (a, it) { return a + Number((it && it.weight) || 0); }, 0);
        const ar = CT.sumCents(cs);
        if (ar === null || cs.some(function (x) { return x === null; }) || !isFinite(wt)) return { ok: false, msg: '有销售单的金额认不出，整次没导出（单号 ' + (showCode(o) || o._id) + '）' };
        const rc = o.payStatus === 'paid' ? ar : 0;
        const invTotal = o.saleInvoiceStatus === 'invoiced' ? CT.toCents(o.saleInvoiceTotal) : 0;
        if (invTotal === null) return { ok: false, msg: '有销售单的开票金额认不出，整次没导出（单号 ' + (showCode(o) || o._id) + '）' };
        tot.w += wt; tot.ar += ar; tot.rc += rc; tot.un += ar - rc;
        // 问869-17：saleInvoiceTotal 是整张票的价税合计（同 api 销项发票台账口径：同一票号只取第一张单上的、不累加），一票覆盖几张单合计里也只算一次；没票号的单各算各的
        const invNo = String(o.saleInvoiceNo || '').trim();
        if (invTotal > 0 && !(invNo && invSeen[invNo])) { tot.inv += invTotal; if (invNo) invSeen[invNo] = 1; }
        // 客户列下发是有意的：本单位领导对账要认是哪家客户收款；同单位 + 销售口径内，不含采购价 / 成本 / 毛利
        body.push([o.saleCode || showCode(o), o.date || '', CN.whoLabel(o.customerName || o.party, 'guest', o.company), n3(wt), CT.yuanOf(ar), CT.yuanOf(rc), CT.yuanOf(ar - rc),
          o.saleInvoiceStatus === 'invoiced' ? '已开票' : '未开票', CT.yuanOf(invTotal), o.saleSettleStatus === 'settled' ? '已结算' : '未结算']
          .concat(arScope ? (function () { const st = arSt[o.saleCode || showCode(o)] || arSt[showCode(o)]; if (st) tot.arUn += st.leftFen; return st ? [AC2.yuan(st.leftFen), st.status] : ['', '未入账']; })() : []));
      }
      const aoa = [['本单位销售收款对账　' + scope + '　' + ucS + ' 至 ' + ucE + '　导出时间：' + exportTime()],   // 2026-10-16 X12
        ['单号', '业务日期', '客户', '销售数量(吨)', '本单金额(元)', '已到账(元)', '待到账(元)', '开票状态', '开票金额(元)', '结算状态'].concat(arScope ? ['台账未收(元)', '回款状态'] : [])]
        .concat(body).concat([['合计', '', '', n3(tot.w), CT.yuanOf(tot.ar), CT.yuanOf(tot.rc), CT.yuanOf(tot.un), '', CT.yuanOf(tot.inv), ''].concat(arScope ? [AC2.yuan(tot.arUn), ''] : [])]);
      const wsU = decorate(XLSX.utils.aoa_to_sheet(aoa), { hr: 1 });   // 2026-10-16 X09
      const wbU = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wbU, wsU, '销售收款对账');
      const bufU = await withFreeze(writeXlsx(wbU), wbU);
      const fnU = '本单位销售收款对账-' + scope + '-' + ucS + '至' + ucE + '.xlsx';
      const upU = await cloud.uploadFile({ cloudPath: 'export/' + Date.now() + '_' + fnU, fileContent: bufU });
      const urlU = await finishExport(upU.fileID, fnU, type, byLog);
      return { ok: true, fileID: upU.fileID, fileName: fnU, rows: body.length, url: urlU };
    } else if (type === 'inbill') {
      const orders = (await fetchByMode(start, end, 'in')).filter(function (o) { return inDocOwnerOk(o, _role, CSU, BOOKCAN, _u.data[0]) && (!ADMIN_BOOKS || ADMIN_BOOKS.indexOf(inBookOf(o)) >= 0); });   // 问452 漏洞 2；问454 运维按选的单位
      if (ADMIN_BOOKS) {   // 问454：运维一家一页（只出有单的单位；都没单出所选第一家的空表），抬头照本页货主
        const bks = ADMIN_BOOKS.filter(function (bk) { return orders.some(function (o) { return inBookOf(o) === bk; }); });
        sheets = (bks.length ? bks : ADMIN_BOOKS.slice(0, 1)).map(function (bk) { return [sheetInBill(orders.filter(function (o) { return inBookOf(o) === bk; }), bk), bk || SELF_BOOK]; });
        ws = sheets[0][0];
      } else ws = sheetInBill(orders);
      name = '入库单';
    } else if (type === 'pickup') {
      // 按区间批量导，与逐单导同一版式（14 列、逐行车号司机）
      // 2026-09-23 返修 I 顺带（审核：export 各导出按单位 / 按公司过一遍）：分公司 / 科室领导批量导只导本单位的
      // （原来能导全部单位的提货申请单——客户、售价都在上面）
      const orders = (await fetchByMode(start, end, 'out')).filter(function (o) { return (inUnitExt(_role === 'boss' ? unitScopeOf(_u.data[0]) : null, o) || (TRADE2 && String(o.stockOwner || '') === TB2.HQ_UNIT)) && !String(o.correctsCode || '').trim() && (!CSU || String(o.stockOwner || '') === CSU) && (!ADMIN_BOOKS || ADMIN_BOOKS.indexOf(inBookOf(o)) >= 0) && !(_role === 'boss' && !BOOKCAN && !TRADE2 && !CSU && inBookOf(o)); });   // 2026-10-16 X06：订正单不进批量提货申请单；问452c：集采、本部四岗只导本单位的单（缺价闸也只看本家）
      // 批量导也要拦没价的单——跟逐单导同一条闸
      var badCodes = [];
      orders.forEach(function (o) {
        if (missingSalePrice(o.items, o.mode)) badCodes.push(showCode(o) || o._id);
      });
      if (badCodes.length) {
        return { ok: false, msg: '以下提货单有规格没填销售单价，不能导：' + badCodes.join('、')
          + '。请先让业务出定价单、把单价填进来再批量导出。' };
      }
      if (!orders.length) {
        return { ok: false, msg: '这个日期区间（' + start + ' 至 ' + end + '）里没有要发的提货单，没导出。' };
      }
      if (ADMIN_BOOKS) {   // 问1004-10：一家一页，不三家合页
        sheets = ADMIN_BOOKS.filter(function (bk) { return orders.some(function (o) { return inBookOf(o) === bk; }); }).map(function (bk) { return [sheetPickupBatch(orders.filter(function (o) { return inBookOf(o) === bk; })), bk || SELF_BOOK]; });
        ws = sheets[0][0];
      } else ws = sheetPickupBatch(orders);
      name = '提货申请单';
    } else if (type === 'arrival') {
      const noticeNo = String(event.noticeNo || '').trim();
      let orders, aStart = start, aEnd = end;
      if (noticeNo) {
        // 导入完成页直接来的：按这一批的到货通知单号抓同号入库单，日期取这批最早/最晚
        // 2026-10-03 A2-4：原来 limit 500 静默截断；改按 _id 游标读全后按日期排（读失败、超二十万条照抛 readDown）
        const rN = { data: (await readById('orders', { voided: _.neq(true), mode: 'in', noticeNo: noticeNo }).catch(readDown)).sort(function (a, b) { const x = String(a.date || ''), y = String(b.date || ''); return x < y ? -1 : (x > y ? 1 : (String(a._id) < String(b._id) ? -1 : 1)); }) };   // 2026-09-27 71 ★：读失败照抛，不算错序号 / 不说筛不到
        orders = ((rN && rN.data) || []).filter(function (o) { return inDocOwnerOk(o, _role, CSU, BOOKCAN, _u.data[0]) && (!ADMIN_BOOKS || ADMIN_BOOKS.indexOf(inBookOf(o)) >= 0); });   // 问452 漏洞 2：别家的单号与不存在同一句；问454 运维按选的单位
        if (!orders.length) return { ok: false, msg: '这个到货通知单号下没有入库单：' + noticeNo };
        aStart = orders[0].date || start;
        aEnd = orders[orders.length - 1].date || end;
        fileTag = noticeNo;
      } else {
        orders = (await fetchByMode(start, end, 'in')).filter(function (o) { return inDocOwnerOk(o, _role, CSU, BOOKCAN, _u.data[0]) && (!ADMIN_BOOKS || ADMIN_BOOKS.indexOf(inBookOf(o)) >= 0); });   // 问452 漏洞 2；问454 运维按选的单位
      }
      // 马超 2026-09-13：「到货通知单没有内容」——按业务日期（建龙发货日）筛不到单时，
      // 原来照样出一张只有表头和「合计 0」的空表，发给库房就是一张废纸。
      // 现在筛不到就不出表，并告诉他还没导的那几张在哪几天。
      if (!orders.length) {
        const rP = await db.collection('orders')
          .where({ voided: _.neq(true), mode: 'in', arrivalExported: _.neq(true) })
          .orderBy('date', 'desc').limit(50).get().catch(readDown);   // 2026-09-27 71：读失败不说「没有没导的」
        const pend = ((rP && rP.data) || []).filter(function (o) { return inDocOwnerOk(o, _role, CSU, BOOKCAN, _u.data[0]) && (!ADMIN_BOOKS || ADMIN_BOOKS.indexOf(inBookOf(o)) >= 0); });   // 问452：没导的日子也只数本单位的；问454 运维按选的单位
        const days = {};
        pend.forEach(function (o) { const d = String(o.date || ''); if (d) days[d] = (days[d] || 0) + 1; });
        const ks = Object.keys(days).sort().reverse().slice(0, 5);
        return { ok: false, msg: ks.length
          ? ('这个日期区间（' + start + ' 至 ' + end + '）里没有入库单，没导出。'
             + '还没导到货通知单的在：' + ks.map(function (d) { return d + '（' + days[d] + ' 张）'; }).join('、')
             + '。入库单的日期是建龙的发货日，不是导入那天。')
          : ('这个日期区间（' + start + ' 至 ' + end + '）里没有入库单，没导出。') };
      }
      if (ADMIN_BOOKS) {   // 问454：运维一家一页，客户名称照本页货主（不把集采、本部的货写成山晋）
        sheets = ADMIN_BOOKS.filter(function (bk) { return orders.some(function (o) { return inBookOf(o) === bk; }); })
          .map(function (bk) { return [sheetForm(type, orders.filter(function (o) { return inBookOf(o) === bk; }), aStart, aEnd, noticeNo, bk), bk || SELF_BOOK]; });
        ws = sheets[0][0];
      } else ws = sheetForm(type, orders, aStart, aEnd, noticeNo);
      name = '到货通知单';
      // C-34（2026-09-11）：导过就打戳，库管「我的待办」里「到货通知单还没导出」这一类靠它消掉。
      // 打戳失败不拦导出——纸已经出来了，大不了待办多挂一会儿。
      const aIds = orders.filter(function (o) { return o.arrivalExported !== true; })
        .map(function (o) { return o._id; });
      // 2026-09-25 审核 5f F6（preflight【五十五】扩到 export 扫出来的）：打戳也是写点，带 rev
      for (let k = 0; k < aIds.length; k += 100) {
        await db.collection('orders').where({ _id: _.in(aIds.slice(k, k + 100)) })
          .update({ data: { rev: _.inc(1), arrivalExported: true, arrivalExportedAt: db.serverDate() } })
          .catch(function () {});
      }
    } else if (type === 'listx') {
      // 2026-10-15 E04：列表页导出。第二道闸按岗位放行；数据从 api 的同名读接口以本人身份取（范围、隔离、不看钱都由它划），这里不自己查库
      const LX = require('./listx.js');
      const kind = typeof event.kind === 'string' ? event.kind : '';
      if (!LX.allowed(kind, _role)) return { ok: false, msg: '无权限或不存在' };
      const lxApi = async function (action, data) {
        const r = await ITK.callAs(cloud, db, 'api', Object.assign({}, data, { action: action, _fv: 2 }), _openid);
        const res = (r && r.result) || {};
        if (!res.ok) throw new Error(String(res.msg || '读取失败'));
        return res.data;
      };
      // 问894续H4：业务经理手里只有自己的出库，在库成本不能按吨比例缩放——这里按全库（山晋自营账本）先进先出算好交给 listx，listx 只在吨数对得上时采信
      let bookRem = null, bookPool = null;
      if (kind === 'inventory') {
        // 问1299-07：三本账同一套成本、库龄列——集采、本部的人按本家账，运维点名哪本（event.unit→CSU）就按哪本，其余自营
        const bkx = CSU || '';   // CSU＝集采／本部本家账，运维点名某账时 event.unit 已落到 CSU（2527 行）
        const own = (await loadOrdersTo(stamp())).filter(function (o) { return o && String(o.stockOwner || '') === bkx; });
        bookPool = PRICE.stockLayers(own, await loadPrices(), undefined, bkx);   // 问1093-06 退回一：全库先进先出剩余层，库存表按批次列入库日／单号／采购价／库龄（listx 只在吨数对得上时采信）
        if (_role === 'sales') bookRem = PRICE.stockShape(bookPool);
      }
      const lx = await LX.build(kind, event, { api: lxApi, role: _role, PRICE: PRICE, specKey: specKey, normSpec: normSpecX, today: stamp(), bookRem: bookRem, bookPool: bookPool });
      ws = listxSheet(lx, kind);   // 2026-10-16 X09～X12
      if (Array.isArray(lx.bk) && lx.bk.length === (lx.rows || []).length) {   // 问1004-84：同一份里出现多本账＝一本一页，页内不出合计
        const bks = [];
        lx.bk.forEach(function (b) { if (bks.indexOf(b) < 0) bks.push(b); });
        if (bks.length > 1) {
          sheets = bks.map(function (b) { return [listxSheet(Object.assign({}, lx, { rows: lx.rows.filter(function (r, i) { return lx.bk[i] === b; }) }), null), b || SELF_BOOK]; });
          ws = sheets[0][0];
        }
      }
      name = lx.name;
    } else {
      // 物采只看进货流水（同 api flowModes）：出库行带客户与售价，不给物采
      const salesOwner = _role === 'sales'
        ? { openids: [_openid, String(_u.data[0].oldOpenid || '')].concat(Array.isArray(_u.data[0].retiredOpenids) ? _u.data[0].retiredOpenids : []).filter(Boolean), name: operator.trim(), inbound: require('./orgunits.js').isFullUnit(String(_u.data[0].orgUnit || '')) }   // 2026-10-10 G1 inbound；2026-09-26 审核 5cu 53b ①：换绑退役的旧微信也算本人
        : null;
      const PKC = pickColsAllowed(_role, _u.data[0], CSU, NOMONEY) ? { provider: flowPickProvider || makeFlowPickReal() } : null;   // 问774c：provider 由 planpick 并入后接上（见 setFlowPickProvider）
      if (ADMIN_BOOKS) {   // 问454：运维一家一页，抬头各照本页单位
        sheets = [];
        for (const bk of ADMIN_BOOKS) sheets.push([await sheetFlow(start, end, operator, _role === 'purchase' ? ['in'] : null, null, null, NOMONEY, { cust: event.cust, spec: event.spec }, false, bk, PKC), bk || SELF_BOOK]);   // 问1081-17：物采多本账路径也只导入库行，同下面单本路径，不带出库／直发行的客户名与售价
        ws = sheets[0][0];
      } else
      ws = await sheetFlow(start, end, operator, _role === 'purchase' ? ['in'] : null, salesOwner, unitScopeOf(_u.data[0]), NOMONEY, { cust: event.cust, spec: event.spec }, false, CSU, PKC);   // 问774c：PKC 只有能看成本的岗位才非空；问736：业务经理流水也给进价（行范围仍由 CSU／salesOwner 钉死）   // 问452：原来只给集采，本部漏成自营   // 2026-09-23 待办 1.7；2026-10-15 E03 客户、规格收窄
      name = '出入库流水表';
    }

    const isLF = name === '库存台账' || name === '出入库流水表';   // 按实际走到的分支认（未知 type 落到流水分支也算，不能靠 type 字面绕过）
    if (NOMONEY && isLF) {   // 问869-16：没有金额权限的岗位，台账、流水含钱的列整列不出（不再留空列）；多页的每一页都删
      ws = csDropMoneyCols(ws);
      if (sheets) sheets = sheets.map(function (sh) { return [csDropMoneyCols(sh[0]), sh[1]]; });
    }
    // 问869-12：流水、台账一行数据都没有，不上传空表，回「这段时间没有数据」
    const dsh = sheets ? sheets.map(function (x) { return dataRowsOf(x[0]); }) : [dataRowsOf(ws)];
    const dataN = dsh.some(function (x) { return x === null; }) ? null : dsh.reduce(function (a, x) { return a + x; }, 0);
    if (dataN === 0 && isLF) return { ok: false, msg: '这段时间没有数据' };
    const wb = XLSX.utils.book_new();
    if (sheets) sheets.forEach(function (sh) { XLSX.utils.book_append_sheet(wb, sh[0], safeSheet(name + '-' + sh[1])); });   // 问454：运维多页
    else XLSX.utils.book_append_sheet(wb, ws, safeSheet(name));   // 问869-X2：页名去非法字符、截 31 字，原先车牌带「/」或过长会报错被吞成「导出失败」
    // 2026-10-19 问088 L075：问 AI 里一句话导出带「出处」页（表名＋数据截至）；只有 AI 传 withSrc 才加，其余导出一字不变
    if (event.withSrc === true) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['出处', '数据截至'], [name, new Date(Date.now() + 8 * 3600000).toISOString().replace('T', ' ').slice(0, 16)]]), '出处');
    // 问1226-11：问 AI 导出的表头带账本名（自营／集采／本部）。只认 ai 传来的 bookTag 白名单；每页 A1 标题后补「（X账）」，没有标题格的页不动
    if (event.withSrc === true && ['自营', '集采', '本部'].indexOf(event.bookTag) >= 0) {
      wb.SheetNames.forEach(function (sn) { if (sn === '出处') return; const c = wb.Sheets[sn] && wb.Sheets[sn].A1; if (c && c.t === 's' && c.v && String(c.v).indexOf('账）') < 0) c.v = String(c.v) + '（' + event.bookTag + '账）'; });
    }
    const buf = await withFreeze(writeXlsx(wb), wb);   // 2026-10-16 X09：冻结首部表头

    // 按日单据用业务日期命名，月度表用制表日期
    const dtag = (type === 'pickup' || type === 'arrival') ? String(start).replace(/-/g, '') : stamp().replace(/-/g, '');
    // 2026-09-24 审核：批次价格涨跌是领导看的经营数据，不挂「闻喜库-」前缀，改「经营报告-批次价格涨跌-起止」
    // 问1226：按账本出的表（台账、流水、收发存、入库单、到货通知单、提货申请单、装订清单）文件名带账本简称——多本账一本一页时按页序列出各本；客户存货通知单、批次涨跌、结算对账表、应收、列表导出另有口径不加
    const bkTag = ['custstocknotice', 'batchpnl', 'settle', 'ar', 'listx'].indexOf(type) >= 0 ? '' : (sheets ? sheets.map(function (sh) { return BOOK_TAG[sh[1]] || ''; }).filter(Boolean).join('、') : (BOOK_TAG[CSU || SELF_BOOK] || ''));
    const fileName = (type === 'batchpnl' ? '经营报告' : type === 'listx' ? '厂边库' : WH) + '-' + safeFile(name) + (bkTag ? '-' + bkTag : '') + '-' + (fileTag || dtag) + '.xlsx';
    const up = await cloud.uploadFile({
      cloudPath: 'export/' + Date.now() + '_' + fileName,
      fileContent: buf
    });
    if (type === 'custstocknotice') {
      // 2026-09-24 第 6 批 D2：多车申请同一份文件写到各车（各车版本表都是第 1 版）
      for (const sid of (event.__csCars || []).filter(function (x) { return x !== String(event.jobId || ''); })) {
        const m2 = (event.__csMeta || {})[sid] || {}, sc = m2.scene;   // D16 / D5：每车各一个扫码码、核验码（同一版重生成沿用）
        await db.collection('customer_stock_jobs').where({ _id: sid, status: 'keeper_export' }).update({ data: {
          rev: _.inc(1),
          noticeGenerated: true, noticeFileID: up.fileID, noticeFileName: fileName, noticeGeneratedBy: byLog, noticeGeneratedAt: db.serverDate(), noticeVer: 1, noticeCode: m2.code, noticeCars: (event.__csCars || []).length, notices: [{ ver: 1, status: 'active', fileID: up.fileID, fileName: fileName, by: byLog, at: new Date(), scene: sc, code: m2.code }], qrScene: sc } }).catch(function () {});
      }
      // 2026-09-24 第 5 批 F6 3-1：写版本表。第 1 版（待库管导出）照旧写 noticeFileID；第 2 版起记 draft，不动当前版的 noticeFileID（导出新版时才换）
      const rj = await db.collection('customer_stock_jobs').doc(String(event.jobId || '')).get().catch(absentNull);
      const jj = (rj && rj.data) || {};
      const ns = (Array.isArray(jj.notices) ? jj.notices : []).filter(function (n) { return n && n.status !== 'draft'; });
      const mt = (event.__csMeta || {})[String(event.jobId || '')] || {};
      const ent = { fileID: up.fileID, fileName: fileName, by: byLog, at: new Date(), scene: mt.scene, code: mt.code };   // 2026-09-24 第 8 批 D5 / D16：这一版的扫码码、核验码（同一版重生成沿用）
      const data = jj.status === 'keeper_export'
        ? { noticeGenerated: true, noticeFileID: up.fileID, noticeFileName: fileName, noticeGeneratedBy: byLog, noticeGeneratedAt: db.serverDate(), noticeVer: 1, noticeCode: mt.code, noticeCars: (event.__csCars || [String(event.jobId || '')]).length, notices: [Object.assign({ ver: 1, status: 'active' }, ent)], qrScene: ent.scene }
        : { notices: ns.concat([Object.assign({ ver: (ns.length ? Math.max.apply(null, ns.map(function (n) { return Number(n.ver || 1); })) : 1) + 1, status: 'draft' }, ent)]) };
      // 2026-09-25 审核 5f F6：生成通知单也加 rev（原来说「不加」审核不认），where 锁住读到的版本（老单没 rev 按「没有这个字段」锁），新版本号回给前端，「转闻喜库」接着用它
      const r0 = event.__csRev0;
      const wu = await db.collection('customer_stock_jobs').where({ _id: String(event.jobId || ''), status: jj.status, rev: r0 === null || r0 === undefined ? _.exists(false) : r0 }).update({ data: Object.assign({ rev: _.inc(1) }, data) });
      if (!wu || !wu.stats || !wu.stats.updated) return { ok: false, msg: '这张单刚被改过，请刷新' };
      event.__csRev1 = Number(r0 || 0) + 1;
    }
    const urlG = await finishExport(up.fileID, fileName, type, byLog);

    // 2026-09-25 审核 5f F6：客户存货通知单回新版本号 rev
    // 2026-10-16 E01：加性回「行数」（表里除表头外的行数，供问 AI 的文件卡显示；其它版式带标题 / 合计行时是近似数）。旧调用方不看这个字段，不受影响
    let rowsN = dataN;   // 问869-12：行数＝数据行（不含标题、表头、合计）；没有表头可认时才退回整表口径
    if (rowsN === null) try { const rg = ws && ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']) : null; rowsN = rg ? Math.max(0, rg.e.r - rg.s.r) : null; } catch (e2) { rowsN = null; }
    return type === 'custstocknotice' ? { ok: true, fileID: up.fileID, fileName: fileName, rev: event.__csRev1, url: urlG } : { ok: true, fileID: up.fileID, fileName: fileName, rows: rowsN, url: urlG };
  } catch (e) {
    console.error(e);
    // 业务上的拒绝都在上面 return 了人话；走到这里的是意外（数据库、存储报错），英文原文别弹给用户
    const m = String((e && e.message) || e || '');
    return { ok: false, msg: /[\u4e00-\u9fa5]/.test(m) ? m : '导出失败，请稍后重试' };
  }
};

exports._t = Object.assign(exports._t || {}, { cleanSettle: cleanSettle, sheetLedger: sheetLedger, pickColsAllowed: pickColsAllowed, setFlowPickProvider: setFlowPickProvider, fmtYuanFen: fmtYuanFen, decorate: decorate, injectFreeze: injectFreeze, listxSheet: listxSheet, safeSheet: safeSheet, isCoilRow: isCoilRow, cnMoney: cnMoney, saleSettleOf: saleSettleOf, sheetFlow: sheetFlow, sheetJtOutbill: sheetJtOutbill, finReconSplit: finReconSplit, sheetPickupBill: sheetPickupBill, sheetInBill: sheetInBill, sheetSaleBill: sheetSaleBill, pickupRowsOf: pickupRowsOf, sfcRows: sfcRows, sheetSfc: sheetSfc, binderRows: binderRows, sheetBinder: sheetBinder, editedNote: editedNote, stamp: stamp, zipStore: zipStore });
