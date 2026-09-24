// 结算单解析与对账
// action = 'parse'  上传的结算单拆开，和我方单据比对，只返回结果不写库
// action = 'apply'  把确认过的比对结果回填到我方单据
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const XLSX = require('xlsx');
const AdmZip = require('adm-zip');
// 封账线：与 miniprogram/utils/settlelock.js、api.settleFrozen 同口径（本文件是小程序那份的逐字镜像，preflight 第十二项盯着）
const { settleFrozen, SETTLE_LOCK_BEFORE } = require('./settlelock.js');
// 2026-09-24 定价技术修正 16：金额到分，与 utils/price.js 的 r2 逐字同一公式（先消浮点尾巴再进位；本函数不带 price.js 镜像，只抄这一行）
function money2(n) { const v = Number(n) || 0; return Math.round(Number((Math.abs(v) * 100).toPrecision(12))) / 100 * (v < 0 ? -1 : 1); }
const db = cloud.database();
const _ = db.command;

const COUNTERS = 'counters';
// 与 api 保持同一套规则：出库单号 ＝ 提货单号 SJTH-YYYYMM-NNN（2026-08-27 用户定）。
// 两个云函数都会发号，规则不一致就会发出两种格式的号、还可能撞号。
const CODE_PREFIX = { in: 'RK', out: 'SJTH-', direct: 'ZF' };
const CODE_BY_MONTH = { out: true };
// 单据编号：独立 counters 集合 + 事务原子取号，杜绝并发撞号（口径同 api，见 api/index.js nextCode）。
// counters 存在 → 只走事务（失败重试；仍失败报错让用户重试，绝不退回 count()+1 以免发重号）；
// counters 确实不存在 → 全程 count()+1，各实例一致。只有「集合不存在」错误才切 count()+1。
let _countersExists = null;
function _looksAbsent(e) {
  const s = String((e && (e.errMsg || e.message)) || e || '');
  // counters 的 key 按天分，每天第一次取号那个「文档」必然不存在，而它的报错文案里也有 not exist。
  // 原来会被误判成「集合不存在」→ 热实例把 _countersExists 永久置 false → 这个实例从此走 count()+1，
  // 而 api 那边仍在用原子计数器：两套口径并行发号，必然撞号。只认集合级信号。
  if (/document|文档/i.test(s)) return false;
  return /collection.*not exist|502005|COLLECTION_NOT_EXIST|集合不存在/i.test(s);
}
async function nextCode(mode, dateYMD) {
  const prefix = CODE_PREFIX[mode] || 'DJ';
  const ymd = String(dateYMD);
  const byMonth = CODE_BY_MONTH[mode] === true;
  const day = byMonth ? ymd.slice(0, 7).replace(/-/g, '') : ymd.replace(/-/g, '');
  const key = prefix.replace(/-+$/, '') + '-' + day;
  // 与 api 的 nextCode 逐字同一套：按「本月前缀下已有的最大序号 +1」取号，
  // 不按日期区间 count——作废或手工补录过的单会让 count 小于实际号，一发就撞。
  const seqNow = async () => {
    const pre = prefix + day + '-';
    // 三样取最大，缺一不可：
    //   1) code 里已发的号——正常情况只看它就够；
    //   2) ticketNo 里的号——换号规则之前建的单，code 还是老的 CK…，
    //      但提货单号那栏填的已经是 SJTH-…，那些号在纸质单上真发出去了，不能再发一次；
    //   3) 本月出库单张数——兜底。上面两栏都没填的历史单同样占着「当月第几批」的位子，
    //      不数进来的话新单会从 001 重发，直接跟手里的纸质单撞号。
    // 只增不减：宁可跳号，也绝不重号。
    const r = await db.collection('orders').where({ mode: mode })
      .orderBy('code', 'desc').limit(200).field({ code: true, ticketNo: true, date: true }).get();
    const ym = ymd.slice(0, 7);
    let mx = 0, cnt = 0;
    (r.data || []).forEach(x => {
      if (String(x.date || '').slice(0, 7) === ym) cnt++;
      [x.code, x.ticketNo].forEach(v => {
        const c = String(v || '');
        if (c.indexOf(pre) === 0) {
          const n = Number(c.slice(pre.length));
          if (n > mx) mx = n;
        }
      });
    });
    return Math.max(mx, cnt);
  };
  const baseCount = async () => byMonth
    ? await seqNow()
    : ((await db.collection('orders').where({ mode: mode, date: ymd }).count()).total || 0);
  const countWay = async () => {
    return prefix + day + '-' + String((await baseCount()) + 1).padStart(3, '0');
  };
  const raw = await _nextCodeRaw(key, prefix, day, baseCount, countWay);
  // settle nextCode 撞号查重：撞了就跳号重试，最多 5 次（2026-09-21 重号修复，同 api nextCode）
  // ⚠ 注意：settle 和 api 是两个独立云函数，各有各的 _countersExists 缓存，却写同一个 orders 集合。
  // counters 不存在时两边都走 count()+1 → 跨函数撞号窗口约秒级。本循环只能挡住「对方已写完」的情况，
  // 把窗口从秒级收到毫秒级。彻底根治要靠建好 counters 集合（事务原子取号，跨函数共享序号）。
  let code = raw;
  for (let dup = 0; dup < 5; dup++) {
    const hit = await db.collection('orders').where(_.or([{ code: code }, { ticketNo: code }]))
      .field({ _id: true }).limit(1).get().catch(function () { return { data: [] }; });
    if (!hit.data || !hit.data.length) return code;
    console.warn('nextCode 撞号 ' + code + '，跳号重试');
    var m = /-(\d{3,})$/.exec(code);
    var next = m ? Number(m[1]) + 1 : (await baseCount()) + 1;
    code = prefix + day + '-' + String(next).padStart(3, '0');
  }
  throw new Error('单号连续 5 次撞号（' + raw + '），请联系运维检查 counters 集合');
}
async function _nextCodeRaw(key, prefix, day, baseCount, countWay) {
  if (_countersExists === false) return countWay();
  try {
    const seed = await db.collection(COUNTERS).doc(key).get().catch(e => { if (_looksAbsent(e)) throw e; return null; });
    if (!seed || !seed.data) {
      await db.collection(COUNTERS).add({ data: { _id: key, seq: (await baseCount()) } }).catch(e => { if (_looksAbsent(e)) throw e; });
    }
    _countersExists = true;
    let lastErr;
    for (let i = 0; i < 4; i++) {
      try {
        const seq = await db.runTransaction(async t => {
          const d = await t.collection(COUNTERS).doc(key).get();
          const cur = Number((d.data && d.data.seq) || 0);
          await t.collection(COUNTERS).doc(key).update({ data: { seq: cur + 1 } });
          return cur + 1;
        });
        return prefix + day + '-' + String(seq).padStart(3, '0');
      } catch (e) { lastErr = e; if (_looksAbsent(e)) { _countersExists = false; return countWay(); } }
    }
    console.error('取号事务多次失败', key, lastErr);
    throw new Error('系统繁忙，取号失败，请重试');
  } catch (e) {
    if (_looksAbsent(e)) { _countersExists = false; return countWay(); }
    throw e;
  }
}

// 到货通知单号 DH-YYYYMM-NNN：一批建龙发货表导入 = 一张到货通知单 = 一个号，
// 盖到这一批每张入库单上，导出通知单时按它归拢。规则同月度号：只增不减、事务防并发撞号。
// 它不是单据类型（不挂 mode），种子从入库单 noticeNo 里取本月最大值。
async function nextNoticeNo(dateYMD) {
  const mon = String(dateYMD).slice(0, 7).replace(/-/g, '');   // YYYYMM
  const pre = 'DH-' + mon + '-';
  const key = 'DH-' + mon;
  const seqNow = async () => {
    const r = await db.collection('orders').where({ mode: 'in' })
      .orderBy('createTime', 'desc').limit(500).field({ noticeNo: true }).get();
    let mx = 0;
    (r.data || []).forEach(x => {
      const c = String(x.noticeNo || '');
      if (c.indexOf(pre) === 0) { const n = Number(c.slice(pre.length)); if (n > mx) mx = n; }
    });
    return mx;
  };
  const countWay = async () => pre + String((await seqNow()) + 1).padStart(3, '0');
  var raw;
  if (_countersExists === false) { raw = await countWay(); }
  else {
    try {
      const seed = await db.collection(COUNTERS).doc(key).get().catch(e => { if (_looksAbsent(e)) throw e; return null; });
      if (!seed || !seed.data) {
        await db.collection(COUNTERS).add({ data: { _id: key, seq: (await seqNow()) } }).catch(e => { if (_looksAbsent(e)) throw e; });
      }
      _countersExists = true;
      let lastErr; var got = null;
      for (let i = 0; i < 4; i++) {
        try {
          got = await db.runTransaction(async t => {
            const d = await t.collection(COUNTERS).doc(key).get();
            const curSeq = Number((d.data && d.data.seq) || 0);
            await t.collection(COUNTERS).doc(key).update({ data: { seq: curSeq + 1 } });
            return curSeq + 1;
          });
          break;
        } catch (e) { lastErr = e; if (_looksAbsent(e)) { _countersExists = false; got = null; break; } }
      }
      if (got) raw = pre + String(got).padStart(3, '0');
      else if (_countersExists === false) raw = await countWay();
      else { console.error('到货通知单取号事务多次失败', key, lastErr); throw new Error('系统繁忙，取号失败，请重试'); }
    } catch (e) {
      if (_looksAbsent(e)) { _countersExists = false; raw = await countWay(); }
      else throw e;
    }
  }
  // 查重+跳号：同 nextCode（2026-09-21 重号修复）
  // ⚠ 跨函数残余风险同上——settle 和 api 各自查重能挡住大部分，彻底根治靠 counters 集合。
  var code = raw;
  for (var dup = 0; dup < 5; dup++) {
    var hit = await db.collection('orders').where({ noticeNo: code })
      .field({ _id: true }).limit(1).get().catch(function () { return { data: [] }; });
    if (!hit.data || !hit.data.length) return code;
    console.warn('settle nextNoticeNo 撞号 ' + code + '，跳号重试');
    var m = /-(\d{3,})$/.exec(code);
    var next = m ? Number(m[1]) + 1 : (await seqNow()) + 1;
    code = pre + String(next).padStart(3, '0');
  }
  throw new Error('到货通知单号连续 5 次撞号（' + raw + '），请联系运维检查 counters 集合');
}

// 规格归一化：结算单里的Ф是西里尔字母，我们打的Φ是希腊字母，
// 长得一样编码不同，不统一一条都对不上
function normSpec(s) {
  if (s === null || s === undefined) return '';
  return String(s)
    // 全角→半角、西里尔 х 当乘号：与 miniprogram/utils/specs.js 同一套（2026-09-02 通篇查：
    // 前端加了这两条，服务端三份都没跟，「Φ３２×１２０００」「Φ32х12000」入库后看板/台账多一档）
    .replace(/[\uFF01-\uFF5E]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
    .replace(/[ФΦφфΦ⌀∅]/g, 'Φ')
    .replace(/[×xXхХ*]/g, '×')
    .replace(/\s/g, '')
    .replace(/mm$/i, '')
    .toUpperCase();
}

function pad(n) { return String(n).padStart(2, '0'); }

// 日期可能是 Date、'2026-08-09'、'2026/8/9'、或 Excel 的序列号
function toYMD(v) {
  if (v === null || v === undefined || v === '') return '';
  if (v instanceof Date) {
    return v.getFullYear() + '-' + pad(v.getMonth() + 1) + '-' + pad(v.getDate());
  }
  if (typeof v === 'number') {
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  const s = String(v).trim().replace(/\//g, '-');
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return s;
  // 真日期校验：2026-00-08、2026-13-45 这类形状合法的假日期一律不认，返回空串。
  // 下游的 ^\d{4}-\d{2}-\d{2}$ 闸门只查形状拦不住它们，写进 orders.date 后
  // 按日期区间的台账/流水/报表一条都查不到，库存却算得到——有货无账。
  const yy = Number(m[1]), mo = Number(m[2]), da = Number(m[3]);
  const d = new Date(Date.UTC(yy, mo - 1, da));
  if (d.getUTCFullYear() !== yy || d.getUTCMonth() !== mo - 1 || d.getUTCDate() !== da) return '';
  return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
}

function num(v) {
  let s = String(v === null || v === undefined ? '' : v);
  // 全角数字/逗号/句点/减号先归一，否则文本单元格里的全角字符会被当成 NaN→0（金额、数量凭空丢失）
  s = s.replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xFEE0))
       .replace(/[，]/g, '')
       .replace(/[．。]/g, '.')
       .replace(/[－–—−]/g, '-')
       .replace(/[,\s]/g, '');
  const n = Number(s);
  return isNaN(n) ? 0 : n;
}

// 北京日期（云函数跑在 UTC，直接 new Date() 取日期在深夜会差一天）
function beijingYMD() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}

// 没销售单价，不许出单（2026-09-02 用户定，硬口径）。
// 与 api/index.js 的 missingSalePrice 逐字一致——两份分叉就等于留了一扇后门，
// 从这条导入路进来的单照样能没有价（wbRequired 那个戳当初就漏过这条路）。
// 起因见 api 那份注释：山西立昂 8-31 那车 37.678 吨，发了货、系统里没有价。
function missingSalePrice(items, mode) {
  if (mode !== 'out' && mode !== 'direct') return '';
  const bad = [];
  (items || []).forEach(function (it) {
    if (!(Number(it.weight || 0) > 0)) return;
    if (Number(it.salePrice || 0) > 0) return;
    const sp = String(it.spec || '');
    if (bad.indexOf(sp) < 0) bad.push(sp);
  });
  if (!bad.length) return '';
  return (mode === 'direct' ? '直发单' : '提货单') + '不能没有销售单价：'
    + bad.join('、') + ' 这 ' + bad.length + ' 个规格还没有价。'
    + '请先让业务出定价单、把单价填进来再提交——系统不会替你估价。';
}

function normTruck(s) {
  return String(s || '').replace(/\s/g, '').toUpperCase();
}

// 操作日志（2026-08-30 用户定：每一步操作都要留痕）。
// 批量导入、发票认领这类动作要么不落在某一张单上，要么一次动好几张，
// 挂不到单据的 logs 里，统一进 oplogs，跟 api 那边同一张表、同一套字段。
// 写失败一律吞掉——留痕重要，但不能因为它没写成就让人干不了活。
async function oplog(name, role, act, note) {
  try {
    await db.collection('oplogs').add({ data: {
      t: new Date(), ymd: beijingYMD(),
      by: String(name || ''), byRole: String(role || ''),
      act: String(act || ''), note: String(note || '')
    } });
  } catch (err) { console.error('操作日志写入失败（不影响主流程）', act, err && err.message); }
}

// 上传的常常是图片/PDF。先看文件头几个字节，不是表格就当场返回中文提示，
// 别把图片喂给 xlsx——既避免英文报错泄露，也省掉那段白耗的解析时间。
function assertSpreadsheet(buf) {
  if (!buf || buf.length < 4) {
    throw new Error('文件为空或已损坏，请重新上传有效的表格文件（.xlsx/.xls）。');
  }
  const b = buf;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) {
    throw new Error('上传的是图片文件（PNG），不是表格。请上传建龙导出的 Excel 表格（.xlsx/.xls）。');
  }
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) {
    throw new Error('上传的是图片文件（JPG），不是表格。请上传建龙导出的 Excel 表格（.xlsx/.xls）。');
  }
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) {
    throw new Error('上传的是图片文件（GIF），不是表格。请上传建龙导出的 Excel 表格（.xlsx/.xls）。');
  }
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) {
    throw new Error('上传的是 PDF 文件，不是表格。请上传建龙导出的 Excel 表格（.xlsx/.xls）。');
  }
  // xlsx/xlsm 是 zip（PK，0x50 0x4B）；老 xls 是 0xD0 0xCF；csv 是纯文本——都放行
}

// ---------- 解析 ----------
// 结算单列位置各版本会差一两列（建投版多了「厂家/单位」，序号在或不在），
// 所以不认死列号，改成按表头文字定位。表头行=同时出现「规格」「数量」「车牌/发货通知单号」的那一行。
function findHeaderRow(raw) {
  for (let i = 0; i < Math.min(raw.length, 15); i++) {
    const j = (raw[i] || []).join('|');
    if (j.indexOf('规格') >= 0 && j.indexOf('数量') >= 0 &&
        (j.indexOf('车牌') >= 0 || j.indexOf('发货通知单号') >= 0)) return i;
  }
  return -1;
}
// 「标准单价」「金额」各跨含税/不含税两列，用子表头行认哪列是不含税
function pairTaxCols(H, H2, baseCol) {
  if (baseCol < 0) return [-1, -1];
  // 「标准单价」「金额」各跨含税/不含税两列，判据只有一个：哪一列写了「不含税」三个字。
  // 这三个字可能写在真表头 H 里（单表头行的表），也可能写在子表头行 H2 里（合并单元格的表），
  // 所以两行都要看。不要去猜「H2 是不是子表头」——
  //   · 猜错一次就整体互换，一车差一个税点；
  //   · 判据不管怎么写都会被子表头里的税率数字、纯空格单元格之类打穿。
  // 数据行不会写「含税/不含税」这几个字，所以直接找字就够了，不需要任何启发式。
  const has = (c, kw) => {
    const a = String((H || [])[c] || ''), b = String((H2 || [])[c] || '');
    return a.indexOf(kw) >= 0 || b.indexOf(kw) >= 0;
  };
  let taxCol = baseCol, noTaxCol = baseCol + 1;
  if (has(baseCol, '不含税'))          { noTaxCol = baseCol; taxCol = baseCol + 1; }
  else if (has(baseCol + 1, '不含税')) { taxCol = baseCol; noTaxCol = baseCol + 1; }
  else if (has(baseCol, '含税'))       { taxCol = baseCol; noTaxCol = baseCol + 1; }
  else if (has(baseCol + 1, '含税'))   { noTaxCol = baseCol; taxCol = baseCol + 1; }
  return [taxCol, noTaxCol];
}

function parseSheetRows(raw) {
  const hr = findHeaderRow(raw);
  if (hr < 0) return [];
  const H = (raw[hr] || []).map(x => String(x || ''));
  const H2 = (raw[hr + 1] || []).map(x => String(x || ''));
  const specC = colIndex(H, ['规格']), qtyC = colIndex(H, ['数量']), truckC = colIndex(H, ['车牌']);
  const dateC = colIndex(H, ['发货日', '发货日期']), ticketC = colIndex(H, ['发货通知单号', '通知单号']);
  const productC = colIndex(H, ['产品名称', '品名', '产品']), gradeC = colIndex(H, ['材质']), projectC = colIndex(H, ['项目名称']);
  const baseC = colIndex(H, ['基准价']), stdC = colIndex(H, ['标准单价', '含税单价', '单价']), amtC = colIndex(H, ['金额']);
  const taxRateC = colIndex(H, ['税率']), taxC = colIndex(H, ['税额']);
  const [priceTaxC, priceNoTaxC] = pairTaxCols(H, H2, stdC);
  const [amtTaxC, amtNoTaxC] = pairTaxCols(H, H2, amtC);

  const rows = [];
  let lastProject = '';
  for (let i = hr + 1; i < raw.length; i++) {
    const r = raw[i] || [];
    const spec = normSpec(r[specC]);
    const qty = num(r[qtyC]);
    const truck = normTruck(r[truckC]);
    // 有规格、有数量、有车牌号，才当数据行；表头和小计自然被滤掉。
    // 数量判 ===0 而不是 <=0：结算单里的红冲/退货行是负数，
    // 原来一并丢掉，这批金额不参与对账、界面也不提示，跟钢厂总额永远差着。
    if (!spec || qty === 0 || !truck) continue;
    const pj = String(r[projectC] || '').trim();
    if (pj) lastProject = pj;
    rows.push({
      line: i + 1,
      project: lastProject,
      area: '',
      product: String(r[productC] || '').trim(),
      grade: String(r[gradeC] || '').trim(),
      spec: spec,
      qty: qty,
      ticket: String(r[ticketC] || '').trim(),
      basePrice: num(r[baseC]),
      priceTax: num(r[priceTaxC]),
      priceNoTax: num(r[priceNoTaxC]),
      amountTax: num(r[amtTaxC]),
      amountNoTax: num(r[amtNoTaxC]),
      taxRate: num(r[taxRateC]),
      tax: num(r[taxC]),
      date: toYMD(r[dateC]),
      truck: truck
    });
  }
  return rows;
}

async function parseFile(fileID) {
  const res = await cloud.downloadFile({ fileID });
  assertSpreadsheet(res.fileContent);
  let wb;
  try {
    wb = XLSX.read(res.fileContent, { type: 'buffer' });
  } catch (e) {
    throw new Error('文件解析失败，请确认上传的是有效的表格文件（.xlsx/.xls），而非图片或其他格式的文件。');
  }
  if (!wb.SheetNames || !wb.SheetNames.length) {
    throw new Error('文件内没有可读取的工作表，请确认上传的是有效的表格文件。');
  }
  // 建投结算单一个工作簿里放多家单位，我们只结自己这家。
  //
  // 2026-08-27 更正：原来过滤词写死「山晋国贸」，理由是"工作簿里另有山晋国际，那是兄弟公司"。
  // 这个前提是错的 —— 我方全称就是「山晋国际贸易（海南）有限公司」（见 export 的 BILL_ORG、
  // 发货表客户名列），结算单里我们这张 sheet 就叫「山晋国际」；「山晋国贸」四个字
  // 在任何一份结算单里都不存在。拿 2026-08 两份真件验过：
  //   建龙结算单-20260810至20260816：SheetNames = ["总表.", "山晋国际"]
  //   建龙结算单-20260821至20260822：SheetNames = ["山晋国际"]
  // 后一份只有「山晋国际」一张表，共 11 车，与台账 8-21/8-22 入库的 11 车
  // 逐车对车牌+规格 11/11 全中 —— 这张就是我们自己的。
  //
  // 写错的后果是实打实的：过滤恒空 → 退回 SheetNames[0] = 「总表.」（别家 63 个项目、
  // 294 行、含税 1647 万），于是我们自己 31 车 330 万的采购成本一直结不上、挂着暂估，
  // 而结算页给出 294 条「未登记」，照提示逐车补录就是把别家的成本记进自己账。
  const mine = wb.SheetNames.filter(n => String(n).indexOf('山晋') >= 0);
  const pick = mine.length ? mine : [wb.SheetNames[0]];

  const rows = [];
  const seen = {};
  // 去重只在真的取了多张 sheet 时才做。同一张表内「同单同规格分两捆开两行」是合法的，
  // 无条件去重会把第二捆静默吞掉，这一车就少算一笔钱，而且 stat 里也看不出少了行。
  const dedupe = pick.length > 1;
  pick.forEach(sn => {
    const raw = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' });
    parseSheetRows(raw).forEach(r => {
      if (dedupe) {
        const k = (r.ticket || '') + '|' + r.spec + '|' + r.qty + '|' + r.truck;
        if (seen[k]) return;
        seen[k] = true;
      }
      rows.push(r);
    });
  });
  // 取了哪张 sheet 必须能被人看见：退回第一张（fallback）时多半就是认错了表，
  // 静默下去就是拿别家的单结自己的账。
  rows.sheets = pick.slice();
  rows.fallback = !mine.length;
  rows.allSheets = wb.SheetNames.slice();
  return rows;
}

// ---------- 比对 ----------
// 结算单结算的是「我们向建龙买的货」= 采购(入库/直发)，绝不含对外销售(出库)。
// 归一化匹配键：品类|直径|定尺，这样结算单里「产品=盘螺, 规格=Φ6」和我方单据 '盘螺Φ6' 对得上。
function rowSpecKey(r) {
  const cat = catOf(String(r.product || '') + '|' + String(r.spec || ''));
  const s = normSpec(r.spec);
  return cat + '|' + diaOf(s) + '|' + lenOf(s);
}
function itemSpecKey(it) {
  const s = normSpec(it.spec);
  return catOf(String(it.spec || '')) + '|' + diaOf(s) + '|' + lenOf(s);
}
// 纯匹配（可单测）：两趟——先把数量精确的全部锁定，再给剩下的挑最接近的。
// 单趟贪心的老毛病：前面的行用「近似」抢走了本该留给后面某行做「精确」匹配的明细，
// 导致那一行反而报「缺失」，有人再补录一遍 → 重复入账。
function matchRowsPure(rows, orders) {
  const used = {};
  const results = new Array(rows.length).fill(null);
  const candOf = r => orders.filter(o => normTruck(o.truck) === r.truck && o.date === r.date);

  // ---- 红冲配对（必须在匹配之前做）----
  // 建龙的做法：红冲一行之后，在同一份结算单里补一条修正后的正数行
  //（同车、同日、同规格、数量相同符号相反）。有的单子还会把被冲掉的原行也一并列出来。
  // 这一组合起来的意思是「这一笔重新结一次」，所以：
  //   · 被冲掉的原行 → 整个退出匹配。不退出的话它会在第一趟先占住那条明细，
  //     修正行就只剩「未登记」可报，修正价一分钱写不进去。
  //   · 修正行 → 标 restate，允许覆盖已经结算过的那一行
  //     （否则回填只报「该行已结算，不覆盖」，账上挂的还是被冲掉的旧价）。
  //   · 只有原行没有修正行（纯红冲）→ 自动净掉这一对：原行不结、红冲行记已冲平。
  //   · 连原行都找不到的红冲 → 落单，交人工。
  // 判据是金额：和红冲绝对值一样的那条是原行，不一样的才是修正行；多条取最后一条。
  const redKey = r => normTruck(r.truck) + '|' + String(r.date || '') + '|' + rowSpecKey(r) + '|' + Math.abs(Number(r.qty)).toFixed(3);
  const reversed = new Array(rows.length).fill(false);
  const restated = new Array(rows.length).fill(false);
  const redPaired = new Array(rows.length).fill(false);
  const posIdx = {};
  rows.forEach((r, i) => { if (Number(r.qty) > 0) (posIdx[redKey(r)] = posIdx[redKey(r)] || []).push(i); });
  rows.forEach((r, i) => {
    if (!(Number(r.qty) < 0)) return;
    const cand = (posIdx[redKey(r)] || []).filter(j => !reversed[j] && !restated[j]);
    if (!cand.length) return;
    const redAmt = Math.abs(Number(r.amountTax || 0));
    const same = cand.filter(j => Math.abs(Math.abs(Number(rows[j].amountTax || 0)) - redAmt) < 0.005);
    const fix = cand.filter(j => Math.abs(Math.abs(Number(rows[j].amountTax || 0)) - redAmt) >= 0.005);
    if (!fix.length) {
      // 纯红冲（只冲不补开，整车退货式撤销）：原行与红冲行数量金额正好相反 → 自动净掉这一对。
      // 原行退出匹配（不再被自动结算入账），红冲行标已配对（统计归「已冲平」，不再当落单报人工）。
      // 原来这里直接 return：正数原行照常被结算，被撤销的成本会挂在账上，负数行只提示人工。（用户拍板：自动）
      if (same.length) { reversed[same[0]] = true; redPaired[i] = true; }
      return;
    }
    restated[fix[fix.length - 1]] = true;
    if (same.length) reversed[same[0]] = true;
    redPaired[i] = true;
  });

  // 第一趟：数量精确优先。用户拍板「吨数、日期必须卡死」：吨数完全一致才算核对通过，
  // 差一点都标差异（日期本就在 candOf 里 o.date===r.date 严格相等，天然卡死）。
  // 阈值取 0.0005（半公斤）纯为规避浮点误差，业务上等同「必须相等」。
  const EXACT = 0.0005;
  rows.forEach((r, idx) => {
    if (reversed[idx]) return;
    const rk = rowSpecKey(r);
    const cs = candOf(r);
    for (const o of cs) {
      const items = o.items || [];
      for (let i = 0; i < items.length; i++) {
        const key = o._id + '#' + i;
        if (used[key]) continue;
        if (itemSpecKey(items[i]) !== rk) continue;
        const w = Number(items[i].weight || 0);
        if (Math.abs(w - r.qty) < EXACT) {
          used[key] = true;
          results[idx] = { row: r, status: 'ok', orderId: o._id, code: o.code || '', mode: o.mode, itemIndex: i, ourQty: w, diff: 0, restate: restated[idx] };
          break;
        }
      }
      if (results[idx]) break;
    }
  });

  // 第二趟：剩下的挑数量最接近的（标 diff）
  rows.forEach((r, idx) => {
    if (results[idx]) return;
    // 被红冲掉的原行：它的钱已经被那条负数行抵掉了，不该再匹配、也不该报「未登记」。
    if (reversed[idx]) {
      results[idx] = { row: r, status: 'reversed', orderId: '', code: '', itemIndex: -1, ourQty: 0, diff: 0 };
      return;
    }
    // 红冲/退货行（负数）不参与就近匹配：它按 |w − qty| 会挑走一条毫不相干的明细，
    // 既造出一条假的「数量不符」，又因为占了 used 把那条明细从「我方多出」里吃掉。
    if (Number(r.qty) < 0) {
      // 判 missing 是错的：会混进「未登记」，页面给出「补录登记」按钮，
      // 而登记页对负重量是拒收的（重量必须 > 0），用户按提示一路走到死胡同。
      results[idx] = { row: r, status: 'redflush', orderId: '', code: '', itemIndex: -1, ourQty: 0, diff: 0, paired: redPaired[idx] };
      return;
    }
    const rk = rowSpecKey(r);
    const cs = candOf(r);
    let near = null;
    for (const o of cs) {
      const items = o.items || [];
      for (let i = 0; i < items.length; i++) {
        const key = o._id + '#' + i;
        if (used[key]) continue;
        if (itemSpecKey(items[i]) !== rk) continue;
        const w = Number(items[i].weight || 0);
        if (!near || Math.abs(w - r.qty) < Math.abs(near.w - r.qty)) near = { o: o, i: i, w: w };
      }
    }
    if (near) {
      used[near.o._id + '#' + near.i] = true;
      results[idx] = { row: r, status: 'diff', orderId: near.o._id, code: near.o.code || '', mode: near.o.mode, itemIndex: near.i, ourQty: near.w, diff: Number((r.qty - near.w).toFixed(3)), restate: restated[idx] };
    } else {
      results[idx] = { row: r, status: 'missing', orderId: '', code: '', itemIndex: -1, ourQty: 0, diff: 0 };
    }
  });

  // 我方有、结算单里没有的（只看采购单据）
  const matchedIds = {};
  results.forEach(x => { if (x.orderId) matchedIds[x.orderId + '#' + x.itemIndex] = true; });
  const extra = [];
  orders.forEach(o => {
    (o.items || []).forEach((it, i) => {
      if (!matchedIds[o._id + '#' + i]) {
        extra.push({
          orderId: o._id, code: o.code || '', mode: o.mode,
          truck: o.truck, date: o.date, spec: it.spec,
          qty: Number(it.weight || 0), itemIndex: i
        });
      }
    });
  });
  return { result: results, extra: extra };
}

async function matchRows(rows) {
  const trucks = Array.from(new Set(rows.map(r => r.truck)));
  const dates = Array.from(new Set(rows.map(r => r.date)));
  if (!trucks.length) return { result: [], extra: [] };

  // 服务端单次 .get() 上限 1000 条。一张月度结算单可能覆盖几十个业务日，累计非作废单据
  // 很容易超 1000——必须翻页取全，否则超出的单被静默丢弃 → 结算行匹配不到、漏结算、金额对不平。
  let all = [], skip = 0;
  for (;;) {
    const q = await db.collection('orders')
      .where({ voided: _.neq(true), date: _.in(dates) })
      .orderBy('_id', 'asc').skip(skip).limit(1000).get();
    all = all.concat(q.data || []);
    if (!q.data || q.data.length < 1000) break;
    skip += 1000;
  }
  // 只认采购单据：入库/直发。出库是对外销售，绝不能被结算单回填成本
  //（否则销售单被挂上采购价、真正的采购单又报「缺失」→ 有人再补录一遍 → 重复入账、金额全乱）。
  const orders = all.filter(o => o.mode !== 'out' && trucks.indexOf(normTruck(o.truck)) >= 0);
  return matchRowsPure(rows, orders);
}

// ---------- 回填 ----------
// list / reds 都由 exports.main 里的 apply 分支现算（parseFile → matchRows），不是前端传的。
// 所以 x.restate（红冲后的修正行，允许覆盖已结算行）可以直接信——它就是服务端自己配的对。
async function applyRows(list, operator, reds) {
  let restated = 0;
  let ok = 0, fail = 0, skipped = 0, rejected = 0;
  const why = {};   // 拒收原因计数，回给前端说清楚
  const note = k => { why[k] = (why[k] || 0) + 1; };
  const byOrder = {};
  list.forEach(x => {
    if (!x.orderId || x.itemIndex < 0) return;
    x._restate = x.restate === true;
    (byOrder[x.orderId] = byOrder[x.orderId] || []).push(x);
  });

  for (const id of Object.keys(byOrder)) {
    let rej = 0, rst = 0, rwhy = null;   // 每次事务尝试都重置；事务成功后才并入总数
    try {
      // 事务化：读整单→按行贴成本→重算→写回，与人工结算/撤销结算/改单落地串行，防丢更新。
      // 作废复检也放进事务里，杜绝「回填期间被作废」把成本写进作废单。
      await db.runTransaction(async tx => {
        const cur = await tx.collection('orders').doc(id).get();
        const order = cur && cur.data;
        if (!order || order.voided === true) throw { _skip: true };
        // list 是前端把 parse 结果原样回传的，服务端原来一个字都不校验。
        // 于是三件事都能发生：把采购成本写到销售单上（mode:'out'）；
        // parse 与 apply 之间若有改单审批落地、items 被重写，成本会贴到错误的规格上；
        // 已经人工结算过的行被静默覆盖。下面三道断言就是堵这三个口。
        if (order.mode === 'out') { throw { _reject: '销售单不接受成本回填' }; }
        rej = 0; rst = 0; rwhy = {};
        const rnote = k => { rwhy[k] = (rwhy[k] || 0) + 1; rej++; };
        const frozen = settleFrozen(order);   // 9-18 前结算的单：已结行一律不许再覆盖（红冲修正也不行）
        let changed = 0;
        const items = (order.items || []).slice();
        byOrder[id].forEach(x => {
          const it = items[x.itemIndex];
          if (!it) { rnote('行号已不存在'); return; }
          // 还是当初匹配上的那一行吗。比对必须用匹配时的同一套键：
          // 结算单的规格列不带品类（只写「Φ6」），单据里是「盘螺Φ6」，直接比字符串会全部误杀。
          if (x.row && rowSpecKey(x.row) !== itemSpecKey(it)) { rnote('规格与匹配时已不一致'); return; }
          const rq = Number((x.row && x.row.qty) || 0);
          // 比绝对值：红冲行 qty 是负的，对应的仍是那条正重量的明细。
          // 原来写 rq > 0，等于把负数行整个豁免掉，那恰恰是最该校验的一类。
          if (rq !== 0 && Math.abs(Number(it.weight || 0) - Math.abs(rq)) >= 0.005) { rnote('重量与匹配时已不一致'); return; }
          // 红冲后的修正行是唯一可以覆盖已结算行的情况：这一对合起来就是「重新结一次」。
          // 不放开的话，回填只会报「已结算不覆盖」，账上挂着的还是被冲掉的那个旧价。
          if (it.settled === true && !x._restate) { rnote('该行已结算，不覆盖'); return; }
          if (it.settled === true && frozen) { rnote('9 月 18 日之前结算的行已封账，不能红冲覆盖'); return; }
          // 结算单缺单价/金额列时这三个全是 0：不能把一行标成「已结算、成本 0」——
          // 导出那边会按指导价暂估却盖章「已结算」（2026-09-02 通篇查抓到）
          // 2026-09-24 定价技术修正 16（Y09）：只有不含税金额的行不再整行拒（按「有含税用含税、没有用不含税」取；含税 / 不含税口径本身是 Y08，等领导）
          if (!(Number(x.row.priceTax) > 0 || Number(x.row.priceNoTax) > 0 || Number(x.row.amountTax) !== 0 || Number(x.row.amountNoTax) !== 0)) {
            rnote('结算单这一行没有单价也没有金额，不回填'); return;
          }
          if (it.settled === true && x._restate) rst++;
          // 钢厂结算单上的是采购成本，不是销售额，字段分开放。
          // costPrice 统一取含税单价：与 costAmount(含税)、人工结算口径一致，
          // 库存加权均价/货值才不会把「导入(不含税)」和「人工(含税)」两种价混在一起。
          it.costPrice = x.row.priceTax || x.row.priceNoTax || 0;
          it.costPriceTax = x.row.priceTax || 0;
          it.costAmount = x.row.amountTax || 0;
          // 2026-09-24 定价技术修正 16（Y09）：只回填这一次新贴上的行（历史行不走这里）。有单价、缺含税金额 → r2(吨 × 单价) 补、记 amountFilled；
          // 只有不含税金额 → 金额取不含税那份、单价 = |金额| ÷ 吨，同样记 amountFilled。红冲行（qty 为负）金额跟着负
          if (!Number(it.costAmount)) {
            const fw = Math.abs(Number(it.weight || 0)), sg = rq < 0 ? -1 : 1;
            if (Number(it.costPrice) > 0 && fw > 0) { it.costAmount = sg * money2(fw * Number(it.costPrice)); it.amountFilled = true; }
            else if (Number(x.row.amountNoTax) && fw > 0) { it.costAmount = Number(x.row.amountNoTax); it.costPrice = money2(Math.abs(Number(x.row.amountNoTax)) / fw); it.amountFilled = true; }
          }
          it.costAmountNoTax = x.row.amountNoTax || 0;
          it.tax = x.row.tax || 0;
          it.taxRate = x.row.taxRate || 0;
          it.settleQty = x.row.qty;
          it.settled = true;
          // 核对结论落库：这条路只回填数量精确匹配(ok)的行——车牌/日期/规格/吨数四要素全对上
          it.checkStatus = 'ok';
          it.checkDiff = 0;
          changed++;
        });
        // 一行都没贴上：不写单、不追加「结算回填」日志（否则重导一次就多一条结算日志）
        if (!changed) return;
        const total = items.reduce((s, i) => s + Number(i.costAmount || 0), 0);
        const allSettled = items.every(i => i.settled === true);
        // 结算状态变了就必须同步重算开票状态：先部分结算→把已结算部分核销(invoiceStatus=invoiced)，
        // 再补结算新增未核销的行时，旧的 'invoiced' 会留成陈值，让整单从「待开票」口径里永久漏掉。
        // 用和 invoiceApply 同一套规则，对当前「已结算行」重算：新增未核销行会把整单降回 'part'/'none'。
        const settledNow = items.filter(i => i.settled === true);
        const allInv = settledNow.length > 0 && settledNow.every(i => i.invoiced === true);
        const someInv = settledNow.some(i => i.invoiced === true);
        const logs = (order.logs || []).concat([{ t: new Date(), by: operator || '结算', byRole: 'purchase',
          act: '结算回填', note: rst ? ('其中 ' + rst + ' 行为红冲后的修正，已覆盖原结算价') : '' }]);
        await tx.collection('orders').doc(id).update({
          data: { items: items, totalCost: money2(total), settleStatus: allSettled ? 'settled' : 'part',
            invoiceStatus: allInv ? 'invoiced' : (someInv ? 'part' : 'none'), logs: logs }
        });
      });
      ok += byOrder[id].length - rej;
      restated += rst;
      rejected += rej;
      if (rwhy) Object.keys(rwhy).forEach(k => { why[k] = (why[k] || 0) + rwhy[k]; });
    } catch (e) {
      if (e && e._skip) { skipped += byOrder[id].length; }        // 单据已作废/不存在：刻意跳过，不算失败
      else if (e && e._reject) { const n = byOrder[id].length; rejected += n; why[e._reject] = (why[e._reject] || 0) + n; }
      else { console.error('回填失败', id, e); fail += byOrder[id].length; }
    }
  }
  // ok 在每单里已经是净值（byOrder[id].length - rej），这里绝不能再减一次 rejected。
  // 整单拒收那条路根本没往 ok 里加过，重复扣会把别的单成功的行也扣掉、多了还会被夹成 0。
  return { ok: Math.max(0, ok), fail: fail, skipped: skipped, rejected: rejected, restated: restated, why: why };
}

// ---------- 从结算单补录单据 ----------
const PREFIX = { in: 'RK', out: 'SJTH-', direct: 'ZF' };

async function createFromSettle(group, operator) {
  const mode = group.mode || 'direct';
  // mode 只认 in / direct：这条路是「钢厂结算单里有、我方没登记」的补录，
  // 传 'out' 会建出一张成本已结算、售价 0 的销售单，还占 SJTH 月序号；乱串会得到孤儿前缀
  if (mode !== 'in' && mode !== 'direct') throw new Error('补录只能是入库或直发，不能是「' + mode + '」');
  const date = String(group.date || '');
  // 必须校验：toYMD 认不出的格式会原样返回（「2026年8月9日」甚至空串），
  // 直接写进 orders.date 的后果是这单在台账/流水/月度统计（都按日期区间查）里
  // 一条都查不到，可库存又算得到 —— 有货无账，对不平还找不着原因。
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('结算单第 ' + (group.line || '?') + ' 组的日期识别不出（' + (group.date || '空') + '），请在结算单里补正发货日期后重传');
  }
  const day = date.replace(/-/g, '');
  // 红冲(负数)行不能走补录：会写出 weight/totalWeight/costAmount 全为负的单据，
  // 库存和台账都会被它拉走。api 那边的 normItems 是拦掉的，这条路径原来没拦。
  if ((group.rows || []).some(r => !(Number(r.qty) > 0))) {
    throw new Error('这一组里有数量为负或为零的行（红冲/退货），不能补录成单据，请人工处理');
  }

  const code = await nextCode(mode, date);   // 原子取号，防并发撞号

  // 字段名与建单/回填口径统一：costPrice/costAmount/salePrice/saleAmount/totalCost，
  // 否则这条路径建出的单在详情、看板、库存、导出里全是 0 货值
  const items = (group.rows || []).map(r => ({
    heat: '',
    grade: r.grade || '',
    // 补录也要按品类归一：盘螺/高线的规格是裸「Φ6」，必须加品类前缀成「盘螺Φ6」，
    // 否则 catOf(纯Φ6)=螺纹钢，库存把盘螺算进螺纹钢、日后对账/核销全对不上。
    spec: shipSpec(r.spec, r.product),
    pieces: 0,
    weight: r.qty,
    costPrice: r.priceTax || r.priceNoTax || 0,   // 含税单价，口径与 costAmount/人工结算统一
    costPriceTax: r.priceTax || 0,
    costAmount: r.amountTax || 0,
    costAmountNoTax: r.amountNoTax || 0,
    tax: r.tax || 0,
    taxRate: r.taxRate || 0,
    // 直发补录的售价：结算单上没有，只能由业务经理随这一组一起给（group.salePrice）。
    // 没给就下面 missingSalePrice 拒——「没单价不能出单」这条硬规则这条路以前没堵
    salePrice: mode === 'direct' ? Math.max(0, Number(group.salePrice) || 0) : 0,
    saleAmount: mode === 'direct' ? money2(Number(r.qty) * Math.max(0, Number(group.salePrice) || 0)) : 0,
    settleQty: r.qty,
    settled: true
  }));
  const noPrice = missingSalePrice(items, mode);
  if (noPrice) throw new Error(noPrice);
  // 结算单缺单价/金额列时一行都别标「已结算、成本 0」（与 applyRows 同一道闸）
  if (items.some(i => !(Number(i.costPrice) > 0 || Number(i.costAmount) > 0))) {
    throw new Error('结算单第 ' + (group.line || '?') + ' 组没有单价也没有金额，补录不了');
  }

  const totalW = items.reduce((s, i) => s + Number(i.weight || 0), 0);
  const totalA = items.reduce((s, i) => s + Number(i.costAmount || 0), 0);
  const totalSaleA = items.reduce((s, i) => s + Number(i.saleAmount || 0), 0);

  const res = await db.collection('orders').add({
    data: {
      code: code,
      mode: mode,
      // 与建单口径(api actAddOrder)对齐：出/直发默认对内(internal)、挂应收。
      // 原来写死 external+paid，同一笔货走登记页和走补录会落成两个应收口径。
      channel: mode === 'in' ? '' : 'internal',
      source: 'settle',            // 由结算单补录，不是现场登记
      ticketNo: '',
      truck: group.truck,
      driver: '',
      party: group.project || '',
      area: group.area || '',
      warehouse: '',
      grade: (items[0] && items[0].grade) || 'HRB400E',
      date: date,
      opTime: '',
      remark: '由结算单补录',
      items: items,
      totalWeight: Number(totalW.toFixed(3)),
      totalPieces: 0,
      totalCost: money2(totalA),
      totalSale: money2(totalSaleA),
      // 一律挂应收：补录时没有渠道入参，判不出是对内保供还是对外销售，
      // 宁可先挂着让人去改，也别默认「已回款」把钱从应收里抹掉。
      payStatus: 'unpaid',
      verified: false, verifyBy: '', verifyTime: null,
      photos: [],
      operator: operator || '结算',
      voided: false,
      settleStatus: 'settled',
      logs: [{ t: new Date(), by: operator || '结算', byRole: 'purchase', act: '由结算单补录' }],
      createTime: db.serverDate()
    }
  });
  return { id: res._id, code: code };
}

// 操作人以云端认的为准，不认前端传上来的名字
// ---------- 需用计划表解析（客户导入用，与容器侧 planparse 同一套规则、已过断言） ----------
// 列定位：优先模板第 3 行英文键(breed/spec/weight...)；没有英文行退回中文表头「产品名称/规格」。
const PLAN_EN_KEYS = ['serial','breed','material','spec','length','weightType','weightUnit','weight',
  'factory','qualityDesc','subCompanyName','projectName','address','addressShort','contactor',
  'contactorPhone','cargoPlanReachDate','periodCycle','customerName','summaryDate','schemeCode','note'];
const PLAN_CN_MAP = { '序号':'serial','产品名称':'breed','材质':'material','规格':'spec','米数':'length',
  '计量方式':'weightType','计量单位':'weightUnit','数量':'weight','生产厂家':'factory',
  '项目名称':'projectName','项目联系人':'contactor','联系电话':'contactorPhone',
  '到货日期':'cargoPlanReachDate','账期周期':'periodCycle','所属公司':'customerName',
  '汇总日期':'summaryDate','编号':'schemeCode','备注':'note' };
// 品类：盘螺→盘螺；高线/线材/光圆/HPB→高线（用户拍板：热轧光圆钢筋 HPB300 记高线）；螺纹/HRB→螺纹钢
function planCatOf(breed, material) {
  const b = String(breed || ''), m = String(material || '');
  if (/盘螺/.test(b)) return '盘螺';
  if (/高线|线材|光圆/.test(b) || /^HPB/i.test(m)) return '高线';
  if (/螺纹/.test(b) || /^HRB/i.test(m)) return '螺纹钢';
  return '';
}
function parsePlanRaw(rows) {
  const s = v => (v == null ? '' : String(v).trim());
  let colIdx = null, headerRow = -1;
  for (let i = 0; i < Math.min(rows.length, 6); i++) {
    const r = rows[i] || [];
    if (r.indexOf('breed') >= 0 && r.indexOf('spec') >= 0) {
      colIdx = {}; r.forEach((v, c) => { if (PLAN_EN_KEYS.indexOf(s(v)) >= 0) colIdx[s(v)] = c; });
      headerRow = i; break;
    }
  }
  if (!colIdx) {
    for (let j = 0; j < Math.min(rows.length, 6); j++) {
      const rj = rows[j] || [];
      if (rj.indexOf('产品名称') >= 0 && rj.indexOf('规格') >= 0) {
        colIdx = {}; rj.forEach((v, c) => { const k = PLAN_CN_MAP[s(v)]; if (k) colIdx[k] = c; });
        headerRow = j; break;
      }
    }
  }
  if (!colIdx) return [];
  const pick = (r, key) => (colIdx[key] == null ? '' : r[colIdx[key]]);
  const out = [];
  for (let k = headerRow + 1; k < rows.length; k++) {
    const r = rows[k] || [];
    const breed = s(pick(r, 'breed'));
    if (!breed) continue;
    if (/合计|小计/.test(breed)) continue;
    const material = s(pick(r, 'material'));
    const cat = planCatOf(breed, material);
    const specText = normSpec(pick(r, 'spec'));
    const dm = specText.match(/(\d+(?:\.\d+)?)/);
    const dia = dm ? Number(dm[1]) : 0;
    const lengthM = Number(pick(r, 'length')) || 0;
    const weight = Number(pick(r, 'weight')) || 0;
    const flags = [];
    if (!cat) flags.push('品类认不出:' + breed);
    if (!dia) flags.push('规格认不出');
    if (cat === '螺纹钢' && !lengthM) flags.push('缺米数');
    if (!(weight > 0)) flags.push('缺数量');
    // 规格串给到落库形态：螺纹钢 Φ16×12000(缺米数则留空待补)；盘螺/高线 Φ8(提交时加品类前缀)
    const spec = !dia ? '' : (cat === '螺纹钢' ? (lengthM ? ('Φ' + dia + '×' + (lengthM * 1000)) : '') : ('Φ' + dia));
    out.push({
      line: k + 1, breed: breed, material: material, cat: cat, dia: dia, lengthM: lengthM,
      spec: spec, grade: material,
      weightType: s(pick(r, 'weightType')), weight: weight,
      factory: s(pick(r, 'factory')),
      projectName: s(pick(r, 'projectName')), address: s(pick(r, 'address')),
      contactor: s(pick(r, 'contactor')), contactorPhone: s(pick(r, 'contactorPhone')),
      customerName: s(pick(r, 'customerName')),
      reachDate: toYMD(pick(r, 'cargoPlanReachDate')) || s(pick(r, 'cargoPlanReachDate')),
      periodCycle: s(pick(r, 'periodCycle')), schemeCode: s(pick(r, 'schemeCode')),
      note: s(pick(r, 'note')), flags: flags
    });
  }
  return out;
}

// 找人：先按 _openid，找不到再按 uid——换主体后老账号认领时新 openid 记在 uid 上
// （api/index.js 的 findMe 就是这么找的）。这里以前只认 _openid，认领过的物采在 api 各功能
// 都正常，一到导入发货表/回填结算单就被当成「账号未启用」（2026-09-02 通篇查抓到）。
async function findActive(openid) {
  if (!openid) return null;   // 没有 OPENID 不认人（where 条件里的 undefined 会命中没有 _openid 的搬家账号）
  const r = await db.collection('users').where({ _openid: openid, status: 'active' }).limit(1).get();
  let u = (r.data && r.data[0]) || null;
  if (!u) {
    const r2 = await db.collection('users').where({ uid: openid, status: 'active' }).limit(1).get();
    u = (r2.data && r2.data[0]) || null;
    if (u) u._openid = openid;   // 同 api.findMe：下游写单时拿 me._openid 当人的标识
  }
  // 与 api 同口径：已退出登录、手机号未经微信核验（运维除外）的一律当没启用（2026-09-17）
  if (u && ((u.loggedOut === true && u.role !== 'wenxi') || (u.role !== 'admin' && u.phoneVerified !== true))) return null;   // 2026-09-23 返修 B5：闻喜库不受退出标记影响（同 api）
  return u;
}

async function whoami() {
  try {
    const u = await findActive(cloud.getWXContext().OPENID);
    return (u && u.name) || '';
  } catch (e) {
    return '';
  }
}
// 注意 fail-closed：查不到或查询出错一律返回 'guest'。
// 原来返回 ''，而调用方是 `=== 'guest'` 才拦——数据库抖一下就等于把客户放进来了。
async function myRole() {
  try {
    const u = await findActive(cloud.getWXContext().OPENID);
    let role = u && u.role;
    // 结算岗已并入库管：库里若还有老的 settle 账号一律按库管认。
    // api/index.js 和 utils/role.js 都做了这道归一，这里漏了会把老账号锁在门外，
    // 而他前端还看得到完整的库管五个页签，提示词完全对不上。
    if (role === 'settle') role = 'keeper';
    return role ? String(role) : 'guest';
  } catch (e) {
    console.error('[myRole]', e);
    return 'guest';
  }
}


// ==================== 建龙发货明细 → 一键入库 ====================
// 建龙给两份表，来的时点不同：发货当天给《产品销售综合报表》，只有量没有价；
// 结算时才给《结算单》，那里面才有价。所以这两张表走两条完全不同的路，
// 上传口只有一个，靠表头自己认。

// 发货明细列位（0-indexed，第 4 行是真正的表头）
const SH = {
  contract: 1, category: 2, grade: 3, date: 4, time: 5,
  spec: 8, truck: 9, handler: 10, pieces: 12, ticket: 13,
  weight: 14, recvAddr: 15
};

// 认表：扫前几行表头文字，看是发货明细还是结算单
function detectKind(raw) {
  const head = raw.slice(0, 8).map(r => (r || []).join('|')).join('|');
  // 收发存报表（2026-09-18）：标题带「收发存」，列头有期初库存 / 期末库存。它也有「产品名称」「入库」字样，要最先认
  if (head.indexOf('收发存') >= 0 || (head.indexOf('期初库存') >= 0 && head.indexOf('期末库存') >= 0)) return 'sfc';
  // 先认结算单：它也带「发货通知单号」列，但独有「结算单/标准单价/税额/金额」这些价税特征。
  // 必须先判，否则会被下面的「发货通知单号」规则误判成发货明细。
  // 客户的提货计划表要先认。它的「生产厂家」那一列填的就是「建龙」两个字，
  // 不先认就会被下面的报价规则捞走——2026-08-31 华欣创那张实测认成了 price，
  // 导到报价那条路上，报「表里找不到『建龙』这一列」，指错方向。
  // 认的是这张表独有的东西：标题里的「物资需用」、建投那套英文字段行、或「到货日期」列。
  if (head.indexOf('物资需用') >= 0 || head.indexOf('cargoPlanReachDate') >= 0
      || (head.indexOf('breed') >= 0 && head.indexOf('spec') >= 0)
      || (head.indexOf('产品名称') >= 0 && head.indexOf('到货日期') >= 0)) return 'plan';
  if (head.indexOf('结算单') >= 0 || head.indexOf('标准单价') >= 0
      || head.indexOf('含税单价') >= 0 || head.indexOf('不含税金额') >= 0
      || head.indexOf('税额') >= 0) return 'settlement';
  if (head.indexOf('发货通知单号') >= 0) return 'shipment';
  // 报价表不能只看有没有「建龙」两个字——那是钢厂名，别的表的单元格里照样出现。
  // 直接问真正要处理它的那个函数：findPriceHeader 认的是「建龙」和「规格」在同一行做列头，
  // 它认得出就是报价表，认不出就不是。认表和解析用同一份判据，才不会一个说是、一个说不是。
  if (findPriceHeader(raw)) return 'price';
  return '';
}

async function readSheet(fileID) {
  const res = await cloud.downloadFile({ fileID: fileID });
  assertSpreadsheet(res.fileContent);
  let wb;
  try {
    wb = XLSX.read(res.fileContent, { type: 'buffer' });
  } catch (e) {
    throw new Error('文件解析失败，请确认上传的是有效的表格文件（.xlsx/.xls），而非图片或其他格式的文件。');
  }
  if (!wb.SheetNames || !wb.SheetNames.length) {
    throw new Error('文件内没有可读取的工作表，请确认上传的是有效的表格文件。');
  }
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
}

async function readSheets(fileID) {
  const res = await cloud.downloadFile({ fileID: fileID });
  assertSpreadsheet(res.fileContent);
  var wb;
  try { wb = XLSX.read(res.fileContent, { type: 'buffer' }); }
  catch (e) { throw new Error('文件解析失败'); }
  var out = {};
  (wb.SheetNames || []).forEach(function (name) {
    out[name] = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '' });
  });
  return out;
}

function ledgerSpec(rawSpec, product) {
  var s = String(rawSpec || '').trim();
  if (!s) return '';
  var cat = String(product || '');
  var m = s.match(/^\*?(\d+(?:\.\d+)?)\*?(\d+)?$/);
  if (!m) return normSpec(s);
  var dia = m[1];
  var len = m[2];
  if (/盘螺/.test(cat)) return '盘螺Φ' + dia;
  if (/高线|线材|光圆/.test(cat) || /HPB/i.test(cat)) return '高线Φ' + dia;
  if (!len) return 'Φ' + dia;
  return 'Φ' + dia + '×' + (Number(len) <= 20 ? Number(len) * 1000 : Number(len));
}

function parseWarehouseLedger(sheets) {
  var result = { out: [], inn: [] };
  var sheetMap = { '出库明细': 'out', '入库明细': 'inn' };
  Object.keys(sheetMap).forEach(function (sheetName) {
    var key = sheetMap[sheetName];
    var rows = sheets[sheetName];
    if (!rows || !rows.length) return;
    var hdrIdx = -1;
    var cols = {};
    for (var hi = 0; hi < Math.min(5, rows.length); hi++) {
      var row = rows[hi];
      if (!row) continue;
      var joined = row.map(function (c) { return String(c || '').trim(); });
      var dateCol = joined.indexOf('日期');
      var truckCol = joined.indexOf('车号');
      var specCol = joined.indexOf('规格');
      var piecesCol = joined.indexOf('件数');
      var weightCol = joined.indexOf('吨位');
      var productCol = joined.indexOf('货物名称');
      if (dateCol >= 0 && truckCol >= 0 && specCol >= 0 && weightCol >= 0) {
        hdrIdx = hi;
        cols = { date: dateCol, truck: truckCol, spec: specCol, pieces: piecesCol, weight: weightCol, product: productCol };
        break;
      }
    }
    if (hdrIdx < 0) return;
    var curDate = '', curTruck = '';
    for (var ri = hdrIdx + 1; ri < rows.length; ri++) {
      var r = rows[ri];
      if (!r || r.every(function (c) { return !c && c !== 0; })) continue;
      var rawDate = r[cols.date];
      var rawTruck = String(r[cols.truck] || '').trim();
      if (rawDate !== '' && rawDate !== null && rawDate !== undefined) curDate = toYMD(rawDate);
      if (rawTruck) curTruck = rawTruck;
      if (!curDate || !curTruck) continue;
      var rawSpec = String(r[cols.spec] || '').trim();
      var product = cols.product >= 0 ? String(r[cols.product] || '').trim() : '';
      var spec = ledgerSpec(rawSpec, product);
      if (!spec) continue;
      var weight = Number(r[cols.weight]) || 0;
      var pieces = cols.pieces >= 0 ? (Number(r[cols.pieces]) || 0) : 0;
      result[key].push({ date: curDate, truck: curTruck, spec: spec, pieces: pieces, weight: Number(weight.toFixed(3)) });
    }
  });
  return result;
}

// 2026-09-23 待办 4.9（L6）：台账里客户存货那几车单列（车号一致、方向一致、离客户存货业务的库房动作前后 3 天内）
function normTruckKey(t) { return String(t || '').replace(/[\s·.．\-]/g, '').toUpperCase(); }
function splitCustLedger(rows, jobs, dir) {
  var hit = [], rest = [];
  var cand = (jobs || []).filter(function (j) { return j && j.direction === dir; });
  var msOf = function (j) {
    var t = j.wxUploadTime || j.confirmTime || j.exportTime || (j.date ? j.date + 'T00:00:00+08:00' : null);
    var ms = t ? new Date(t).getTime() : NaN;
    return isNaN(ms) ? null : ms;
  };
  (rows || []).forEach(function (r) {
    var d = Date.parse(String(r.date || '') + 'T00:00:00+08:00'), tk = normTruckKey(r.truck);
    var j = tk ? cand.filter(function (x) { var m = msOf(x); return normTruckKey(x.truck) === tk && m !== null && !isNaN(d) && Math.abs(m - d) <= 3 * 86400000; })[0] : null;
    if (j) hit.push({ date: r.date, truck: r.truck, spec: r.spec, pieces: r.pieces, weight: r.weight, jobId: String(j._id), code: String(j.code || ''), company: String(j.company || '') });
    else rest.push(r);
  });
  return { hit: hit, rest: rest };
}
exports.__splitCustLedger = splitCustLedger;

// 2026-09-23 待办 4.3：对账差额 → 异常待办（集合 recon_exceptions；上线前先建集合，见交付包）
var RX_KINDS = { detailDiff: '台账和系统吨数 / 规格对不上', ledgerOnly: '台账有、系统没有', systemOnly: '系统有、台账没有', suspect: '疑似同一车（日期或车号差一点）' };
async function saveReconExceptions(pairs, by) {
  var made = 0;
  for (var pi = 0; pi < pairs.length; pi++) {
    var dir = pairs[pi][0], res = pairs[pi][1];
    if (!res) continue;
    var kinds = Object.keys(RX_KINDS);
    for (var ki = 0; ki < kinds.length; ki++) {
      var kind = kinds[ki];
      var list = res[kind] || [];
      for (var li = 0; li < list.length; li++) {
        var g = list[li];
        var lg = kind === 'suspect' ? g.ledger : (kind === 'systemOnly' ? null : (g.ledger ? { date: g.date, truck: g.truck, items: g.ledger } : g));
        var sg = kind === 'suspect' ? g.system : (kind === 'ledgerOnly' ? null : (g.system ? { date: g.date, truck: g.truck, items: g.system } : g));
        var date = String((lg && lg.date) || (sg && sg.date) || ''), truck = String((lg && lg.truck) || (sg && sg.truck) || '');
        var id = ('rx_' + dir + '_' + kind + '_' + date + '_' + truck).replace(/[^A-Za-z0-9_\u4e00-\u9fff-]/g, '');
        var old = await db.collection('recon_exceptions').doc(id).get().catch(function () { return null; });
        if (old && old.data) {
          await db.collection('recon_exceptions').doc(id).update({ data: { lastSeenAt: db.serverDate() } }).catch(function () {});
          continue;
        }
        var w = function (items) { return Number((items || []).reduce(function (a, x) { return a + Number(x.weight || 0); }, 0).toFixed(3)); };
        var orderIds = (kind === 'suspect' ? (g.system && g.system.orderIds) : (kind === 'ledgerOnly' ? [] : g.orderIds)) || [];
        await db.collection('recon_exceptions').doc(id).set({ data: {
          dir: dir, kind: kind, kindText: RX_KINDS[kind], date: date, truck: truck,
          ledger: (lg && lg.items) || [], system: (sg && sg.items) || [], ledgerW: w(lg && lg.items), systemW: w(sg && sg.items),
          orderIds: orderIds, owner: 'keeper', status: 'open', createdBy: by, createdAt: db.serverDate(), lastSeenAt: db.serverDate()
        } });
        made++;
      }
    }
  }
  return made;
}

function reconCompare(ledgerRows, orders, mode) {
  var dateMin = '', dateMax = '';
  ledgerRows.forEach(function (r) {
    if (!dateMin || r.date < dateMin) dateMin = r.date;
    if (!dateMax || r.date > dateMax) dateMax = r.date;
  });
  if (!dateMin) return { dateMin: '', dateMax: '', matched: [], ledgerOnly: [], systemOnly: [], detailDiff: [], suspect: [], summary: {} };

  var sysRows = orders.filter(function (o) {
    if (o.voided === true) return false;
    if (mode === 'out' && (o.mode === 'direct' || o.mode === 'in')) return false;
    if (mode === 'inn' && o.mode !== 'in') return false;
    var d = String(o.date || '').slice(0, 10);
    return d >= dateMin && d <= dateMax;
  });

  var groupBy = function (arr, dateKey, truckKey, specKey, weightKey, piecesKey) {
    var map = {};
    arr.forEach(function (r) {
      var k = (r[dateKey] || '') + '|' + (r[truckKey] || '');
      if (!map[k]) map[k] = { date: r[dateKey], truck: r[truckKey], items: [], orderIds: [] };
      map[k].items.push({ spec: r[specKey], weight: Number(r[weightKey] || 0), pieces: Number(r[piecesKey] || 0) });
      if (r.orderId && map[k].orderIds.indexOf(String(r.orderId)) < 0) map[k].orderIds.push(String(r.orderId));   // 2026-09-23 待办 4.3：异常待办要能点回那张单
    });
    return map;
  };

  var ledgerGroups = groupBy(ledgerRows, 'date', 'truck', 'spec', 'weight', 'pieces');

  var sysFlat = [];
  sysRows.forEach(function (o) {
    var d = String(o.date || '').slice(0, 10);
    var t = String(o.truck || '').trim();
    (o.items || []).forEach(function (it) {
      sysFlat.push({ date: d, truck: t, spec: String(it.spec || ''), weight: Number(it.weight || 0), pieces: Number(it.pieces || 0), orderId: o._id, code: String(o.code || ''), ticketNo: String(o.ticketNo || '') });
    });
  });
  var sysGroups = groupBy(sysFlat, 'date', 'truck', 'spec', 'weight', 'pieces');

  var itemsKey = function (items) {
    return items.map(function (it) { return it.spec + ':' + it.weight.toFixed(3); }).sort().join('|');
  };
  var totalWeight = function (items) {
    return Number(items.reduce(function (s, it) { return s + it.weight; }, 0).toFixed(3));
  };

  var matched = [], detailDiff = [];
  var ledgerUsed = {}, sysUsed = {};

  Object.keys(ledgerGroups).forEach(function (k) {
    if (!sysGroups[k]) return;
    var lg = ledgerGroups[k], sg = sysGroups[k];
    var lk = itemsKey(lg.items), sk = itemsKey(sg.items);
    ledgerUsed[k] = true; sysUsed[k] = true;
    if (lk === sk) {
      matched.push({ date: lg.date, truck: lg.truck, items: lg.items });
    } else {
      detailDiff.push({ date: lg.date, truck: lg.truck, ledger: lg.items, system: sg.items, orderIds: sg.orderIds || [] });
    }
  });

  var ledgerOnly = [], systemOnly = [];
  Object.keys(ledgerGroups).forEach(function (k) { if (!ledgerUsed[k]) ledgerOnly.push(ledgerGroups[k]); });
  Object.keys(sysGroups).forEach(function (k) { if (!sysUsed[k]) systemOnly.push(sysGroups[k]); });

  var suspect = [];
  var loUsed = {}, soUsed = {};
  ledgerOnly.forEach(function (lg, li) {
    if (loUsed[li]) return;
    var lk = itemsKey(lg.items);
    var lw = totalWeight(lg.items);
    systemOnly.forEach(function (sg, si) {
      if (soUsed[si] || loUsed[li]) return;
      var sk = itemsKey(sg.items);
      if (lk !== sk) return;
      var dateDiff = Math.abs(new Date(lg.date).getTime() - new Date(sg.date).getTime()) / 86400000;
      if (dateDiff > 3) return;
      suspect.push({ ledger: { date: lg.date, truck: lg.truck, items: lg.items }, system: { date: sg.date, truck: sg.truck, items: sg.items, orderIds: sg.orderIds || [] } });
      loUsed[li] = true; soUsed[si] = true;
    });
  });

  var finalLedgerOnly = ledgerOnly.filter(function (_, i) { return !loUsed[i]; });
  var finalSystemOnly = systemOnly.filter(function (_, i) { return !soUsed[i]; });

  var ledgerTotal = Number(ledgerRows.reduce(function (s, r) { return s + r.weight; }, 0).toFixed(3));
  var sysTotal = Number(sysFlat.reduce(function (s, r) { return s + r.weight; }, 0).toFixed(3));

  return {
    dateMin: dateMin, dateMax: dateMax,
    matched: matched, ledgerOnly: finalLedgerOnly, systemOnly: finalSystemOnly,
    detailDiff: detailDiff, suspect: suspect,
    summary: { ledgerTotal: ledgerTotal, systemTotal: sysTotal, diff: Number((sysTotal - ledgerTotal).toFixed(3)) }
  };
}

// 盘螺/高线只有直径没有定尺，写法要跟库存台账对上
function shipSpec(raw, category) {
  let s = normSpec(raw);
  if (!s) return '';
  // 定尺「米」写法展开成毫米（Φ25×9米→Φ25×9000），与 matchSpec/库存归堆同一存储形态。
  // 不展开的话，这条路径进来的货和 Φ25×9000 各算一档，库存分家、先进先出扣不到一起。
  s = s.replace(/×(\d{1,2})米$/, function (_, n) { return '×' + (Number(n) * 1000); });
  // 盘螺/高线无定尺（没有 ×），规范成「品类Φ直径」，与库存台账 / 手工录入 / 出库匹配口径完全一致
  // （盘螺Φ6、高线Φ8）。以前写成「Φ6（盘螺）」会和 '盘螺Φ6' 各算一格：库存重复计、结算永远对不上。
  if (s.indexOf('×') < 0) {
    const m = s.match(/(\d+(?:\.\d+)?)/);
    const dia = m ? m[1] : '';
    const cat = String(category || '');
    if (cat.indexOf('盘螺') >= 0 || /HRB/i.test(cat)) return dia ? ('盘螺Φ' + dia) : s;
    // 建龙的品类栏还写「线材」「光圆」「HPB300」，都是高线（2026-09-18 审查：
    // 写「线材」时落成裸「Φ8」，而出库那头是「高线Φ8」，进得来扣不掉，结存虚高还按螺纹钢取价）
    if (cat.indexOf('高线') >= 0 || cat.indexOf('线材') >= 0 || cat.indexOf('光圆') >= 0 || /HPB/i.test(cat)) return dia ? ('高线Φ' + dia) : s;
    // 品类栏空着或认不出：没有定尺的只可能是盘卷，按高线归堆，别留个裸规格进库存
  }
  return s;
}

function parseShipment(raw) {
  const rows = [];
  raw.forEach(r => {
    if (!r) return;
    const ticket = String(r[SH.ticket] || '').trim();
    const first = String(r[0] || '');
    if (first.indexOf('合计') >= 0) return;      // 总合计行，算进去吨位就翻倍
    if (!ticket) return;
    const weight = num(r[SH.weight]);
    const category = String(r[SH.category] || '').trim();
    const spec = shipSpec(r[SH.spec], category);
    if (!spec || !(weight > 0)) return;
    const t = String(r[SH.time] || '');
    rows.push({
      ticketNo: ticket,
      contractNo: String(r[SH.contract] || '').trim(),
      category: category,
      grade: String(r[SH.grade] || '').trim() || 'HRB400E',
      date: toYMD(r[SH.date]),
      shipTime: t.length >= 16 ? t.slice(11, 16) : '',
      spec: spec,
      truck: normTruck(r[SH.truck]),
      handler: String(r[SH.handler] || '').trim(),
      pieces: Math.round(num(r[SH.pieces])),
      weight: Number(weight.toFixed(3)),
      recvAddr: String(r[SH.recvAddr] || '').trim()
    });
  });
  return rows;
}


// 周六/周日的发货日，价格基准日归到当周周五（死规则：周末延用周五报价）
function priceBaseDate(d) {
  const t = new Date(d + 'T00:00:00Z');
  if (isNaN(t.getTime())) return d;
  const dow = t.getUTCDay();
  if (dow === 6) t.setUTCDate(t.getUTCDate() - 1);        // 周六 → 周五
  else if (dow === 0) t.setUTCDate(t.getUTCDate() - 2);   // 周日 → 周五
  return t.toISOString().slice(0, 10);
}

// 定价规则：就近沿用 + 周末归周五。
// 发货日先归到基准日（周六日→周五），再看有没有「生效日期 ≤ 基准日」的报价，
// 有就能沿用最近那期（返回该期日期），空串表示真缺、要补。
async function priceCoverage(dates) {
  const out = {};
  for (const d of dates) {
    const base = priceBaseDate(d);
    const r = await db.collection('prices')
      .where({ date: _.lte(base) }).orderBy('date', 'desc').limit(1).get();
    out[d] = (r.data || []).length ? String(r.data[0].date) : '';
  }
  return out;
}

// 已经入过账的不能再入一次，用发货通知单号查重——这是唯一可靠的键，
// 车牌号会重复（同一辆车一天拉好几趟），时间也不保险
async function findDup(tickets) {
  const hit = {};
  for (let i = 0; i < tickets.length; i += 20) {
    const part = tickets.slice(i, i + 20);
    const r = await db.collection('orders')
      .where({ ticketNo: _.in(part), voided: _.neq(true) })
      .field({ ticketNo: true, code: true })
      .limit(100).get();
    (r.data || []).forEach(o => { hit[String(o.ticketNo)] = o.code || '已入账'; });
  }
  return hit;
}

// 一张发货通知单 = 一车 = 一张入库单；同一单号多行明细合并进同一张单
function groupByTicket(rows) {
  const map = {};
  const order = [];
  rows.forEach(r => {
    if (!map[r.ticketNo]) { map[r.ticketNo] = { head: r, items: [] }; order.push(r.ticketNo); }
    map[r.ticketNo].items.push(r);
  });
  return order.map(t => map[t]);
}

async function importShipment(groups, warehouse, supplier, operator) {
  const created = [];
  let noticeNo = '';   // 这一批共用一个到货通知单号，第一张有效单时取一次
  const badDate = [];   // 日期认不出被跳过的车，必须回报——原来只 console.warn，
                        // 用户看到「已导入 N 单」不会发现少了车，货和账就此对不上
  for (const g of groups) {
    const h = g.head;
    // 日期不是标准 YYYY-MM-DD 就别写脏 date（会导致按日期范围的台账/流水漏掉这单）
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(h.date || ''))) {
      badDate.push(String(h.ticketNo || '(无单号)') + '：' + (h.date || '空'));
      continue;
    }
    const code = await nextCode('in', h.date);   // 原子取号，防并发撞号
    if (!noticeNo) noticeNo = await nextNoticeNo(h.date);   // 全批共用，只在第一张有效单时取

    const items = g.items.map(r => ({
      heat: '', grade: r.grade, spec: r.spec,
      pieces: r.pieces, weight: r.weight,
      // 发货明细没有价，价等结算单来了再回填；在那之前库存页按指导价暂估
      costPrice: 0, costAmount: 0, salePrice: 0, saleAmount: 0,
      settled: false
    }));
    const totalW = Number(items.reduce((s, i) => s + i.weight, 0).toFixed(3));
    const totalP = items.reduce((s, i) => s + i.pieces, 0);

    const res = await db.collection('orders').add({
      data: {
        code: code, mode: 'in', channel: '',
        source: 'import',                 // 导入的，不是现场登记
        noticeNo: noticeNo,               // 到货通知单号 DH-…，同批同号，导出通知单按它归拢
        ticketNo: h.ticketNo,
        contractNo: h.contractNo,
        truck: h.truck, driver: '',
        party: supplier, warehouse: warehouse,
        grade: h.grade, date: h.date, opTime: h.shipTime,
        remark: '建龙发货表导入；提货经办人' + h.handler + '；收货地原文：' + h.recvAddr,
        items: items,
        totalWeight: totalW, totalPieces: totalP,
        totalSale: 0, totalCost: 0,
        payStatus: 'unpaid',
        photos: [],
        // 导入只代表账上有，实物到没到要有人拍小票认一次
        verified: false, verifyBy: '', verifyTime: null,
        operator: operator || '导入',
        voided: false, settleStatus: 'none',
        // byRole 不能少：人员统计按「姓名|岗位」归集，缺了它同一个物采会被拆成两行、
        // 其中一行岗位空白（2026-08-30 巡检抓到，三处都漏了）
        logs: [{ t: new Date(), by: operator || '导入', byRole: 'purchase',
                 act: '建龙发货表导入' }],
        createTime: db.serverDate()
      }
    });
    created.push({ id: res._id, code: code, ticketNo: h.ticketNo, weight: totalW });
  }
  created.badDate = badDate;
  created.noticeNo = noticeNo;
  return created;
}


// ==================== 每日报价 → 建龙入库价 ====================
// 报价表的列位置不固定（网价/建龙/长钢的顺序可能变、可能多一列少一列），
// 所以不写死列号：先在前 10 行里找到含「建龙」的那一行当表头，
// 再按表头文字定位「建龙价」和「规格材质」两列。列挪了也不会取错。


// 报价表自己带着日期（标题行通常写「2026年8月13日 建投物贸太原建筑钢材工程采购指导价」）。
// 不把它抠出来、默认填今天的话，昨天入库的货就会因为「生效日期>入库日期」取不到价，
// 整批变成待定价——这是最容易踩、又最不容易发现的坑。
// 从一段文字里认「报价单生效日期」——**全项目唯一一份**，Excel 路和图片路都走它。
// 2026-09-02 合成：以前 Excel 一份正则、图片另一份，图片那份在「整图 OCR 文字拼成的长串」
// 上匹配，腾讯 OCR 一旦把标题切成「2026」「年8月28日」两格，拼接后中间多一个空格，
// 正则就断了 —— 日期读不出来，上游拿今天顶上直接存，那份报价就挂在错的日子上，
// 而页面照样显示「已存 16 条」，谁也发现不了。所以这里先去掉全部空白再认「年月日」。
// 带分隔符的写法（2026-08-28 / 2026.8.28）仍在原串上认：去空白会把相邻的数字粘成假日期。
// 认出来还要过一遍真伪（2026-00-08、2026-02-30 都能过形状），假的当没认出来。
function pickPriceDate(text) {
  const s = String(text || '');
  const okYMD = (y, m, d) => {
    y = Number(y); m = Number(m); d = Number(d);
    if (!(y >= 2000 && y <= 2099)) return '';
    if (!(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return '';
    const t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return '';
    return y + '-' + pad(m) + '-' + pad(d);
  };
  let m = s.replace(/\s+/g, '').match(/(20\d{2})年(\d{1,2})月(\d{1,2})日?/);
  if (m) { const v = okYMD(m[1], m[2], m[3]); if (v) return v; }
  m = s.match(/(20\d{2})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})/);
  if (m) { const v = okYMD(m[1], m[2], m[3]); if (v) return v; }
  return '';
}

function findPriceDate(raw) {
  for (let r = 0; r < Math.min(raw.length, 10); r++) {
    const v = pickPriceDate((raw[r] || []).join(' '));
    if (v) return v;
  }
  return '';
}

function findPriceHeader(raw) {
  for (let r = 0; r < Math.min(raw.length, 10); r++) {
    const row = raw[r] || [];
    let mill = -1, spec = -1, specAlt = -1, name = -1;
    for (let c = 0; c < row.length; c++) {
      const t = String(row[c] || '');
      if (mill < 0 && t.indexOf('建龙') >= 0) mill = c;
      // 直径列优先认「规格/型号」；「材质」只作兜底——材质列常是 HRB400E 牌号，
      // 里面的 400 会被 priceDiameters 当成直径，绝不能盖过真正的规格列。
      if (spec < 0 && (t.indexOf('规格') >= 0 || t.indexOf('型号') >= 0)) spec = c;
      if (specAlt < 0 && t.indexOf('材质') >= 0) specAlt = c;
      if (name < 0 && (t.indexOf('品名') >= 0 || t.indexOf('名称') >= 0)) name = c;
    }
    if (spec < 0) spec = specAlt;
    if (mill >= 0 && spec >= 0) {
      return { row: r, mill: mill, spec: spec, name: name >= 0 ? name : 0 };
    }
  }
  return null;
}

// 品名决定品类：高线 / 盘螺 / 螺纹钢。Φ6 三种都可能有，靠这个区分
function priceCategory(nameText, specText) {
  const t = String(nameText || '') + String(specText || '');
  if (t.indexOf('盘螺') >= 0) return '盘螺';
  // 「线材」是高线在报价单/发票上的常见写法，和 catOf 保持一致，三处都得认
  if (t.indexOf('高线') >= 0 || t.indexOf('线材') >= 0 || t.indexOf('光圆') >= 0 || t.indexOf('HPB') >= 0) return '高线';
  return '螺纹钢';
}

// 「14mmHRB400E」→[14]；「8-10mm」→[8,10]；一档管两个直径的必须拆开，
// 不拆的话 Φ10 永远匹配不到价
function priceDiameters(specText) {
  const t = String(specText || '');
  const VALID = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 32];
  const range = t.match(/(\d+)\s*[-~～〜－—–‐]\s*(\d+)/);   // 含全角波浪号 ～〜（中文报价表常用，如「8～10mm」）
  if (range) {
    const a = Number(range[1]), b = Number(range[2]);
    // 只有两端都是合法直径、且跨度不大，才当范围展开（8-10）；
    // 否则当单值（如 Φ20-12000 是拿连字符连定尺，不是 20~12000 范围）。
    if (VALID.indexOf(a) >= 0 && VALID.indexOf(b) >= 0 && b > a && b - a <= 4) {
      const out = [];
      for (let d = a; d <= b; d++) if (VALID.indexOf(d) >= 0) out.push(d);
      return out;
    }
    return [a];
  }
  const one = t.match(/(\d+(?:\.\d+)?)/);
  return one ? [Number(one[1])] : [];
}

function parsePriceSheet(raw, spread) {
  const h = findPriceHeader(raw);
  if (!h) return { rows: [], reason: '表里找不到「建龙」这一列，确认传的是每日报价表' };

  const rows = [];
  let lastName = '';
  for (let r = h.row + 1; r < raw.length; r++) {
    const row = raw[r] || [];
    const specText = String(row[h.spec] || '').trim();
    // 品名列常用合并单元格（一个「盘螺」标签管一组），子行读出来是空——向下沿用上一个品名，
    // 否则子行会被 priceCategory 落到「螺纹钢」，把盘螺/高线的价认错品类。
    let nameText = String(row[h.name] || '').trim();
    if (nameText) lastName = nameText; else nameText = lastName;
    const mill = num(row[h.mill]);
    if (!specText || !(mill > 0)) continue;
    // 表尾的注释行（"注：以上为..."）没有规格也没有价，上面那条已经滤掉
    const cat = priceCategory(nameText, specText);
    const dias = priceDiameters(specText);
    if (!dias.length) continue;
    dias.forEach(d => {
      rows.push({
        category: cat,
        label: (nameText ? nameText + ' ' : '') + specText,
        diameter: d,
        mill: mill,
        spread: spread,
        price: Math.max(0, money2(mill - spread))
      });
    });
  }
  return { rows: rows };
}

// ---------- 图片报价识别 ----------
// 报价表常常是群里转发的截图。用腾讯云通用印刷体识别把图上的字连坐标读出来，
// 再按坐标拼成行、挑出建龙那一列的价。认得再准也不直接入库——前端逐条给人核对。
//
// 腾讯云 API 密钥：只从云函数「环境变量」读，源码里不留任何兜底值。
// 这是账号级凭证（不只管 OCR），写进源码等于随代码包一起发出去。
// 配置位置：云开发控制台 → 云函数 settle → 版本与配置 → 环境变量，
// 加 TENCENT_SECRET_ID / TENCENT_SECRET_KEY 两项，保存后重新部署即可。
const OCR_SECRET_ID  = process.env.TENCENT_SECRET_ID  || '';
const OCR_SECRET_KEY = process.env.TENCENT_SECRET_KEY || '';
const OCR_REGION     = process.env.TENCENT_OCR_REGION || 'ap-guangzhou';

async function ocrImage(fileID) {
  if (!OCR_SECRET_ID || !OCR_SECRET_KEY) {
    throw new Error('图片识别未配置密钥：请到云开发控制台 → 云函数 settle → 环境变量，添加 TENCENT_SECRET_ID 与 TENCENT_SECRET_KEY 后重新部署。');
  }
  const res = await cloud.downloadFile({ fileID });
  const b64 = res.fileContent.toString('base64');
  let resp;
  try {
    // 只加载 OCR 这一个模块，别整包引。
    // `require('tencentcloud-sdk-nodejs')` 会把腾讯云**所有产品**的 SDK 都加载一遍——
    // 那个包几十兆，而我们只用文字识别。云函数每次冷启动都要吃这个量，
    // 扫指导价、扫厂库存、扫发票、扫出库单，第一次点都得干等（2026-08-30 查卡顿时发现）。
    // 路径万一在新版包里变了就退回整包，宁可慢也不能让识别整个废掉。
    let OcrClient;
    try {
      OcrClient = require('tencentcloud-sdk-nodejs/tencentcloud/services/ocr/v20181119/ocr_client').Client;
    } catch (e) {
      OcrClient = require('tencentcloud-sdk-nodejs').ocr.v20181119.Client;
    }
    const client = new OcrClient({
      credential: { secretId: OCR_SECRET_ID, secretKey: OCR_SECRET_KEY },
      region: OCR_REGION,
      profile: { httpProfile: { endpoint: 'ocr.tencentcloudapi.com', reqTimeout: 15 } }
    });
    resp = await client.GeneralBasicOCR({ ImageBase64: b64 });
  } catch (e) {
    const code = String((e && e.code) || '');
    const msg = String((e && e.message) || e);
    const all = code + ' ' + msg;
    if (/AuthFailure|SecretId|Signature|Token|password/i.test(all)) {
      throw new Error('腾讯云密钥无效或未授权，请核对 SecretId / SecretKey 后重试。');
    }
    if (/UnauthorizedOperation|NonProductUser|NotOpen|ResourceNotFound|AccountArrears|Balance|Arrears/i.test(all)) {
      throw new Error('腾讯云「文字识别」服务尚未开通或账户异常。请到 console.cloud.tencent.com/ocr 开通通用印刷体识别后重试。');
    }
    if (/LimitExceeded|Quota|FreqLimit|RequestLimit/i.test(all)) {
      throw new Error('图片识别调用超出免费额度或过于频繁，请稍后再试。');
    }
    throw new Error('图片识别失败：' + (code || msg || '未知错误').slice(0, 120));
  }
  const dets = (resp && resp.TextDetections) || [];
  return dets.map(d => {
    const p = d.ItemPolygon || {};
    const x = Number(p.X || 0), y = Number(p.Y || 0), w = Number(p.Width || 0), h = Number(p.Height || 0);
    return { text: String(d.DetectedText || '').trim(), cx: x + w / 2, cy: y + h / 2, h: h || 14 };
  }).filter(c => c.text);
}

function ocrNum(s) {
  // 和 num() 用同一套全角归一：OCR 出「３５５０」这种全角数字时，
  // 不归一的话整行会因为取不到数被静默丢掉。
  const t = String(s)
    .replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xFEE0))
    .replace(/[．。]/g, '.')
    .replace(/[,，\s]/g, '');
  const m = t.match(/\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : NaN;
}

// ---------- 销项发票识别 ----------
// 增值税发票（纸质/全电）版式是国标，票号、开票日期、价税合计三项抽得稳；
// 购买方名称靠位置猜，只用来给挑单列表做过滤，认错了人工改，不影响回填。
// 铁律照旧：识别只做预填，勾选确认过才回填单据。
// 按 y 坐标聚行。锚点用**本行已收字块的滑动均值**，不是第一格的 cy——
// 恒定锚点会让误差沿着一行累积：横版单手持拍一张，倾斜一度、每格漂个几像素，
// 走到第四列就超出阈值，一行被劈成两半，重量掉到下一行去
// （同文件的指导价、厂库存识别用的就是滑动均值，这里原来漏了；2026-08-30 巡检抓到）。
// 阈值也从 0.7 字高放宽到 0.9：横版四列跨度大，太紧比太松更容易出事。
function ocrLines(cells) {
  const cs = (cells || []).filter(c => c && c.text).slice()
    .sort(function (a, b) { return (a.cy - b.cy) || (a.cx - b.cx); });
  const lines = []; let cur = null;
  cs.forEach(function (c) {
    if (!cur || Math.abs(c.cy - cur.cy) > (c.h || 14) * 0.9) {
      cur = { cy: c.cy, n: 1, parts: [c] }; lines.push(cur);
    } else {
      cur.parts.push(c);
      cur.n++;
      cur.cy = cur.cy + (c.cy - cur.cy) / cur.n;   // 滑动均值，跟着这一行的实际走向漂
    }
  });
  return lines.map(function (l) {
    return l.parts.sort(function (a, b) { return a.cx - b.cx; })
      .map(function (x) { return x.text; }).join(' ');
  });
}
function halfWidth(t) {
  return String(t || '').replace(/[０-９]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0xFEE0); });
}
function parseSaleInvoiceImage(cells) {
  const lines = ocrLines(cells).map(halfWidth);
  const all = lines.join('\n');
  const flat = all.replace(/\s+/g, '');
  // 先判这是不是一张发票。不判的话，拿一张提货单去识别也会凑出个金额
  // （行里的「Φ28/12」和「19.472」连起来能被金额正则捞成 12819.47），
  // 票号又是空的，等于给单据盖了个没有号的章。
  if (!/发票|价税合计|税额|开票日期/.test(flat)) {
    return { no: '', date: '', inc: 0, buyer: '', lines: lines.length };
  }

  // 票号：优先跟在「发票号码」后面；否则取全图最长的一串数字（全电 20 位、纸质 8 位）
  let no = '';
  let m = flat.match(/发票号码[:：]?(\d{8,24})/);
  if (m) no = m[1];
  if (!no) {
    const cand = (flat.match(/\d{8,24}/g) || []).filter(function (x) { return x.length === 20 || x.length === 8; });
    cand.sort(function (a, b) { return b.length - a.length; });
    no = cand[0] || '';
  }

  // 开票日期
  let date = '';
  m = flat.match(/开票日期[:：]?(\d{4})年(\d{1,2})月(\d{1,2})日/) || flat.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
  if (m) date = m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  if (!date) { m = flat.match(/(20\d{2})-(\d{2})-(\d{2})/); if (m) date = m[1] + '-' + m[2] + '-' + m[3]; }

  // 价税合计（小写）：取「价税合计」后面的金额；取不到就退而取全图最大的一个两位小数金额
  let inc = 0;
  m = flat.match(/价税合计[^\d]{0,40}?([\d,]+\.\d{2})/);
  if (m) inc = Number(String(m[1]).replace(/,/g, ''));
  if (!inc) {
    const nums = (flat.match(/[\d,]+\.\d{2}/g) || []).map(function (x) { return Number(String(x).replace(/,/g, '')); });
    nums.sort(function (a, b) { return b - a; });
    inc = nums[0] || 0;
  }

  // 购买方名称：版式上购方在前，取第一个「名称:」后面的中文串
  let buyer = '';
  m = all.match(/名\s*称[:：]\s*([^\n]{2,40})/);
  if (m) buyer = String(m[1]).replace(/\s/g, '').replace(/(纳税人识别号|统一社会信用代码).*$/, '');

  return { no: no, date: date, inc: inc, buyer: buyer, lines: lines.length };
}

// ---------- 定价单识别（销售结算价的来源）----------
// 版式：甲方=我方，乙方=客户，表格「品名/材质/规格/含税单价（元/吨）/产地」。
// 规格只给直径（Φ28），定尺不给——所以回填时按直径配价，同直径不同定尺同价。
function quoteRowsFromLines(lines) {
  const rows = [];
  lines.forEach(function (L) {
    // 先归一：千分位逗号去掉、OCR 把「3 260」拆开的空格补上；
    // 再把牌号里的 400 抹掉，否则 HRB400E 的 400 会被当成价
    const t = String(L).replace(/\s+/g, ' ')
      .replace(/(\d)[,\uff0c](\d{3})(?!\d)/g, '$1$2')
      .replace(/(\d)\s(\d{3})(?!\d)/g, '$1$2');
    const dm = t.match(/[\u03a6\u03c6\u0424\u2300]\s*(\d{1,2}(?:\.\d)?)/);
    if (!dm) return;
    const dia = Number(dm[1]);
    if (!(dia >= 5 && dia <= 40)) return;
    const clean = t.replace(/HRB\s*\d{3}\s*E?/ig, ' ').replace(dm[0], ' ');
    const nums = (clean.match(/\d+(?:\.\d+)?/g) || []).map(Number)
      .filter(function (x) { return x >= 500 && x <= 20000; });
    if (!nums.length) return;
    const gm = t.match(/HRB\s*(\d{3})\s*(E?)/i);
    rows.push({
      cat: catOf(t), dia: dia,
      grade: gm ? ('HRB' + gm[1] + (gm[2] ? 'E' : '')) : '',
      price: nums[0]
    });
  });
  return rows;
}
// ---------- 库房盖章出库单识别（2026-08-30 用户定）----------
//
// 版式见用户 2026-08-30 发的实物照片《山晋国际·闻喜库出库明细》：
//   抬头 单据编号 / 发货时间 / 车号 / 司机签字，表体 产品名称|规格|件数|重量，末行合计。
//
// 三件事要先说清楚，不然照抄版式会翻车：
// 一、**抬头「发货单位」「收货单位」两栏是填反的**（发货单位写的是客户，收货单位写的是地址），
//     所以认客户绝不能靠这两栏，只认单据编号——它跟提货申请单是同一套号，对得死死的。
// 二、**司机签字和电话是手写**，通用印刷体认不准，干脆不认，留空让库管自己填。
// 三、**重量是这张单上唯一要紧的数**，认错了后果最重，所以识别完必须过两道校验：
//     明细加总要等于单上合计；再跟系统里的计划吨数比一比，差得离谱要人确认。
// 只归一 Φ，**别删空格、也别动 x**：
//   删空格会把「15 37.485」粘成「1537.485」，件数和重量一起废掉；
//   把整行的 x/X 换成 × 会毁掉车牌——「晋MX8866」变成「晋M×8866」，车牌正则再也认不出。
// 规格里的空格和乘号由下面的正则自己吃（它本来就接受 * x X × ／ 五种分隔符）。
function normOutSpec(t) {
  return String(t || '').replace(/[ФΦφ]/g, 'Φ');
}

function outBillRows(lines) {
  const rows = [];
  lines.forEach(function (L) {
    if (/[合总共小]\s*计/.test(L)) return;
    // 规格有三种写法，都得认（2026-08-30 拿归档里的实物单核出来的）：
    //   新版螺纹 Φ32*12000      —— 定尺用毫米
    //   旧版螺纹 HRB400E/Φ28/12 —— 定尺用米，牌号在前，分隔符是斜杠
    //   盘螺高线 盘螺 Φ8 / 高线 Φ6 —— **没有定尺**，库存里的写法就是「盘螺Φ8」
    // 只认头两种的话，出库单上但凡有一行盘螺，那行就整个丢掉，而合计自校验只会报
    // 「合计和明细对不上」，提示指错方向，库管照着核半天核不出问题在哪。
    let spec = '';
    const coil = /盘螺|高线/.test(L) ? (/盘螺/.test(L) ? '盘螺' : '高线') : '';
    let m = L.match(/[ФΦφ]\s*(\d{1,2})\s*[*xX×╳\/]\s*(\d{1,6})/);
    // Φ 这个字符 OCR 常认丢（认成 中／巾／0／Ø 都见过）。行里明写着品名的，
    // 就不强求这个符号，认「直径 * 定尺」的形状即可（2026-08-31 实物单上抓到）。
    if (!m && /螺纹钢|盘螺|高线/.test(L)) {
      m = L.match(/(?:^|[^\d.])(\d{1,2})\s*[*xX×╳]\s*(\d{3,6})/);
    }
    let after = '';
    if (m) {
      let len = Number(m[2]);
      if (len > 0 && len < 100) len = len * 1000;    // 12 米 → 12000
      // 库房那本连打纸的模板把 9000 打成了 90000（2026-08-31 实物单上抓到，五个零）。
      // 定尺只可能是 6~12 米，多打一位零的除以 10 落回合理区间就按合理的算——
      // 不纠的话这一行永远对不上台账里的 Φ12×9000，库管照着核也核不出问题在哪。
      // 定尺只能是 5~13 米。多打的零一位一位地退，直到落回合理区间：
      // 90000→9000（8-31 那张单）、120000→12000（SJTH-202608-002 那张）。
      // 位数也必须放到 6 位才抓得住 120000——只认 5 位的话，正则只吃掉「12000」，
      // 剩一个 0 留在后面，跟件数、重量排成三个数，于是「15 件 37.485 吨」被读成
      // 「0 件 15 吨」。这种错最毒：不报错、数字看着合理，货凭空少 22 吨。
      while (len > 13000 && len % 10 === 0 && len / 10 >= 5000) len = len / 10;
      spec = 'Φ' + m[1] + '×' + len;
      after = L.slice(L.indexOf(m[0]) + m[0].length);
    } else if (coil) {
      const c = L.match(/[ФΦφ]\s*(\d{1,2})(?!\s*[*xX×╳\/]\s*\d)/);
      if (!c) return;
      spec = coil + 'Φ' + c[1];                      // 盘螺Φ8：跟库存清单里的写法对齐
      after = L.slice(L.indexOf(c[0]) + c[0].length);
    } else { return; }

    const nums = (after.match(/\d+(?:\.\d+)?/g) || []).map(Number);
    let pieces = 0, weight = 0;
    if (nums.length >= 2) { pieces = nums[0]; weight = nums[1]; }
    else if (nums.length === 1) {
      // 只认出一个数就**不猜**。原来一律当重量，结果「螺纹钢 Φ32*12000 15」
      // （重量那格被印章压住或 OCR 漏掉）会把 15 件读成 15.000 吨，
      // 单上没有合计行时连自校验都不报（2026-08-30 巡检抓到）。
      // 带小数的几乎一定是重量；整数太可能是件数，宁可整行不认、让库管手填。
      if (!Number.isInteger(nums[0])) weight = nums[0];
    }
    // 版式是「件数 重量」，但 OCR 偶尔把两格并成一格或者顺序错位。
    // 件数一定是整数、重量几乎一定带小数，据此纠一次；纠不了就原样带回去让库管改。
    if (pieces > 0 && weight > 0 && Number.isInteger(weight) && !Number.isInteger(pieces)) {
      const t = pieces; pieces = weight; weight = t;
    }
    if (!(weight > 0)) return;
    rows.push({
      spec: spec,
      pieces: (pieces > 0 && pieces < 500) ? Math.round(pieces) : 0,
      weight: Number(Number(weight).toFixed(3))
    });
  });
  return rows;
}

function parseOutBillImage(cells) {
  const lines = ocrLines(cells).map(halfWidth).map(normOutSpec);
  const all = lines.join('\n');
  // 认表：不是出库单就别往下走。
  // 原来只要出现「发货单位/收货单位」就认——**磅单印的正好也是这两栏**，
  // 于是误传一张磅单会把「皮重 13.7」当成实发吨数认下来，净重 37.5 反而丢掉，
  // 而磅单没有合计行、sumOk 判「通过」，页面一句提示都没有（2026-08-30 巡检抓到）。
  // 现在要么标题里明写「出库」，要么表体有「件数」这一列——磅单是毛重/皮重/净重，没有件数。
  // 另外见到磅单的三件套就直接拒，别猜。
  if (/毛\s*重|皮\s*重|净\s*重/.test(all)) {
    return { billNo: '', rows: [], lines: lines, notOutBill: '这看着是一张磅单（有毛重/皮重/净重），不是库房出库单。' };
  }
  const looksOut = /出\s*库/.test(all) || (/件\s*数/.test(all) && /重\s*量/.test(all));
  if (!looksOut) {
    return { billNo: '', rows: [], lines: lines };
  }
  let billNo = '';
  // 两套编号都要认（2026-08-30 核归档实物单发现）：
  //   SJTH-YYYYMM-NNN  —— 提货申请单那套，新版出库单跟着用
  //   CK+8位日期+3位序 —— 库房那本连打纸的老规则，单子底下就印着这行说明
  // 认不出编号不猜，让库管从待传清单里自己选，宁可多点一下也不能把货记到别人单上。
  let m = all.match(/SJTH[-\s]?(\d{6})[-\s]?(\d{3})/i);
  if (m) billNo = 'SJTH-' + m[1] + '-' + m[2];
  if (!billNo) {
    m = all.match(/CK[-\s]?(\d{8})[-\s]?(\d{3})/i);
    if (m) billNo = 'CK' + m[1] + '-' + m[2];
  }
  let shipDate = '';
  m = all.match(/(20\d{2})\s*[-年\/.]\s*(\d{1,2})\s*[-月\/.]\s*(\d{1,2})/);
  if (m) {
    const mm = ('0' + m[2]).slice(-2), dd = ('0' + m[3]).slice(-2);
    shipDate = m[1] + '-' + mm + '-' + dd;
  }
  let truck = '';
  m = all.match(/[\u4e00-\u9fa5][A-Z][A-Z0-9]{4,6}/);
  if (m) truck = m[0];
  const rows = outBillRows(lines);
  // 单上的合计，用来跟明细加总对一遍。
  // 「合计」只是最常见的写法，同一个文件里 Excel 出库清单那条路认的是 合计|小计|总计|共计，
  // 这里原来只认「合计」——单上写「总计」就等于把这道自校验静默关掉（2026-08-30 巡检抓到）。
  let total = 0;
  const tl = lines.filter(function (L) { return /[合总共小]\s*计/.test(L); }).pop();
  if (tl) {
    const nums = (tl.match(/\d+(?:\.\d+)?/g) || []).map(Number);
    const dec = nums.filter(function (n) { return !Number.isInteger(n); });
    total = dec.length ? dec[dec.length - 1] : (nums.length ? nums[nums.length - 1] : 0);
  }
  const sum = Number(rows.reduce(function (a, r) { return a + r.weight; }, 0).toFixed(3));
  return {
    billNo: billNo, shipDate: shipDate, truck: truck, rows: rows, lines: lines,
    total: Number(Number(total).toFixed(3)), sum: sum,
    // 合计对不上就让前端拦住：这是挡「看错一位数」最有效的一道
    sumOk: !(total > 0) || Math.abs(total - sum) <= 0.02,
    // 单上压根没找到合计行 —— 这时候 sumOk 只是「没得校验」，不是「校验通过」。
    // 前端要据此提醒人多看一眼，别让它变成前面几道判断的放大器。
    noTotal: !(total > 0)
  };
}

function parseQuoteImage(cells) {
  const lines = ocrLines(cells).map(halfWidth);
  const all = lines.join('\n');
  // 每日指导价表也是「直径 + 价格」两列，不判一下会被当成定价单导进来，
  // 回填的就是钢厂指导价而不是给客户的售价
  if (!/定价单|含税单价|乙\s*方|采购方/.test(all)) return { party: '', rows: [], deliver: '' };
  let party = '';
  let m = all.match(/(?:乙\s*方|采购方|购货方|需\s*方|买\s*方)[:：]\s*([^\n]{4,40})/);
  if (m) party = String(m[1]).replace(/\s/g, '').replace(/[（(]?签[字章].*$/, '');
  const rows = quoteRowsFromLines(lines);
  // 自提/配送：勾选框 OCR 不稳，只把原话带回去让人看，不参与回填
  const deliver = /自提/.test(all) ? 'self' : (/配送/.test(all) ? 'ship' : '');
  return { party: party, rows: rows, deliver: deliver };
}
// 2026-09 起的定价单把「乙方：」改成了「采购方：」，只认乙方的话客户名整个丢掉（d68 用真表抓到）
const QUOTE_PARTY_RE = /(?:乙\s*方|采购方|购货方|需\s*方|买\s*方)[:：]\s*(\S{4,40})/;
function parseQuoteSheet(raw) {
  let hr = -1;
  for (let i = 0; i < Math.min(raw.length, 12); i++) {
    const j = (raw[i] || []).join('|');
    if (j.indexOf('规格') >= 0 && (j.indexOf('单价') >= 0 || j.indexOf('含税') >= 0)) { hr = i; break; }
  }
  let party = '';
  for (let i = 0; i < Math.min(raw.length, 12); i++) {
    const j = (raw[i] || []).join(' ');
    const m = j.match(QUOTE_PARTY_RE);
    if (m) { party = m[1]; break; }
  }
  if (hr < 0) return { party: party, rows: [] };
  const lines = [];
  for (let i = hr + 1; i < raw.length; i++) {
    const r = (raw[i] || []).map(function (x) { return String(x === null || x === undefined ? '' : x); });
    const j = r.join(' ').trim();
    if (j) lines.push(j);
  }
  return { party: party, rows: quoteRowsFromLines(lines) };
}

// 税控系统导出的开票文件（zip 或 xlsx）：只取票面级信息，一张票一条
function parseSaleInvoiceFile(buf, isZip) {
  const out = [];
  const pushInv = function (v) {
    if (!v || !v.no) return;
    out.push({ no: String(v.no), date: v.date || '', inc: Number(v.inc || 0) || 0, buyer: String(v.buyer || v.seller || '').trim() });
  };
  if (isZip) {
    const r = parseInvoiceZip(buf);
    ((r && r.handover && r.handover.invoices) || []).forEach(pushInv);
    if (!out.length && r && r.linesData) {
      const meta = r.linesData.invMeta || {};
      Object.keys(meta).forEach(function (k) { pushInv({ no: k, inc: meta[k].inc }); });
    }
    return out;
  }
  let wb;
  try { wb = XLSX.read(buf, { type: 'buffer' }); } catch (e) { return out; }
  (wb.SheetNames || []).forEach(function (sn) {
    let raw;
    try { raw = sheetRaw1(wb.Sheets[sn]); } catch (e) { return; }
    const h = parseHandover(raw);
    if (h.invoices.length) { h.invoices.forEach(pushInv); return; }
    const d = parseInvLines(raw);
    const meta = d.invMeta || {};
    const head = invHeadInfo(raw);
    Object.keys(meta).forEach(function (k) {
      const hh = head[k] || {};
      pushInv({ no: k, inc: meta[k].inc, date: hh.date, buyer: hh.buyer });
    });
  });
  return out;
}
// 税控导出的开票数据表：票头行上有「开票日期」「购买方名称」。原来只取发票号和金额，
// 日期、购方都是空——销项票页靠购方去配出库单、靠日期回填，空着就配不上、日期被记成当天（2026-09-17 d68）
function invHeadInfo(raw) {
  const out = {};
  let hr = -1;
  for (let i = 0; i < Math.min(raw.length, 10); i++) {
    if ((raw[i] || []).some(function (c) { return String(c || '').trim() === '发票号码'; })) { hr = i; break; }
  }
  if (hr < 0) return out;
  const H = (raw[hr] || []).map(function (c) { return String(c || '').trim(); });
  const iNo = H.indexOf('发票号码'), iDate = H.indexOf('开票日期'), iBuyer = H.indexOf('购买方名称');
  for (let i = hr + 1; i < raw.length; i++) {
    const r = raw[i] || [];
    const no = String(r[iNo] || '').trim();
    if (!no) continue;
    let dv = iDate >= 0 ? r[iDate] : '';
    if (typeof dv === 'number' && dv > 20000) {   // 单元格是日期格式时读出来是序号
      const pc = XLSX.SSF.parse_date_code(dv);
      dv = pc ? pc.y + '-' + pc.m + '-' + pc.d : '';
    }
    const dm = String(dv || '').match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
    out[no] = {
      date: dm ? dm[1] + '-' + ('0' + dm[2]).slice(-2) + '-' + ('0' + dm[3]).slice(-2) : '',
      buyer: iBuyer >= 0 ? String(r[iBuyer] || '').trim() : ''
    };
  }
  return out;
}

// 把 OCR 的文字块（已带 cx/cy/h）按 y 坐标拼成行，再抽出「直径 + 建龙价」
function parsePriceImage(cells) {
  cells = (cells || []).filter(c => c && c.text);
  if (!cells.length) return { rows: [], noHeader: true, sheetDate: '' };

  const hs = cells.map(c => c.h).sort((a, b) => a - b);
  const TOL = (hs[Math.floor(hs.length / 2)] || 14) * 0.7;

  const sorted = cells.slice().sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  const rows = [];
  sorted.forEach(c => {
    const last = rows[rows.length - 1];
    if (last && Math.abs(c.cy - last.cy) <= TOL) {
      last.cells.push(c);
      last.cy = (last.cy * (last.cells.length - 1) + c.cy) / last.cells.length;
    } else {
      rows.push({ cy: c.cy, cells: [c] });
    }
  });
  rows.forEach(r => r.cells.sort((a, b) => a.cx - b.cx));

  // 建龙那一列的 x：表头里「建龙」两个字的位置
  let jlX = null;
  for (const r of rows) {
    for (const c of r.cells) {
      if (c.text.indexOf('建龙') >= 0) { jlX = c.cx; break; }
    }
    if (jlX !== null) break;
  }

  // 网价那一列的 x：表头里「网价」两个字的位置（销售参考价，进货仍用建龙价）
  let netX = null;
  for (const r of rows) {
    for (const c of r.cells) {
      if (c.text.replace(/\s/g, '').indexOf('网价') >= 0) { netX = c.cx; break; }
    }
    if (netX !== null) break;
  }

  // 日期走公共的 pickPriceDate（与 Excel 路同一份实现）。先只在最上面三行里找 ——
  // 报价单的日期只会在标题区，扫整图容易被别处的数字串顶掉；三行里没有再退回整图。
  let sheetDate = '';
  for (let r = 0; r < Math.min(rows.length, 3) && !sheetDate; r++) {
    sheetDate = pickPriceDate((rows[r].cells || []).map(c => c.text).join(' '));
  }
  if (!sheetDate) sheetDate = pickPriceDate(cells.map(c => c.text).join(' '));

  let curCat = '螺纹钢';
  const out = [];
  const seen = {};
  rows.forEach(r => {
    const rowText = r.cells.map(c => c.text).join('');
    // 品类分组标题行
    if (/盘螺/.test(rowText)) curCat = '盘螺';
    else if (/高线|线材/.test(rowText)) curCat = '高线';
    else if (/螺纹/.test(rowText)) curCat = '螺纹钢';

    // 直径：单格内「8-10」按范围展开成 8、10；否则取价格列左侧、最靠近价格的那个直径。
    // 这样最左的序号列（1,2,3…）、价格右侧的涨跌列（+30/-20）里的数字不会被误当直径或范围。
    const VALID = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 32];
    const diaCand = [];
    const prices = [];
    let rangeDias = null;
    r.cells.forEach(c => {
      if (/[年月日期]/.test(c.text)) return;
      const rg = c.text.replace(/\s/g, '').match(/(\d+)\s*[-~～〜－—–‐]\s*(\d+)/);   // 单格内的范围 8-10（含全角波浪号）
      if (rg) {
        const a = Number(rg[1]), b = Number(rg[2]);
        // 与表格路径 priceDiameters 同款护栏：两端都是合法直径、跨度≤4 才展开；
        // 否则（如 OCR 误并的 8-16、或跨档标题）当噪声丢弃，不把一个价复制到一堆直径。
        if (VALID.indexOf(a) >= 0 && VALID.indexOf(b) >= 0 && b > a && b - a <= 4) {
          rangeDias = [];
          for (let d = a; d <= b; d++) if (VALID.indexOf(d) >= 0) rangeDias.push(d);
        }
        return;
      }
      const n = ocrNum(c.text);
      if (isNaN(n)) return;
      if (n >= 4 && n <= 60) diaCand.push({ v: n, cx: c.cx });                    // 小数=直径候选
      else if (n >= 1500 && n <= 9000) prices.push({ v: Math.round(n), cx: c.cx });  // 大数=价
    });
    let dias = [];
    if (rangeDias && rangeDias.length) {
      dias = rangeDias;
    } else if (diaCand.length && prices.length) {
      const pminx = Math.min.apply(null, prices.map(p => p.cx));
      const left = diaCand.filter(d => d.cx < pminx);          // 只认价格列左边的
      const pool = left.length ? left : diaCand;
      const inv = pool.filter(d => VALID.indexOf(d.v) >= 0);
      dias = [(inv.length ? inv : pool).sort((a, b) => b.cx - a.cx)[0].v];  // 最靠近价格的那个
    }
    if (!dias.length || !prices.length) return;                // 不是数据行

    let cat = curCat;
    if (/盘螺/.test(rowText)) cat = '盘螺';
    else if (/高线|线材/.test(rowText)) cat = '高线';

    // 取建龙价：选离「建龙」表头最近的那个数。必须加距离上限——原来没有上限，
    // 某行建龙格为空时会静默拿隔壁长钢/网价当建龙价（实测差 260 元/吨），
    // 而且 noHeader 为 false，前端那条警告根本不会出现。宁可留空让人补。
    const COLW = TOL * 4.5;
    let mill = '', millCx = null;
    if (jlX !== null) {
      let best = null, bd = Infinity;
      prices.forEach(p => { const d = Math.abs(p.cx - jlX); if (d < bd) { bd = d; best = p; } });
      if (best && bd <= COLW) { mill = best.v; millCx = best.cx; }
    } else if (prices.length === 1) {
      mill = prices[0].v; millCx = prices[0].cx;
    }

    let net = '';
    if (netX !== null && prices.length) {
      let bn = null, bnd = Infinity;
      prices.forEach(p => { const d = Math.abs(p.cx - netX); if (d < bnd) { bnd = d; bn = p; } });
      // 判重要比坐标不能比数值：网价和建龙价数值相同是常事，比数值会把好好的网价判没
      if (bn && bnd <= COLW && bn.cx !== millCx) net = bn.v;
    }

    dias.forEach(dia => {
      const key = cat + '|' + dia;
      if (seen[key]) return;
      seen[key] = true;
      out.push({
        diameter: dia,
        category: cat,
        label: cat === '螺纹钢' ? ('Φ' + dia) : ('Φ' + dia + '（' + cat + '）'),
        mill: mill,
        net: net,
        candidates: prices.map(p => p.v)
      });
    });
  });

  return { rows: out, noHeader: jlX === null, sheetDate: sheetDate };
}

// 建龙库存图片识别：OCR文字块 → 各规格库存行。建龙表结构复杂(多材质多库区)，
// 靠表头「库存」定位其列 x，取每行库存数；螺纹取三列(厂内400E/厂内500E/太原)，盘螺/高线取一列。
// 识别不准的由前端逐条核对再入库(和指导价一个思路)。
function parseMillImage(cells){
  cells=(cells||[]).filter(c=>c&&c.text);
  if(!cells.length) return {rows:[],sheetDate:''};
  const hs=cells.map(c=>c.h).sort((a,b)=>a-b);
  const TOL=(hs[Math.floor(hs.length/2)]||14)*0.7;
  const sorted=cells.slice().sort((a,b)=>a.cy-b.cy||a.cx-b.cx);
  const rows=[];
  sorted.forEach(c=>{ const last=rows[rows.length-1];
    if(last&&Math.abs(c.cy-last.cy)<=TOL){ last.cells.push(c); last.cy=(last.cy*(last.cells.length-1)+c.cy)/last.cells.length; }
    else rows.push({cy:c.cy,cells:[c]}); });
  rows.forEach(r=>r.cells.sort((a,b)=>a.cx-b.cx));

  // 「库存」列 x —— 只能从表头那一行取。
  // 原来是全表扫：标题「建龙厂库存表」、表尾「库存合计」都各贡献一个假列 x，
  // 实测会让三列库存整体串一格（第一列取到规格列的直径，最后一列被丢掉）。
  const hasKu = c => c.text.replace(/\s/g,'').indexOf('库存') >= 0;
  let hdr = null, hdrN = 0;
  rows.forEach(r => {
    const n = r.cells.filter(hasKu).length;
    // 同时出现「规格」的那行就是表头，优先；否则取「库存」出现次数最多的那行
    const isSpecRow = r.cells.some(c => c.text.replace(/\s/g,'').indexOf('规格') >= 0);
    if (n && isSpecRow) { hdr = r; hdrN = 99; }
    else if (n > hdrN) { hdrN = n; hdr = r; }
  });
  const stockX = hdr ? hdr.cells.filter(hasKu).map(c => c.cx) : [];
  stockX.sort((a,b)=>a-b);
  const colW=TOL*4.5;
  const specRight = stockX.length ? (stockX[0]-colW*0.6) : Infinity;  // 库存区左界

  // 规格列 x（表头"规格"）
  let specX=null;
  rows.forEach(r=>r.cells.forEach(c=>{ if(specX===null && c.text.replace(/\s/g,'').indexOf('规格')>=0) specX=c.cx; }));
  const specWin = colW*1.3;

  // 日期
  let sheetDate=''; const allText=cells.map(c=>c.text).join(' ');
  let dm=allText.match(/(20\d{2})[年.\-\/](\d{1,2})[月.\-\/](\d{1,2})/);
  if(dm) sheetDate=String(Number(dm[2]))+'.'+String(Number(dm[3]));
  else{ dm=allText.match(/(\d{1,2})[.．](\d{1,2})/); if(dm) sheetDate=String(Number(dm[1]))+'.'+String(Number(dm[2])); }

  const VALID=[6,8,10,12,14,16,18,20,22,25,28,32];

  // 每行：定尺 len、规格列内直径 ownDia
  rows.forEach(r=>{
    const rt=r.cells.map(c=>c.text).join('');
    r.len = /12\s*[米mM]/.test(rt)?'12米':(/9\s*[米mM]/.test(rt)?'9米':'');
    let d=null;
    for(const c of r.cells){
      if(/[米mM]/.test(c.text)) continue;                 // 排除定尺"12米"→12 的污染
      if(specX!==null){ if(Math.abs(c.cx-specX)>specWin) continue; }   // 只认规格列
      else { if(c.cx>=specRight) break; }                 // 无表头时退回：库存区左侧
      const n=ocrNum(c.text);
      if(!isNaN(n)&&VALID.indexOf(n)>=0){ d=n; break; }
    }
    r.ownDia=d; r.rt=rt;
  });

  // 直径标记（规格列里的直径，带 cy）——给定尺行按最近标记派直径
  const markers=rows.filter(r=>r.ownDia!==null).map(r=>({dia:r.ownDia,cy:r.cy}));

  function stocksOf(r){
    return stockX.map(sx=>{ let best=null,bd=Infinity;
      r.cells.forEach(c=>{ if(c.cx<specRight) return;
        const n=ocrNum(c.text); if(!isNaN(n)&&n>=0&&n<1000000){ const dd=Math.abs(c.cx-sx); if(dd<bd&&dd<colW){bd=dd;best=n;} } });
      return best!==null?Math.round(best):0; });
  }

  // 牌号标签 cy：高线/盘螺是两个相邻小带，用最近标签区分（忽略螺纹标签——螺纹靠定尺判）
  let hiCy=null, pgCy=null;
  rows.forEach(r=>{ if(hiCy===null && /高[线線]/.test(r.rt)) hiCy=r.cy; if(pgCy===null && /盘螺/.test(r.rt)) pgCy=r.cy; });

  const out=[]; let enteredLuo=false;
  rows.forEach(r=>{
    if(r.len){                                    // 定尺行 → 螺纹
      enteredLuo=true;
      let dia=r.ownDia;
      if(dia===null && markers.length){ let bd=Infinity; markers.forEach(m=>{const dd=Math.abs(m.cy-r.cy); if(dd<bd){bd=dd;dia=m.dia;}}); }
      if(dia===null) return;
      const s=stocksOf(r);
      out.push({cat:'螺纹钢',name:'Φ'+dia+'×'+r.len,e4:s[0]||0,e5:s[1]||0,ty:s[2]||0,multi:true});
      return;
    }
    if(enteredLuo) return;                         // 螺纹之后的无定尺行（合并标记等）忽略
    if(r.ownDia===null) return;                    // 非数据行
    let c2;                                        // 高线 / 盘螺
    if(hiCy!==null && pgCy!==null) c2 = (Math.abs(r.cy-hiCy)<=Math.abs(r.cy-pgCy))?'高线':'盘螺';
    else if(pgCy!==null) c2='盘螺'; else c2='高线';
    const s=stocksOf(r);
    out.push({cat:c2,name:c2+'Φ'+r.ownDia,stock:s[0]||0,multi:false});
  });
  return {rows:out, sheetDate:sheetDate};
}

// ==================== 查库存：清单（Excel/图片）比对当前结存 ====================
function diaOf(s) { const m = String(s || '').match(/(\d+(?:\.\d+)?)/); return m ? Number(m[1]) : 0; }
// 高线在发票开票项目名里常写作「线材」——认它，否则同一批高线在发票侧被归成螺纹钢、
// 与订单侧「高线」键分叉，逐规格假差异导致核销打不开。线材=高线是钢材标准叫法，
// 订单侧存的都是「高线」字面、不含「线材」，多认这一词只会帮上忙、不会错认既有数据。
function catOf(s) { s = String(s || ''); if (s.indexOf('盘螺') >= 0) return '盘螺'; if (s.indexOf('高线') >= 0 || s.indexOf('线材') >= 0) return '高线'; return '螺纹钢'; }
// 定尺长度：优先认标准标记 ×（normSpec 已把 x* 归一到 ×），保证「Φ20×12000」永远读到 12000，
// 不受规格串里杂散 -NNNN/‌/NNNN 干扰；没有 × 时才退而认 - 和 /（覆盖「Φ14-9000」「Φ14/9000」这类9米写法）。
function lenOf(s) {
  s = String(s || '');
  let m = s.match(/[×xX*]\s*(\d{3,6})/);
  if (m) return Number(m[1]);
  m = s.match(/[\/\-]\s*(\d{3,6})/);
  return m ? Number(m[1]) : 0;
}

// ==================== 出库清单导入：通用表头识别 + 规格匹配 ====================
// 系统在库规格就这 13 个（和 miniprogram/utils/specs.js 一致）。出库导入必须把
// 客户五花八门的写法归到这里面的某一个，否则库存对不上。
// 必须与 miniprogram/utils/specs.js 的 SPEC_NAMES 完全一致
const OUT_SPEC_NAMES = [
  'Φ12×9000', 'Φ12×12000', 'Φ14×9000', 'Φ14×12000',
  'Φ16×9000', 'Φ16×12000', 'Φ18×9000', 'Φ18×12000',
  'Φ20×9000', 'Φ20×12000', 'Φ22×12000', 'Φ25×9000', 'Φ25×12000',
  'Φ28×9000', 'Φ28×12000', 'Φ32×9000', 'Φ32×12000',
  '盘螺Φ6', '盘螺Φ8', '盘螺Φ10', '盘螺Φ12',
  '高线Φ6', '高线Φ8', '高线Φ10'
];
// 9 米、12 米都常备的直径(库里两种都有实货)；其余(仅 22)只有 12 米。
// Φ18、Φ25 于 2026-08 据建龙发货明细补入 9 米（原以为只有 12 米）。
const DUAL_LEN_DIAS = [12, 14, 16, 18, 20, 25, 28, 32];

// 取直径：优先 Φ 后紧跟的 1-2 位；否则剥掉 HRB400E/Q355B 这类牌号再取。
// 不这么做的话「HRB400E」里的 400 会被当成直径。
function diaFrom(s) {
  // normSpec 会把空格全删掉，「Φ22 12米」变成「Φ2212米」——这时直接取 Φ 后 1-2 位
  // 拿到的是定尺里的 12，而 12 恰好是合法直径，于是 Φ14/16/20/22/25/28/32 全被静默
  // 认成 Φ12（实测 31 例里错 18 例）。所以先认「Φ+直径+定尺(9|12)+米/M」这种粘连写法。
  let m = s.match(/Φ(\d{1,2})(?:9|12)(?:米|M)/i);
  if (m) return Number(m[1]);
  m = s.match(/Φ(\d{1,2})(?!\d)/);
  if (m) return Number(m[1]);
  const cleaned = s.replace(/[A-Z]+\d+[A-Z]?/g, '');
  // 清单不写 Φ 时（表头退到「品名/材质」列的情况）同样要先认粘连写法：
  // 「22 12米」归一成「2212米」，直接取 1-2 位会读到定尺 12，
  // 而 Φ12×12000 是合法 SKU，会被标成「已匹配」一路放行到库存，白名单也拦不住。
  m = cleaned.match(/(?:^|[^\d])(\d{1,2})(?:9|12)(?:米|M)/i);
  if (m) return Number(m[1]);
  m = cleaned.match(/(\d{1,2})(?!\d)/);
  return m ? Number(m[1]) : 0;
}

// 把一段规格文本匹配到系统规格；匹配不上返回 ''（让人在预览里手选）
function matchSpec(text) {
  const s = normSpec(text);
  if (!s) return '';
  const cat = catOf(text);
  const dia = diaFrom(s);
  const len = lenOf(s);
  if (cat === '盘螺') return [6, 8, 10, 12].indexOf(dia) >= 0 ? ('盘螺Φ' + dia) : '';
  // 高线原来在这里被一刀切掉（注释写「系统无高线在库规格」），
  // 而入库那条路（shipSpec）却会正常产出「高线Φ8」——于是高线进得来、出不去、
  // 永远取不到价，成为卡死的零金额库存。现在规格表和指导价目录都补齐了，放行。
  if (cat === '高线') return [6, 8, 10].indexOf(dia) >= 0 ? ('高线Φ' + dia) : '';
  if ([12, 14, 16, 18, 20, 22, 25, 28, 32].indexOf(dia) < 0) return '';
  const wants9 = (len === 9000) || /[×/\-]\s*9(?!\d)|9米|9M/i.test(s);
  const wants12 = (len === 12000) || /[×/\-]\s*12(?!\d)|12米|12M/i.test(s);
  if (DUAL_LEN_DIAS.indexOf(dia) >= 0) {
    // 这些直径 9 米、12 米都在库，必须看清定尺，拿不准绝不猜（红标交人工）——
    // 猜错会把 9 米货算进 12 米结存、库存长期对不上。清单写清 ×9000/×12000 即自动匹配。
    if (wants9) return 'Φ' + dia + '×9000';
    if (wants12) return 'Φ' + dia + '×12000';
    return '';
  }
  // 只有 12 米 SKU 的直径（18/22/25）：明确写 9 米则红标（系统无此 SKU），否则按 12 米
  if (wants9) return '';
  return 'Φ' + dia + '×12000';
}

// 前 10 行里找表头：既有「规格/品名」，又有「件数/重量」这类量的列
function findOutHeader(raw) {
  for (let r = 0; r < Math.min(raw.length, 10); r++) {
    const joined = (raw[r] || []).map(c => String(c || '')).join('');
    if (/规格|品名|型号|材质/.test(joined) && /(件|根|支|数量|重量|吨|净重)/.test(joined)) return r;
  }
  return -1;
}
function colIndex(H, keys) {
  // 外层必须扫关键词、内层扫列：反过来的话谁在左边谁先中——真实提货申请单表头是
  // 「序号|项目名称|项目地址|提货单位名称|品名|材质|规格|…」，找单号时「提货单位名称」
  // 含「提货单」先命中，ticketNo 就被填成客户公司全名；之后同一客户每次再导，
  // 单号查重都会报「已存在，可能已经导过了」，这条路彻底堵死。找客户时同理，
  // 「项目名称」含「项目」会抢在「提货单位名称」前面。
  for (const k of keys) {
    for (let i = 0; i < H.length; i++) {
      if (String(H[i] || '').indexOf(k) >= 0) return i;
    }
  }
  return -1;
}

// 出库清单里没有材质列。按品类给默认值：螺纹钢 HRB400E、盘螺/高线（光圆）HPB300。
function gradeOfSpec(spec) {
  const c = catOf(spec);
  return (c === '盘螺' || c === '高线') ? 'HPB300' : 'HRB400E';
}

function parseOutSheet(raw) {
  const hr = findOutHeader(raw);
  if (hr < 0) return { rows: [], reason: '没认出表头。表里得有「规格」列，加上「件数」或「重量」列。' };
  const H = (raw[hr] || []).map(c => String(c || ''));
  // 规格列优先精确「规格/规格型号/型号」，找不到再退化到「品名/材质/名称」——
  // 否则品名列排在规格列左边时会抢占，把整表规格读错。
  let specCol = colIndex(H, ['规格型号', '规格', '型号']);
  if (specCol < 0) specCol = colIndex(H, ['品名', '名称', '材质']);
  const ci = {
    spec: specCol,
    pieces: colIndex(H, ['件数', '根数', '支数', '件']),
    // 重量优先「重量/理论重量/净重/吨位」，不用裸「吨」——避免命中「单价(元/吨)」列
    weight: colIndex(H, ['理论重量', '重量', '净重', '吨位']),
    heat: colIndex(H, ['炉号', '炉批', '批号']),
    truck: colIndex(H, ['车牌', '车号']),
    // 关键词得写准，光调扫描顺序不管用：真实提货申请单的表头是
    // 「序号|项目名称|项目地址|提货单位名称|品名|材质|规格|…」——
    // 裸「提货单」会命中「提货单位名称」，单号就被填成客户公司全名，
    // 之后同一客户每次再导都撞单号查重、报「已经导过了」，路堵死；
    // 裸「项目」会让客户列取到「项目名称」。所以：客户认「提货单位/收货单位」这类
    // 完整词，「项目」放到最后兜底；单号一律要求带「号」或「通知单」。
    party: colIndex(H, ['提货单位', '收货单位', '购货单位', '客户', '往来', '项目名称', '工程']),
    date: colIndex(H, ['日期']),
    ticket: colIndex(H, ['提货单号', '通知单号', '发货单号', '销售单号', '订单号', '单号', '通知单'])
  };
  if (ci.spec < 0) return { rows: [], reason: '没找到「规格」列。' };
  const rows = [];
  for (let r = hr + 1; r < raw.length; r++) {
    const row = raw[r] || [];
    // 合计/小计/总计/共计行整行跳过（标签可能不在规格列），否则汇总吨数会被当成一车重复计入
    if (/合计|小计|总计|共计/.test(row.map(x => String(x || '')).join(''))) continue;
    const specText = String(row[ci.spec] || '').trim();
    if (!specText) continue;
    const weight = ci.weight >= 0 ? num(row[ci.weight]) : 0;
    const pieces = ci.pieces >= 0 ? Math.round(num(row[ci.pieces])) : 0;
    if (!(weight > 0) && !(pieces > 0)) continue;
    const matched = matchSpec(specText);
    rows.push({
      raw: specText,
      spec: matched || specText,
      matched: !!matched,
      pieces: pieces,
      weight: Number(weight.toFixed(3)),
      heat: ci.heat >= 0 ? String(row[ci.heat] || '').trim() : '',
      truck: ci.truck >= 0 ? normTruck(row[ci.truck]) : '',
      party: ci.party >= 0 ? String(row[ci.party] || '').trim() : '',
      date: ci.date >= 0 ? toYMD(row[ci.date]) : '',
      ticket: ci.ticket >= 0 ? String(row[ci.ticket] || '').trim() : ''
    });
  }
  return { rows: rows };
}

// 从一堆文本块（Excel 单元格或 OCR 文字）里抽出钢筋规格：Φ14×12000 / Φ25×9000 / Φ12（盘螺）
function reqSpecTokens(texts) {
  const out = [];
  const seen = {};
  (texts || []).forEach(t => {
    const str = String(t || '');
    // 定尺分隔符除 ×x* 外也认 - 和 /（「Φ20-9000」「Φ20/9000」），和库存端 lenOf 对齐，
    // 否则清单用连字符写 9 米时定尺读成 0、明明有货却报「无货」。Φ 前缀已锚定，杂散 -NNNN 不会误入。
    // 字符类要跟 normSpec 那份对齐：漏了西里尔小写 ф，写成「高线ф8」的行会**静默消失**
    // —— 不报「认不出」，直接不出现在结果里，人以为没这一档。乘号同理补上西里尔 х。
    const re = /[ΦФφф⌀∅]\s*(\d+(?:\.\d+)?)(?:\s*[×xXхХ*/\-]\s*(\d{3,6}))?/g;
    let m;
    while ((m = re.exec(str))) {
      const dia = Number(m[1]);
      if (!(dia >= 4 && dia <= 60)) continue;         // 钢筋直径范围，滤掉电话/单号里的杂数
      const len = m[2] ? Number(m[2]) : 0;
      let cat = '螺纹钢';
      if (/盘螺/.test(str)) cat = '盘螺';
      else if (/高线|光圆|HPB/i.test(str)) cat = '高线';
      const key = cat + '|' + dia + '|' + len;
      if (seen[key]) continue; seen[key] = true;
      const label = 'Φ' + dia + (len ? ('×' + len) : '') + (cat !== '螺纹钢' ? ('（' + cat + '）') : '');
      out.push({ label: label, dia: dia, len: len, cat: cat });
    }
  });
  return out;
}

// 当前结存：按 品类+直径+定尺 汇总（入库 − 出库）。服务端 .get() 上限 100，按 100 翻页取全。
async function stockBySpec() {
  const all = [];
  let skip = 0;
  while (true) {
    const r = await db.collection('orders')
      .where({ voided: _.neq(true), mode: _.in(['in', 'out']) })
      .orderBy('_id', 'asc').skip(skip).limit(1000).get();
    const d = r.data || [];
    all.push.apply(all, d);
    if (d.length < 1000) break;   // 与 limit(1000) 对齐——原来 <100/+100 与 limit1000 不一致，相邻页重叠 900 条、库存被重复累加数倍
    skip += 1000;
  }
  const map = {};
  all.forEach(o => {
    const sign = o.mode === 'in' ? 1 : -1;
    (o.items || []).forEach(it => {
      const s = normSpec(it.spec);
      if (!s) return;
      const key = catOf(s) + '|' + diaOf(s) + '|' + lenOf(s);
      if (!map[key]) map[key] = { cat: catOf(s), dia: diaOf(s), len: lenOf(s), spec: it.spec, weight: 0 };
      map[key].weight += sign * Number(it.weight || 0);
    });
  });
  return map;
}

// ==================== 发票包对账（只读，不写库） ====================
// 钢厂结算后发来 zip：内含 发票移交单.xlsx(票面级) + 开票数据.xlsx(规格明细级) + 若干发票PDF。
// 这里只做三方勾稽（发票内部自洽 + 发票↔我方已结算记录逐规格对平），绝不改任何单据。
// 含税金额列：indexOf('含税金额') 会误命中「不含税金额」，必须排除
function colIncTax(H) {
  for (let i = 0; i < H.length; i++) {
    const h = String(H[i] || '');
    if (h.indexOf('含税金额') >= 0 && h.indexOf('不含税') < 0) return i;
  }
  return -1;
}
// 发票侧规格键：与结算 rowSpecKey 同构（品类|直径|定尺）。product 传开票项目名帮助判品类
function invSpecKey(product, spec) {
  const s = normSpec(spec);
  return catOf(String(product || '') + '|' + String(spec || '')) + '|' + diaOf(s) + '|' + lenOf(s);
}
function sheetRaw1(ws) { return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' }); }
// 认表：明细表(开票数据) vs 移交单
function classifyInvSheet(raw) {
  const head = raw.slice(0, 6).map(r => (r || []).join('|')).join('|');
  if (head.indexOf('开票项目名称') >= 0 || head.indexOf('规格型号') >= 0 || head.indexOf('价税合计') >= 0) return 'lines';
  if (head.indexOf('交接发票登记表') >= 0 || (head.indexOf('发票号码') >= 0 && head.indexOf('含税金额') >= 0)) return 'handover';
  if (head.indexOf('发票号码') >= 0) return 'lines';
  return '';
}
// 移交单：每行一张发票（票面级），末尾一行合计
function parseHandover(raw) {
  let hr = -1;
  for (let i = 0; i < Math.min(raw.length, 10); i++) {
    const j = (raw[i] || []).join('|');
    if (j.indexOf('发票号码') >= 0 && j.indexOf('含税金额') >= 0) { hr = i; break; }
  }
  if (hr < 0) return { invoices: [], total: null };
  const H = (raw[hr] || []).map(x => String(x || ''));
  const cNo = colIndex(H, ['发票号码']), cDate = colIndex(H, ['开票日期']), cSeller = colIndex(H, ['开票方名称', '销售方']);
  const cNoTax = colIndex(H, ['不含税金额']), cTax = colIndex(H, ['税额']), cInc = colIncTax(H);
  const cRate = colIndex(H, ['税率']), cRemark = colIndex(H, ['备注']), cPeriod = colIndex(H, ['结算日期', '结算日']);
  const invoices = []; let total = null;
  for (let i = hr + 1; i < raw.length; i++) {
    const r = raw[i] || [];
    const joined = r.join('|');
    if (joined.indexOf('合计') >= 0) { total = { noTax: num(r[cNoTax]), tax: num(r[cTax]), inc: num(r[cInc]) }; continue; }
    const no = String(r[cNo] || '').trim();
    if (!/^\d{6,}$/.test(no)) continue;
    invoices.push({
      no: no, date: toYMD(r[cDate]), seller: String(r[cSeller] || '').trim(),
      noTax: num(r[cNoTax]), tax: num(r[cTax]), inc: num(r[cInc]), rate: num(r[cRate]),
      subject: String(r[cRemark] || '').trim(), period: String(r[cPeriod] || '').trim()
    });
  }
  return { invoices: invoices, total: total };
}
// 开票数据：每张票一行票头(有发票号码)，下接若干明细行(有规格型号，发票号空)
function parseInvLines(raw) {
  let hr = 0;
  for (let i = 0; i < Math.min(raw.length, 10); i++) {
    const j = (raw[i] || []).join('|');
    if (j.indexOf('规格型号') >= 0 && (j.indexOf('数量') >= 0 || j.indexOf('金额') >= 0)) { hr = i; break; }
  }
  const H = (raw[hr] || []).map(x => String(x || ''));
  const cNo = colIndex(H, ['发票号码']), cInc = colIndex(H, ['价税合计']), cAmt = colIndex(H, ['金额合计']), cTaxSum = colIndex(H, ['税额合计']);
  const cItem = colIndex(H, ['开票项目名称']), cSpec = colIndex(H, ['规格型号']), cQty = colIndex(H, ['数量']);
  // 「金额」「税额」表头各出现两次(合计列+明细列)，明细取最后一个匹配列
  function lastCol(key) { let idx = -1; for (let i = 0; i < H.length; i++) if (String(H[i] || '').indexOf(key) >= 0) idx = i; return idx; }
  const cLineAmt = lastCol('金额'), cLineTax = lastCol('税额'), cLineRate = lastCol('税率');
  const invMeta = {}; const lines = []; let cur = null;
  for (let i = hr + 1; i < raw.length; i++) {
    const r = raw[i] || [];
    const no = String(r[cNo] || '').trim();
    const spec = r[cSpec];
    if (/^\d{6,}$/.test(no)) { cur = no; invMeta[no] = { inc: num(r[cInc]), amt: num(r[cAmt]), tax: num(r[cTaxSum]) }; }
    if (spec !== '' && spec !== null && spec !== undefined) {
      lines.push({
        invoiceNo: cur, item: String(r[cItem] || '').trim(), spec: String(spec).trim(),
        qty: num(r[cQty]), amtNoTax: num(r[cLineAmt]), tax: num(r[cLineTax]), rate: num(r[cLineRate])
      });
    }
  }
  return { invMeta: invMeta, lines: lines };
}
function parseInvoiceZip(buf) {
  const zip = new AdmZip(buf);
  const entries = zip.getEntries().filter(e => !e.isDirectory);
  const xls = entries.filter(e => /\.xlsx$/i.test(e.entryName));
  const pdfs = entries.filter(e => /\.pdf$/i.test(e.entryName));
  // 关键：一个 xlsx 可能有多个工作表——移交单文件常把历史多批各存一个 sheet
  //（实测：移交单里 sheet[0]=上一批、sheet[1]=本批）。原来只读 wb.SheetNames[0]，
  // 于是拿上一批移交单去和本批开票数据对账，发票号全对不上、永远核销不了。
  // 现在遍历每个 xlsx 的每个 sheet，移交单收成候选集，最后选发票号与开票数据对得上的那一批。
  const handovers = [];
  let linesData = null;
  for (const e of xls) {
    let wb;
    try { wb = XLSX.read(e.getData(), { type: 'buffer' }); } catch (err) { continue; }
    for (const sn of (wb.SheetNames || [])) {
      let raw;
      try { raw = sheetRaw1(wb.Sheets[sn]); } catch (err) { continue; }
      const kind = classifyInvSheet(raw);
      if (kind === 'lines') {
        if (!linesData) { const d = parseInvLines(raw); if (d.lines.length) linesData = d; }
      } else if (kind === 'handover') {
        const h = parseHandover(raw); if (h.invoices.length) handovers.push(h);
      } else {
        // 认不出：两种都试一下，哪种解出东西算哪种
        const h = parseHandover(raw);
        if (h.invoices.length) { handovers.push(h); continue; }
        if (!linesData) { const d = parseInvLines(raw); if (d.lines.length) linesData = d; }
      }
    }
  }
  // 选移交单：与开票数据发票号交集最多的那个 sheet（对不上的历史批次自动丢掉）
  let handover = null;
  if (handovers.length === 1) handover = handovers[0];
  else if (handovers.length > 1) {
    const lineNos = {};
    if (linesData) Object.keys(linesData.invMeta || {}).forEach(no => { lineNos[String(no)] = true; });
    let best = null, bestHit = -1;
    handovers.forEach(h => {
      const hit = h.invoices.filter(iv => lineNos[String(iv.no)]).length;
      if (hit > bestHit) { bestHit = hit; best = h; }
    });
    handover = best || handovers[0];
  }
  return { handover: handover, linesData: linesData, pdfCount: pdfs.length };
}
// 移交单结算区间 "8.10-8.16" → [起,止] YMD；年份取自发票开票日期
function parsePeriod(periodStr, year) {
  const s = String(periodStr || '').replace(/\s/g, '').replace(/[—–―−~～至到]/g, '-');
  if (!s) return null;
  // 兼容 "8.10-8.16"、"2026.8.10-2026.8.16"、以及单日 "8.16"（起止同一天）
  let a, b;
  const parts = s.split('-');
  const one = t => { const p = t.split(/[.\/]/).map(Number); if (p.length === 3) return { y: p[0], mo: p[1], d: p[2] }; if (p.length === 2) return { y: year, mo: p[0], d: p[1] }; return null; };
  a = one(parts[0]); b = parts[1] ? one(parts[1]) : a;
  if (!a || !b) return null;
  const fmt = o => o.y + '-' + pad(o.mo) + '-' + pad(o.d);
  // 跨年那一周（如「12.28-1.3」）两端套的是同一个年份，解出来 end 比 start 还早，
  // 区间查询直接查空，发票核销报「这批发货日区间内没有已结算的采购记录」，
  // 每年年底必踩一次，而且提示把人往完全错误的方向引。
  if (fmt(b) < fmt(a) && !parts[1].match(/^\d{4}[.\/]/)) b = { y: b.y + 1, mo: b.mo, d: b.d };
  return { start: fmt(a), end: fmt(b) };
}
// 结算侧聚合：这批发货日区间内、已结算的采购(入库/直发)明细，按规格键汇总
async function settleAggInPeriod(start, end) {
  let all = [], skip = 0;
  for (;;) {
    const q = await db.collection('orders')
      .where({ voided: _.neq(true), date: _.and(_.gte(start), _.lte(end)) })
      .orderBy('_id', 'asc').skip(skip).limit(1000).get();
    all = all.concat(q.data || []);
    if (!q.data || q.data.length < 1000) break;
    skip += 1000;
  }
  const agg = {};
  let unsettled = 0;
  all.forEach(o => {
    if (o.mode === 'out') return;                    // 出库是对外销售，不参与采购发票核销
    (o.items || []).forEach(it => {
      if (it.settled !== true) { unsettled += Number(it.weight || 0); return; }
      const k = itemSpecKey(it);
      const a = agg[k] || (agg[k] = { spec: it.spec, qty: 0, inc: 0, tax: 0 });
      a.qty += Number(it.settleQty || it.weight || 0);
      a.inc += Number(it.costAmount || 0);
      a.tax += Number(it.tax || 0);
    });
  });
  return { agg: agg, unsettled: Number(unsettled.toFixed(3)) };
}
function reconcileInvoice(pkg, settleAgg) {
  const linesData = pkg.linesData || { lines: [], invMeta: {} };
  const handover = pkg.handover || { invoices: [], total: null };
  const invAgg = {};
  linesData.lines.forEach(l => {
    const k = invSpecKey(l.item, l.spec);
    const a = invAgg[k] || (invAgg[k] = { spec: l.spec, qty: 0, inc: 0, tax: 0 });
    a.qty += l.qty; a.inc += (l.amtNoTax + l.tax); a.tax += l.tax;
  });
  // 发票内部自洽
  let lAmt = 0, lTax = 0; linesData.lines.forEach(l => { lAmt += l.amtNoTax; lTax += l.tax; });
  let mAmt = 0, mTax = 0, mInc = 0; Object.keys(linesData.invMeta).forEach(n => { const m = linesData.invMeta[n]; mAmt += m.amt; mTax += m.tax; mInc += m.inc; });
  // 移交单合计：优先用合计行；没有合计行时用逐票含税求和兜底，避免误判不平
  let ho = handover.total;
  if (!ho) {
    let s = 0; (handover.invoices || []).forEach(v => { s += Number(v.inc || 0); });
    ho = { noTax: 0, tax: 0, inc: s };
  }
  // 两张表发票号集合一致性：抓「移交单和开票数据不是同一批」这种拼错文件的情况
  const noHandover = (handover.invoices || []).map(v => v.no).sort().join(',');
  const noLines = Object.keys(linesData.invMeta).sort().join(',');
  const invoiceNoMatch = noHandover.length > 0 && noHandover === noLines;
  // 逐规格
  const keys = Array.from(new Set(Object.keys(invAgg).concat(Object.keys(settleAgg)))).sort();
  const rows = keys.map(k => {
    const iv = invAgg[k] || { spec: '', qty: 0, inc: 0, tax: 0 };
    const st = settleAgg[k] || { spec: '', qty: 0, inc: 0, tax: 0 };
    const dQty = Number((iv.qty - st.qty).toFixed(3));
    const dInc = money2(iv.inc - st.inc);
    // 硬判据是逐规格「数量」精确；含税放宽到 0.10 元容分位舍入
    //（同规格跨多张发货单、发票并行数不同，两边舍入聚合会差几分，非真差异）。
    // 批次含税总额另有 0.02 的硬门槛把关，真错(元级)一定露头。
    let status = 'ok';
    if (!invAgg[k]) status = 'settleOnly';
    else if (!settleAgg[k]) status = 'invoiceOnly';
    else if (Math.abs(dQty) >= 0.001 || Math.abs(dInc) >= 0.10) status = 'diff';
    return {
      spec: iv.spec || st.spec,
      invQty: Number(iv.qty.toFixed(3)), stQty: Number(st.qty.toFixed(3)), dQty: dQty,
      invInc: money2(iv.inc), stInc: money2(st.inc), dInc: dInc,
      status: status
    };
  });
  const invTotalInc = Object.keys(invAgg).reduce((s, k) => s + invAgg[k].inc, 0);
  const stTotalInc = Object.keys(settleAgg).reduce((s, k) => s + settleAgg[k].inc, 0);
  return {
    invoices: handover.invoices,
    checks: {
      lineVsMeta: money2(lAmt - mAmt),
      lineTaxVsMeta: money2(lTax - mTax),
      metaVsHandover: money2(mInc - ho.inc),
      invoiceNoMatch: invoiceNoMatch
    },
    totals: {
      invInc: money2(invTotalInc), stInc: money2(stTotalInc),
      dInc: money2(invTotalInc - stTotalInc), handoverInc: money2(ho.inc || 0)
    },
    rows: rows,
    diffCount: rows.filter(r => r.status !== 'ok').length
  };
}

// 从开票明细建 规格键→发票号/开票日期 映射；一个规格跨多张票=歧义，标记不自动盖
function buildKeyInvoiceMap(pkg) {
  const invDate = {}; (pkg.handover.invoices || []).forEach(v => { invDate[v.no] = v.date; });
  const keyInv = {}, ambiguous = {};
  (pkg.linesData.lines || []).forEach(l => {
    const k = invSpecKey(l.item, l.spec);
    if (keyInv[k] && keyInv[k].no !== l.invoiceNo) ambiguous[k] = true;
    keyInv[k] = { no: l.invoiceNo, date: invDate[l.invoiceNo] || '' };
  });
  return { keyInv: keyInv, ambiguous: ambiguous };
}
// 纯函数：给一张单的 items 盖票号，返回是否有改动 + 计数（可单测，事务体调用它）
function planStampItems(items, keyInv, ambiguous) {
  let changed = false, n = 0, amt = 0, amb = 0;
  (items || []).forEach(it => {
    if (it.settled !== true) return;              // 只给已结算的采购盖票
    const k = itemSpecKey(it);
    if (!keyInv[k]) return;                        // 这批发票没覆盖此规格
    if (ambiguous[k]) { amb++; return; }           // 规格跨多票，不猜，留人工
    if (it.invoiced === true && it.invoiceNo === keyInv[k].no) return;  // 幂等
    if (it.invoiced === true && it.invoiceNo && it.invoiceNo !== keyInv[k].no) { amb++; return; }   // 已盖了别的票号：不覆盖，留人工
    it.invoiced = true; it.invoiceNo = keyInv[k].no; it.invoiceDate = keyInv[k].date;
    changed = true; n++; amt += Number(it.costAmount || 0);
  });
  return { changed: changed, items: n, amount: amt, ambiguous: amb };
}
// 撤销核销：把这批发票盖过的印记摘掉，成本、结算、税额一概不动。
// 认「这一批」靠压缩包里的发票号集合——和核销用的是同一份东西，天然对称，
// 不会误撤到别批的票。已结算状态原样保留，所以撤了还能重新核销。
async function unapplyInvoice(pkg, period, operator) {
  const { keyInv } = buildKeyInvoiceMap(pkg);
  const noSet = {};
  Object.keys(keyInv).forEach(k => { if (keyInv[k] && keyInv[k].no) noSet[String(keyInv[k].no)] = true; });
  if (!Object.keys(noSet).length) return { cars: 0, items: 0, amount: 0 };

  let all = [], skip = 0;
  for (;;) {
    const q = await db.collection('orders')
      .where({ voided: _.neq(true), date: _.and(_.gte(period.start), _.lte(period.end)) })
      .orderBy('_id', 'asc').skip(skip).limit(1000).get();
    all = all.concat(q.data || []);
    if (!q.data || q.data.length < 1000) break;
    skip += 1000;
  }
  const targets = all.filter(o => o.mode !== 'out');
  let cars = 0, items = 0, amt = 0;
  for (const o of targets) {
    let plan = null;
    try {
      await db.runTransaction(async tx => {
        plan = null;
        const cur = await tx.collection('orders').doc(o._id).get();
        const order = cur && cur.data;
        if (!order || order.voided === true) throw { _skip: true };
        // 封账单上 9-18 之前做的核销不撤（封账前的票账一并闭环）
        const oldInv = (order.logs || []).some(l => l && l.act === '发票核销' && (new Date(l.t && l.t.$date !== undefined ? l.t.$date : l.t).getTime() || 0) < SETTLE_LOCK_BEFORE);
        if (oldInv && settleFrozen(order)) throw { _skip: true };
        const its = (order.items || []).slice();
        let n = 0, a = 0;
        its.forEach(it => {
          if (it.invoiced !== true) return;
          if (!noSet[String(it.invoiceNo || '')]) return;   // 不是这批票盖的，不碰
          it.invoiced = false; it.invoiceNo = ''; it.invoiceDate = '';
          n++; a += Number(it.costAmount || 0);
        });
        if (!n) throw { _noop: true };
        const settledItems = its.filter(i => i.settled === true);
        const allInv = settledItems.length > 0 && settledItems.every(i => i.invoiced === true);
        const someInv = settledItems.some(i => i.invoiced === true);
        const logs = (order.logs || []).concat([{ t: new Date(), by: operator || '撤销核销', byRole: 'purchase', act: '撤销发票核销' }]);
        await tx.collection('orders').doc(o._id).update({
          data: { items: its, invoiceStatus: allInv ? 'invoiced' : (someInv ? 'part' : 'none'), logs: logs }
        });
        plan = { items: n, amount: a };
      });
      if (plan) { cars++; items += plan.items; amt += plan.amount; }
    } catch (e) {
      if (e && (e._skip || e._noop)) { /* 这单没这批票的印记，跳过 */ }
      else { console.error('撤销核销失败', o._id, e); }
    }
  }
  return { cars: cars, items: items, amount: money2(amt) };
}

async function applyInvoice(pkg, period, operator) {
  const { keyInv, ambiguous } = buildKeyInvoiceMap(pkg);
  let all = [], skip = 0;
  for (;;) {
    const q = await db.collection('orders')
      .where({ voided: _.neq(true), date: _.and(_.gte(period.start), _.lte(period.end)) })
      .orderBy('_id', 'asc').skip(skip).limit(1000).get();
    all = all.concat(q.data || []);
    if (!q.data || q.data.length < 1000) break;
    skip += 1000;
  }
  const targets = all.filter(o => o.mode !== 'out');
  let cars = 0, items = 0, amt = 0, skipped = 0;
  for (const o of targets) {
    // 计数放事务外累加：runTransaction 冲突会自动重试、回调可能重跑，
    // 在回调里累加会重复计数。只保留最后一次(即提交那次)的 plan，事务成功后再加。
    let plan = null;
    try {
      await db.runTransaction(async tx => {
        plan = null;
        const cur = await tx.collection('orders').doc(o._id).get();
        const order = cur && cur.data;
        if (!order || order.voided === true) throw { _skip: true };
        const its = (order.items || []).slice();
        const p = planStampItems(its, keyInv, ambiguous);
        if (!p.changed) throw { _noop: true };
        const settledItems = its.filter(i => i.settled === true);
        const allInv = settledItems.length > 0 && settledItems.every(i => i.invoiced === true);
        const someInv = settledItems.some(i => i.invoiced === true);
        const logs = (order.logs || []).concat([{ t: new Date(), by: operator || '核销', byRole: 'purchase', act: '发票核销' }]);
        await tx.collection('orders').doc(o._id).update({
          data: { items: its, invoiceStatus: allInv ? 'invoiced' : (someInv ? 'part' : 'none'), logs: logs }
        });
        plan = p;
      });
      if (plan) { cars++; items += plan.items; amt += plan.amount; }
    } catch (e) {
      if (e && e._skip) { skipped++; }
      else if (e && e._noop) { /* 这单无可盖，正常跳过 */ }
      else { console.error('核销失败', o._id, e); }
    }
  }
  // 歧义规格数取批次级去重（某规格跨多张票、不自动盖），不在每单里累加
  return { cars: cars, items: items, amount: money2(amt), skipped: skipped, ambiguous: Object.keys(ambiguous).length };
}

// 出库单解析单独导出，供 lab 演练直接喂假 OCR 结果验证版式，不用真去调腾讯云。
// 云函数运行时不受影响——多挂一个 exports 而已。
exports.__parseOutBillImage = parseOutBillImage;
exports.__parseWarehouseLedger = parseWarehouseLedger;
exports.__reconCompare = reconCompare;
exports.__ledgerSpec = ledgerSpec;
exports.__toYMD = toYMD;
exports.__saveReconExceptions = saveReconExceptions;   // 2026-09-23 待办 4.3：演练用

exports.main = async (event) => {
  try {
    // 统一门禁：所有动作（查库存 / 识别 / 解析 / 导入）都要求已启用账号。
    // 否则任何拿到 openid 的人都能调 parse 拖走全部采购单，或反复调 OCR 烧钱。
    // 写操作下面各自还留着 whoami 判断，冗余但无害，作双保险。
    const _who = await whoami();
    if (!_who) return { ok: false, msg: '账号未启用，无权操作' };
    // 客户角色：结算/发票/识别一律无权，直接挡死（前端也不给入口，这是服务端兜底）
    const _role = await myRole();
    if (_role === 'guest') return { ok: false, msg: '客户账号无权访问结算与发票功能' };
    // 2026-08-30 拆岗：每个动作归哪个岗，一张表说清，和 api 那边一条线。
    // 识别/解析这类只读动作也按岗收——业务经理去识别建龙指导价没有意义，
    // 而且识别完页面会引导他往下走，走到写库那步才被拦，白费一次 OCR 调用。
    // 没列进来的（sniff、lookupStock）三个业务岗都能用。
    const ACTION_ROLE = {
      // 物采：对建龙那一头
      ocrPrice: 'purchase', priceParse: 'purchase', ocrMill: 'purchase',
      shipParse: 'purchase', shipImport: 'purchase',
      create: 'purchase', apply: 'purchase',
      invoiceParse: 'purchase', invoiceApply: 'purchase', invoiceUnapply: 'purchase',
      // parse 是解析建龙结算单/发货表的默认分支，返回里带全部采购车牌、含税单价、金额、税额。
      // 漏进这张表的话，库管和业务经理构造一次调用就能把采购成本全拉走（2026-08-30 巡检抓到）。
      parse: 'purchase',
      // 业务经理：对客户那一头
      planParse: 'sales', outParse: 'sales', outImport: 'sales',
      ocrSaleQuote: 'sales', saleQuoteParse: 'sales',
      ocrSaleInvoice: 'sales', saleInvoiceParse: 'sales',
      // 库管：实物凭证
      ocrOutBill: 'keeper', warehouseRecon: 'keeper',
      // 三个业务岗都能用的只读动作。必须列进来——下面是 fail-closed，不在表里的一律拒
      sniff: '*', lookupStock: '*'
    };
    const ROLE_MSG = {
      purchase: '此操作仅限物采',
      sales:    '此操作仅限业务经理',
      keeper:   '此操作仅限库管和运维'
    };
    // 三个岗各干各的，互不兼任（2026-08-30 用户定：「库管还是干库管的活儿」）。
    // 临时顶班走运维账号，不靠让某个岗兼别人的活来解决。
    // fail-closed：不在归岗表里的 action 一律拒。以前 _need 为 undefined 就跳过检查，
    // 传个乱写的 action 会一路落到文件末尾的默认 parse 分支，把采购单价、金额全拉走
    // （2026-09-02 通篇查抓到；2326 行那句「堵上了」只堵了 action==='parse' 这一种写法）。
    const _act = String(event.action || 'parse');
    // hasOwnProperty：action 传 constructor 之类时别摸到对象原型上去（否则运维会一路落到默认 parse 分支）
    const _need = Object.prototype.hasOwnProperty.call(ACTION_ROLE, _act) ? ACTION_ROLE[_act] : '';
    if (!_need) return { ok: false, msg: '不认识的操作：' + _act };
    // '*' 只放三个业务岗和运维（闻喜库、领导不用这些）
    if (_need === '*' && ['purchase', 'sales', 'keeper', 'admin'].indexOf(_role) < 0) return { ok: false, msg: '此操作仅限业务岗' };
    if (_need !== '*' && _role !== _need && _role !== 'admin') {
      return { ok: false, msg: ROLE_MSG[_need] };
    }
    // 查库存：清单里的规格逐条对当前结存，只报有无 / 在库多少吨
    if (event.action === 'lookupStock') {
      const isImg = !!event.isImage;
      let texts = [];
      if (isImg) {
        const cells = await ocrImage(event.fileID);
        texts = cells.map(c => c.text);
      } else {
        const raw = await readSheet(event.fileID);
        raw.forEach(row => (row || []).forEach(c => { if (c !== '' && c !== null && c !== undefined) texts.push(String(c)); }));
      }
      const reqs = reqSpecTokens(texts);
      if (!reqs.length) {
        return { ok: false, msg: isImg
          ? '没从图片里认出钢筋规格（形如 Φ14×12000）。换张更清楚的，或改传 Excel 清单。'
          : '没从表里认出钢筋规格（形如 Φ14×12000）。确认清单里有「规格」这一列。' };
      }
      const stock = await stockBySpec();
      const rows = reqs.map(q => {
        const exact = stock[q.cat + '|' + q.dia + '|' + q.len] ? stock[q.cat + '|' + q.dia + '|' + q.len].weight : 0;
        const others = [];
        let diaTotal = 0;
        Object.keys(stock).forEach(k => {
          const s = stock[k];
          if (s.cat === q.cat && s.dia === q.dia) {
            diaTotal += s.weight;
            if (s.len !== q.len && s.weight > 0.0005) {
              others.push({ spec: s.spec, weight: Number(s.weight.toFixed(3)) });
            }
          }
        });
        return {
          label: q.label,
          has: exact > 0.0005,
          stock: Number(Math.max(0, exact).toFixed(3)),
          others: others,
          hasOther: others.length > 0 && exact <= 0.0005
        };
      });
      return { ok: true, rows: rows, total: rows.length, hit: rows.filter(r => r.has).length };
    }

    // 上传口只有一个：先认这是哪张表，再走对应的路
    if (event.action === 'ocrPrice') {
      const items = await ocrImage(event.fileID);
      const r = parsePriceImage(items);
      if (!r.rows.length) {
        return { ok: false, msg: '没能从图片里认出报价行。请确认这是每日指导价表、拍全拍清；也可以在「指导价」页手动录入。' };
      }
      return {
        ok: true,
        rows: r.rows,
        noHeader: r.noHeader,
        sheetDate: r.sheetDate,
        stat: {
          total: r.rows.length,
          cats: ['螺纹钢', '盘螺', '高线'].map(c => ({
            cat: c, n: r.rows.filter(x => x.category === c).length
          })).filter(x => x.n)
        }
      };
    }

    if (event.action === 'ocrMill') {
      const items = await ocrImage(event.fileID);
      const r = parseMillImage(items);
      if (!r.rows.length) {
        return { ok: false, msg: '没能从图片认出库存行。请确认这是建龙库存表、拍全拍清；也可在库存页手动更新。' };
      }
      return { ok: true, rows: r.rows, sheetDate: r.sheetDate };
    }

    if (event.action === 'ocrSaleInvoice') {
      const cells = await ocrImage(event.fileID);
      const r = parseSaleInvoiceImage(cells);
      if (!r.no) {
        return { ok: false, msg: '没能从这张图上认出发票号码。回填到单据上的就是票号，认不出就不能往下走——请把整张发票拍全拍正（发票号码那一行要清楚），或改用税控系统导出的开票文件。' };
      }
      return { ok: true, invoices: [r] };
    }

    if (event.action === 'saleInvoiceParse') {
      const res = await cloud.downloadFile({ fileID: event.fileID });
      const buf = res.fileContent;
      const isZip = buf.length > 2 && buf[0] === 0x50 && buf[1] === 0x4B && /\.zip$/i.test(String(event.fileName || ''));
      const invoices = parseSaleInvoiceFile(buf, isZip);
      if (!invoices.length) {
        return { ok: false, msg: '未识别到发票，请上传税控系统导出的开票数据表（含「发票号码」列）或发票照片' };
      }
      return { ok: true, invoices: invoices };
    }

    if (event.action === 'ocrOutBill') {
      const cells = await ocrImage(event.fileID);
      const r = parseOutBillImage(cells);
      if (!r.rows.length) {
        // 原来这里一律回「这张单是横的，竖着拍会认不准」。用户拍得又正又清楚照样报这句，
        // 等于把人往错的方向支（2026-08-31）。现在把图上真读到的字带回去，
        // 认不出是因为什么，看一眼提示条就知道，不用猜。
        const seen = (r.lines || []).filter(function (x) { return /\d/.test(x); }).slice(0, 4);
        return { ok: false,
          msg: r.notOutBill
            || ('没认出明细，下面几行手工填一样能传。'
                + (seen.length ? '图上读到：' + seen.join(' ／ ') : '图上一个数字都没读到，可能是反光或太糊，重拍一张试试。')),
          lines: (r.lines || []).slice(0, 12) };
      }
      return { ok: true, bill: r };
    }

    if (event.action === 'ocrSaleQuote') {
      const cells = await ocrImage(event.fileID);
      const r = parseQuoteImage(cells);
      if (!r.rows.length) {
        return { ok: false, msg: '没能从这张图上认出定价行。请确认这是给客户的定价单（不是钢厂每日指导价表），拍全拍正、看清规格与含税单价两列，或改传定价单表格。' };
      }
      return { ok: true, party: r.party, rows: r.rows, deliver: r.deliver };
    }

    if (event.action === 'saleQuoteParse') {
      const raw = await readSheet(event.fileID);
      const r = parseQuoteSheet(raw);
      if (!r.rows.length) {
        return { ok: false, msg: '未识别到定价行，定价单须包含「规格」与「含税单价」两列' };
      }
      return { ok: true, party: r.party, rows: r.rows, deliver: '' };
    }

    if (event.action === 'sniff') {
      var sheets = await readSheets(event.fileID);
      var sheetNames = Object.keys(sheets);
      if (sheetNames.indexOf('出库明细') >= 0 || sheetNames.indexOf('入库明细') >= 0) {
        return { ok: true, kind: 'warehouseRecon' };
      }
      var raw = sheets[sheetNames[0]] || [];
      const kind = detectKind(raw);
      if (!kind) return { ok: false, msg: '这张表我认不出来。发货明细要有「发货通知单号」列，结算单要有「含税单价」列，每日报价要有「建龙」列。' };
      return { ok: true, kind: kind };
    }

    if (event.action === 'priceParse') {
      const raw = await readSheet(event.fileID);
      const spread = Number(event.spread === undefined ? 103 : event.spread);
      const r = parsePriceSheet(raw, spread);
      if (!r.rows.length) return { ok: false, msg: r.reason || '没解析出任何价格行' };
      const sheetDate = findPriceDate(raw);
      return {
        ok: true,
        spread: spread,
        sheetDate: sheetDate,
        rows: r.rows,
        stat: {
          total: r.rows.length,
          cats: ['螺纹钢', '盘螺', '高线'].map(c => ({
            cat: c, n: r.rows.filter(x => x.category === c).length
          })).filter(x => x.n)
        }
      };
    }

    if (event.action === 'warehouseRecon') {
      var sheets = await readSheets(event.fileID);
      var ledger = parseWarehouseLedger(sheets);
      if (!ledger.out.length && !ledger.inn.length) return { ok: false, msg: '没从台账里解析出有效行。确认表有「出库明细」或「入库明细」sheet，且表头有日期/车号/规格/吨位列。' };
      var allOrders = [];
      var lastId = '';
      for (var oi = 0; oi < 50; oi++) {
        var ow = lastId ? { _id: _.gt(lastId) } : {};
        var or = await db.collection('orders').where(ow).orderBy('_id', 'asc')
          .field({ _id: true, code: true, ticketNo: true, date: true, truck: true, mode: true, voided: true, items: true, totalWeight: true })
          .limit(1000).get().catch(function () { return { data: [] }; });
        if (!or.data || !or.data.length) break;
        or.data.forEach(function (o) { allOrders.push(o); });
        lastId = or.data[or.data.length - 1]._id;
        if (or.data.length < 1000) break;
      }
      // 2026-09-23 待办 4.9（L6）：客户存货的车库房台账里也有、公司单据里没有——先按车号 + 方向 + 前后 3 天认出来单列，
      // 不进差额（否则每一车客户货都被报成「台账有、系统没有」，还会落成异常待办）
      var cjr = await db.collection('customer_stock_jobs').where({ status: _.in(['keeper_confirm', 'completed']) }).limit(1000).get().catch(function () { return { data: [] }; });
      var custJobs = cjr.data || [];
      var outSplit = splitCustLedger(ledger.out, custJobs, 'out'), inSplit = splitCustLedger(ledger.inn, custJobs, 'in');
      var outResult = ledger.out.length ? reconCompare(outSplit.rest, allOrders, 'out') : null;
      var inResult = ledger.inn.length ? reconCompare(inSplit.rest, allOrders, 'inn') : null;
      if (outResult) outResult.cust = outSplit.hit;
      if (inResult) inResult.cust = inSplit.hit;
      try {
        await db.collection('oplog').add({ data: {
          action: 'warehouseRecon', by: event.userInfo && event.userInfo.openId || '', at: db.serverDate(),
          outDateRange: outResult ? [outResult.dateMin, outResult.dateMax] : null,
          inDateRange: inResult ? [inResult.dateMin, inResult.dateMax] : null,
          outSummary: outResult ? { matched: outResult.matched.length, ledgerOnly: outResult.ledgerOnly.length, systemOnly: outResult.systemOnly.length, detailDiff: outResult.detailDiff.length, suspect: outResult.suspect.length } : null,
          inSummary: inResult ? { matched: inResult.matched.length, ledgerOnly: inResult.ledgerOnly.length, systemOnly: inResult.systemOnly.length, detailDiff: inResult.detailDiff.length, suspect: inResult.suspect.length } : null
        } });
      } catch (logErr) {}
      // 2026-09-23 待办 4.3：对出来的差额落成「异常待办」，派给库管（库房台账归他对），处理完留痕。
      // ★ 事后只能记：一张单都不改、不拦；只是把「对不上」变成一条有人负责、能销号的记录。
      // 同一处差异（方向 + 类型 + 日期 + 车号）再对一次不重复建；已销号的不重新打开。
      var rxNew = 0;
      try { rxNew = await saveReconExceptions([['out', outResult], ['inn', inResult]], event.userInfo && event.userInfo.openId || ''); }
      catch (rxErr) { console.error('异常待办没落成', rxErr); }
      return { ok: true, out: outResult, inn: inResult, exceptionsNew: rxNew };
    }

    // 需用计划表(物资需用周计划表-钢材)解析：客户一键导入用。只解析不落库。
    if (event.action === 'planParse') {
      const raw = await readSheet(event.fileID);
      const rows = parsePlanRaw(raw);
      if (!rows.length) {
        return { ok: false, msg: '没读出数据行。确认传的是《物资需用周计划表-钢材》。' };
      }
      return { ok: true, rows: rows,
        stat: { total: rows.length, bad: rows.filter(r => r.flags.length).length,
          weight: Number(rows.reduce((s, r) => s + (Number(r.weight) || 0), 0).toFixed(3)) } };
    }

    if (event.action === 'shipParse') {
      const raw = await readSheet(event.fileID);
      const rows = parseShipment(raw);
      if (!rows.length) {
        return { ok: false, msg: '没读出数据行。确认传的是建龙《产品销售综合报表》发货明细。' };
      }
      const dup = await findDup(rows.map(r => r.ticketNo));
      const marked = rows.map(r => Object.assign({}, r, { dupCode: dup[r.ticketNo] || '' }));
      const fresh = marked.filter(r => !r.dupCode);

      // 按出厂日期查当期报价有没有
      const dates = Array.from(new Set(fresh.map(r => r.date))).filter(Boolean);
      const cov = await priceCoverage(dates);
      const missDates = dates.filter(d => !cov[d]);

      // 一张发货通知单可能有 2-3 个规格 = 2-3 行明细，但业务上是「一车」。
      // 原来 stat 全是行级，前端却按「车」渲染，预览写「共 30 车」、导入完写「12 车」，
      // 同一批货前后两个数对不上。这里另给车级计数，吨数仍按行合计。
      const tset = a => new Set(a.map(r => String(r.ticketNo || '')).filter(Boolean)).size;
      return {
        ok: true,
        rows: marked,
        priceCov: cov,
        missPriceDates: missDates,
        stat: {
          total: tset(rows),
          dup: tset(marked.filter(r => r.dupCode)),
          fresh: tset(fresh),
          lines: rows.length,
          weight: Number(fresh.reduce((s, r) => s + r.weight, 0).toFixed(3)),
          pieces: fresh.reduce((s, r) => s + r.pieces, 0),
          allWeight: Number(rows.reduce((s, r) => s + r.weight, 0).toFixed(3))
        }
      };
    }

    if (event.action === 'shipImport') {
      const who = await whoami();
      if (!who) return { ok: false, msg: '账号未启用，不能导入' };
      const rows = (Array.isArray(event.rows) ? event.rows : []).filter(r => r && !r.dupCode);
      if (!rows.length) return { ok: false, msg: '没有可导入的行，可能都已经入过账了' };
      // 服务端再查一次重，防止两个人同时点导入
      const dup = await findDup(rows.map(r => r.ticketNo));
      const left = rows.filter(r => !dup[r.ticketNo]);
      if (!left.length) return { ok: false, msg: '这些单据刚刚已被导入过了' };
      const created = await importShipment(
        groupByTicket(left),
        String(event.warehouse || '闻喜承岳库'),
        String(event.supplier || '山西建龙实业有限公司'),
        who);
      const ret = {
        ok: true,
        created: created.length,
        noticeNo: created.noticeNo || '',   // 到货通知单号，前端导入完成页显示并可据此导出
        // 跳过的也按车算，跟预览页口径一致（原来是明细行数，一张 3 行的单会报「跳过 3 车」）
        skipped: new Set(rows.filter(r => dup[r.ticketNo]).map(r => String(r.ticketNo || ''))).size,
        badDate: created.badDate || [],
        weight: Number(created.reduce((s, c) => s + c.weight, 0).toFixed(3)),
        list: created
      };
      await oplog(_who, _role, '导入建龙发货表',
        '入账 ' + created.length + ' 车　' + ret.weight + ' 吨'
        + (ret.skipped ? '　跳过重复 ' + ret.skipped + ' 车' : ''));
      return ret;
    }

    if (event.action === 'outParse') {
      const raw = await readSheet(event.fileID);
      const p = parseOutSheet(raw);
      if (!p.rows.length) return { ok: false, msg: p.reason || '没读出出库明细行' };
      const first = k => { for (const r of p.rows) if (r[k]) return r[k]; return ''; };
      const matched = p.rows.filter(r => r.matched).length;
      // 一张清单里可能混着好几辆车。建单只写 head 里那一个车牌，
      // 后面几辆车的货就全记在第一辆名下了。这里把车牌集合回给前端，多于一个就提示分单。
      const trucks = [];
      p.rows.forEach(r => { if (r.truck && trucks.indexOf(r.truck) < 0) trucks.push(r.truck); });
      // 有件数没重量的行导入时会被静默过滤，预览里得先说清楚
      const noWeight = p.rows.filter(r => !(Number(r.weight) > 0)).length;
      return {
        ok: true,
        rows: p.rows,
        trucks: trucks,
        head: { truck: first('truck'), party: first('party'), date: first('date'), ticket: first('ticket') },
        stat: {
          total: p.rows.length, matched: matched, unmatched: p.rows.length - matched,
          trucks: trucks.length, noWeight: noWeight,
          weight: Number(p.rows.reduce((s, r) => s + r.weight, 0).toFixed(3)),
          pieces: p.rows.reduce((s, r) => s + r.pieces, 0)
        }
      };
    }

    if (event.action === 'outImport') {
      const who = await whoami();
      if (!who) return { ok: false, msg: '账号未启用，不能导入' };
      const mode = event.mode === 'direct' ? 'direct' : 'out';
      // 回款方式：prepay 先款后货 / credit 先货后款。只认这两个值，不传一律 prepay。
      const payMode = event.payMode === 'credit' ? 'credit' : 'prepay';
      const head = event.head || {};
      const rows = (Array.isArray(event.rows) ? event.rows : []).filter(r => r && r.spec && Number(r.weight) > 0);
      if (!rows.length) return { ok: false, msg: '没有可导入的行' };
      // 未匹配到系统规格的一律拦下，绝不让野规格进库存
      const bad = rows.filter(r => OUT_SPEC_NAMES.indexOf(r.spec) < 0);
      if (bad.length) return { ok: false, msg: '还有 ' + bad.length + ' 行规格没匹配到系统规格，请在预览里逐条选好再导入。' };
      // 日期只查形状会放过 2026-02-30；认不出的也别静默改成今天——那是把错单据日期悄悄写进账
      const isRealYMD = function (d) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
        const t = new Date(d + 'T00:00:00Z');
        return !isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
      };
      if (head.date && !isRealYMD(String(head.date))) return { ok: false, msg: '出库日期「' + head.date + '」不是有效日期' };
      const dateYMD = head.date ? String(head.date) : beijingYMD();
      const ticket = String(head.ticket || '').trim();
      if (ticket) {
        const dup = await db.collection('orders').where({ ticketNo: ticket, voided: _.neq(true) }).count();
        if (dup.total > 0) return { ok: false, msg: '单号 ' + ticket + ' 已存在，可能已经导过了。' };
      }
      // 渠道和销售单价原来是写死的（一律 external + paid + 售价 0），
      // 用导入方式录的对内保供会显示成「对外销售·已回款」，且这批出库的
      // 销售额和毛利在看板、台账里恒为 0，只能事后逐单走「申请修改」补。
      const channel = event.channel === 'external' ? 'external' : 'internal';
      const items = rows.map(r => {
        const w = Number(Number(r.weight).toFixed(3));
        const sp = Math.max(0, Number(r.salePrice) || 0);   // 夹负：能直接 callFunction 绕过前端输入框
        return {
          // 材质别写死：盘螺/高线是 HPB300，写死 HRB400E 会一路印到提货申请单上发给库房
          heat: String(r.heat || ''), grade: gradeOfSpec(r.spec), spec: r.spec,
          pieces: Math.max(0, Math.round(Number(r.pieces || 0))), weight: w,
          costPrice: 0, costAmount: 0,
          salePrice: sp, saleAmount: money2(w * sp), settled: false,
          // 行级车牌要落（2026-09-02 通篇查抓到）：parseOutSheet 解析出来了，这里以前丢掉，
          // 多车清单导入后整单只剩单头一辆，盖章单按车留口子和提货申请单逐行印车号全退化
          truck: String(r.truck || '')
        };
      });
      const noPrice = missingSalePrice(items, mode);
      if (noPrice) return { ok: false, msg: noPrice };
      const totalSale = money2(items.reduce((s, i) => s + i.saleAmount, 0));
      const totalW = Number(items.reduce((s, i) => s + i.weight, 0).toFixed(3));
      const totalP = items.reduce((s, i) => s + i.pieces, 0);
      // 没单号时按 车号+日期+总重 兜底查重，但只拦「几分钟前刚导过」的（误点重复导入），
      // 不拦同车同日恰好等重的另一趟合法货——那种给单号或稍后再导即可，避免误伤。
      if (!ticket && normTruck(head.truck || '')) {
        const dupList = await db.collection('orders')
          .where({ voided: _.neq(true), mode: mode, date: dateYMD, truck: String(head.truck || '') })
          .orderBy('createTime', 'desc').limit(20).get();
        const nowMs = Date.now();
        const hit = (dupList.data || []).some(o => {
          if (Math.abs(Number(o.totalWeight || 0) - totalW) >= 0.005) return false;
          const ct = o.createTime ? new Date(o.createTime).getTime() : 0;
          return ct && (nowMs - ct) < 30 * 60 * 1000;   // 30 分钟内的同车同日同重 → 判为误导入
        });
        if (hit) return { ok: false, msg: '这车（' + String(head.truck || '') + ' / ' + dateYMD + ' / ' + totalW + ' 吨）几分钟前刚导入过，未重复导入。如确是另一趟货，请稍后再导或填单号。' };
      }
      const _oid = cloud.getWXContext().OPENID || '';
      const code = await nextCode(mode, dateYMD);   // 原子取号，防并发撞号
      const res = await db.collection('orders').add({
        data: {
          // 服务端 add 不会自动带 _openid，归属得自己写；不写的话 ownsSales 判成归属不明，谁都能改（2026-09-18）
          _openid: _oid, salesOpenid: _role === 'sales' ? _oid : '', salesManager: _role === 'sales' ? who : '',
          code: code, mode: mode, channel: channel, source: 'import',
          ticketNo: ticket, contractNo: '', truck: String(head.truck || ''), driver: '',
          party: String(head.party || ''), warehouse: '', grade: gradeOfSpec((rows[0] || {}).spec),
          date: dateYMD, opTime: '', remark: '出库清单导入',
          items: items, totalWeight: totalW, totalPieces: totalP,
          // 回款口径必须和出入库页建单一致（api 的 actAddOrder 是同一套三元）：
          // 对内保供走集团结算恒挂应收；对外销售看回款方式——先款后货落地即已回款，
          // 先货后款挂应收。原来无条件记 paid，导致同一笔对内保供，
          // 走导入录的不进应收、走建单录的进，两个占用率。
          totalSale: totalSale, totalCost: 0,
          payMode: payMode,
          payStatus: (mode !== 'in' && channel === 'external') ? 'paid' : 'unpaid', photos: [],   // 对外一律 paid(2026-09-06)
          verified: false, verifyBy: '', verifyTime: null,
          operator: who, voided: false, settleStatus: 'none',
          // 跟 api 的 actAddOrder 同一套：新单盖 wbRequired 戳，
          // 「开单前必须有库房盖章出库单」那道卡口靠它分新老，不靠日期。
          // 三条建单路（出入库页、计划批准、这里的清单导入）都要盖，漏一条那条路建的单就永远不卡。
          wbRequired: mode !== 'in',
          logs: [{ t: new Date(), by: who, byRole: _role,
            act: (mode === 'direct' ? '登记直发单' : '登记出库单'),
            note: '由出库清单批量导入' }],
          createTime: db.serverDate()
        }
      });
      await oplog(who, _role, mode === 'direct' ? '导入直发清单' : '导入出库清单',
        '单号 ' + code + '　' + totalW + ' 吨　' + totalP + ' 件');
      return { ok: true, created: 1, code: code, weight: totalW, pieces: totalP };
    }

    if (event.action === 'create') {
      const who = await whoami();
      if (!who) return { ok: false, msg: '账号未启用，不能补录' };
      const groups = event.groups || [];
      const out = [];
      for (const g of groups) {
        try {
          out.push(await createFromSettle(g, who));
        } catch (e) {
          console.error('补录失败', e);
          out.push({ error: String(e.message || e) });
        }
      }
      return { ok: true, created: out.filter(x => !x.error).length, fail: out.filter(x => x.error).length };
    }

    if (event.action === 'apply') {
      const who = await whoami();
      if (!who) return { ok: false, msg: '账号未启用，不能回填' };
      // 服务端自己把那张结算单重新解析、重新匹配一遍，前端只负责给出是哪个文件。
      // 原来是前端把 parse 的结果原样回传、服务端照着写：
      //   · 单价/金额/税额全部来自前端，服务端一分钱都没校验；
      //   · 「红冲修正行可以覆盖已结算行」这道开关也由前端传的 reds 决定，
      //     手搓一条负数行就能绕过「该行已结算，不覆盖」，把已核销的成本改成任意值。
      // 重新解析还顺带解决了另一个问题：parse 与 apply 之间单据可能被改过/作废，
      // 现在匹配用的是提交这一刻的库，不是几分钟前的快照。
      if (!event.fileID) return { ok: false, msg: '请重新上传结算单后再回填' };
      const rows = await parseFile(event.fileID);
      if (!rows.length) return { ok: false, msg: '没有从表里读出数据行，请确认上传的是结算单' };
      const m = await matchRows(rows);
      const list = m.result.filter(x => x.status === 'ok');
      const reds = m.result.filter(x => x.status === 'redflush').map(x => x.row);
      const r = await applyRows(list, who, reds);
      // 「有差异」的行不回填成本，但把核对结论(量差)落到对应明细上，结算页能看到差在哪
      const diffs = m.result.filter(x => x.status === 'diff' && x.orderId && x.itemIndex >= 0);
      const byO = {};
      diffs.forEach(x => { (byO[x.orderId] = byO[x.orderId] || []).push(x); });
      for (const oid of Object.keys(byO)) {
        try {
          await db.runTransaction(async tx => {
            const cur = await tx.collection('orders').doc(oid).get();
            const o = cur && cur.data;
            if (!o || o.voided === true) throw { _skip: true };
            const its = (o.items || []).slice();
            let dirty = false;
            byO[oid].forEach(x => {
              const it = its[x.itemIndex];
              if (!it) return;
              if (x.row && rowSpecKey(x.row) !== itemSpecKey(it)) return;
              if (it.settled === true) return;   // 已结算的行不盖差异标
              it.checkStatus = 'diff'; it.checkDiff = Number(x.diff || 0); dirty = true;
            });
            if (!dirty) throw { _skip: true };
            await tx.collection('orders').doc(oid).update({ data: { items: its } });
          });
        } catch (e) { if (!(e && e._skip)) console.error('差异标记失败', oid, e); }
      }
      // 汇总：一致 / 差异 / 未匹配 / 红冲，结算页回填完成后一屏给结论
      const summary = {
        okN: m.result.filter(x => x.status === 'ok').length,
        diffN: m.result.filter(x => x.status === 'diff').length,
        missN: m.result.filter(x => x.status === 'missing').length,
        redN: m.result.filter(x => x.status === 'redflush' || x.status === 'reversed').length,
        extraN: (m.extra || []).length
      };
      await oplog(_who, _role, '回填建龙结算单',
        '对上 ' + list.length + ' 行　一致 ' + summary.okN + '　有差 ' + summary.diffN
        + '　缺 ' + summary.missN);
      return { ok: true, applied: r, matched: list.length, summary: summary };
    }

    // 发票包对账（只读）：解压 zip → 解析发票 → 拉这批发货日内已结算记录 → 三方勾稽
    if (event.action === 'invoiceParse') {
      let buf;
      try { const d = await cloud.downloadFile({ fileID: event.fileID }); buf = d.fileContent; }
      catch (e) { return { ok: false, msg: '下载文件失败，请重新上传发票压缩包。' }; }
      if (!buf || buf.length < 4 || !(buf[0] === 0x50 && buf[1] === 0x4B)) {
        return { ok: false, msg: '这不是压缩包。请把钢厂发来的整个发票 zip 上传（内含发票移交单、开票数据两个表和发票PDF）。' };
      }
      let pkg;
      try { pkg = parseInvoiceZip(buf); }
      catch (e) { return { ok: false, msg: '压缩包解不开或内容不对：' + String(e.message || e) }; }
      if (!pkg.linesData || !pkg.linesData.lines.length) {
        return { ok: false, msg: '压缩包里没找到「开票数据」明细表（要有「规格型号/数量/金额/税额」这些列）。' };
      }
      if (!pkg.handover || !pkg.handover.invoices.length) {
        return { ok: false, msg: '压缩包里没找到「发票移交单」（要有「发票号码/含税金额」这些列）。' };
      }
      const yr = (pkg.handover.invoices[0].date || '').slice(0, 4) || String(new Date(Date.now() + 8 * 3600 * 1000).getUTCFullYear());
      const period = parsePeriod(pkg.handover.invoices[0].period, Number(yr));
      let sa = { agg: {}, unsettled: 0 };
      let periodUsed = period;
      if (period) sa = await settleAggInPeriod(period.start, period.end);
      const rec = reconcileInvoice(pkg, sa.agg);
      return {
        ok: true,
        period: periodUsed,
        subject: pkg.handover.invoices[0].subject || '',
        pdfCount: pkg.pdfCount,
        unsettledInPeriod: sa.unsettled,
        noSettleData: !period || Object.keys(sa.agg).length === 0,
        result: rec
      };
    }

    // 发票核销（写）：重新解析+重新对账，三方全平才允许把发票号盖到已结算发货单上
    if (event.action === 'invoiceApply') {
      const who = await whoami();
      if (!who) return { ok: false, msg: '账号未启用，不能核销' };
      let buf;
      try { const d = await cloud.downloadFile({ fileID: event.fileID }); buf = d.fileContent; }
      catch (e) { return { ok: false, msg: '下载文件失败，请重新上传发票压缩包。' }; }
      if (!buf || buf.length < 4 || !(buf[0] === 0x50 && buf[1] === 0x4B)) {
        return { ok: false, msg: '这不是压缩包，无法核销。' };
      }
      let pkg;
      try { pkg = parseInvoiceZip(buf); } catch (e) { return { ok: false, msg: '压缩包解不开：' + String(e.message || e) }; }
      if (!pkg.linesData || !pkg.linesData.lines.length || !pkg.handover || !pkg.handover.invoices.length) {
        return { ok: false, msg: '发票内容不完整，无法核销。' };
      }
      const yr = (pkg.handover.invoices[0].date || '').slice(0, 4) || String(new Date(Date.now() + 8 * 3600 * 1000).getUTCFullYear());
      const period = parsePeriod(pkg.handover.invoices[0].period, Number(yr));
      if (!period) return { ok: false, msg: '没识别到结算区间，无法核销。' };
      const sa = await settleAggInPeriod(period.start, period.end);
      if (!Object.keys(sa.agg).length) return { ok: false, msg: '这批发货日区间内没有已结算的采购记录，先导入对应结算单再核销。' };
      const rec = reconcileInvoice(pkg, sa.agg);
      const internalOk = Math.abs(rec.checks.lineVsMeta) < 0.02 && Math.abs(rec.checks.lineTaxVsMeta) < 0.02
        && Math.abs(rec.checks.metaVsHandover) < 0.02 && rec.checks.invoiceNoMatch === true;
      const batchOk = Math.abs(rec.totals.dInc) < 0.02;
      if (!(internalOk && batchOk && rec.diffCount === 0)) {
        const msg = rec.checks.invoiceNoMatch === false
          ? '移交单和开票数据不是同一批发票（发票号对不上），无法核销。请确认压缩包里的两张表是配套的。'
          : '三方对账没全平，不能核销。请先在对账页核对差异。';
        return { ok: false, needConfirm: true, msg: msg, result: rec };
      }
      const r = await applyInvoice(pkg, period, who);
      await oplog(who, _role, '认领进项发票', '结算区间 ' + (period.start || '') + ' 至 ' + (period.end || ''));
      return { ok: true, applied: r };
    }

    if (event.action === 'invoiceUnapply') {
      const who = await whoami();
      if (!who) return { ok: false, msg: '账号未启用，不能撤销核销' };
      let buf;
      try { const d = await cloud.downloadFile({ fileID: event.fileID }); buf = d.fileContent; }
      catch (e) { return { ok: false, msg: '下载文件失败，请重新上传这批发票压缩包。' }; }
      if (!buf || buf.length < 4 || !(buf[0] === 0x50 && buf[1] === 0x4B)) {
        return { ok: false, msg: '这不是压缩包，无法撤销。' };
      }
      let pkg;
      try { pkg = parseInvoiceZip(buf); } catch (e) { return { ok: false, msg: '压缩包解不开：' + String(e.message || e) }; }
      if (!pkg.linesData || !pkg.linesData.lines.length || !pkg.handover || !pkg.handover.invoices.length) {
        return { ok: false, msg: '发票内容不完整，认不出是哪一批。请上传当初核销用的那个完整压缩包。' };
      }
      const yr2 = (pkg.handover.invoices[0].date || '').slice(0, 4) || String(new Date(Date.now() + 8 * 3600 * 1000).getUTCFullYear());
      const period2 = parsePeriod(pkg.handover.invoices[0].period, Number(yr2));
      if (!period2) return { ok: false, msg: '没识别到结算区间，无法撤销。' };
      // 撤销不做三方对账校验：对不平恰恰是要撤的常见原因
      const r2 = await unapplyInvoice(pkg, period2, who);
      if (!r2.items) return { ok: false, msg: '这批发票没有可撤销的核销记录（可能已经撤过，或核销的是另一批）。' };
      await oplog(who, _role, '撤销进项发票认领',
        '结算区间 ' + (period2.start || '') + ' 至 ' + (period2.end || ''));
      return { ok: true, unapplied: r2 };
    }
    const rows = await parseFile(event.fileID);
    if (!rows.length) return { ok: false, msg: '未读取到数据行，请确认是否为结算单模板' };
    const m = await matchRows(rows);
    return {
      ok: true,
      total: rows.length,
      sheetUsed: (rows.sheets || []).join('、'),
      sheetAll: (rows.allSheets || []).join('、'),
      sheetFallback: rows.fallback === true,
      result: m.result,
      extra: m.extra,
      stat: {
        matched: m.result.filter(x => x.status === 'ok').length,
        diff: m.result.filter(x => x.status === 'diff').length,
        missing: m.result.filter(x => x.status === 'missing').length,
        redflush: m.result.filter(x => x.status === 'redflush').length,
        redPaired: m.result.filter(x => (x.status === 'redflush' && x.paired) || x.status === 'reversed').length,
        redAlone: m.result.filter(x => x.status === 'redflush' && !x.paired).length,
        restate: m.result.filter(x => x.restate).length,
        redflushAmount: Number(m.result.filter(x => x.status === 'redflush')
          .reduce((a, x) => a + Number((x.row && x.row.amountTax) || 0), 0).toFixed(2)),
        extra: m.extra.length
      }
    };
  } catch (e) {
    // 业务错误一律走上面的 return { ok:false, msg:'人话' }；走到这里的都是意外。
    // 原来把 e.message 原样回给前端：数据库报错里带集合名、errCode、文档 id，一路弹到用户手机上。
    console.error('[settle]', (event && event.action) || '', e);
    const m = String((e && e.message) || e || '');
    // parseFile / assertSpreadsheet 这类是我们自己 throw 的人话，保留
    return { ok: false, msg: /[\u4e00-\u9fa5]/.test(m) ? m : '处理失败，请稍后重试或换一份文件再试' };
  }
};

// 便于本地单测的纯函数导出（云端 exports.main 不受影响）
if (typeof module !== 'undefined' && module.exports) {
  Object.assign(module.exports, {
    matchRowsPure, matchRows, shipSpec, matchSpec, normSpec, num, lenOf, diaOf, catOf,
    detectKind, reqSpecTokens, parseShipment, parseOutSheet, parsePriceSheet, priceDiameters, beijingYMD,
    pickPriceDate, findPriceDate,
    parsePriceImage, OUT_SPEC_NAMES,
    parseInvoiceZip, parseHandover, parseInvLines, classifyInvSheet, invSpecKey, colIncTax,
    parsePeriod, reconcileInvoice, itemSpecKey, buildKeyInvoiceMap, planStampItems,
    parsePlanRaw, planCatOf, applyRows,
    // 本次新增：销项票与定价单识别，本地可单测
    ocrLines, halfWidth, parseSaleInvoiceImage, parseSaleInvoiceFile,
    quoteRowsFromLines, parseQuoteImage, parseQuoteSheet, sheetRaw1
  });
}
