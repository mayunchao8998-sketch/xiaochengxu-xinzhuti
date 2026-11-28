// 每日经营日报（发给领导的那封）。
// 只负责「取数 + 排版成邮件正文」，所有口径都在 brief.js 里，这里一个数都不自己算。
const cloud = require('wx-server-sdk');
const db = cloud.database();
const _ = db.command;
const { buildBrief } = require('./brief.js');
const { expandPrices } = require('./price.js');

const ORDERS = 'orders', PRICES = 'prices', MILL = 'millstock';
const CONFIG_ID = 'CONFIG';
const MAILBK = require('./mailbook.js');

// 云函数一次最多取 100 条，必须定序分页——无序 skip 会重复取或漏取（exportCore 同一条教训）。
async function loadAll(coll, where) {
  const out = [];
  let skip = 0;
  const q = function () { let c = db.collection(coll); if (where) c = c.where(where); return c; };
  while (true) {
    const r = await q().orderBy('_id', 'asc').skip(skip).limit(100).get();
    const d = r.data || [];
    out.push.apply(out, d);
    if (d.length < 100) break;
    skip += 100;
    if (skip > 20000) {   // 兜底，别让翻页失控把云函数跑超时；2026-10-04 C8/C9 补核（d740）：到顶再探一条，还有就照抛（原来静默截断，日报按部分单据出数）
      const p1 = await q().orderBy('_id', 'asc').skip(skip).limit(1).get();
      if ((p1.data || []).length) throw new Error(coll + ' 超过 ' + skip + ' 条没读全');
      break;
    }
  }
  return out;
}

// 2026-10-11 终审 P1-X2：该组钱为 null（先进先出不可靠）时整段写「待核」，不留孤零零的单位
function yuanU(n) { return (n === null || n === undefined) ? '—' : yuan(n) + ' 元'; }
function wanU(n) { return (n === null || n === undefined) ? '—' : wan(n) + ' 万元'; }
function wan(n) { if (n === null || n === undefined) return '—'; return (Number(n || 0) / 10000).toFixed(3); }   // 万元三位小数（马超 2026-09-09 定）
function yuan(n) {
  if (n === null || n === undefined) return '—';   // 2026-10-11 终审 P1-X2：FIFO 不可靠时该组钱为 null，写待核，不当 0
  return Number(n || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// forBoss=true：发给领导那一版，不带【数字自检】。
// 2026-09-02 用户定：「数字自检这个不要，给领导需要看这个吗」——自检是我们内部对不对得上的活，
// 端给领导看只会让人怀疑这封信可不可信。但「发之前自检」这条不能撤（用户 2026-09-02 原话：
// 「给发的时候一定要自检数字」），所以改成：**自检照跑，明细只写进给马的那一版；
// 没通过就根本不发给领导**（见 index.js）。比印在信上更硬——不合格的信压根出不去。
// 2026-09-26 审核 5eg ⑤ 76c：自检里未核项计数，抬头写「全部通过（N 项未核）」
function unTag(b) { const n = (b.checks || []).filter(function (c) { return c.unchecked; }).length; return n ? '（' + n + ' 项未核）' : ''; }
function renderText(b, forBoss) {
  const L = [];
  L.push('闻喜库 ' + b.day + ' 经营日报');
  L.push('');
  L.push('【昨日出入库】');
  if (b.inn.cars) {
    L.push('  进货  ' + b.inn.cars + ' 车 / ' + b.inn.tons + ' 吨 / 采购额 ' + yuan(b.inn.amount) + ' 元');
  } else {
    L.push('  进货  当日无入库');
  }
  if (b.out.cars) {
    L.push('  出货  ' + b.out.cars + ' 车 / ' + b.out.tons + ' 吨 / 销售额 ' + yuanU(b.out.sale));
    // 2026-10-03 V1-2：毛利率分母＝不含待核的收入
    L.push('        出库成本 ' + yuanU(b.out.cost) + '，毛利 ' + yuanU(b.out.gross)
      + (b.profitReady !== false && b.out.gSale > 0 ? '，毛利率 ' + (b.out.gross / b.out.gSale * 100).toFixed(1) + '%' : ''));
    if (b.out.noSaleLines) {
      L.push('        注意：其中 ' + b.out.noSaleLines + ' 行没有销售单价，销售额和毛利是少算的。');
    }
  } else {
    L.push('  出货  当日无出库');
  }
  if (b.direct.cars) {
    L.push('  直发  ' + b.direct.cars + ' 车 / ' + b.direct.tons + ' 吨 / 采购额 ' + yuan(b.direct.amount) + ' 元（不进库存）');
  }
  L.push('');
  L.push('【库存】');
  L.push('  在库 ' + b.stock.tons + ' 吨，存货占用 ' + wan(b.stock.cost) + ' 万元');
  L.push('');
  // 这行原来还跟着一句「给厂里的钱，提货就扣，卖掉不还」，2026-09-02 用户否了：
  // 那是内部口径的说明，发给领导的报表上不写。
  L.push('【预付额度】');
  // 2026-09-26 76：额度没读上只写「额度暂不可用」
  if (b.fund.down) L.push('  额度暂不可用');
  else L.push('  已预付 ' + wan(b.fund.limit) + ' 万，已用 ' + wan(b.fund.used) + ' 万，可用 '
    + wan(b.fund.avail) + ' 万，使用率 ' + b.fund.pct + '%');
  L.push('');
  L.push('【销售累计】');
  L.push('  累计销售 ' + wan(b.saleAll) + ' 万元');
  L.push('  累计成本 ' + wanU(b.cum.cost) + '，累计毛利 ' + wanU(b.cum.gross));
  L.push('');
  if (b.alerts.length) {
    L.push('【要办的事】');
    b.alerts.forEach(function (a, i) { L.push('  ' + (i + 1) + '. ' + a); });
  } else {
    L.push('【要办的事】暂无。');
  }
  L.push('');
  // 2026-09-26 审核 5eg ⑤ 76c：有未核项时抬头写「全部通过（N 项未核）」，不拦信（unTag）
  if (!forBoss) {
    L.push('【数字自检】' + (b.checksOk ? '全部通过' + unTag(b) : '有 '
      + b.checks.filter(function (c) { return !c.ok; }).length + ' 项没通过，这封没有发给领导'));
    b.checks.forEach(function (c) {
      L.push('  ' + (c.unchecked ? '未核' : (c.ok ? '✓' : '✗')) + ' ' + c.name + (c.detail ? '　' + c.detail : ''));   // 2026-09-26 5ea ⑤
    });
    L.push('');
  }
  L.push('（本报由闻喜库小程序每日 9:30 自动生成（统计前一天）。未结算的采购按发货当日指导价暂估，'
    + '结算单回来后以结算价为准，届时金额会有小幅调整。）');
  return L.join('\n');
}


// 发给领导的 HTML 版正文，**拟物报纸版式**（2026-09-02 用户定：「做成拟物报纸感觉，底色和配色还是用这个」）。
//
// 报纸的形，靠的是这几样，全部用邮件客户端一定认的东西做：
//   · 衬线字（Georgia / 宋体）当报名和数字，无衬线只用于极小的辅助字
//   · 报头上下双线（粗 3px + 细 1px），报眉一行左日期右主体名
//   · **直角，不要圆角**——报纸没有圆角，这一条改了整体就不像了
//   · 栏头居中、拉字距、上下细线；栏与栏之间靠留白和线分开，不靠色块
//   · 中缝两栏（库存 | 预付额度）用 table 两个 td，中间一条 1px 竖线
//   · 目录式引导点（border-bottom dotted）把名目和数字连起来
//   · 报尾一条粗线收口
// 不用背景图、不用网络字体、不用 flex/grid：139 邮箱和微信里打开都得站得住。
// 配色沿用小程序那套暖调中间色，一个都没换：
//   纸 #FDFBF7 / 栏面 #FFFDF9 / 墨 #2A251C / 淡墨 #4A4238 / 灰字 #8A8175
//   进货绿 #436E4D / 出货赤陶 #BC5A36 / 中性蓝 #516180 / 线 #E0D8C9
function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
const SERIF = "Georgia,'Songti SC','STSong','SimSun',serif";
const SANS = "-apple-system,BlinkMacSystemFont,'PingFang SC','Hiragino Sans GB',sans-serif";

function cnDay(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
  if (!m) return String(ymd || '');
  const wk = '日一二三四五六'[new Date(ymd + 'T00:00:00Z').getUTCDay()] || '';
  return m[1] + ' 年 ' + Number(m[2]) + ' 月 ' + Number(m[3]) + ' 日　星期' + wk;
}

// 栏头：居中、拉字距、上下细线。报纸的栏目名就长这样。
function head(t, accent) {
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 10px 0;">'
    + '<tr><td style="border-top:1px solid #E0D8C9;border-bottom:1px solid #E0D8C9;'
    + 'padding:5px 0;text-align:center;font:700 12px/1 ' + SANS + ';color:' + accent
    + ';letter-spacing:6px;text-indent:6px;">' + esc(t) + '</td></tr></table>';
}

// 名目 …… 数字：目录式引导点
function dotline(k, v, bold) {
  return '<tr>'
    + '<td style="padding:5px 0;font:400 14px/1.5 ' + SANS + ';color:#8A8175;white-space:nowrap;">' + esc(k) + '</td>'
    + '<td style="padding:5px 6px 9px 6px;border-bottom:1px dotted #D6CCBA;">&nbsp;</td>'
    + '<td style="padding:5px 0 5px 10px;font:' + (bold ? '700' : '400') + ' 15px/1.5 ' + SERIF
    + ';color:#2A251C;white-space:nowrap;text-align:right;">' + esc(v) + '</td></tr>';
}

// 大数：报纸头条那个数
function bignum(n, unit, accent) {
  return '<div style="padding:2px 0 6px 0;font:700 30px/1.15 ' + SERIF + ';color:' + accent + ';">'
    + esc(n) + (unit ? '<span style="font:400 12px/1 ' + SANS + ';color:#8A8175;'
    + 'margin-left:8px;letter-spacing:1px;">' + esc(unit) + '</span>' : '') + '</div>';
}

function renderHtml(b) {
  const GREEN = '#436E4D', CLAY = '#BC5A36', BLUE = '#516180', INK = '#2A251C';
  const H = [];
  H.push('<div style="margin:0;padding:16px 12px 24px 12px;background:#FDFBF7;">');
  H.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
    + 'style="max-width:540px;margin:0 auto;background:#FDFBF7;"><tr><td>');

  // ── 报头 ───────────────────────────────────────────────
  H.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
    + '<tr><td style="border-top:3px solid ' + INK + ';font-size:0;line-height:0;height:3px;">&nbsp;</td></tr>'
    + '<tr><td style="height:3px;font-size:0;line-height:0;">&nbsp;</td></tr>'
    + '<tr><td style="border-top:1px solid ' + INK + ';padding:14px 0 8px 0;text-align:center;">'
    + '<div style="font:700 26px/1.2 ' + SERIF + ';color:' + INK + ';letter-spacing:10px;text-indent:10px;">'
    + '闻喜库经营日报</div></td></tr>'
    + '<tr><td style="border-top:1px solid ' + INK + ';border-bottom:1px solid ' + INK + ';padding:6px 2px;">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>'
    + '<td style="font:400 11px/1.4 ' + SANS + ';color:#8A8175;letter-spacing:1px;">' + esc(cnDay(b.day)) + '</td>'
    + '<td style="font:400 11px/1.4 ' + SANS + ';color:#8A8175;letter-spacing:1px;text-align:right;">'
    + esc(require('./mailbook.js').get().org) + '</td>'
    + '</tr></table></td></tr></table>');

  // ── 头条：昨日出入库 ────────────────────────────────────
  H.push('<div style="height:16px;font-size:0;line-height:0;">&nbsp;</div>');
  H.push(head('昨 日 出 入 库', b.out.cars ? CLAY : (b.inn.cars ? GREEN : BLUE)));
  const L = [];
  if (b.inn.cars) {
    L.push(bignum(b.inn.tons + ' 吨', '进货 ' + b.inn.cars + ' 车', GREEN));
    L.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
      + dotline('采购额', yuan(b.inn.amount) + ' 元') + '</table>');
  }
  if (b.out.cars) {
    L.push(bignum(b.out.tons + ' 吨', '出货 ' + b.out.cars + ' 车', CLAY));
    const rows = [dotline('销售额', yuanU(b.out.sale), true),
                  dotline('出库成本', yuanU(b.out.cost)),
                  dotline('毛利', yuanU(b.out.gross)
                    + (b.profitReady !== false && b.out.gSale > 0 ? '（' + (b.out.gross / b.out.gSale * 100).toFixed(1) + '%）' : ''), true)];
    if (b.out.noSaleLines) {
      rows.push(dotline('待补单价', b.out.noSaleLines + ' 行（销售额与毛利少算）'));
    }
    L.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + rows.join('') + '</table>');
  }
  if (b.direct.cars) {
    L.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
      + dotline('直发（不进库存）', b.direct.cars + ' 车 / ' + b.direct.tons + ' 吨') + '</table>');
  }
  if (!b.inn.cars && !b.out.cars && !b.direct.cars) {
    L.push('<div style="padding:10px 0 14px 0;text-align:center;font:400 15px/1.6 ' + SERIF
      + ';color:#8A8175;letter-spacing:2px;">当 日 无 进 出</div>');
  }
  H.push(L.join(''));

  // ── 中缝两栏：库存 ｜ 预付额度 ───────────────────────────
  const tight = Number(b.fund.pct) >= 90;
  H.push('<div style="height:14px;font-size:0;line-height:0;">&nbsp;</div>');
  H.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
    + 'style="border-top:1px solid #E0D8C9;border-bottom:1px solid #E0D8C9;"><tr>'
    + '<td width="50%" valign="top" style="padding:12px 12px 12px 0;">'
    + '<div style="font:700 11px/1 ' + SANS + ';color:' + BLUE + ';letter-spacing:4px;padding-bottom:4px;">库存</div>'
    + bignum(b.stock.tons, '吨在库', BLUE)
    + '<div style="font:400 13px/1.5 ' + SANS + ';color:#4A4238;">存货占用 '
    + '<span style="font-family:' + SERIF + ';font-weight:700;">' + wan(b.stock.cost) + '</span> 万元</div>'
    + '</td>'
    + '<td width="50%" valign="top" style="padding:12px 0 12px 12px;border-left:1px solid #E0D8C9;">'
    + '<div style="font:700 11px/1 ' + SANS + ';color:' + (tight ? CLAY : BLUE)
    + ';letter-spacing:4px;padding-bottom:4px;">预付额度</div>'
    + (b.fund.down ? '<div style="font:400 13px/1.5 ' + SANS + ';color:#4A4238;">额度暂不可用</div>'   // 2026-09-26 76
    : bignum(wan(b.fund.avail), '万可用', tight ? CLAY : BLUE)
    + '<div style="font:400 13px/1.5 ' + SANS + ';color:#4A4238;white-space:nowrap;">已用 '
    + '<span style="font-family:' + SERIF + ';font-weight:700;">' + wan(b.fund.used) + '</span> 万'
    + '（<span style="font-family:' + SERIF + ';font-weight:700;color:'
    + (tight ? CLAY : '#2A251C') + ';">' + b.fund.pct + '%</span>）</div>')
    + '</td></tr></table>');

  // ── 销售累计 ───────────────────────────────────────────
  H.push('<div style="height:16px;font-size:0;line-height:0;">&nbsp;</div>');
  H.push(head('销 售 累 计', GREEN));
  H.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
    + dotline('累计销售', wan(b.saleAll) + ' 万元', true)
    + dotline('累计成本', wanU(b.cum.cost))
    + dotline('累计毛利', wanU(b.cum.gross), true)
    + '</table>');

  // ── 本报提示（要办的事）：实线方框，报纸的「编者按」 ──────
  if (b.alerts.length) {
    const li = b.alerts.map(function (a, i) {
      return '<tr>'
        + '<td valign="top" style="padding:4px 8px 4px 0;font:700 13px/1.7 ' + SERIF + ';color:' + CLAY + ';">'
        + (i + 1) + '.</td>'
        + '<td style="padding:4px 0;font:400 14px/1.7 ' + SANS + ';color:#2A251C;">' + esc(a) + '</td></tr>';
    }).join('');
    H.push('<div style="height:16px;font-size:0;line-height:0;">&nbsp;</div>');
    H.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
      + 'style="border:1px solid ' + CLAY + ';background:#FFFDF9;"><tr><td style="padding:14px 16px;">'
      + '<div style="font:700 12px/1 ' + SANS + ';color:' + CLAY
      + ';letter-spacing:5px;padding-bottom:8px;">要 办 的 事</div>'
      + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + li + '</table>'
      + '</td></tr></table>');
  }

  // ── 报尾 ───────────────────────────────────────────────
  H.push('<div style="height:18px;font-size:0;line-height:0;">&nbsp;</div>');
  H.push('<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
    + '<tr><td style="border-top:2px solid ' + INK + ';padding:8px 0 0 0;'
    + 'font:400 11px/1.8 ' + SANS + ';color:#9C9285;">'
    + '本报由闻喜库小程序每日 9:30 自动生成（统计前一天）。未结算的采购按发货当日指导价暂估，'
    + '结算单回来后以结算价为准，届时金额会有小幅调整。</td></tr></table>');

  H.push('</td></tr></table></div>');
  return H.join('');
}

async function buildDailyReport(day) {
  const [orders, priceDocs, cfgDoc] = await Promise.all([
    loadAll(ORDERS, { voided: _.neq(true) }),
    loadAll(PRICES, null),
    // 2026-09-26 Codex 第九轮 76：只有 CONFIG 确实不存在才当没配置（期初口径）；读超时、权限错记 fundDown，报表写「额度暂不可用」
    db.collection(MILL).doc(MAILBK.get().owner ? CONFIG_ID + '#' + MAILBK.get().owner : CONFIG_ID).get().then(function (r) { return r.data || {}; })   // 问1298-04：日报额度按本账配置读（集采／本部 CONFIG#单位名）
      .catch(function (err) {
        console.log('[76b] CONFIG 读出错', JSON.stringify({ errCode: err && err.errCode, errMsg: String((err && (err.errMsg || err.message)) || '') }));   // 2026-09-26 审核 76b：只打错误原话，不带业务数据
        return /document.*(not exist|does not exist)|文档不存在/i.test(String((err && (err.errMsg || err.message)) || err || '')) ? (MAILBK.get().owner ? { fundDown: true } : {}) : { fundDown: true };   // 问1298-04：集采／本部没配额度＝额度暂不可用，不拿自营的 480 万期初顶
      })
  ]);
  const b = buildBrief(orders, expandPrices(priceDocs), Object.assign({}, cfgDoc, { book: require('./mailbook.js').get().owner }), day);
  // 两版：text 是发给领导的（干净，不带自检），selfText 是给马的（带自检明细）。
  // 标题上的告警只出现在给马那一版——自检没过的信根本不会发给领导。
  return {
    brief: b,
    subject: '闻喜库经营日报 ' + day,
    text: renderText(b, true),
    html: renderHtml(b),
    selfText: renderText(b, false),
    ok: b.checksOk
  };
}

module.exports = { buildDailyReport: buildDailyReport, renderText: renderText, renderHtml: renderHtml };
