// 导出 Excel：对账表 / 出入库流水 / 库存台账
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
// xlsx-js-style 是 xlsx 0.18.5 的同 API 分支，多出单元格样式写入（社区版 xlsx 写不了字体/边框）
const XLSX = require('xlsx-js-style');
const db = cloud.database();
const _ = db.command;

// 每次导出都在 exports 集合记一条索引（马超 2026-09-16 ⑦：出库单等导出件自动同步到 Mac）。
// Mac 端的 daobiao-sync 每天按此查新增、凭 fileID 下载文件到本机。写失败不拖导出主流程。
async function logExport(fileID, fileName, type, by) {
  try {
    await db.collection('exports').add({ data: {
      fileID: String(fileID || ''), fileName: String(fileName || ''), type: String(type || ''),
      by: String(by || ''), at: db.serverDate(),
      ymd: new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)
    } });
  } catch (e) { console.error('exports 索引写入失败（不影响导出）', e && e.message); }
}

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

// 2026-09-24 D25 ⑥：批次涨跌的服务端结果凭证——只认本人、30 分钟内的
// 2026-09-24 返修 29（审核 5e-29）：凭证挪出 exports（Mac 端同步线的文件索引），改存单独的 batchPnlVouchers（type voucher）
const BATCH_VOUCHER_MS = 30 * 60000;
async function batchVoucher(id, openid) {
  const k = String(id || '');
  if (!k || !openid) return null;
  const r = await db.collection('batchPnlVouchers').doc(k).get().catch(function () { return null; });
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

function n3(v) { return Number(Number(v || 0).toFixed(3)); }
// 合计格：公式要留（人在 Excel 里增删行能自动跟着变），但缓存值必须写真数。
// 原来一律写 v:0 —— 桌面 Excel/WPS 打开会重算所以看不出来，可微信内置的文件预览
// 只渲染缓存值，库房收到的提货申请单合计就是 0。两个都写，哪种阅读器都对。
function sumCell(ws, addr, from, to, col, val) {
  ws[addr] = { t: 'n', v: Number(Number(val || 0).toFixed(3)), f: 'SUM(' + col + from + ':' + col + to + ')' };
}
// 2026-09-24 定价技术修正 18（Y03）：舍入改用镜像 price.js 的 r2（原 toFixed(2) 遇浮点尾巴少一分）
function n2(v) { return require('./price.js').r2(v); }

// 取价：就近沿用（生效日≤发货日的最近一期），非工作日归前一个工作日——算法在取价正本（见下）
function diaOf(s) { const m = String(s || '').match(/(\d+(?:\.\d+)?)/); return m ? Number(m[1]) : 0; }
// 「线材」是高线在发票/报价单上的常见写法，settle 那边已经认了；这里不认的话
// 同一批货在两侧被归成两个品类、取两个价（差约 100 元/吨）。三份 catOf 必须一致。
function catOf(s) { s = String(s || ''); if (s.indexOf('盘螺') >= 0) return '盘螺'; if (s.indexOf('高线') >= 0 || s.indexOf('线材') >= 0) return '高线'; return '螺纹钢'; }
// 2026-09-24 定价技术修正 17（Y17，审核定稿）：原来这里自带一份 toCeil / isWeekend / priceOf，只认周末不认法定节假日、补班日，
// 注释却写「与小程序前端完全一致」。改成转调取价正本（镜像 price.js，它自带节假日日历，preflight【十二】逐字核）——这回是真一致
const PRICE = require('./price.js');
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
      if (!w) return;   // 2026-09-20：负吨数是订正笔，要算进来（同收发存那处）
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
    if (w > 0 && a > 0) return n2(a / w);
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
function binderRows(orders, ym, book) {
  book = book === 'pickup' ? 'pickup' : 'out';   // out=出库单一本、pickup=提货单一本（2026-09-19 分开装）
  const inMonth = function (d) { return String(d || '').slice(0, 7) === ym; };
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
      note: [okStamp ? '' : (lack.length ? lack.join('、') : '凭证还没传，先补再装订'), o.evidenceGap === true ? (o.gapPending === true ? '证据未补齐（待接受缺证）' : '证据未补齐') : '',
        // 2026-09-25 审核 5i 4-1f：退给业务经理补资料还没补上的（含补不了的），这一张标「资料待补」
        o.salesFix && (o.salesFix.status === 'pending' || o.salesFix.status === 'cannot') ? '资料待补' : ''].filter(Boolean).join('；')
    };
  });
  return { rows: rows, miss: miss, ym: ym, book: book };
}
function sfcSpec(it) {
  const cat = catOf(it.spec);
  const s = normSpecX(it.spec).replace(/^(盘螺|高线)/, '');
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
function sfcRows(orders, prices, start, end) {
  const byKey = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.code < b.code ? -1 : a.code > b.code ? 1 : a.idx - b.idx));
  const lots = [], outs = [];
  (orders || []).forEach(o => {
    if (!o || o.voided === true || String(o.date || '') > end) return;
    (o.items || []).forEach((it, idx) => {
      const w = n3(it.weight);
      // 2026-09-20 追加式订正：负吨数是订正笔（不改原记录、另记一笔抵掉），**必须算进收发存**，
      // 否则流水和台账看得见、收发存看不见，三张表自相矛盾。0 仍然跳过（没有意义的空行）。
      if (!w) return;
      const base = { date: String(o.date || '').slice(0, 10), code: String(o.code || o._id || ''), idx: idx, key: normSpecX(it.spec), w: w };
      if (o.mode === 'in') {
        const settled = it.settled === true && purchasePrice(it, o.date, prices) > 0;
        const p = purchasePrice(it, o.date, prices);
        const amt = (it.settled === true && Number(it.costAmount || 0) > 0) ? n2(it.costAmount) : n2(w * p);
        lots.push(Object.assign(base, { it: it, price: p, amt: amt, est: !settled, left: w, pre: 0, moves: [] }));
      } else if (o.mode === 'out') {
        outs.push(base);
      }
    });
  });
  lots.sort(byKey); outs.sort(byKey);
  const over = {};
  outs.forEach(x => {
    // 2026-09-24 定价技术修正 19（Y20）：出库侧负数订正笔照扣——先冲掉同规格已记的「超出」，剩下的按后进先还退回最近被扣过的车（本期的记成负数出库、期前的回到期初）
    if (x.w < 0) {
      let back = n3(-x.w);
      if (over[x.key] > 0.0005) { const t0 = n3(Math.min(over[x.key], back)); over[x.key] = n3(over[x.key] - t0); back = n3(back - t0); }
      for (let li = lots.length - 1; li >= 0 && back > 0.0005; li--) {
        const l = lots[li];
        if (l.key !== x.key || l.date > x.date) continue;
        const used = n3(l.w - l.left); if (used <= 0.0005) continue;
        const take = n3(Math.min(used, back));
        l.left = n3(l.left + take); back = n3(back - take);
        if (x.date < start && l.date < start) l.pre = n3(l.pre - take);
        else l.moves.push({ date: x.date, w: -take, code: x.code });
      }
      return;
    }
    let need = x.w;
    for (const l of lots) {
      if (need <= 0.0005) break;
      // 同月里录单日期差一天（先出后进）也要扣这批，否则期末虚高、还平白挂一条「超出」
      // （2026-09-18 审查；线上 9 月的 Φ12×9000 2.597 吨就是这么来的）
      if (l.key !== x.key || l.left <= 0.0005) continue;
      const take = n3(Math.min(l.left, need));
      l.left = n3(l.left - take); need = n3(need - take);
      // 期前的出库扣在期前的车上＝算进期初；扣到本期才进的车上（录单日期前后颠倒）时，
      // 必须当成本期的一笔出库列出来，否则这批货凭空多出来（2026-09-18 审查）
      if (x.date < start && l.date < start) l.pre = n3(l.pre + take);
      else l.moves.push({ date: x.date, w: take, code: x.code });
    }
    // 期前的超卖也要记：不记的话期末虚高，跟看板长期差一截，表上还看不出原因（2026-09-18 审查）
    if (need > 0.0005) over[x.key] = n3((over[x.key] || 0) + need);
  });
  const rows = [], est = [];
  lots.forEach(l => {
    const inPeriod = l.date >= start;
    const open = inPeriod ? 0 : n3(l.w - l.pre);
    if (!inPeriod && open <= 0.0005) return;          // 期初前就出完了，不列
    const sp = sfcSpec(l.it);
    const close = n3((inPeriod ? l.w : open) - l.moves.reduce((a, m) => a + m.w, 0));
    // 一车一行（2026-09-18 马超：「那个表上有什么就填什么」）：表上一车只有一行、
    // 出库那一区只有一组单价/数量/金额/入库日期，所以本车这一期的出库合并成一个数，不再每笔一行。
    const lines = 1;
    // 金额一律按这一车的入库金额分摊、末笔轧差（2026-09-18 审查）：
    // 入库金额取的是结算单原值，出库/期初/期末却按 单价×吨 重算，两套算法差出几分钱，
    // 「期初＋入库−出库＝期末」就不成立了（线上 9 月合计差 0.01 元）。
    const amtOf = function (w) { return l.w > 0 ? n2(l.amt * (w / l.w)) : 0; };
    const openAmt0 = inPeriod ? 0 : amtOf(open);
    const baseAmt = inPeriod ? l.amt : openAmt0;        // 这一车在本表里的「来源金额」
    const outAmts = l.moves.map(function (m) { return amtOf(m.w); });
    // 末笔出库轧差：整车在本期出清时，出库金额合计必须正好等于来源金额（期末为 0）
    if (l.moves.length && close <= 0.0005) {
      const sum0 = outAmts.reduce(function (a, x2) { return a + x2; }, 0);
      outAmts[outAmts.length - 1] = n2(outAmts[outAmts.length - 1] + (baseAmt - sum0));
    }
    const closeAmt0 = n2(baseAmt - outAmts.reduce(function (a, x2) { return a + x2; }, 0));
    for (let i = 0; i < lines; i++) {
      const r = { cat: sp.cat, grade: String(l.it.grade || 'HRB400E'), spec: sp.text, unit: '吨' };
      if (i === 0) {
        if (inPeriod) { r.inW = l.w; r.inP = l.price; r.inAmt = l.amt; r.inDate = l.date; }
        else { r.openP = l.price; r.openW = open; r.openAmt = openAmt0; }
      }
      // 本车这一期出掉的合计。O 列＝出库日期（2026-09-18 马超）：一车可能分几天拉走，
      // 所以填区间「几号到几号」，只出过一次就只写那一天。
      const movedW = n3(l.moves.reduce(function (a, m2) { return a + m2.w; }, 0));
      const movedAmt = n2(outAmts.reduce(function (a, x2) { return a + x2; }, 0));
      const ds = l.moves.map(function (m2) { return m2.date; }).sort();
      const span = ds.length ? (ds[0] === ds[ds.length - 1] ? ds[0] : (ds[0] + ' 至 ' + ds[ds.length - 1])) : '';
      if (movedW > 0.0005) { r.outP = l.price; r.outW = movedW; r.outAmt = movedAmt; r.outDate = span; r.lotDate = l.date; }
      if (i === lines - 1) { r.closeP = l.price; r.closeW = close; r.closeAmt = closeAmt0; }
      rows.push(r);
    }
    if (l.est) est.push(l.date + ' ' + sp.text + (l.price > 0 ? '' : '（当日无指导价）'));
  });
  return { rows: rows, est: est, over: over };
}
// 装订清单的表：一张单一行，序号＝装订顺序（2026-09-18）
function sheetBinder(calc) {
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
  put(0, 0, SFC_COMPANY + '　' + y + ' 年 ' + m + ' 月　' + bookName + '装订清单', Object.assign(S(16, true), { border: undefined }));
  put(1, 0, '序号即装订顺序，按出库日期从早到晚排；标「缺」的行补齐凭证后重新导出一次。',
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
  put(last, 1, (calc.rows || []).length + ' 张', S(11, true));
  put(last, 6, n3((calc.rows || []).reduce((a, x) => a + Number(x.weight || 0), 0)), S(11, true));
  put(last, 9, calc.miss ? ('还有 ' + calc.miss + ' 张缺' + (calc.book === 'pickup' ? '盖章提货单' : '盖章件') + '，补齐再装订') : ((calc.book === 'pickup' ? '提货单' : '盖章件') + '已齐'), S(11, true));
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: last, c: 9 } });
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 9 } }];
  ws['!cols'] = [{ wch: 10 }, { wch: 18 }, { wch: 12 }, { wch: 14 }, { wch: 24 }, { wch: 40 }, { wch: 10 }, { wch: 10 }, { wch: 8 }, { wch: 28 }];
  return ws;
}

function sheetSfc(calc, start, end) {
  const S = (sz, b, fmt, noBorder) => ({
    font: { name: '宋体', sz: sz, bold: !!b },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: noBorder ? undefined : { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } },
    numFmt: fmt || 'General'
  });
  const W3 = '0.000_);[Red]\\(0.000\\)', M2 = '0.00_ ';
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
  const title = ' '.repeat(52) + SFC_COMPANY + '收发存报表' + ' '.repeat(64) + '日期：' + Number(d[0]) + '年' + Number(d[1]) + '月' + Number(d[2]) + '日';
  put(0, 0, title, S(16, true, null, true));
  for (let c = 1; c < 18; c++) put(0, c, '', S(16, true, null, true));
  const hd = S(10, true);
  for (let r = 1; r <= 2; r++) for (let c = 0; c < 18; c++) put(r, c, '', hd);
  put(1, 0, '填报单位：', hd); put(1, 1, SFC_COMPANY, hd);
  put(1, 5, '期初库存', hd); put(1, 8, '入库', hd); put(1, 11, '出库', hd); put(1, 15, '期末库存', hd);
  ['产品名称', '材质', '规格型号', '单位', '入库数量', '单价', '库存数量', '库存金额', '单价', '入库金额', '入库日期',
   // 表头一律照样表原样，一个字不改（2026-09-18 马超：「表格里的任何固定内容不要修改」）。
   // O 列样表印的是「入库日期」，但下面填的是这一车的出库日期区间（马超同日定）。
   '单价', '出库数量', '出库金额', '入库日期', '单价', '库存数量', '库存金额'].forEach((t, c) => put(3, c, t, hd));
  const txt = S(11), num3 = S(11, false, W3), money = S(10, false, M2);
  let r = 4;
  const sum = { E: 0, G: 0, H: 0, J: 0, M: 0, N: 0, Q: 0, R: 0 };
  calc.rows.forEach(x => {
    put(r, 0, x.cat, txt); put(r, 1, x.grade, txt); put(r, 2, x.spec, txt); put(r, 3, x.unit, txt);
    put(r, 4, x.inW, num3); put(r, 5, x.openP, money); put(r, 6, x.openW, num3); put(r, 7, x.openAmt, money);
    put(r, 8, x.inP, money); put(r, 9, x.inAmt, money); put(r, 10, x.inDate, txt);
    put(r, 11, x.outP, money); put(r, 12, x.outW, num3); put(r, 13, x.outAmt, money);
    // O 列＝出库日期区间（马超 09-18：一批货可能分几天出，写「几号到几号」）
    put(r, 14, x.outDate || '', txt);
    put(r, 15, x.closeP, money); put(r, 16, x.closeW, num3); put(r, 17, x.closeAmt, money);
    sum.E += x.inW || 0; sum.G += x.openW || 0; sum.H += x.openAmt || 0; sum.J += x.inAmt || 0;
    sum.M += x.outW || 0; sum.N += x.outAmt || 0; sum.Q += x.closeW || 0; sum.R += x.closeAmt || 0;
    r++;
  });
  const first = 5, last = r;   // Excel 行号
  for (let c = 0; c < 18; c++) put(r, c, '', money);
  put(r, 0, '合计', money);
  [['E', 4, 3], ['G', 6, 3], ['H', 7, 2], ['J', 9, 2], ['M', 12, 3], ['N', 13, 2], ['Q', 16, 3], ['R', 17, 2]].forEach(a => {
    // 这一期一行都没有时，first > last，SUM(E5:E4) 是个坏公式，Excel 打开会报错：直接写 0，不写公式
    const f = last >= first ? ('SUM(' + a[0] + first + ':' + a[0] + last + ')') : undefined;
    put(r, a[1], Number(sum[a[0]].toFixed(a[2])), a[2] === 3 ? num3 : money, f);
  });
  r++;
  const notes = [];
  if (calc.est.length) notes.push('注：以下入库未结算，单价按发货当日建龙指导价暂估，结算单回来后重新导出即为实价：' + calc.est.join('；'));
  const ov = Object.keys(calc.over);
  if (ov.length) notes.push('注意：以下规格本期出库超过在库，超出部分没有对应入库批次，请核对：' + ov.map(k => sfcSpec({ spec: k }).text.replace(/^/, /^盘螺/.test(k) ? '盘螺' : (/^高线/.test(k) ? '高线' : '')) + ' ' + calc.over[k].toFixed(3) + ' 吨').join('；'));
  notes.push('统计期间：' + start + ' 至 ' + end + '。出库按先进先出扣入库批次，出库单价为该批次进价。');
  notes.forEach(t => { put(r, 0, t, Object.assign(S(10, false, null, true), { alignment: { horizontal: 'left', vertical: 'center', wrapText: true } })); r++; });
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: r - 1, c: 17 } });
  ws['!merges'] = [
    { s: { r: 1, c: 5 }, e: { r: 2, c: 7 } }, { s: { r: 1, c: 8 }, e: { r: 2, c: 10 } }, { s: { r: 1, c: 15 }, e: { r: 2, c: 17 } },
    { s: { r: 0, c: 0 }, e: { r: 0, c: 17 } }, { s: { r: 1, c: 0 }, e: { r: 2, c: 0 } }, { s: { r: 1, c: 1 }, e: { r: 2, c: 4 } },
    { s: { r: 1, c: 11 }, e: { r: 2, c: 14 } }
  ].concat(notes.map((_n, i) => ({ s: { r: r - notes.length + i, c: 0 }, e: { r: r - notes.length + i, c: 17 } })));
  const wch = { 0: 14.875, 10: 16.375, 11: 13.75, 13: 13.89, 14: 16.67, 15: 12.5, 16: 11.39, 17: 14.86 };
  ws['!cols'] = Array.from({ length: 18 }, (_x, c) => ({ wch: wch[c] || 9 }));
  ws['!rows'] = [{ hpt: 32 }].concat(Array.from({ length: r - 1 }, () => ({ hpt: 21 })));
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
// 2026-09-23 待办 1.7：按所属单位隔开（同 api unitScope/inUnit）：只隔领导，所属单位=「公司领导」或没填看全部；
// 单据没有 orgUnit 的归「公司领导」范围
const TOP_UNIT = '公司领导';
function unitScopeOf(u) {
  if (!u || u.role !== 'boss') return null;
  const x = String(u.orgUnit || '');
  return (!x || x === TOP_UNIT) ? null : x;
}
function inUnitOf(scope, o) { return !scope || String((o && o.orgUnit) || TOP_UNIT) === scope; }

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
async function sheetFlow(start, end, operator, modes, salesOwner, unitScope) {
  // 分页拉全，避免超过 1000 单被静默截断、流水少行
  const where = { voided: _.neq(true), date: _.gte(start).and(_.lte(end)) };
  if (modes) where.mode = _.in(modes);
  let orders = [], skip = 0;
  for (;;) {
    const r = await db.collection('orders').where(where)
      .orderBy('date', 'asc').orderBy('createTime', 'asc')
      .skip(skip).limit(1000).get();
    orders = orders.concat(r.data || []);
    if (!r.data || r.data.length < 1000) break;
    skip += 1000;
  }
  if (unitScope) orders = orders.filter(function (o) { return inUnitOf(unitScope, o); });   // 2026-09-23 待办 1.7
  if (salesOwner) {
    orders = orders.filter(function (o) {
      // 2026-09-23 待办 0.9：只认 salesOpenid，不按名字认（同 api.ownsSales）
      const oid = String(o.salesOpenid || '');
      return !!oid && salesOwner.openids.indexOf(oid) >= 0;
    });
  }

  const prices = await loadPrices();
  const rows = [];
  let i = 0, wSum = 0, pSum = 0, cSum = 0, sSum = 0;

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
                     : n2(Number(it.weight || 0) * cPrice));
      const est = isBuy && !settledOk && cPrice > 0;
      // 采购单价列：已结算行显示含税单价(=含税金额÷重量)，保证「单价×吨=金额」逐行对得上；
      // 否则会出现 costPrice(不含税)×吨 ≠ costAmount(含税) 的对不上
      const cPriceShow = (settledOk && Number(it.weight) > 0)
        ? n2(Number(it.costAmount) / Number(it.weight)) : cPrice;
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
        pn(o.operator, o.party), full(o.createTime),   // 2026-09-23 待办 1.8（D11）：经办「客户自助（姓名）」→「{公司}（客户自助）」
        k === 0 ? expTxt(o.remark) : '',   // 个人信息出口 #32
        // 「改过」列（2026-09-18）：这单在小程序里被改过没有。
        // 大表那边按 提货单号+规格 配对，遇到数值对不上的行要先看这一列——
        // 是小程序改过（照小程序的改），还是两边本来就不一致（拿盖章单核）。
        k === 0 ? editedNote(o) : ''
      ]);
    });
  });

  rows.push([]);
  rows.push(['合计', '', '', '', '', '', '', '', '', '', '', '', '',
    pSum, n3(wSum), '', n2(cSum), '', n2(sSum), '', '', '', '', '']);

  return build(
    ORG + '　' + WH + '　出入库流水表',
    '统计期间：' + start + ' 至 ' + end + '　制表人：' + (operator || '') + '　制表日期：' + stamp(),
    ['序号', '单据编号', '类型', '结算方式', '业务日期', '装卸时间', '车牌号', '司机',
     '供货/收货单位', '提货通知单号', '规格', '牌号', '炉批号',
     '件数', '理论重量(吨)', '采购单价(元/吨)', '采购金额(元)', '销售单价(元/吨)', '销售金额(元)',
     '凭证', '结算状态', '登记人', '登记时间', '备注', '改过'],
    rows,
    [6, 16, 8, 10, 12, 10, 12, 10, 18, 16, 16, 10, 14, 8, 13, 15, 14, 15, 14, 7, 10, 10, 17, 18, 22]
  );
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
    const a = settledOk ? Number(it.costAmount || 0) : n2(Number(it.weight || 0) * cp);
    const ek = normSpecX(it.spec);   // 2026-09-24 定价技术修正 20（Y27）：按 normSpec 归一分组（Φ12×9000 / φ12x9000 合成一行）
    estAmt[ek] = n2((estAmt[ek] || 0) + a);
  }));

  // 2026-09-24 定价技术修正 20（Y27）：聚合按原文规格出来的，这里再按 normSpec 合并；显示用头一个见到的写法
  const shown = {};
  const mergeN = function (list) {
    const m = {};
    (list || []).forEach(function (r) {
      const k = normSpecX(r._id);
      if (!shown[k]) shown[k] = r._id;
      const x = m[k] || (m[k] = { _id: k, inW: 0, outW: 0 });
      x.inW += Number(r.inW || 0); x.outW += Number(r.outW || 0);
    });
    return Object.keys(m).map(function (k) { return m[k]; });
  };
  pre.list = mergeN(pre.list); cur.list = mergeN(cur.list);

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
    map[r._id] = { spec: shown[r._id] || r._id, begin: begin[r._id] || 0, inW: r.inW || 0, outW: r.outW || 0, inAmt: estAmt[r._id] || 0 };
    delete begin[r._id];
  });
  Object.keys(begin).forEach(k => {
    if (Math.abs(begin[k]) > 0.0001) map[k] = { spec: shown[k] || k, begin: begin[k], inW: 0, outW: 0, inAmt: 0 };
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
      (end2 > 0.0005 && avg > 0) ? n2(avg) : '', n2(r.inAmt)]);   // 2026-09-24 定价技术修正 20：均价到分（原到元）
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
        (String(it.spec || '').indexOf('盘螺') >= 0 ? '' : Number(it.pieces || 0)), n3(it.weight), o.truck || '', k === 0 ? expTxt(o.remark) : '']);   // 个人信息出口 #33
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
      pieces: Number(it.pieces || 0) || '', tons: n3(it.weight), note: k === 0 ? expTxt(o.remark) : '' });   // 个人信息出口 #33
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

// 与 api/index.js 的 missingSalePrice 逐字一致，settle 也一份。
// 提货申请单是库房放货的凭据，没价就不能导——否则货出了门价格还是空的。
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

exports.main = async (event) => {
  try {
    // 门禁：导出等于把整本账（成本、毛利、往来单位）打成 Excel，必须已启用账号才行。
    // 缺这道判断，任何拿到 openid 的人都能 callFunction('export') 拖走全部台账——
    // 等于绕开了 api 那边「读全部走云函数 + isActive」的加固。
    const _openid = cloud.getWXContext().OPENID;
    if (!_openid) return { ok: false, msg: '账号未启用，无权导出' };
    let _u = await db.collection('users').where({ _openid: _openid, status: 'active' }).limit(1).get();
    // 换主体后认领的老账号，新 openid 记在 uid 上（同 api 的 findMe、settle 的 findActive）
    if (!_u.data || !_u.data[0]) {
      _u = await db.collection('users').where({ uid: _openid, status: 'active' }).limit(1).get();
    }
    if (!_u.data || !_u.data[0]) return { ok: false, msg: '账号未启用，无权导出' };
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
                       inbill: ['purchase', 'keeper', 'boss', 'admin'],
                       // 发给客户的销售单据带客户与售价，物采不看那一段（同 api scrubOrder）
                       salebill: ['sales', 'keeper', 'boss', 'admin'],
                       salebilldata: ['sales', 'keeper', 'boss', 'admin'],
                       jtoutbill: ['sales', 'keeper', 'boss', 'admin'],
                       finrecon: ['sales', 'keeper', 'boss', 'admin'],
                       // 收发存报表、装订清单：库管出（马超 09-18），领导、运维可看
                       sfc: ['keeper', 'boss', 'admin'],
                       binder: ['keeper', 'boss', 'admin'] };
    DOC_ROLE.custstocknotice = ['keeper', 'admin'];
    let _role = String(_u.data[0].role || '');
    await loadPeople();   // 2026-09-23 待办 1.10（D13）
    if (_role === 'settle') _role = 'keeper';
    // hasOwnProperty：type 传 constructor 之类时别摸到对象原型上去
    if (Object.prototype.hasOwnProperty.call(DOC_ROLE, type) && DOC_ROLE[type].indexOf(_role) < 0) {
      const WHO = { pickup: '库管', outbill: '库管', arrival: '物采或库管', inbill: '物采或库管', sfc: '库管', custstocknotice: '库管' };   // 2026-09-24 隔离返修单 6：客户存货通知单被拒原来落成「销售单据由业务经理导出」
      if (!WHO[type]) return { ok: false, msg: '销售单据由业务经理导出' };
      return { ok: false, msg: '该单据由' + WHO[type] + '导出' };
    }
    // 归属（2026-09-18 角色隔离）：业务经理只看自己名下的单，导出这条路原来一道没有——
    // 传别人客户的 orderId 就能把销售结算单、建投出库单、财务版对账单（带采购价）和物流轨迹导走。
    // 口径同 api 的 ownsSales：记了归属就按归属认（含搬家账号的 oldOpenid）；无归属老单默认拒绝。
    const PER_ORDER = ['salebill', 'salebilldata', 'jtoutbill', 'finrecon', 'outbill', 'tracks', 'arrival', 'inbill'];
    // 2026-09-23 待办 1.7：分公司/科室领导逐单导出只认本单位的单
    if (_role === 'boss' && unitScopeOf(_u.data[0]) && PER_ORDER.indexOf(type) >= 0 && event.orderId) {
      const rU = await db.collection('orders').doc(String(event.orderId)).get().catch(function () { return null; });
      // 2026-09-24 隔离返修单 3：别单位的 / 不存在的，同一句（不说存在不存在）
      if (!rU || !rU.data) return { ok: false, msg: '无权限或不存在' };
      if (!inUnitOf(unitScopeOf(_u.data[0]), rU.data)) return { ok: false, msg: '无权限或不存在' };   // 2026-09-24 C7 批 E4：无权与不存在同一句
    }
    if (_role === 'sales' && PER_ORDER.indexOf(type) >= 0 && event.orderId) {
      const rOwn = await db.collection('orders').doc(String(event.orderId)).get().catch(function () { return null; });
      const oOwn = rOwn && rOwn.data;
      if (!oOwn) return { ok: false, msg: '无权限或不存在' };   // 2026-09-24 E4 4-1 / 4-2：不存在和别人的同一句
      // 2026-09-23 待办 0.9：只认 salesOpenid，无归属老单一律拒（不按名字认）
      const oid = String(oOwn.salesOpenid || '');
      const meOld = String(_u.data[0].oldOpenid || '');
      const mineOwn = !!oid && (oid === _openid || (!!meOld && oid === meOld));
      if (!mineOwn) return { ok: false, msg: '无权限或不存在' };   // 2026-09-24 E4 4-1
    }
    // 制表人取服务端认证到的真名，不信前端传的 operator——否则谁都能把别人的名字盖在导出表上。
    const operator = String((_u.data[0] && _u.data[0].name) || '');
    const start = event.start || (stamp().slice(0, 8) + '01');
    const end = event.end || stamp();

    // 经营报告：直接出 Word，不经 xlsx 那条路
    if (type === 'report') {
      // 经营报告全公司口径，只给领导/运维（同 report 页入口、api.qTrace）；内容是前端算好传来的，至少限人
      if (_role !== 'boss' && _role !== 'admin') return { ok: false, msg: '经营报告仅领导可导出' };
      // 2026-09-24 批次价格涨跌（审核定 A）：这一节只给公司领导、运维——分公司领导的 Word 照旧给，服务端把这一节丢掉（防前端带进来）
      const rep = Object.assign({}, event.report || {});
      // 2026-09-24 隔离复核（审核）：改白名单——分公司领导只收已知节 key，其余一律丢（不再靠认 key / 标题文字）
      if (_role === 'boss' && unitScopeOf(_u.data[0])) {
        const BRANCH_KEYS = ['sum', 'sales', 'attr', 'price', 'inv', 'fund', 'stockcost', 'recon', 'points'];
        rep.sections = (rep.sections || []).filter(function (sec) { return sec && BRANCH_KEYS.indexOf(String(sec.key || '')) >= 0; });
      } else {
        // 2026-09-24 D25 ⑥（Codex 第七八轮正式回复）：批次涨跌这一节不信前端带来的内容——按凭证换成服务端算好的那一节；凭证不对（别人的、过期、没有）整节丢掉
        const bv = await batchVoucher(event.batchVoucher, _openid);
        rep.sections = (rep.sections || []).map(function (sec) {
          if (!sec || String(sec.key || '') !== 'batchpnl') return sec;
          return bv && bv.doc ? Object.assign({}, bv.doc, { key: 'batchpnl', h: String(sec.h || bv.doc.h || '') }) : null;   // 标题沿用页面编好的节号
        }).filter(Boolean);
      }
      const buf = buildReportDocx(rep);
      const fname = (event.fileName || '经营报告') + '.docx';
      const up = await cloud.uploadFile({
        cloudPath: 'exports/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.docx',
        fileContent: buf
      });
      await logExport(up.fileID, fname, type, operator).catch(function () {});
      return { ok: true, fileID: up.fileID, fileName: fname };
    }

    // 物流轨迹：把这单某辆车（传 truck）或全部车的司机轨迹截图打包成 zip。
    // 照抄 dailyExportMail/evidence.js 的做法：cloud.downloadFile 逐张下载 + JSZip 打包。
    if (type === 'tracks') {
      const rT = await db.collection('orders').doc(String(event.orderId || '')).get().catch(function () { return null; });
      const orderT = rT && rT.data;
      if (!orderT) return { ok: false, msg: '无权限或不存在' };   // 2026-09-24 E4 4-1 / 4-2：不存在和别人的同一句
      // 同 api.canSeeOrder：物采只看入库那一段；作废单不导
      if (orderT.voided === true) return { ok: false, msg: '该单据已作废' };
      if (_role === 'purchase' && orderT.mode !== 'in') return { ok: false, msg: '物采无权导出该单据的物流轨迹' };
      const cm = orderT.carMedia || {};
      const onlyTruck = String(event.truck || '').trim();
      const JSZip = require('jszip');   // 懒加载：jszip 只在导物流轨迹时才用，没装也不拖垮其它四个表导出
      const zip = new JSZip();
      let nT = 0;
      const keysT = Object.keys(cm);
      for (let ki = 0; ki < keysT.length; ki++) {
        const k = keysT[ki];
        if (onlyTruck && k !== onlyTruck) continue;
        const tracks = (cm[k] && cm[k].tracks) || [];
        for (let i = 0; i < tracks.length; i++) {
          try {
            const dl = await cloud.downloadFile({ fileID: tracks[i] });
            const ext = /\.png(\?|$)/i.test(String(tracks[i])) ? 'png' : 'jpg';
            const safe = String(k).replace(/[\/\\:*?"<>|]/g, '_');
            zip.file(safe + '/轨迹-' + (i + 1) + '.' + ext, dl.fileContent);
            nT++;
          } catch (e2) { /* 单张坏了跳过，别因一张让整包导不出 */ }
        }
      }
      if (!nT) return { ok: false, msg: '该单暂无物流轨迹截图' };
      const zbuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      const codeT = showCode(orderT);
      const fnameT = '物流轨迹-' + codeT
        + (onlyTruck ? '-' + onlyTruck.replace(/[\/\\:*?"<>|]/g, '_') : '') + '.zip';
      const upz = await cloud.uploadFile({
        cloudPath: 'exports/tracks-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.zip',
        fileContent: zbuf
      });
      return { ok: true, fileID: upz.fileID, fileName: fnameT, count: nT };
    }

    let ws, name, fileTag = '';
    if (type === 'custstocknotice') {
      const rc = await db.collection('customer_stock_jobs').doc(String(event.jobId || '')).get().catch(function () { return null; });
      const j = rc && rc.data;
      if (!j) return { ok: false, msg: '客户存货业务不存在' };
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
      if (j.applyCode && j.status === 'keeper_export') {
        const sb = await db.collection('customer_stock_jobs').where({ applyCode: String(j.applyCode), status: 'keeper_export' }).limit(20).get().catch(function () { return { data: [] }; });
        cars = (sb.data || []).filter(function (x) { return x && !x.changePending && String(x.companyKey || '') === String(j.companyKey || ''); })
          .sort(function (a, b) { return Number(a.carSeq || 0) - Number(b.carSeq || 0); });
        if (!cars.some(function (x) { return String(x._id) === String(j._id); })) cars = [j].concat(cars);
      }
      event.__csCars = cars.map(function (x) { return String(x._id); });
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
          const coil = String(y.spec || '').indexOf('盘螺') >= 0;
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
      const calc = sfcRows(await loadOrdersTo(end), await loadPrices(), start, end);
      ws = sheetSfc(calc, start, end);
      name = '收发存报表';
      fileTag = String(start).replace(/-/g, '') + '-' + String(end).replace(/-/g, '');
    } else if (type === 'binder') {
      // 装订清单：出库单一本、提货单一本，分开导（2026-09-19 用户拍板分开装）
      const ym = String(event.ym || '');
      if (!/^\d{4}-\d{2}$/.test(ym)) return { ok: false, msg: '请选择要装订的月份' };
      const book = event.book === 'pickup' ? 'pickup' : 'out';
      const monthEnd = ym + '-31';
      // 2026-09-23 返修 I 顺带：分公司 / 科室领导的装订清单只列本单位的单（清单上有客户）
      const calc = binderRows((await loadOrdersTo(monthEnd)).filter(function (o) { return inUnitOf(_role === 'boss' ? unitScopeOf(_u.data[0]) : null, o); }), ym, book);
      if (!calc.rows.length) return { ok: false, msg: ym.replace('-', ' 年 ') + ' 月没有出库单，不用装订' };
      ws = sheetBinder(calc);
      name = (book === 'pickup' ? '提货单' : '出库单') + '装订清单';
      fileTag = ym.replace('-', '') + '-' + book;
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
    } else if (type === 'ledger') {
      ws = await sheetLedger(start, end, operator);
      name = '库存台账';
    } else if (type === 'outbill' || type === 'salebill' || type === 'salebilldata' || type === 'jtoutbill' || type === 'finrecon') {
      const r = await db.collection('orders').doc(String(event.orderId || '')).get().catch(() => null);
      const order = r && r.data;
      if (!order) return { ok: false, msg: '无权限或不存在' };   // 2026-09-24 E4 4-1 / 4-2：不存在和别人的同一句
      if (order.voided) return { ok: false, msg: '该单据已作废' };
      // 提货申请单只有出库单有（发库房）；销售结算单/出库单/财务那几张直发单也要能导（2026-09-11）
      if (type === 'outbill' ? order.mode !== 'out' : (order.mode !== 'out' && order.mode !== 'direct')) {
        return { ok: false, msg: type === 'outbill' ? '只有销售提货单有提货申请单' : '只有销售提货单或直发单可以导销售单据' };
      }
      // 提货申请单是库房放货的凭据——没销售单价就不能导，否则货出了门价格还是空的。
      // salebill/jtoutbill/finrecon 走的是 saleSettleStatus 闸（下面那道），不走这条。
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
      await logExport(upB.fileID, fnB, type, operator);
      return { ok: true, fileID: upB.fileID, fileName: fnB };
    } else if (type === 'inbill') {
      const orders = await fetchByMode(start, end, 'in');
      ws = sheetInBill(orders);
      name = '入库单';
    } else if (type === 'pickup') {
      // 按区间批量导，与逐单导同一版式（14 列、逐行车号司机）
      // 2026-09-23 返修 I 顺带（审核：export 各导出按单位 / 按公司过一遍）：分公司 / 科室领导批量导只导本单位的
      // （原来能导全部单位的提货申请单——客户、售价都在上面）
      const orders = (await fetchByMode(start, end, 'out')).filter(function (o) { return inUnitOf(_role === 'boss' ? unitScopeOf(_u.data[0]) : null, o); });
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
      ws = sheetPickupBatch(orders);
      name = '提货申请单';
    } else if (type === 'arrival') {
      const noticeNo = String(event.noticeNo || '').trim();
      let orders, aStart = start, aEnd = end;
      if (noticeNo) {
        // 导入完成页直接来的：按这一批的到货通知单号抓同号入库单，日期取这批最早/最晚
        const rN = await db.collection('orders')
          .where({ voided: _.neq(true), mode: 'in', noticeNo: noticeNo })
          .orderBy('date', 'asc').limit(500).get().catch(function () { return { data: [] }; });
        orders = (rN && rN.data) || [];
        if (!orders.length) return { ok: false, msg: '这个到货通知单号下没有入库单：' + noticeNo };
        aStart = orders[0].date || start;
        aEnd = orders[orders.length - 1].date || end;
        fileTag = noticeNo;
      } else {
        orders = await fetchByMode(start, end, 'in');
      }
      // 马超 2026-09-13：「到货通知单没有内容」——按业务日期（建龙发货日）筛不到单时，
      // 原来照样出一张只有表头和「合计 0」的空表，发给库房就是一张废纸。
      // 现在筛不到就不出表，并告诉他还没导的那几张在哪几天。
      if (!orders.length) {
        const rP = await db.collection('orders')
          .where({ voided: _.neq(true), mode: 'in', arrivalExported: _.neq(true) })
          .orderBy('date', 'desc').limit(50).get().catch(function () { return { data: [] }; });
        const pend = (rP && rP.data) || [];
        const days = {};
        pend.forEach(function (o) { const d = String(o.date || ''); if (d) days[d] = (days[d] || 0) + 1; });
        const ks = Object.keys(days).sort().reverse().slice(0, 5);
        return { ok: false, msg: ks.length
          ? ('这个日期区间（' + start + ' 至 ' + end + '）里没有入库单，没导出。'
             + '还没导到货通知单的在：' + ks.map(function (d) { return d + '（' + days[d] + ' 张）'; }).join('、')
             + '。入库单的日期是建龙的发货日，不是导入那天。')
          : ('这个日期区间（' + start + ' 至 ' + end + '）里没有入库单，没导出。') };
      }
      ws = sheetForm(type, orders, aStart, aEnd, noticeNo);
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
    } else {
      // 物采只看进货流水（同 api flowModes）：出库行带客户与售价，不给物采
      const salesOwner = _role === 'sales'
        ? { openids: [_openid, String(_u.data[0].oldOpenid || '')].filter(Boolean), name: operator.trim() }
        : null;
      ws = await sheetFlow(start, end, operator, _role === 'purchase' ? ['in'] : null, salesOwner, unitScopeOf(_u.data[0]));   // 2026-09-23 待办 1.7
      name = '出入库流水表';
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, name);
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    // 按日单据用业务日期命名，月度表用制表日期
    const dtag = (type === 'pickup' || type === 'arrival') ? String(start).replace(/-/g, '') : stamp().replace(/-/g, '');
    // 2026-09-24 审核：批次价格涨跌是领导看的经营数据，不挂「闻喜库-」前缀，改「经营报告-批次价格涨跌-起止」
    const fileName = (type === 'batchpnl' ? '经营报告' : WH) + '-' + name + '-' + (fileTag || dtag) + '.xlsx';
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
          noticeGenerated: true, noticeFileID: up.fileID, noticeFileName: fileName, noticeGeneratedBy: operator, noticeGeneratedAt: db.serverDate(), noticeVer: 1, noticeCode: m2.code, notices: [{ ver: 1, status: 'active', fileID: up.fileID, fileName: fileName, by: operator, at: new Date(), scene: sc, code: m2.code }], qrScene: sc } }).catch(function () {});
      }
      // 2026-09-24 第 5 批 F6 3-1：写版本表。第 1 版（待库管导出）照旧写 noticeFileID；第 2 版起记 draft，不动当前版的 noticeFileID（导出新版时才换）
      const rj = await db.collection('customer_stock_jobs').doc(String(event.jobId || '')).get().catch(function () { return null; });
      const jj = (rj && rj.data) || {};
      const ns = (Array.isArray(jj.notices) ? jj.notices : []).filter(function (n) { return n && n.status !== 'draft'; });
      const mt = (event.__csMeta || {})[String(event.jobId || '')] || {};
      const ent = { fileID: up.fileID, fileName: fileName, by: operator, at: new Date(), scene: mt.scene, code: mt.code };   // 2026-09-24 第 8 批 D5 / D16：这一版的扫码码、核验码（同一版重生成沿用）
      const data = jj.status === 'keeper_export'
        ? { noticeGenerated: true, noticeFileID: up.fileID, noticeFileName: fileName, noticeGeneratedBy: operator, noticeGeneratedAt: db.serverDate(), noticeVer: 1, noticeCode: mt.code, notices: [Object.assign({ ver: 1, status: 'active' }, ent)], qrScene: ent.scene }
        : { notices: ns.concat([Object.assign({ ver: (ns.length ? Math.max.apply(null, ns.map(function (n) { return Number(n.ver || 1); })) : 1) + 1, status: 'draft' }, ent)]) };
      // 2026-09-25 审核 5f F6：生成通知单也加 rev（原来说「不加」审核不认），where 锁住读到的版本（老单没 rev 按「没有这个字段」锁），新版本号回给前端，「转闻喜库」接着用它
      const r0 = event.__csRev0;
      const wu = await db.collection('customer_stock_jobs').where({ _id: String(event.jobId || ''), status: jj.status, rev: r0 === null || r0 === undefined ? _.exists(false) : r0 }).update({ data: Object.assign({ rev: _.inc(1) }, data) });
      if (!wu || !wu.stats || !wu.stats.updated) return { ok: false, msg: '这张单刚被改过，请刷新' };
      event.__csRev1 = Number(r0 || 0) + 1;
    }
    await logExport(up.fileID, fileName, type, operator);

    // 2026-09-25 审核 5f F6：客户存货通知单回新版本号 rev
    return type === 'custstocknotice' ? { ok: true, fileID: up.fileID, fileName: fileName, rev: event.__csRev1 } : { ok: true, fileID: up.fileID, fileName: fileName };
  } catch (e) {
    console.error(e);
    // 业务上的拒绝都在上面 return 了人话；走到这里的是意外（数据库、存储报错），英文原文别弹给用户
    const m = String((e && e.message) || e || '');
    return { ok: false, msg: /[\u4e00-\u9fa5]/.test(m) ? m : '导出失败，请稍后重试' };
  }
};

exports._t = Object.assign(exports._t || {}, { sfcRows: sfcRows, sheetSfc: sheetSfc, binderRows: binderRows, sheetBinder: sheetBinder, editedNote: editedNote, stamp: stamp });
