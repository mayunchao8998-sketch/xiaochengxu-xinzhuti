// 导出 Excel：对账表 / 出入库流水 / 库存台账
const cloud = require('wx-server-sdk');
// 2026-09-24 隔离审查（审核定）：日报邮件出了公司就收不回——这里所有出表的备注 / note 一律 maskText，司机电话、证件号一律打码（邮件没有「库管全号」这一支）
const PIIX = require('./pii.js');
const money2 = require('./price.js').r2;   // 2026-09-24 定价技术修正 29（Y03）：金额到分用镜像正本 r2，原先 toFixed 两位遇浮点尾巴会少一分
// 2026-09-24 r89 d181：客户存货台账集合名只许以这一个常量出现（只读，同 api 的写法；字面量散写会被当成别名绕过写入检查）
const CUST_STOCK_LEDGER = 'customer_stock_ledger';
const PII = PIIX;
function expTxt(s) { return PII.maskText(String(s || '')); }   // 和 export/index.js 同名同义——sheetSaleBill 等几段要和 export 一字不差（d36）
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
// xlsx-js-style 是 xlsx 0.18.5 的同 API 分支，多出单元格样式写入（社区版 xlsx 写不了字体/边框）
const XLSX = require('xlsx-js-style');
const db = cloud.database();
const _ = db.command;

const ORG = '山西建投物资贸易有限公司';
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

function n3(v) { return Number(Number(v || 0).toFixed(3)); }
// 合计格：公式要留（人在 Excel 里增删行能自动跟着变），但缓存值必须写真数。
// 原来一律写 v:0 —— 桌面 Excel/WPS 打开会重算所以看不出来，可微信内置的文件预览
// 只渲染缓存值，库房收到的提货申请单合计就是 0。两个都写，哪种阅读器都对。
function sumCell(ws, addr, from, to, col, val) {
  ws[addr] = { t: 'n', v: Number(Number(val || 0).toFixed(3)), f: 'SUM(' + col + from + ':' + col + to + ')' };
}
function n2(v) { return money2(Number(v || 0)); }

// 取价：与小程序前端完全一致——就近沿用（生效日≤发货日的最近一期）+ 周六周日归当周周五
function diaOf(s) { const m = String(s || '').match(/(\d+(?:\.\d+)?)/); return m ? Number(m[1]) : 0; }
// 「线材」是高线在发票/报价单上的常见写法，settle 那边已经认了；这里不认的话
// 同一批货在两侧被归成两个品类、取两个价（差约 100 元/吨）。三份 catOf 必须一致。
function catOf(s) { s = String(s || ''); if (s.indexOf('盘螺') >= 0) return '盘螺'; if (s.indexOf('高线') >= 0 || s.indexOf('线材') >= 0) return '高线'; return '螺纹钢'; }
function toCeil(d) { const t = new Date(d + 'T00:00:00Z'); if (isNaN(t.getTime())) return d; const w = t.getUTCDay(); if (w === 6) t.setUTCDate(t.getUTCDate() - 1); else if (w === 0) t.setUTCDate(t.getUTCDate() - 2); return t.toISOString().slice(0, 10); }
function isWeekend(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
  if (!m) return false;
  const w = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
  return w === 0 || w === 6;
}
function priceOf(prices, spec, date) {
  const dia = diaOf(spec), cat = catOf(spec), d0 = String(date || '');
  if (!d0) return 0;
  const d = toCeil(d0);
  const ctOf = x => { const t = x ? new Date(x).getTime() : 0; return isNaN(t) ? 0 : t; };
  let best = null;
  for (const p of (prices || [])) {
    if (Number(p.diameter) !== dia) continue;
    if (String(p.category || '') !== cat) continue;
    const pd = String(p.date || '');
    if (!pd || pd > d) continue;
    // 和 miniprogram/utils/price.js 同一道硬规则：生效日期落在周六周日的报价一律不认。
    // 把发货日归到周五只挡住了周末当天；到了周一，那条周六的价就成了「日期最晚的一期」，
    // 从此一直沿用。这份副本原来漏了，导出的采购金额会和小程序长期差一截。
    if (isWeekend(pd)) continue;
    // 同一生效日多条时取写入时间更晚的那条（防同日残留旧记录被误用）
    const ct = ctOf(p.createTime);
    if (!best || pd > best.pd || (pd === best.pd && ct > best.ct)) {
      best = { pd: pd, ct: ct, v: Number(p.mill || 0) - Number(p.spread || 0) };
    }
  }
  return best && best.v > 0 ? best.v : 0;
}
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
// 加权平均，结存 × 该规格全历史加权进价。导出台账的「在库均价／货值」靠它和小程序
// 台账页、看板、库存页、经营报告对上同一个数。
// 2026-08-28 由 FIFO 批次成本改回加权平均：出库成本一直按加权均价结转，在库这头按 FIFO
// 留批次会让「采购总额 − 出库成本 = 在库货值」对不平，涨价期系统性虚高占用。
// 取价同 lineCost：已结算行用实际结算价(costPrice，缺则金额÷吨兜底)，未结算按发货当日指导价暂估。
function stockRemainX(orders, prices) {
  const map = {};
  (orders || []).forEach(o => {
    if (o.voided === true) return;
    if (o.mode !== 'in' && o.mode !== 'out') return;   // 直发不进库
    (o.items || []).forEach(it => {
      const w = Number(it.weight || 0);
      if (!(w > 0)) return;
      const k = normSpecX(it.spec);
      if (!map[k]) map[k] = { inW: 0, inAmt: 0, pricedInW: 0, outW: 0 };
      if (o.mode === 'in') {
        // 与 miniprogram/utils/price.js 的 lineCost 同一套兜底：单价与含税金额是结算单上
        // 两个独立的列，缺哪一列都出现过。只落了金额没落单价时，这里若只读 costPrice
        // 就把整批货当成「取不到价」，Excel 台账的在库均价和货值会空掉，
        // 而小程序库存页(金额÷吨兜底)是有数的 —— 两边对不上。
        const unitP = it.settled === true
          ? (Number(it.costPrice || 0) > 0
              ? Number(it.costPrice || 0)
              : (w > 0 && Number(it.costAmount || 0) > 0 ? Number(it.costAmount) / w : 0))
          : priceOf(prices, normSpecX(it.spec), o.date);
        map[k].inW += w;
        // 金额口径同小程序 lineCost：已结算行优先用结算单上的含税金额，没有才 吨×单价。
        // 原来一律 吨×单价，而结算单价与含税金额常不相等（不含税/含税、磅差尾差），
        // Excel 台账与邮件里的在库均价就跟小程序台账、看板差一截（2026-09-17 d66 抓到）。
        const amt = (it.settled === true && Number(it.costAmount || 0) > 0) ? Number(it.costAmount) : w * unitP;
        // 分母只算真取到价的吨，否则均价被无价的吨稀释
        if (unitP > 0) { map[k].inAmt += amt; map[k].pricedInW += w; }
      } else {
        map[k].outW += w;
      }
    });
  });
  const res = {};
  Object.keys(map).forEach(k => {
    const g = map[k];
    const avg = g.pricedInW > 0 ? g.inAmt / g.pricedInW : 0;
    const left = g.inW - g.outW;
    // 出库既按 avg 结转，就从「有价的那部分」扣，恒等式才对得平
    const pricedW = Math.max(0, g.pricedInW - g.outW);
    res[k] = {
      weight: Math.max(0, left),
      cost: Math.max(0, pricedW * avg),   // 金额夹 0：超卖不占资金
      pricedW: pricedW
    };
  });
  return res;
}

// 一行的采购单价：结算过用实际结算价，没结算用发货当日指导价暂估（建龙价−103）
function purchasePrice(it, date, prices) {
  if (it.settled === true) {
    if (Number(it.costPrice) > 0) return Number(it.costPrice);
    // 只落了金额没落单价的已结算行：按 金额÷吨 兜底，与 price.js 的 lineCost 同口径。
    // 以前这里退回指导价，财务对账表拿到的是暂估价不是结算价（2026-09-02 通篇查抓到）
    const w = Number(it.weight || 0), a = Number(it.costAmount || 0);
    if (w > 0 && a > 0) return money2(a / w);
  }
  return priceOf(prices, normSpecX(it.spec), date);
}

// 把二维数组做成一张表，第一行大标题、第二行副信息
function build(title, sub, header, rows, widths) {
  const aoa = [[title], [sub], [], header].concat(rows);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const last = header.length - 1;
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: last } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: last } }
  ];
  ws['!cols'] = (widths || header.map(() => 14)).map(w => ({ wch: w }));
  return ws;
}

// ---------- 结算对账表 ----------
function sheetSettle(data, operator) {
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
const CN = require('./custname.js');   // 2026-09-23 待办 1.8：与小程序 utils/custname.js 逐字镜像
// 2026-09-23 待办 1.10（D13）：经办、业务经理、改单人一律「单位 · 姓名」/「公司 · 姓名」——单据上只存了姓名，导出时按账号名录补（同 api loadPeople）
let PEOPLE = {};
async function loadPeople() {
  try {
    const r = await db.collection('users').field({ name: true, role: true, orgUnit: true, company: true }).limit(1000).get();
    PEOPLE = CN.buildPeople(r.data || []);
  } catch (err) { PEOPLE = {}; }
}
function pn(v, co) {
  const s = String(v || '').trim();
  const m = /^(.+?)（代(.+)）$/.exec(s);
  if (m) return pn(m[1], co) + '（代' + CN.nameLabel(m[2], PEOPLE) + '）';
  return CN.opLabel(s, co, '', PEOPLE);
}
async function sheetFlow(start, end, operator) {
  // 分页拉全，避免超过 1000 单被静默截断、流水少行
  const where = { voided: _.neq(true), date: _.gte(start).and(_.lte(end)) };
  let orders = [], skip = 0;
  for (;;) {
    const r = await db.collection('orders').where(where)
      .orderBy('date', 'asc').orderBy('createTime', 'asc')
      .skip(skip).limit(1000).get();
    orders = orders.concat(r.data || []);
    if (!r.data || r.data.length < 1000) break;
    skip += 1000;
  }

  const prices = await loadPrices();
  const rows = [];
  let i = 0, wSum = 0, pSum = 0, cSum = 0, sSum = 0;
  // 2026-09-24 同步线 S6 3-1 / 3-2（规格-S3S4S6 §九）：末尾隐藏列要的回款依据——方案上真实存在的付款凭证（只认云存储里还在的文件）
  const hid = await flowHiddenCtx(orders);

  orders.forEach(o => {
    (o.items || []).forEach((it, k) => {
      i++;
      // 采购成本只归进货侧（入库/直发）；纯出库行不摊采购额，否则「采购金额合计」会把出库吨
      // 也按当日指导价算进去，与看板(仅in/direct)、台账(仅in)口径打架、虚高。
      const isBuy = o.mode === 'in' || o.mode === 'direct';
      // 采购单价：结算过用真实价，没结算用发货当日指导价暂估（建龙价−103），不再留空
      const cPrice = isBuy ? purchasePrice(it, o.date, prices) : 0;
      // 已结算判定与小程序 lineCost 统一：只看 settled + 有含税金额，不再卡 costPrice>0
      // （结算单缺单价列时 costPrice 可能为0但 costAmount>0，不能因此回退暂估还标已结算）
      const settledOk = isBuy && it.settled === true && Number(it.costAmount) > 0;
      // 已结算行用存下来的真实结算金额（和小程序 lineCost 一致，避免磅差/尾差导致导出对不上），
      // 未结算才按 重量×暂估单价 计
      const cAmt = !isBuy ? 0
        : (settledOk ? Number(it.costAmount || 0)
                     : money2(Number(it.weight || 0) * cPrice));
      const est = isBuy && !settledOk && cPrice > 0;
      // 采购单价列：已结算行显示含税单价(=含税金额÷重量)，保证「单价×吨=金额」逐行对得上；
      // 否则会出现 costPrice(不含税)×吨 ≠ costAmount(含税) 的对不上
      const cPriceShow = (settledOk && Number(it.weight) > 0)
        ? money2(Number(it.costAmount) / Number(it.weight)) : cPrice;
      wSum += Number(it.weight || 0);
      pSum += Number(it.pieces || 0);
      cSum += cAmt;
      // 销售额口径（已定）：出库 + 直发全算，不分对内保供还是对外销售。
      // 与经营报告一致。原来这里只加对外，导致同一个月报表 65 万、这张表 20 万。
      const isSale = (o.mode !== 'in');
      sSum += isSale ? Number(it.saleAmount || 0) : 0;
      rows.push([
        i, showCode(o), MODE_TEXT[o.mode] || '',
        o.channel === 'internal' ? '对内保供' : (o.channel === 'external' ? '对外销售' : ''),
        // 车号/司机按行印：多车单的行级车牌才是权威，单头只是「晋A 等 N 车」（2026-09-02）
        o.date || '', o.opTime || '', it.truck || o.truck || '', it.driver || o.driver || '',
        o.party || '', o.ticketNo || '',
        it.spec || '', it.grade || '', it.heat || '',
        // 2026-09-24 待办 D23：盘螺按过磅吨，件数格留空（不写换算出来的假件数）
        (String(it.spec || '').indexOf('盘螺') >= 0 ? '' : Number(it.pieces || 0)), n3(it.weight),
        isBuy ? n2(cPriceShow) : '', isBuy ? n2(cAmt) : '',
        isSale ? n2(it.salePrice) : '', isSale ? n2(it.saleAmount) : '',
        // 凭证：入库看照片；销售出库的凭证是库房盖章出库单（按车一张，新老结构都认），
        // 以前只看 photos，出库单这一列恒为「缺」
        hasVoucher(o, it),
        // 结算状态必须按**这一行**判，不能用整单的 settleStatus：
        // 部分结算的单会出现「这行是真金实价却印未结算」，或更糟——
        // 「这行是按指导价暂估的，却盖章说已结算」，拿去跟钢厂核就是错账。
        (it.settled === true) ? '已结算' : (est ? '未结算(暂估)' : '未结算'),
        pn(o.operator, o.party), full(o.createTime),   // 2026-09-23 待办 1.8（D11）：经办客户只印公司名
        k === 0 ? require('./pii.js').maskText(o.remark || '') : ''   // 2026-09-24 个人信息出口 #36：邮件出了公司就收不回，备注里的号码打码
      ].concat(flowHiddenCols(o, it, hid, false)));
    });
  });

  rows.push([]);
  rows.push(['合计', '', '', '', '', '', '', '', '', '', '', '', '',
    pSum, n3(wSum), '', n2(cSum), '', n2(sSum), '', '', '', '', ''].concat(FLOW_HIDDEN.map(() => '')));   // S6：合计行补空格，保持列位
  // S3 墓碑：小程序里删掉的行附在合计之后（不进合计），隐藏列 deleted=true；Mac 端按它把总表那一行标「已删 · 待核」，不自动删
  orders.forEach(o => (o.lineTombs || []).forEach(t => {
    rows.push(['', showCode(o), MODE_TEXT[o.mode] || '', '', o.date || '', '', t.truck || o.truck || '', '', o.party || '', o.ticketNo || '',
      t.spec || '', '', '', '', '', '', '', '', '', '', '', '', '', '（已删）'].concat(flowHiddenCols(o, t, hid, true)));
  }));

  const ws = build(
    ORG + '　' + WH + '　出入库流水表',
    '统计期间：' + start + ' 至 ' + end + '　制表人：' + (operator || '') + '　制表日期：' + stamp(),
    ['序号', '单据编号', '类型', '结算方式', '业务日期', '装卸时间', '车牌号', '司机',
     '供货/收货单位', '提货通知单号', '规格', '牌号', '炉批号',
     '件数', '理论重量(吨)', '采购单价(元/吨)', '采购金额(元)', '销售单价(元/吨)', '销售金额(元)',
     '凭证', '结算状态', '登记人', '登记时间', '备注'].concat(FLOW_HIDDEN),
    rows,
    [6, 16, 8, 10, 12, 10, 12, 10, 18, 16, 16, 10, 14, 8, 13, 15, 14, 15, 14, 7, 10, 10, 17, 18].concat(FLOW_HIDDEN.map(() => 0))
  );
  // 隐藏列：列宽 0 + hidden，不改前面任何一列的顺序和名字（Mac 端 recon_tables 按列位读）；标题合并只到可见列
  ws['!cols'] = ws['!cols'].map((c, ci) => ci >= 24 ? { wch: 0, hidden: true } : c);
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 23 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: 23 } }];
  return ws;
}
// 2026-09-24 同步线 S6 3-5（规格-S5S7 §八、演练断言 5-1 / 5-5 / 5-8）：客户存货表——按货主公司（单据固定的 companyKey）× 规格，
// 五列 balance（账面）/ available（可用）/ reserved（待执行占用）/ inTransit（已导出在途）/ frozen（冻结差异），同一截至时刻 cutoffAt；
// 算法调 custstock.availOf（和 api 页面、提交校验同一份，preflight【十二】逐字核）。只有客户货权，不出我方经营库存、成本、资金
async function buildCustStockBook(cutoffAt) {
  const CUST = require('./custstock.js');
  // 2026-09-24 r89 d181：pull 收集合对象（不收集合名），台账那处只以 collection(CUST_STOCK_LEDGER) 出现，d181 的别名检查才认得出是只读
  const pull = async (c, where) => { let out = [], skip = 0; for (;;) { const r = await c.where(where).skip(skip).limit(1000).get().catch(() => ({ data: [] })); out = out.concat(r.data || []); if (!r.data || r.data.length < 1000) break; skip += 1000; } return out; };
  const led = await pull(db.collection(CUST_STOCK_LEDGER), { spec: _.exists(true) });
  const jobs = await pull(db.collection('customer_stock_jobs'), { direction: 'out', status: _.in(['keeper_export', 'wenxi_pending', 'keeper_confirm', 'exception']) });
  const diffs = await pull(db.collection('diff_cases'), { status: _.in(['open', 'review']) });
  const keyOf = x => String((x && (x.companyKey || x.company || x.customerOpenid)) || '');
  const groups = {};
  const g = k => groups[k] || (groups[k] = { name: '', led: [], jobs: [], diffs: [] });
  led.forEach(x => { const G = g(keyOf(x)); G.led.push(x); if (!G.name && x.company) G.name = String(x.company); });
  jobs.forEach(x => g(keyOf(x)).jobs.push(x));
  diffs.forEach(x => { if (x.companyKey && groups[x.companyKey]) groups[x.companyKey].diffs.push(x); });
  const aoa = [['客户存货（货主 × 规格）'], ['截至 ' + cutoffAt], ['公司', 'companyKey', '规格', 'balance', 'available', 'reserved', 'inTransit', 'frozen', 'cutoffAt']];
  let n = 0;
  Object.keys(groups).sort().forEach(k => {
    const G = groups[k], av = CUST.availOf(G.led, G.jobs, G.diffs);
    Object.keys(av).sort().forEach(sp => {
      const x = av[sp];
      if (!x.book && !x.reserved && !x.inTransit && !x.frozen) return;
      aoa.push([G.name || k, k, sp, x.book, x.avail, x.reserved, x.inTransit, x.frozen, cutoffAt]); n++;
    });
  });
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [24, 24, 16, 12, 12, 12, 12, 12, 26].map(w => ({ wch: w }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '客户存货');
  return { buf: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }), count: n };
}
// 2026-09-24 同步线 S6 3-1（规格-S3S4S6 §九）：流水表末尾的隐藏列，表头原文就是字段名
const FLOW_HIDDEN = ['orderId', 'lineId', 'vehicleId', 'deleted', 'rev', 'payEvidence', 'payProofIds', 'receiptId', 'docStatus', 'docStatusText', 'voided', 'companyKey', 'sfn', 'lineHash'];
// 回款依据只说凭证在不在（**不等于已回款**，Codex 第五轮）：方案上有、且云存储里真实存在的付款凭证 → 「已有付款凭证」，否则「待财务核对」。
// 云端 payStatus / payMode 一律不读不改；receiptId（核实过的到账记录）现在系统里还没有，这一列全空
async function flowHiddenCtx(orders) {
  const pids = Array.from(new Set(orders.map(o => String(o.planId || '')).filter(Boolean)));
  const proofOf = {};
  for (let k = 0; k < pids.length; k += 50) {
    const r = await db.collection('plans').where({ _id: _.in(pids.slice(k, k + 50)) }).field({ payProof: true }).get().catch(() => ({ data: [] }));
    (r.data || []).forEach(p => { proofOf[String(p._id)] = (Array.isArray(p.payProof) ? p.payProof : []).map(String).filter(Boolean).slice(0, 9); });
  }
  const all = Array.from(new Set([].concat.apply([], Object.keys(proofOf).map(k => proofOf[k]))));
  const alive = {};
  for (let k = 0; k < all.length; k += 50) {
    const r = await cloud.getTempFileURL({ fileList: all.slice(k, k + 50) }).catch(() => null);
    ((r && r.fileList) || []).forEach(f => { if (f && Number(f.status) === 0) alive[String(f.fileID)] = true; });
  }
  return { proofOf: proofOf, alive: alive };
}
function flowHiddenCols(o, it, hid, tomb) {
  const ST = require('./state12.js');
  const st = ST.of('order', o) || {};
  const pf = ((hid.proofOf || {})[String(o.planId || '')] || []).filter(f => (hid.alive || {})[f]);
  const lh = require('crypto').createHash('sha1').update([it.truck || o.truck || '', it.spec || '', String(Math.round(Number(it.pieces) || 0)), Number(it.weight || 0).toFixed(3), Number(it.salePrice || 0)].join('|')).digest('hex').slice(0, 8);
  return [String(o._id || ''), String(it.lineId || ''), String(o.vehicleId || ''), tomb ? 'true' : '', Number(o.rev || 0),
    pf.length ? '已有付款凭证' : '待财务核对', pf.join(','), '', String(st.code || ''), String(st.label || ''), o.voided === true ? 'true' : 'false',
    typeof o.companyKey === 'string' ? o.companyKey : '', o.mode === 'in' ? String(o.ticketNo || '') : '', tomb ? '' : lh];
}

// ---------- 库存台账 ----------
async function sheetLedger(start, end, operator) {
  const grp = {
    _id: '$items.spec',
    inW: _.aggregate.sum(_.aggregate.cond({ if: _.aggregate.eq(['$mode', 'in']), then: '$items.weight', else: 0 })),
    outW: _.aggregate.sum(_.aggregate.cond({ if: _.aggregate.eq(['$mode', 'out']), then: '$items.weight', else: 0 })),
    inAmt: _.aggregate.sum(_.aggregate.cond({ if: _.aggregate.eq(['$mode', 'in']), then: '$items.costAmount', else: 0 })),
    inP: _.aggregate.sum(_.aggregate.cond({ if: _.aggregate.eq(['$mode', 'in']), then: '$items.pieces', else: 0 })),
    outP: _.aggregate.sum(_.aggregate.cond({ if: _.aggregate.eq(['$mode', 'out']), then: '$items.pieces', else: 0 }))
  };

  const pre = await db.collection('orders').aggregate()
    .match({ voided: _.neq(true), mode: _.in(['in', 'out']), date: _.lt(start) })
    .unwind('$items').group(grp).limit(1000).end();

  const cur = await db.collection('orders').aggregate()
    .match({ voided: _.neq(true), mode: _.in(['in', 'out']), date: _.gte(start).and(_.lte(end)) })
    .unwind('$items').group(grp).limit(1000).end();

  // 本期采购金额按暂估口径（结算过用实际、没结算按当日指导价暂估），与流水表/APP台账一致；
  // 不再用聚合里的 costAmount（未结算恒 0）导致导出台账金额偏小、和另两处对不上
  const prices = await loadPrices();
  const buyWhere = { voided: _.neq(true), mode: 'in', date: _.gte(start).and(_.lte(end)) };
  let buys = [], bskip = 0;
  for (;;) {
    const br = await db.collection('orders').where(buyWhere).orderBy('_id', 'asc').skip(bskip).limit(1000).get();
    buys = buys.concat(br.data || []);
    if (!br.data || br.data.length < 1000) break;
    bskip += 1000;
  }
  const estAmt = {};
  buys.forEach(o => (o.items || []).forEach(it => {
    const cp = purchasePrice(it, o.date, prices);
    // 已结算判定与流水表/小程序 lineCost 统一：只看 settled + 有含税金额，不再卡 costPrice>0
    // （结算单缺不含税单价列时 costPrice 可能为0但 costAmount>0，不能因此回退暂估）
    const settledOk = it.settled === true && Number(it.costAmount) > 0;
    const a = settledOk ? Number(it.costAmount || 0) : money2(Number(it.weight || 0) * cp);
    estAmt[it.spec] = (estAmt[it.spec] || 0) + a;
  }));

  const begin = {};
  pre.list.forEach(r => { begin[r._id] = (r.inW || 0) - (r.outW || 0); });

  // 在库均价：与小程序台账页同一加权平均口径（在库成本 ÷ 取到价的在库吨）。
  // 2026-08-28 起全系统由 FIFO 改回加权平均，见上面 stockRemainX 的注释。
  // 需要截至期末的全量 in/out 单据（结存靠提货单扣减，只取本期或只取入库都算不对）。
  let allIO = [], askip = 0;
  for (;;) {
    const ar = await db.collection('orders')
      .where({ voided: _.neq(true), mode: _.in(['in', 'out']), date: _.lte(end) })
      .orderBy('_id', 'asc').skip(askip).limit(1000).get();
    allIO = allIO.concat(ar.data || []);
    if (!ar.data || ar.data.length < 1000) break;
    askip += 1000;
  }
  const rem = stockRemainX(allIO, prices);
  const avgOf = spec => {
    const rr = rem[normSpecX(spec)];
    return (rr && rr.pricedW > 0) ? (rr.cost / rr.pricedW) : 0;
  };

  const map = {};
  cur.list.forEach(r => {
    map[r._id] = { spec: r._id, begin: begin[r._id] || 0, inW: r.inW || 0, outW: r.outW || 0, inAmt: estAmt[r._id] || 0 };
    delete begin[r._id];
  });
  Object.keys(begin).forEach(k => {
    if (Math.abs(begin[k]) > 0.0001) map[k] = { spec: k, begin: begin[k], inW: 0, outW: 0, inAmt: 0 };
  });

  const rows = [];
  let i = 0, b = 0, iw = 0, ow = 0, e = 0, amt = 0;
  Object.keys(map).sort().forEach(k => {
    const r = map[k];
    const end2 = r.begin + r.inW - r.outW;
    const avg = avgOf(r.spec);
    i++; b += r.begin; iw += r.inW; ow += r.outW; e += end2; amt += r.inAmt;
    // 在库均价列：结存 > 0 且取到价才印，超卖/零结存/缺价留空
    rows.push([i, r.spec, n3(r.begin), n3(r.inW), n3(r.outW), n3(end2),
      (end2 > 0.0005 && avg > 0) ? Math.round(avg) : '', n2(r.inAmt)]);
  });
  rows.push([]);
  rows.push(['合计', '', n3(b), n3(iw), n3(ow), n3(e), '', n2(amt)]);

  return build(
    ORG + '　' + WH + '　库存台账',
    '统计期间：' + start + ' 至 ' + end + '　制表人：' + (operator || '') + '　单位：吨　直发货物不计入',
    ['序号', '规格', '期初结存', '本期入库', '本期出库', '期末结存', '在库均价(元/吨)', '本期采购金额(元)'],
    rows,
    [6, 18, 14, 14, 14, 14, 16, 18]
  );
}

// ---------- 按日单据：提货申请单(出库) / 到货通知单(入库) ----------
function cnDate(ymd) {
  const p = String(ymd || '').split('-');
  if (p.length !== 3) return String(ymd || '');
  return Number(p[0]) + '年' + Number(p[1]) + '月' + Number(p[2]) + '日';
}
function dateText(start, end) {
  return (start === end) ? cnDate(start) : (cnDate(start) + ' 至 ' + cnDate(end));
}
async function fetchByMode(start, end, mode) {
  const where = { voided: _.neq(true), mode: mode, date: _.gte(start).and(_.lte(end)) };
  let orders = [], skip = 0;
  for (;;) {
    const r = await db.collection('orders').where(where)
      .orderBy('date', 'asc').orderBy('createTime', 'asc').skip(skip).limit(1000).get();
    orders = orders.concat(r.data || []);
    if (!r.data || r.data.length < 1000) break;
    skip += 1000;
  }
  return orders;
}
// 到货通知单(入库)专用排版。直发不进出承岳库，不含。
// 提货申请单已全部改走 sheetPickupForm（14 列、逐行车号司机），不再走这里；
// kind/isOut 保留只为不动到货通知单那半边的措辞，别再把 pickup 接回来。
function sheetForm(kind, orders, start, end, noticeNo) {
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
      rows.push([i, ORG, catOf(it.spec), it.grade || '', it.spec || '',
        // 2026-09-24 待办 D23：盘螺按过磅吨，件数格留空（不写换算出来的假件数）
        (String(it.spec || '').indexOf('盘螺') >= 0 ? '' : Number(it.pieces || 0)), n3(it.weight), o.truck || '', k === 0 ? PIIX.maskText(o.remark || '') : '']);
    });
  });
  // 到货通知单印上我们自己的编号 DH-…（用户 2026-09-05「注意编号」）：整批一个号，
  // 放在收件方与正文之后、表头之前，落在右侧「申请日期」那一列，一眼能对上。
  const head = [[title], ['闻喜县承岳商贸有限公司：'], [intro]];
  if (noticeNo) head.push(['', '', '', '', '', '', '', '编号：' + noticeNo, '']);
  head.push(header);
  const aoa = head.concat(rows);
  aoa.push(['合计', '', '', '', '', '', n3(wSum), '', '']);
  aoa.push(['', '', '', '', '', '', '', '申请日期：' + dateText(start, end), '']);
  aoa.push(['', '', '', '', '', '', '', '申请单位盖章：', '']);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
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
  return ws;
}


// ==================== 提货单 / 销售单 / 入库单（用户 2026-08 模板） ====================
// 模板抬头用户模板原文是「山晋国际」，与本文件 ORG(建投物贸)不同——单据以用户模板为准。
const BILL_TITLE_ORG = '山晋国际';
const BILL_ORG = '山晋国际贸易（海南）有限公司';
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
  return Number(m[1]) + '年' + Number(m[2]) + '月' + Number(m[3]) + '日';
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
function pickupRowsOf(order) {
  const ht = headTruck(order);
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
      pieces: Number(it.pieces || 0) || '',
      weight: n3(it.weight),
      truck: it.truck === '待补' ? '' : (it.truck || ht),
      driver: it.driver || order.driver || '',
      driverPhone: it.driverPhone || order.driverPhone || '',
      driverIdNo: it.driverIdNo || order.driverIdNo || '',
      note: it.note || ''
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
  if (order && order.payMode) s += '　　回款方式：' + (order.payMode === 'credit' ? '先货后款' : '先款后货');
  return s;
}
function sheetPickupForm(rows, code, dayText, meta) {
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
              r.pieces, r.weight, r.truck, r.driver, PIIX.maskPhone(r.driverPhone), PIIX.maskId(r.driverIdNo), PIIX.maskText(r.note)]);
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
  return ws;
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
  return sheetPickupForm(pickupRowsOf(order), code, cnDateText(stamp()), pickupMetaOf(order));
}
// 批量导：流水页选日期区间，把这段时间的提货单合并成一张提货申请单。
// 编号留白由人手填——一张单涵盖多张提货单，系统编不出一个不与逐单导重号的号。
function sheetPickupBatch(orders) {
  const rows = [];
  (orders || []).forEach(function (o) { rows.push.apply(rows, pickupRowsOf(o)); });
  return sheetPickupForm(rows, '', cnDateText(stamp()));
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
// 金额大写：单据上「价格合计（大写）」那一栏
function cnMoney(v) {
  const N = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'];
  const U = ['', '拾', '佰', '仟'];
  const G = ['', '万', '亿', '万亿'];
  let n = Math.round(Number(v || 0) * 100);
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
    const w = n3(it.weight), p = n2(it.salePrice);
    const amtTax = n2(w * p);
    const priceNo = n2(p / (1 + TAX_RATE));
    const amtNo = n2(amtTax / (1 + TAX_RATE));
    return {
      no: i + 1, product: billProduct(it), spec: billSpec(it), brand: '建龙', unit: '吨',
      weight: w, base: p, fee: 0, freight: 0, up: 0,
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
  const code = showCode(order);
  const rows = saleBillRows(order);
  const totTax = rows.reduce(function (a, r) { return a + r.amtTax; }, 0);
  return {
    org: BILL_ORG, title: BILL_ORG + '销售结算单',
    party: order.party || '', project: order.projectName || '',
    saleNo: String(order.saleSettleNo || '').trim() || (order.saleCode || saleCodeOf(code)),
    code: code,
    settleDate: (String(order.saleSettleDate || '').trim() || stamp()).replace(/-/g, '/'),
    rows: rows,
    totW: n3(rows.reduce(function (a, r) { return a + r.weight; }, 0)),
    totTax: n2(totTax),
    totNo: n2(rows.reduce(function (a, r) { return a + r.amtNo; }, 0)),
    totTaxAmt: n2(rows.reduce(function (a, r) { return a + r.tax; }, 0)),
    cnTotal: cnMoney(totTax)
  };
}
function sheetSaleBill(order) {
  const src = (order.items || []).map(function (it) {
    return { it: it, w: n3(it.weight), p: n2(it.salePrice) };
  });
  const n = Math.max(src.length, 5);
  const date = String(order.date || '');
  const settleDate = String(order.saleSettleDate || '').trim() || stamp();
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
    const amtTax = n2(r.w * r.p);
    const priceNo = n2(r.p / (1 + TAX_RATE));
    const amtNo = n2(amtTax / (1 + TAX_RATE));
    aoa.push([i + 1, billProduct(r.it), billSpec(r.it), '建龙', '吨', r.w,
              r.p, 0, 0, 0, r.p, priceNo, amtTax, amtNo,
              '13%', n2(amtTax - amtNo), date.replace(/-/g, '/'), date.replace(/-/g, '/'),
              date.replace(/-/g, '/'), '理重', expTxt(r.it.note), code,   // 隔离审查：这一处 note 也打码
              (r.it.truck && r.it.truck !== '待补') ? r.it.truck : truck]);
  }
  const first = 6, last = 5 + n, subRow = last + 1;
  aoa.push(['小计']);
  const totTax = src.reduce(function (a, r) { return a + n2(r.w * r.p); }, 0);
  aoa.push(['价格合计（大写）：' + cnMoney(totTax) + '　　　　小写：' + n2(totTax).toFixed(2)]);
  aoa.push(['购货项目对账人：　　　　　　　电　话：', null, null, null, null, null, null, null, null, null, null,
            '销售单位对账人：　　　　　　　电　话：']);

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  // 合计用公式，不写死值——客户在 Excel 里改一个数，合计跟着变，看得出来
  sumCell(ws, 'F' + subRow, first, last, 'F', src.reduce(function (a, r) { return a + r.w; }, 0));
  sumCell(ws, 'M' + subRow, first, last, 'M', totTax);
  sumCell(ws, 'N' + subRow, first, last, 'N', src.reduce(function (a, r) { return a + n2(n2(r.w * r.p) / (1 + TAX_RATE)); }, 0));
  sumCell(ws, 'P' + subRow, first, last, 'P', src.reduce(function (a, r) {
    const t = n2(r.w * r.p); return a + n2(t - n2(t / (1 + TAX_RATE)));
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
// 选批规则：在不亏的批次里挑**库龄最老**的一批（先清老货）；全亏才挑亏得最少的，
// 并在备注里标出来。跟库存页「出库测算」的荐批思路一致，只是那边的判据含资金成本。
async function finReconRows(order) {
  const rows = saleBillRows(order);
  const prices = await loadPrices();
  // 入库批次：所有未作废的入库单，一行一批。日期早的排前面（库龄老的在前）。
  const ins = await fetchByMode('2000-01-01', '2099-12-31', 'in');
  const batches = {};
  ins.forEach(function (o) {
    (o.items || []).forEach(function (it) {
      const k = billSpec(it);
      const p = purchasePrice(it, o.date, prices);
      if (!(Number(p) > 0)) return;            // 取不到价的批次不参与——绝不估价
      (batches[k] = batches[k] || []).push({ date: String(o.date || ''), unitP: n2(p) });
    });
  });
  Object.keys(batches).forEach(function (k) {
    batches[k].sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
  });
  return rows.map(function (r) {
    const bs = batches[r.spec] || [];
    let pick = null, loss = false;
    const okOnes = bs.filter(function (b) { return r.base - b.unitP > 0; });
    if (okOnes.length) pick = okOnes[0];                       // 不亏的里面最老的一批
    else if (bs.length) {                                      // 全亏：亏得最少的
      pick = bs.slice().sort(function (a, b) { return a.unitP - b.unitP; })[0];
      loss = true;
    }
    const inP = pick ? pick.unitP : 0;
    const amtTax = n2(r.weight * inP);
    const amtNo = n2(amtTax / (1 + TAX_RATE));
    return Object.assign({}, r, {
      base: inP, fee: 0, freight: 0,
      priceTax: inP, priceNo: n2(inP / (1 + TAX_RATE)),
      amtTax: amtTax, amtNo: amtNo, tax: n2(amtTax - amtNo),
      note: pick
        ? ((loss ? '亏损·已取亏损最小批 ' : '') + pick.date + ' 入库' +
           '　售价 ' + r.base.toFixed(2) + '　价差 ' + (r.base - inP).toFixed(2))
        : '这个规格没有取得到价的入库批次，入库价留空待补'
    });
  });
}

function sheetJtOutbill(order, operator, rowsIn, isFin) {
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
    aoa.push([r.no, i === 0 ? project : null, r.product, r.spec, r.brand, r.unit, r.weight,
              r.base, r.fee, r.freight, r.priceTax, r.priceNo, r.amtTax, r.amtNo,
              r.taxRate, r.tax, r.shipDate, r.truck]);
  }
  const first = 6, last = 5 + n;          // Excel 行号（1 起）
  const subRow = last + 1, totRow = last + 2, footRow = last + 3;
  const totTax = rows.reduce(function (a, r) { return a + r.amtTax; }, 0);
  aoa.push(['小计']);                                                                     // subRow
  aoa.push(['价税合计', '金额大写', cnMoney(totTax), null, null, null, null, null, null,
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
  return ws;
}
// 入库单：区间内入库逐行（序号/日期/车号/货物/规格/件数/吨位/备注，20 行起，合计公式）
function sheetInBill(orders) {
  const rows = [];
  orders.forEach(o => (o.items || []).forEach((it, k) => {
    rows.push({ date: o.date || '', truck: o.truck || '', name: catOf(it.spec), spec: billSpec(it),
      pieces: Number(it.pieces || 0) || '', tons: n3(it.weight), note: k === 0 ? PIIX.maskText(o.remark || '') : '' });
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
  return ws;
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

// 定时任务专用：只导出流水表工作表对象，给 dailyExportMail 用，
// 不走这里的 openid 鉴权 / cloud.uploadFile 那套（timer 触发没有用户上下文）。
exports.buildFlowSheet = async function () { await loadPeople(); return sheetFlow.apply(null, arguments); };   // 2026-09-23 待办 1.10（D13）：邮件那条路也先读名录
exports.buildCustStockBook = buildCustStockBook;   // 2026-09-24 同步线 S6 3-5

exports.main = async (event) => {
  try {
    // 门禁：导出等于把整本账（成本、毛利、往来单位）打成 Excel，必须已启用账号才行。
    // 缺这道判断，任何拿到 openid 的人都能 callFunction('export') 拖走全部台账——
    // 等于绕开了 api 那边「读全部走云函数 + isActive」的加固。
    const _openid = cloud.getWXContext().OPENID;
    let _u = await db.collection('users').where({ _openid: _openid, status: 'active' }).limit(1).get();
    // 换主体后认领的老账号，新 openid 记在 uid 上（同 api 的 findMe、settle 的 findActive）
    if (!_u.data || !_u.data[0]) {
      _u = await db.collection('users').where({ uid: _openid, status: 'active' }).limit(1).get();
    }
    if (!_u.data || !_u.data[0]) return { ok: false, msg: '账号未启用，无权导出' };
    // 光验「已启用」不够：客户账号也是 active。台账/流水里有成本、毛利、往来单位，
    // 客户一律不给导（前端不给入口，这里是服务端兜底，防直接 callFunction('export')）。
    if (String(_u.data[0].role || '') === 'guest') {
      return { ok: false, msg: '客户账号无权导出台账' };
    }
    const type = event.type || 'flow';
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
                       inbill: ['purchase', 'keeper', 'boss', 'admin'] };
    let _role = String(_u.data[0].role || '');
    await loadPeople();   // 2026-09-23 待办 1.10（D13）
    if (_role === 'settle') _role = 'keeper';
    if (DOC_ROLE[type] && DOC_ROLE[type].indexOf(_role) < 0) {
      const WHO = { pickup: '库管', outbill: '库管', arrival: '物采或库管', inbill: '物采或库管' };
      return { ok: false, msg: '这张单由' + WHO[type] + '导出发给库房，不归这个岗位' };
    }
    // 制表人取服务端认证到的真名，不信前端传的 operator——否则谁都能把别人的名字盖在导出表上。
    const operator = String((_u.data[0] && _u.data[0].name) || '');
    const start = event.start || (stamp().slice(0, 8) + '01');
    const end = event.end || stamp();

    // 经营报告：直接出 Word，不经 xlsx 那条路
    if (type === 'report') {
      const buf = buildReportDocx(event.report || {});
      const fname = (event.fileName || '经营报告') + '.docx';
      const up = await cloud.uploadFile({
        cloudPath: 'exports/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.docx',
        fileContent: buf
      });
      return { ok: true, fileID: up.fileID, fileName: fname };
    }

    let ws, name;
    if (type === 'settle') {
      ws = sheetSettle(event.data || {}, operator);
      name = '结算对账表';
    } else if (type === 'ledger') {
      ws = await sheetLedger(start, end, operator);
      name = '库存台账';
    } else if (type === 'outbill' || type === 'salebill' || type === 'salebilldata' || type === 'jtoutbill' || type === 'finrecon') {
      const r = await db.collection('orders').doc(String(event.orderId || '')).get().catch(() => null);
      const order = r && r.data;
      if (!order) return { ok: false, msg: '单据不存在' };
      if (order.voided) return { ok: false, msg: '该单据已作废' };
      if (order.mode !== 'out') return { ok: false, msg: '只有销售提货单可以导这两张单' };
      // 销售结算单（含 PDF 用的 salebilldata）必须先开单。
      // 单价和吨数是在 api 的 issueSaleBill 那一步定案的；没开就导，
      // 排版函数照样出一张纸——单价空白、吨数还是计划数，抬头却盖着我们公司。
      // 前端也拦了一道，这里是兜底：谁直接 callFunction('export') 都绕不过去。
      if ((type === 'salebill' || type === 'salebilldata' || type === 'jtoutbill' || type === 'finrecon') && order.saleSettleStatus !== 'settled') {
        return { ok: false, msg: '这单还没开销售结算单，先由业务经理开单，单价和吨数定案后才能导' };
      }
      if (type === 'outbill') {
        // 提货申请单编号 SJTH-年月-当月序号：按同月提货单的先后现算，
        // 重复导出同一张单算出来的序号一样，不会跳号
        const ymPrefix = String(order.date || '').slice(0, 7);
        const rM = await db.collection('orders')
          .where({ voided: _.neq(true), mode: 'out',
                   date: _.gte(ymPrefix + '-01').and(_.lte(ymPrefix + '-31')) })
          .field({ _id: true, date: true, code: true })
          .orderBy('date', 'asc').limit(500).get().catch(function () { return { data: [] }; });
        const sameMonth = (rM && rM.data) || [];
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
        // 给财务那张：同一张版式，价格填对应的入库（采购）价——finReconRows 按批次取（不亏取最老，全亏取亏最少）。
        // 马超 2026-09-11：「第四个，给财务那个。价格填的不是销售价，是对应的采购价格」（推翻 09-10 那条「也用销售价」）
        ws = sheetJtOutbill(order, operator, await finReconRows(order), true);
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
      const bufB = XLSX.write(wbB, { type: 'buffer', bookType: 'xlsx' });
      const codeTag = type === 'outbill' ? showCode(order) : (order.saleCode || saleCodeOf(showCode(order)));
      // 出库单和销售结算单是业务员发给客户的，一笔计划一套，名字里带客户和项目才分得清哪笔；
      // 提货申请单是发库房的，库房不关心客户是谁，不加。
      const nameTag = (type === 'jtoutbill' || type === 'salebill' || type === 'finrecon') ? billTag(order) : '';
      // 两张出库单同名会互相覆盖、也分不清哪张是成本价那张，文件名末尾缀一个「-财务」
      const finTag = (type === 'finrecon') ? '-财务' : '';
      const fnB = name + nameTag + '-' + (codeTag || stamp().replace(/-/g, '')) + finTag + '.xlsx';
      const upB = await cloud.uploadFile({ cloudPath: 'export/' + Date.now() + '_' + fnB, fileContent: bufB });
      return { ok: true, fileID: upB.fileID, fileName: fnB };
    } else if (type === 'inbill') {
      const orders = await fetchByMode(start, end, 'in');
      ws = sheetInBill(orders);
      name = '入库单';
    } else if (type === 'pickup') {
      // 按区间批量导，与逐单导同一版式（14 列、逐行车号司机）
      const orders = await fetchByMode(start, end, 'out');
      ws = sheetPickupBatch(orders);
      name = '提货申请单';
    } else if (type === 'arrival') {
      const orders = await fetchByMode(start, end, 'in');
      ws = sheetForm(type, orders, start, end);
      name = '到货通知单';
    } else {
      ws = await sheetFlow(start, end, operator);
      name = '出入库流水表';
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, name);
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    // 按日单据用业务日期命名，月度表用制表日期
    const dtag = (type === 'pickup' || type === 'arrival') ? String(start).replace(/-/g, '') : stamp().replace(/-/g, '');
    const fileName = WH + '-' + name + '-' + dtag + '.xlsx';
    const up = await cloud.uploadFile({
      cloudPath: 'export/' + Date.now() + '_' + fileName,
      fileContent: buf
    });

    return { ok: true, fileID: up.fileID, fileName: fileName };
  } catch (e) {
    console.error(e);
    return { ok: false, msg: String(e.message || e) };
  }
};
