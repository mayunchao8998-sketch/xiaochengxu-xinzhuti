// 经营报告（18 号领导周报，10-03 定稿十帧）：数全部取 qWeeklyReport（盈亏 FIFO，库存资金原口径），页面不再自己算。
// 五块：本期结论、毛利从哪来（含批次明细半屏）、谁卖的、货和钱压在哪、卡在哪。
// 取数不完整 / FIFO 未就绪 / 读失败：较比较期不出数、三因素不拆、AI 不研判，绝不显示 0（规格 §2、§3）。
const { call } = require('../../utils/api.js');
const ASKGO = require('../../utils/askgo.js');   // 问566＋569：页内问 AI 入口自动问答
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { today } = require('../../utils/fmt.js');
const { specShort } = require('../../utils/specs.js');
const OU = require('../../utils/orgunits.js');
const AI = require('../../utils/ai.js');
const SAY = require('./weeklysay.js');
const RJ = require('../../utils/reportjump.js');
const TR = require('./weeklytrend.js');
const HR = require('./hitrate.js');
const WR = require('./weekrisk.js');
const RTV = require('./remindtrend.js');
const LDV = require('./ledgerdraft.js');
const AC = require('./aicards.js');   // N17 AI 建议卡
const DT = require('./detail.js');   // 问094-8-02 统一半屏三段
const FH = require('./fifohow.js');   // 问088 L435 怎么算的（FIFO 逐层）

const DAY = 86400000;
const ymd = d => new Date(d).toISOString().slice(0, 10);
const shift = (s, n) => ymd(new Date(s + 'T00:00:00Z').getTime() + n * DAY);
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / DAY) + 1;
const MAXSPAN = 31;              // 自选最长 31 天
const ALERT_RATE_DROP = 2;       // 毛利率较比较期跌超 2 个百分点出提示
const DELAY_HOURS = 24;          // 「等审批超过 N 小时」：预览画 24（规格 §5-2 正本定）
const TOP_N = 5;                 // 按规格表前 N，余下并「其他」
const KINDS = ['week', 'lastWeek', 'month', 'custom'];
const MINUS = '−';
// 问061：成本口径印记只在版本串不等于标准版本时出；须与 cloudfunctions/api/weeklyreport.js 的 VERSION 一致（d2550 断言两处相等）。
// 问061 遗留（照现状不扩展）：1）非默认比较期线上走不到（客户端和 serve 都不传 comparePeriod），印记只在自选期出；2）服务端标 VERSION_MISMATCH 时是否另出成本口径未定。
const STD_VERSION = 'weekly-fifo-v1';

const num = v => typeof v === 'number' && isFinite(v);
// 问1305-38（问1196-06）：qReportInsight 的 ai 现在是 { main, second, anomaly } 三句对象，不能直接 String()（会显示 [object Object]）；字符串照旧
const insightText = a => (a && typeof a === 'object') ? [a.main, a.second, a.anomaly].filter(x => typeof x === 'string' && x).join('') : String(a || '');
const grp = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const neg = (v, s) => (v < 0 ? MINUS : '') + s;
// 2026-10-11 分→整元：先取绝对值四舍五入再还符号（半元远离零，−1250 分＝−13 元），与服务端 weeklyreport.js roundYuan 同向，yuan() 也走它（原来 yuan() 里 Math.abs(Math.round(−12.5)) 得 12，与服务端差 1）；Math.round(负数/100) 半元向正无穷会差 1
const roundYuanFen = fen => { const a = Math.round(Math.abs(fen) / 100); return fen < 0 ? -a : a; };
const yuan = fen => (num(fen) ? neg(fen, grp(String(Math.abs(roundYuanFen(fen))))) : '—');
const yuanOf = y => neg(y, grp(String(Math.abs(y))));
const fixed = (v, d) => neg(v, (Math.abs(v)).toFixed(d).replace(/^(\d+)/, m => grp(m)));
const tonsOf = milli => (num(milli) ? fixed(milli / 1000, 3) : '—');   // 2026-10-09 用户：吨一律三位小数，一位小数时期初＋进货−出库对不上期末
const wanOf = (fen, d) => (num(fen) ? fixed(fen / 1000000, d) : '—');
const yuan2 = fen => neg(fen, grp(String(Math.floor(Math.abs(fen) / 100))) + '.' + String(Math.abs(fen) % 100).padStart(2, '0'));
// 问094-11：元/吨与元一律两位小数加千分位
const perTon = fenPerTon => (num(fenPerTon) ? yuan2(Math.round(fenPerTon)) : '—');
const signed = (v, s) => (v > 0 ? '+' : (v < 0 ? MINUS : '')) + s;
const cls = v => (v > 0 ? 'up' : (v < 0 ? 'dn' : ''));
const md = s => (s ? Number(s.slice(5, 7)) + '-' + Number(s.slice(8, 10)) : '');
const rateOf = m => (m && num(m.grossRatePct) && m.quantityMilli > 0 ? m.grossRatePct : null);

// N21：所选期间逐单亏损清单——服务端只给公司领导；没有或 0 张整块不出。吨三位、元两位，最大一单标红
const KIND_TAG = { week: '本周', lastWeek: '上周', month: '本月', custom: '自选' };
// 问083：服务端 factors.exact 的有理数（分）原样来，前端四舍五入（半分远离零）到分再按元两位显示；取不出返回 null
const ratFen = x => {
  try {
    const n = BigInt(x.numerator), d = BigInt(x.denominator), z = BigInt(0), two = BigInt(2);
    if (d === z) return null;
    const a = n < z ? -n : n, q = (two * a + d) / (two * d), r = Number(n < z ? -q : q);
    return Number.isSafeInteger(r) ? r : null;
  } catch (e) { return null; }
};
const signed2 = fen => signed(fen, yuan2(Math.abs(fen)));
const perTon2 = (fen, milli) => (num(fen) && num(milli) && milli > 0 ? yuan2(Math.round(fen * 1000 / milli)) : '—');
const PTAG = { week: ['上周', '本周'], lastWeek: ['上上周', '上周'], month: ['上月', '本月'], custom: ['上期', '本期'] };
function lossView(L, kind) {
  if (!L || !num(L.count) || L.count <= 0 || !Array.isArray(L.rows) || !L.rows.length || !Array.isArray(L.range)) return null;
  return { tag: (KIND_TAG[kind] || '') + ' ' + L.range[0].slice(5) + '～' + L.range[1].slice(5),
    top: [{ k: '亏损单（张）', v: String(L.count) }, { k: '合计（元）', v: yuan2(L.totalFen), c: 'dn' }, { k: '涉及（吨）', v: tonsOf(L.tonsMilli) }],
    rows: L.rows.map((x, i) => ({ code: String(x.code || ''), cust: String(x.cust || ''), red: i === 0,
      tons: tonsOf(x.tonsMilli), per: num(x.perTonFen) ? yuan2(x.perTonFen) : '—', sum: yuan2(x.grossFen) })) };
}

// 一行规格 / 业务经理 / 合计的显示格
function metricRow(m) {
  const w = m.quantityMilli > 0;
  return {
    tons: tonsOf(m.quantityMilli),
    price: w ? perTon(m.saleFen * 1000 / m.quantityMilli) : '—',
    cost: w ? perTon(m.cogsFen * 1000 / m.quantityMilli) : '—',
    gpt: w ? perTon(m.grossFen * 1000 / m.quantityMilli) : '—',
    gptS: w ? signed(m.grossFen, perTon(Math.abs(m.grossFen) * 1000 / m.quantityMilli)) : '—',
    gptSign: w ? cls(m.grossFen) : '',
    grossY: roundYuanFen(m.grossFen),
    grossFen: num(m.grossFen) ? m.grossFen : 0
  };
}
function addM(a, b) {
  ['quantityMilli', 'saleFen', 'cogsFen', 'grossFen'].forEach(k => { a[k] = (a[k] || 0) + (Number(b[k]) || 0); });
  return a;
}

// 服务端回包 → 页面数据。full：公司领导 / 运维；fundOk：只有 role==='boss' 且公司领导、贸易分公司领导
// 问976：页顶「截至…／较上周」两枚胶囊已删（取数时刻、比较说明不再往页顶写）
function view(r, ctx) {
  const ok = !!(r && r.ready && r.summary);
  const S = ok ? r.summary : null, C = ok ? r.comparison : null;
  // 问841②：「比上期同期」两边只比过完的整天。止日是今天时服务端另给 comparisonCurrent（不含今天的本期）；本期合计 S 不动，差额一律用 Sd；
  //   本期没有过完的整天（周一、月初 1 号）服务端回 period.cmpCur===null → 整块比较不出，不写任何说明字
  const cmpEmpty = !!(ok && r.period && r.period.cmpCur === null);
  const Sd = ok ? (r.comparisonCurrent || r.summary) : null;
  const B = (r && r.bottlenecks) || [];
  const has = c => B.some(b => b && b.code === c);
  const mismatch = has('VERSION_MISMATCH');
  const noCmpTxt = !ok ? '取数不完整，暂不比较' : (mismatch ? '版本不同，暂不比较' : '取数不完整，暂不比较');
  const period = (r && r.period) || null;
  // N22：绕口词「较比较期」按所选期改说「比上周同期／比上月同期」（问094-6-02）（自选期说「比上期」）
  const CW = (ctx && ctx.cmpW) || '比上周同期';
  const W = S ? S.quantityMilli : 0, Wd = Sd ? Sd.quantityMilli : 0, PW = C ? C.quantityMilli : 0;

  // 问136：比较行拆成「标签在上、数字在下」两段（cmp 原文照留），四宫格里不再折行
  const cmpSplit = (t, u) => { const i = t && t.indexOf(CW + ' ') === 0 ? CW.length : -1; return i > 0 ? { l: CW + (u ? '（' + u + '）' : ''), v: t.slice(i + 1) } : { l: '', v: t || '' }; };   // 问810：比较标签带单位，如「比上周同期（万元）」
  const card = (key, label, val, unit, diff, cu) => { const sp = cmpSplit(diff ? diff.t : '', cu); return { key, label, val, unit, cmp: diff ? diff.t : '', cmpL: sp.l, cmpV: sp.v, cmpCls: diff ? diff.c : '' }; };
  const diffOf = (fn, fmt) => {
    if (!S) return { t: noCmpTxt, c: '' };
    if (cmpEmpty) return { t: '', c: '' };
    if (!C) return { t: noCmpTxt, c: '' };
    const d = fn();
    if (d === null) return { t: CW + ' —', c: '' };
    return { t: CW + ' ' + fmt(d), c: cls(d) };
  };
  const rate = rateOf(S), prate = rateOf(C), rateD = rateOf(Sd);
  // 问094-6-09：毛利率差用两边已取一位小数的数相减（显示自洽：本期 12.3、比较期 11.2 → 差 1.1）
  const r1 = x => Math.round(x * 10) / 10, rateGap = (rateD === null || prate === null) ? null : Math.round((r1(rateD) - r1(prate)) * 10) / 10;
  const cards = S ? [
    card('gross', '毛利（元，未扣资金）', yuan2(S.grossFen), '', diffOf(() => Sd.grossFen - C.grossFen, d => signed(d, yuan2(Math.abs(d)))), '元'),
    card('rate', '毛利率（%）', rate === null ? '—' : fixed(rate, 1), '', diffOf(() => rateGap, d => signed(d, Math.abs(d).toFixed(1))), '百分点'),
    card('tons', '出库量（吨）', tonsOf(S.quantityMilli), '', diffOf(() => Sd.quantityMilli - C.quantityMilli, d => signed(d, tonsOf(Math.abs(d)))), '吨'),
    card('sale', '销售额（万元）', wanOf(S.saleFen, 3), '', diffOf(() => Sd.saleFen - C.saleFen, d => signed(d, (Math.abs(d) / 1000000).toFixed(3))), '万元')
  ] : [
    card('gross', '毛利（元，未扣资金）', '—', '', { t: noCmpTxt, c: '' }),
    card('rate', '毛利率（%）', '—', '', { t: noCmpTxt, c: '' }),
    card('tons', '出库量（吨）', '—', '', { t: noCmpTxt, c: '' }),
    card('sale', '销售额（万元）', '—', '', { t: noCmpTxt, c: '' })
  ];

  // 异常提示条：毛利率跌超 2 个百分点（两边 W>0 才判）；待核吨＞出库吨 5%（W>0 才判）
  const alerts = [];
  if (S && W > 0 && S.pendingAlert) alerts.push('缺进价或售价 ' + tonsOf(S.pendingMilli) + ' 吨，超过出库吨的 5%');   // 问1166：旧「待核吨 N 吨，超过出库吨的 5%」
  if (S && C && Wd > 0 && PW > 0 && rateGap !== null && -rateGap > ALERT_RATE_DROP) alerts.push('毛利率' + CW + '跌 ' + (-rateGap).toFixed(1) + ' 个百分点');
  // 问842：只有服务端拆得出原因（r.explain）的毛利率提醒才可点；其余（待核吨等只复述原句的）不画 ›、不弹半屏
  const alertEx = alerts.map(x => /^毛利率/.test(x) && !!(r && r.explain && Array.isArray(r.explain.items) && r.explain.items.length && r.explain.deltaPp < 0));

  // 三因素：拆不了写原因（取数不完整 / 版本不同 / 比较期未封存）
  let factors = null, noSplit = '';
  if (ok && r.factors && r.factors.displayYuan && C) {
    const y = r.factors.displayYuan, ex = r.factors.exact;
    const total = Sd.grossFen - C.grossFen;
    // 问083：量、价按精确值四舍五入到分，成本取余数，三格相加＝合计；没有 exact（分公司投影）退回已下发的整元数
    let vf = ex ? ratFen(ex.volume) : null, pf = ex ? ratFen(ex.price) : null, cf = null;
    if (num(vf) && num(pf)) cf = total - vf - pf;
    else { vf = num(y.volume) ? y.volume * 100 : null; pf = num(y.price) ? y.price * 100 : null; cf = num(y.cost) ? y.cost * 100 : null; }
    const canOpen = Array.isArray(r.factors.rows) && r.factors.rows.length > 0 && Array.isArray(r.comparisonSpecs);
    const noBase = !(PW > 0) || !(Wd > 0);   // 问094-6-08：比较期（或本期）无出库，毛利差全归「量」，价、成本无从比，写「—」不写 0
    if (noBase) { pf = null; cf = null; }
    factors = { head: '毛利' + CW + ' ' + signed2(total) + ' 元，其中',
      sum: '合计 ' + signed2(total) + ' 元',
      cells: [['vol', '量（元）', vf], ['price', '价（元）', pf], ['cost', '成本（元）', cf]].map(x => ({ id: x[0], k: x[1], v: num(x[2]) ? signed2(x[2]) : '—', fen: x[2], tap: canOpen && num(x[2]) })) };
  } else if (!cmpEmpty) {
    const why = !ok ? '取数不完整' : (mismatch ? '版本不同' : ((r.missing || []).indexOf('UNIT_COMPARISON_SPECS_NOT_SEALED') >= 0 ? '比较期未封存' : '取数不完整'));
    noSplit = '毛利变化暂不拆分（原因：' + why + '）';
  }

  // 问029-1：这周变了什么＝毛利（元）、出库（吨）、库存货值（万元）三格较比较期的差；都取服务端已回的数，缺的写「—」
  let chg = null;
  if (ok && C) {
    const ic = r.inventoryComparable === false ? null : r.inventoryComparison, dq = Sd.quantityMilli - C.quantityMilli;
    chg = { title: (({ week: '本周', lastWeek: '上周', month: '本月', custom: '自选期' })[period && period.kind] || '本期') + '变了什么',   // 问1093-09 退回二：标题跟所选期间，不写死「这周」
      tag: period && Array.isArray(period.current) ? md(period.current[0]) + '～' + md(period.current[1]) : '',
      cells: [{ k: '毛利（元）', dk: 'gross', v: signed2(Sd.grossFen - C.grossFen) }, { k: '出库（吨）', dk: 'tons', v: signed(dq, tonsOf(Math.abs(dq))) },
        { k: '库存货值（万元）', dk: 'val', v: ic && num(ic.bookValueFen) ? signed(ic.bookValueFen, wanOf(Math.abs(ic.bookValueFen), 3)) : '—' }] };
  }

  // 按规格：前 N＋其他＋合计；合计独立从底层精确总额取整，不累加显示值。
  let specs = null;
  if (ok && Array.isArray(r.specs) && r.specs.length) {
    const rows = r.specs.slice(0, TOP_N).map((s, i) => Object.assign({ i, key: s.specKey, name: specShort(s.specKey), tap: true }, metricRow(s)));
    const rest = r.specs.slice(TOP_N);
    if (rest.length) rows.push(Object.assign({ i: -1, key: '_other', name: '其他', tap: true }, metricRow(rest.reduce(addM, {}))));
    const tot = Object.assign({ name: '合计' }, metricRow(S));
    rows.forEach(x => { x.gross = yuan2(x.grossFen); });
    tot.gross = yuan2(tot.grossFen);
    specs = { rows, tot };
  }

  // 谁卖的：名字＋出库吨＋毛利＋较比较期（比较期按 managerRef 对）
  let managers = null;
  if (ok && Array.isArray(r.managers) && r.managers.length) {
    const prev = Array.isArray(r.comparisonManagers) ? r.comparisonManagers : null;
    const curD = Array.isArray(r.comparisonCurrentManagers) ? r.comparisonCurrentManagers : null;   // 问841②：止日是今天时，差额取不含今天的本期
    managers = r.managers.map(m => {
      const p = prev ? (prev.filter(x => x && x.managerRef === m.managerRef)[0] || { grossFen: 0 }) : null;
      const mc = curD ? (curD.filter(x => x && x.managerRef === m.managerRef)[0] || { grossFen: 0 }) : m;
      const d = p ? mc.grossFen - (Number(p.grossFen) || 0) : null;
      return { key: m.managerRef, name: m.managerName || (m.managerRef === 'unassigned' ? '未指定' : '业务经理'), tap: Array.isArray(m.customers) && m.customers.length > 0,
        tons: tonsOf(m.quantityMilli), gross: yuan2(m.grossFen), cmp: cmpEmpty ? '' : d === null ? '—' : signed(d, yuan2(Math.abs(d))), cmpCls: d === null ? '' : cls(d) };
    });
  }

  // 货和钱压在哪：额度那一行只给 role==='boss' 且全公司范围的领导
  let inv = null;
  if (ok && r.inventory) {
    const I = r.inventory;
    // 在库对比：版本不同（比较期算法版本不一样、旧快照没写版本）不出差额；有差额才在行里带「较比较期」
    // 2026-10-09 周报 D：比的是两个期末点；差额为 0 如实写「持平」
    const ic = cmpEmpty ? null : r.inventoryComparable === false ? 'x' : (r.inventoryComparison && num(r.inventoryComparison.quantityMilli) ? r.inventoryComparison : null);
    const cmpT = (d, s, u) => (d === 0 ? { t: CW + ' 持平', c: '' } : { t: CW + ' ' + signed(d, s) + ' ' + u, c: cls(d) });
    const icQ = ic === 'x' ? { t: '版本不同，暂不比较', c: '' } : (ic ? cmpT(ic.quantityMilli, tonsOf(Math.abs(ic.quantityMilli)), '吨') : null);
    const icV = ic === 'x' ? icQ : (ic && num(ic.bookValueFen) ? cmpT(ic.bookValueFen, wanOf(Math.abs(ic.bookValueFen), 3), '万') : null);
    const icF = ic === 'x' ? icQ : (ic && num(ic.fundUsedFen) ? cmpT(ic.fundUsedFen, wanOf(Math.abs(ic.fundUsedFen), 3), '万') : null);
    // 2026-10-09 周报 C：库龄 30 天以上——吨、货值（剩余吨 × 入库层进价，先进先出；2026-10-11 起）、未计价吨 三格；口径收进点开的说明
    const agedV = num(I.aged30ValueFen) ? I.aged30ValueFen : null, agedU = num(I.aged30UnpricedMilli) ? I.aged30UnpricedMilli : null;
    const agedCells = [
      { k: '在库（吨）', v: tonsOf(I.aged30Milli), c: '' },
      { k: '货值（万元）', v: agedV === null ? '—' : wanOf(agedV, 3), c: '' },
      { k: '未计价（吨）', v: agedU === null ? '—' : tonsOf(agedU), c: agedU > 0 ? 'warn' : '' }
    ];
    // 问965 C：三组数格（标签在上、数在下、单位进标签），对比句删掉，只留「比上周」一格；口径进点开的半屏
    const cw = (c, t) => ({ k: CW + '（' + t + '）', v: c.t.indexOf(CW + ' ') === 0 ? c.t.slice(CW.length + 1).replace(/ (吨|万)$/, '') : c.t, c: c.c });
    const stockCells = [{ k: (I.scope === 'unit' ? (I.stockScope === 'all' ? '全库在库' : '本单位在库') : '在库') + '（吨）', v: tonsOf(I.quantityMilli), c: '' }];   // 单位领导名字上分开，不和本单位出库混
    if (num(I.afterApprovalMilli)) stockCells.push({ k: '批完后（吨）', v: tonsOf(I.afterApprovalMilli), c: '' });
    if (I.scope === 'unit' && num(I.unitOutMilli)) stockCells.push({ k: '本单位出库（吨）', v: tonsOf(I.unitOutMilli), c: '' });
    if (icQ) stockCells.push(cw(icQ, '吨'));
    const valCells = [{ k: '货值（万元）', v: wanOf(I.bookValueFen, 3), c: '' }];
    if (icV) valCells.push(cw(icV, '万元'));
    inv = [
      { k: 'stock', cells: stockCells, tap: true },
      { k: 'value', cells: valCells, tap: true },
      { k: 'aged', label: '库龄超 30 天', cells: agedCells, tap: Array.isArray(I.aged30Specs) || num(I.aged30ValueFen) }
    ];
    if (ctx.fundOk) {
      const fc = [{ k: '预付额度占用（%）', v: num(I.fundOccupancyPct) ? fixed(I.fundOccupancyPct, 1) : '—', c: '' }];
      if (icF) fc.push(cw({ t: icF.t, c: icF.c }, '万元'));
      inv.push({ k: 'fund', cells: fc, tap: true });
    }
  }

  // 卡在哪：只列有数的
  const stuck = [];
  B.forEach(b => {
    // 2026-10-09 周报 E：行可点，编号由服务端 ref 给（旧封存、分公司快照没有 ref 的行不可点，也不画 ›）
    if (b.code === 'ESTIMATE_NOT_SETTLED' && (Number.isSafeInteger(b.estInStockMilli) ? b.estInStockMilli : b.quantityMilli)) stuck.push({ k: 'est', dot: 'am', label: '暂估没转实际价', v: tonsOf(Number.isSafeInteger(b.estInStockMilli) ? b.estInStockMilli : b.quantityMilli),   // 问094-6-01：卡在哪读暂估层剩余在库吨（旧封存没有该字段才退回 quantityMilli）
       u: '吨', n: b.ref && Number.isFinite(b.ref.total) && b.ref.total > 0 ? b.ref.total : 0, tap: RJ.canJump('est', b.ref) });
    if (b.code === 'SALE_SETTLEMENT_PENDING' && b.count) stuck.push({ k: 'settle', dot: 'am', label: '结算没核', v: String(b.count), u: '批', tap: RJ.canJump('settle', b.ref) });
    if (b.code === 'APPROVAL_DELAYED' && b.count) stuck.push({ k: 'delay', dot: 'rd', label: '等审批超过 ' + (b.hours > 0 ? b.hours : DELAY_HOURS) + ' 小时', v: String(b.count), u: '单', tap: RJ.canJump('delay', b.ref) });
  });

  const after = S ? { v: num(S.afterFundingFen) ? yuan2(S.afterFundingFen) : '—' } : { v: '—' };
  return {
    ok, W: W, wPos: !!(S && W > 0),
    stamps: {
      ver: r && typeof r.calculationVersion === 'string' && r.calculationVersion.trim() ? '成本口径 ' + r.calculationVersion : '成本口径未取得',
      full: ok && r.complete === true,
      verOdd: !(r && r.calculationVersion === STD_VERSION),
      cmpOdd: !!(period && period.kind === 'custom'),
      cmp: period && Array.isArray(period.compare) ? '比较期 ' + md(period.compare[0]) + '～' + md(period.compare[1]) : ''
    },
    cw: cmpEmpty ? '' : CW,
    // 问841①：本期一单一动都没有——整页只一句话（服务端按星期生成），周报带「看上周」入口
    pe: r && r.periodEmpty && r.periodEmpty.empty === true && typeof r.periodEmpty.text === 'string' && r.periodEmpty.text ? { text: r.periodEmpty.text, btn: r.periodEmpty.period === 'week' ? '看上周' : '' } : null,
    kindGot: period && KINDS.indexOf(period.kind) >= 0 ? period.kind : '',
    // 问088 L435：有逐层数才给「怎么算的 ›」
    fifoG: !!(ok && Array.isArray(r.specs) && r.specs.some(s => s && Array.isArray(s.details) && s.details.length)),
    fifoI: !!(ok && r.inventory && r.inventory.fifoLayers && Array.isArray(r.inventory.fifoLayers.rows) && r.inventory.fifoLayers.rows.length),
    con: SAY.conclusion(r, tonsOf), conNo: (!ok || !(r && r.complete === true)) ? '取数不完整，暂不比较' : '', cards, alerts, alertEx, after, pending: S ? tonsOf(S.pendingMilli) : '—', pendHide: !!S && !(Number(tonsOf(S.pendingMilli)) > 0),   // 问205 行173：按显示用的三位小数判，极小正数显示成 0.000 也隐藏
   
    factors, chg, noSplit, specs, managers, inv, stuck,
    // 2026-10-09 周报 F：8 周走势只用服务端给的已封存周点；没有 trend（旧服务端）整块不出
    trend: ok && r.trend ? TR.layout(r.trend, ctx.trendK || 'gross', period && period.current) : null
  };
}

// 问029-1：该定的三件事——亏损单待确认、压库处置、补货；只取服务端已回的数，没有数据的那件不出
function todoOf(r) {
  if (!r || !r.ready) return [];
  const out = [], L = r.lossOrders, I = r.inventory;
  if (L && num(L.count) && L.count > 0 && num(L.totalFen) && num(L.tonsMilli))
    out.push({ id: 'loss', t: '亏损单待确认', cells: [{ k: '亏损单（张）', v: String(L.count) }, { k: '合计（元）', v: yuan2(L.totalFen), c: 'dn' }, { k: '出库（吨）', v: tonsOf(L.tonsMilli) }] });
  // 问029-4/5：压库处置三格＝已超 30 天（批）／关注（批）／合计（吨）；关注＝库龄 21～30 天且近 14 天出货速度够卖 ≥4 周的入库层（服务端 inventory.watch），合计＝已超＋关注
  const hasW = I && num(I.watchBatches) && num(I.watchMilli), wB = hasW ? I.watchBatches : 0, wM = hasW ? I.watchMilli : 0;
  if (I && ((num(I.aged30Milli) && I.aged30Milli > 0) || wB > 0))
    out.push({ id: 'aged', t: '压库处置', tag: wB > 0 ? '关注 ' + wB + ' 批' : '', cells: hasW
      ? [{ k: '已超 30 天（批）', v: String(num(I.aged30Batches) ? I.aged30Batches : 0) }, { k: '关注（批）', v: String(wB) }, { k: '合计（吨）', v: tonsOf((num(I.aged30Milli) ? I.aged30Milli : 0) + wM) }]
      : [{ k: '已超 30 天（规格）', v: String(Array.isArray(I.aged30Specs) ? I.aged30Specs.length : '—') }].concat(num(I.aged30Batches) ? [{ k: '关注（批）', v: String(I.aged30Batches) }] : [{ k: '货值（万元）', v: wanOf(I.aged30ValueFen, 3) }]).concat([{ k: '合计（吨）', v: tonsOf(I.aged30Milli) }]) });
  const sp = Array.isArray(r.specs) ? r.specs : [];
  if (sp.length) {
    const big = sp.reduce((a, b) => (b.quantityMilli > a.quantityMilli ? b : a), sp[0]);
    const o14 = r.out14 && num(r.out14.quantityMilli) && r.out14.top && r.out14.top.specKey ? r.out14 : null;
    out.push({ id: 'plan', t: '补货', cells: [{ k: '规格（种）', v: String(sp.length) }, o14 ? { k: '近 ' + o14.days + ' 天出库（吨）', v: tonsOf(o14.quantityMilli) } : { k: '本期出库（吨）', v: tonsOf(r.summary && r.summary.quantityMilli) }, { k: '最大规格', v: specShort(o14 ? o14.top.specKey : big.specKey) }] });
  }
  return out;
}

// 问029-2/3：量、价、成本点开——逐规格；每格是服务端 factors.rows 的精确值四舍五入到分，其余规格＝合计减已列，三者相加＝合计
function fxSheet(r, id, cellFen, tags) {
  const rows = r && r.factors && Array.isArray(r.factors.rows) ? r.factors.rows : null;
  if (!rows) return null;
  const key = { vol: 'volume', price: 'price', cost: 'cost' }[id], by = a => { const m = {}; (a || []).forEach(x => { m[x.specKey] = x; }); return m; };
  const cur = by(r.comparisonCurrentSpecs || r.specs), prev = by(r.comparisonSpecs);
  const list = rows.map(x => {
    const ex = x.exact && x.exact[key];
    let fen = ex ? ratFen(ex) : null;
    if (!num(fen)) fen = x.displayYuan && num(x.displayYuan[key]) ? x.displayYuan[key] * 100 : 0;
    return { sk: x.specKey, fen: fen };
  }).filter(x => x.fen !== 0).sort((a, b) => Math.abs(b.fen) - Math.abs(a.fen) || (a.sk < b.sk ? -1 : 1));
  const top = list.slice(0, 2);
  const items = top.map((x, j) => {
    const a = cur[x.sk], b = prev[x.sk], tonsNow = a ? a.quantityMilli : 0, tonsOld = b ? b.quantityMilli : 0;
    let cells;
    if (id === 'vol') cells = [{ k: tags[0] + '出库（吨）', v: tonsOf(tonsOld) }, { k: tags[1] + '出库（吨）', v: tonsOf(tonsNow) }, { k: '变化（吨）', v: signed(tonsNow - tonsOld, tonsOf(Math.abs(tonsNow - tonsOld))) }];
    else if (id === 'price') cells = [{ k: tags[0] + '（元/吨）', v: b ? perTon2(b.saleFen, b.quantityMilli) : '—' }, { k: tags[1] + '（元/吨）', v: a ? perTon2(a.saleFen, a.quantityMilli) : '—' }, { k: tags[1] + '出库（吨）', v: tonsOf(tonsNow) }];
    else cells = [{ k: tags[0] + '成本（元/吨）', v: b ? perTon2(b.cogsFen, b.quantityMilli) : '—' }, { k: tags[1] + '成本（元/吨）', v: a ? perTon2(a.cogsFen, a.quantityMilli) : '—' }, { k: tags[1] + '出库（吨）', v: tonsOf(tonsNow) }];
    const det = a && Array.isArray(a.details) ? a.details : [];
    // 出库单／批次标签：编号＋服务端随明细给的单据 _id（详情页 ?id= 只认 _id）；没有 _id 的（旧封存）只显示不跳
    const uniq = (f, g) => { const seen = {}, o = []; det.forEach(d => { const t = d[f]; if (t && !seen[t]) { seen[t] = 1; o.push({ t: t, id: typeof d[g] === 'string' ? d[g] : '' }); } }); return o.slice(0, 6); };
    const outs = id === 'cost' || id === 'price' ? uniq('outRef', 'outId') : [];
    const ins = id === 'cost' ? uniq('inRef', 'inId') : [];
    const day = id === 'cost' && det.length && det[0].inDate ? md(det[0].inDate) : '';
    return { k: j, name: specShort(x.sk), v: signed2(x.fen), cells: cells, outs: outs, ins: ins, day: day };
  });
  const shown = top.reduce((t, x) => t + x.fen, 0), restN = list.length - top.length;
  return { title: { vol: '量', price: '价', cost: '成本' }[id] + '  ' + signed2(cellFen) + ' 元', items: items,
    rest: restN > 0 ? { name: '其余 ' + restN + ' 个规格', v: signed2(cellFen - shown) } : null, total: signed2(cellFen) };
}

// 问1093-18：汇报版／文字版——同一份 ai.sumReport 回包摆两种样子，切换不重取数；数全取回包 data.汇报，这里只摆放、不重算、不造数
// 问1110：总结半屏标题随所选期间走（本月照问1093-18 预览「山晋国贸 11 月经营情况」，其余按同一句式换期间名）
function sumTitleOf(kind, rg) {
  const md = x => String(x).slice(5);
  const nm = kind === 'week' ? '本周' : kind === 'lastWeek' ? '上周'
    : Number(String(rg[1]).slice(5, 7)) + ' 月';
  // 问1093-18-06：自选期标题在 375 折两行，去「山晋国贸」前缀、保一行；本周／上周／本月不动
  if (kind === 'custom') return md(rg[0]) + '～' + md(rg[1]) + ' 经营情况';
  return '山晋国贸 ' + nm + '经营情况';
}
function sumSigned(n, per) {
  const v = Number(n); if (!isFinite(v)) return '';
  const x = per ? v / per : v;
  return (x > 0 ? '+' : x < 0 ? '-' : '') + fixed(Math.abs(x), 3);
}
// 问1093-18-01～05：句式照定稿预览——整句、句号收尾；要点逗号分隔；下一步由「需要定的事」按项名派生动宾行动句（只按项名分类取动词，不看数）
const sumEnd = s => String(s).replace(/[。；;，,\s]+$/, '') + '。';
// 问1093-18-07／08：需要定的事＝带项名的整句；下一步＝动宾行动句。只按项名／要点里的件数与关键词分类，数全取回包要点，不重算
const sumPts = x => (x['要点'] || []).map(z => String(z).replace(/[。；;，,\s]+$/, '')).filter(Boolean);
const sumNum = (t, re) => { const m = re.exec(t); return m ? m[1] : ''; };
function sumDecideOf(x) {
  const name = String(x['项'] || ''), pts = sumPts(x), body = pts.join('，'), all = name + body;
  const n = sumNum(all, /(\d+)\s*张/);
  if (/批/.test(all) && !/已批|未提/.test(all) && n) return sumEnd(n + ' 张待批计划等您审批');
  const head = body && body.indexOf(name) < 0 && !/^(盈利提醒|待我审批)$/.test(name) ? name + ' ' : '';
  return sumEnd(head + (body || name) + (/压货|让价/.test(all) && body.indexOf('要不要让价出货') < 0 ? '，要不要让价出货' : ''));
}
function sumActsOf(x) {
  const name = String(x['项'] || ''), all = name + sumPts(x).join('，'), out = [];
  const n = sumNum(all, /(\d+)\s*张/);
  if (/批/.test(all) && !/已批|未提/.test(all) && n) out.push('当日批完 ' + n + ' 张待批计划');
  const k = sumNum(all, /(?:已批未提|未提)[^\d]{0,6}(\d+)\s*张/) || (/已批|未提/.test(all) ? n : '');
  if (/已批|未提/.test(all) && k) out.push('催提 ' + k + ' 张已批未提的单');
  if (/压货|滞销|让价/.test(all)) out.push('定下压货规格的出货方案');
  if (!out.length) out.push('跟进' + name);
  return out.map(sumEnd);
}
function sumBuild(dd, rg, now) {
  const H = dd && dd['汇报'];
  if (!H) return { sumHasRep: false };
  const cells = (H['数格'] || []).map(c => {
    const d = c['较上期'] && c['较上期']['差'] !== null && c['较上期']['差'] !== undefined ? sumSigned(c['较上期']['差'], /万元/.test(String(c['标签'])) ? 10000 : 0) : '';
    return { k: String(c['标签']), v: String(c['值']), d: d ? '较上期 ' + d : '' };
  });
  const pts = (H['分段要点'] || []).filter(x => (x['要点'] || []).length).map(x => ({ t: String(x['节']) + '：' + sumEnd(x['要点'].map(z => String(z).replace(/[。；;，,\s]+$/, '')).join('，')) }));
  const decide = (H['需要定的事'] || []).map(x => ({ t: sumDecideOf(x) }));
  const steps = [].concat.apply([], (H['需要定的事'] || []).map(sumActsOf)).slice(0, 3).map(t => ({ t: t }));
  const cellLine = cells.map(c => c.k.replace(/（.*$/, '') + ' ' + c.v + ' ' + (/（(.*)）/.exec(c.k) || [])[1]).join('，');
  const secs = [];
  const overall = String(H['总体'] || '');
  secs.push({ h: '一、总体情况', t: overall || cellLine });
  if (pts.length) secs.push({ h: '二、分项情况', t: pts.map(x => x.t).join('\n') });
  if (decide.length) secs.push({ h: '三、存在问题', t: decide.map(x => x.t).join('\n') });
  if (steps.length) secs.push({ h: '四、下月安排', t: sumEnd(steps.map(x => x.t.replace(/。$/, '')).join('；')) });
  const nw = now || new Date(), p2 = n => (n < 10 ? '0' : '') + n;
  const foot = '截至 ' + String(rg[1]).slice(5) + ' ' + p2(nw.getHours()) + ':' + p2(nw.getMinutes()) + '，口径：' + String(H['口径'] || '先进先出') + '。';
  return { sumHasRep: true, sumCells: cells, sumOverall: overall, sumPts: pts, sumDecide: decide, sumSteps: steps, sumTextSecs: secs, sumFoot: foot };
}
Page({
  onBookChange() { this.load(); },   // 问1192：全站切换条换了所选账，本页重取
  data: {
    gx: 0, gy: 0, lite: false, siOpen: false, siWrite: false,
    expShow: false, expOpts: [], expKind: 'lastWeek', expStart: '', expEnd: '', expDays: 0, expOk: true,
    kind: 'week', cStart: '', cEnd: '', maxDate: '', lossAll: null, todo: [], 
    scopeTag: '', noCustom: false, fundOk: false, full: false,
    loading: true, v: null, ai: null, aiShow: false, sumShow: false, sumTitle: '', sumSub: '', sumInfo: [], sumLoading: false, sumErr: '', sumSecs: [], sumNext: [], sumText: '', sumMode: 'rep', sumHasRep: false, sumCells: [], sumOverall: '', sumPts: [], sumDecide: [], sumSteps: [], sumTextSecs: [], sumFoot: '',
    who: [], stuckN: 0, trendK: 'gross', rk: null, rkPer: '', rt: null, rkOpen: '', rkSel: null, rkShow: false, srcOpen: '', ld: null, ldShow: false, lossN: 0, sl: null,
    aiCards: [], cardsOpen: false, calcShow: false, calc: null,
    dt: null, dtShow: false, dtFold: false, dtAi: null,
    sheet: false, sheetTitle: '', sd: null, badN: 0, badOps: false, badRows: [], badShow: false, fq: null, fqShow: false
  },

  onLoad(q) {
    const lite = require('../../utils/lite.js').lite();
    const U = require('../../utils/user.js');
    this.setMe(U.peekMe());
    U.fetchMe().then(me => { const was = this.data.scopeTag + '|' + this.data.fundOk; this.setMe(me); if (was !== this.data.scopeTag + '|' + this.data.fundOk && this._loaded) this.load(); }).catch(() => {});
    const r = require('../../utils/role.js').getRole();
    if (r !== 'boss' && r !== 'admin') {
      wx.showToast({ title: '经营报告仅领导可看', icon: 'none' });
      wx.navigateBack({ fail: () => require('../../utils/go.js').goHome() });
      return;
    }
    const t = today();
    this.setData({ lite, maxDate: t, cStart: shift(t, -6), cEnd: t });
    // 2026-10-16 W10：周一、周二本周才刚开始，默认先看上周；带 kind 进来或从跳转恢复的不动
    const wd = (new Date(t + 'T00:00:00Z').getUTCDay() + 6) % 7;
    let k = q && KINDS.indexOf(q.kind) >= 0 ? q.kind : (wd <= 1 ? 'lastWeek' : 'week');
    // 2026-10-09 周报 E：从「卡在哪」跳到页签页再回来——十分钟内恢复当时的期间与滚动位置（一次性钥匙 routeCtx）
    try {
      const c = !(q && q.kind) ? require('../../utils/route.js').takeCtx('/pages/report/index') : null;
      if (c && c.filter && KINDS.indexOf(c.filter.kind) >= 0) {
        k = c.filter.kind;
        if (k === 'custom' && /^\d{4}-\d\d-\d\d$/.test(String(c.filter.cStart)) && /^\d{4}-\d\d-\d\d$/.test(String(c.filter.cEnd)) &&
          String(c.filter.cEnd) <= t && String(c.filter.cStart) <= String(c.filter.cEnd) && daysBetween(String(c.filter.cStart), String(c.filter.cEnd)) <= MAXSPAN) this.setData({ cStart: c.filter.cStart, cEnd: c.filter.cEnd });   // 问094-6-04：恢复的起止日须 起≤止≤今天（且不超最长天数），否则回默认
        if (c.scrollTop > 0) this._restoreScroll = c.scrollTop;
      }
    } catch (e) {}
    this.setKind(k);
  },

  // 身份：分公司 / 科室领导只看本单位（服务端定），不出自选；额度只给 boss 且全公司范围
  setMe(me) {
    if (!me) return;
    const tag = OU.scopeTag(me);
    const full = me.role === 'admin' || (me.role === 'boss' && OU.isFullUnit(me.orgUnit));
    this.setData({ scopeTag: tag, noCustom: !full, full: full, fundOk: require('../../utils/permtable.js').fundSeeOk(me) });   // 10-29 用户令：运维全部功能可用：与 permtable.fundSeeOk 同口径（公司级领导＋运维）
    wx.setNavigationBarTitle({ title: tag ? '经营报告　' + tag : '经营报告' });
    if (!full && this.data.kind === 'custom') this.setKind('week');
  },

  pickSeg(e) { this.setKind(String(e.currentTarget.dataset.k || 'week')); },
  onCStart(e) {
    const v = e.detail.value;
    let end = v > this.data.cEnd ? v : this.data.cEnd;
    if (daysBetween(v, end) > MAXSPAN) { end = shift(v, MAXSPAN - 1); wx.showToast({ title: '最长 ' + MAXSPAN + ' 天', icon: 'none' }); }
    this.setData({ cStart: v, cEnd: end });
    this.setKind('custom');
  },
  onCEnd(e) {
    const v = e.detail.value;
    let start = v < this.data.cStart ? v : this.data.cStart;
    if (daysBetween(start, v) > MAXSPAN) { start = shift(v, -(MAXSPAN - 1)); wx.showToast({ title: '最长 ' + MAXSPAN + ' 天', icon: 'none' }); }
    this.setData({ cEnd: v, cStart: start });
    this.setKind('custom');
  },

  peGo() { this.setKind('lastWeek'); },
  setKind(kind) {
    if (KINDS.indexOf(kind) < 0) kind = 'week';
    if (kind === 'custom' && this.data.noCustom) kind = 'week';
    this.setData({ kind: kind });
    this.load();
  },

  load() {
    this._loaded = true;
    const d = this.data, seq = (this._seq = (this._seq || 0) + 1);
    const mine = () => seq === this._seq;   // 快切时旧请求后回来整份丢掉
    const period = d.kind === 'custom' ? { kind: 'custom', start: d.cStart, end: d.cEnd } : { kind: d.kind };
    this.setData({ loading: true, v: null, todo: [],  ai: null, who: [], stuckN: 0, badN: 0, badRows: [], badShow: false, sheet: false, rk: null, rt: null, rkOpen: '', rkSel: null, rkShow: false, srcOpen: '', ld: null, ldShow: false, lossN: 0, sl: null, lossAll: null, aiCards: [], cardsOpen: false, calcShow: false, calc: null });   // N17：每次进页／换期都收起，不跨页记忆
    call('qWeeklyReport', { period: period }).then(r => r, () => null).then(r => {
      if (!mine()) return;
      this._r = r;
      const v = view(r, { fundOk: d.fundOk, trendK: this.data.trendK, cmpW: ({ month: '比上月同期', custom: '比上期', lastWeek: '比上上周' })[this.data.kind] || '比上周同期' });
      const patch = { loading: false, v: v, stuckN: v.stuck.length };
      // N20 W2：没算进来的单——张数人人有；逐单只有运维带（服务端裁，非运维不会收到单号）
      const bRows = r && Array.isArray(r.badRows) ? r.badRows.map(x => ({ code: String(x.code || ''), id: String(x.id || ''), date: String(x.date || '').slice(5), tons: num(x.tons) ? (x.tons < 0 ? MINUS : '') + Math.abs(x.tons).toFixed(3) : '—', why: String(x.why || '') })) : [];
      patch.todo = todoOf(r);
      patch.lossAll = lossView(r && r.lossOrders, v.kindGot || this.data.kind);   // N21：所选期间逐单亏损（服务端只给公司领导／贸易分公司领导）
      patch.badN = r && num(r.badN) && r.badN > 0 ? r.badN : 0; patch.badRows = bRows; patch.badOps = bRows.length > 0;
      if (v.kindGot && v.kindGot !== this.data.kind) patch.kind = v.kindGot;   // 分公司领导：服务端只给上周封存那份
      this.put(patch);   // N22：亏损单卡吃 lossAll，随报告一起重排卡
      if (this._restoreScroll) { const y = this._restoreScroll; this._restoreScroll = 0; setTimeout(() => { try { wx.pageScrollTo({ scrollTop: y, duration: 0 }); } catch (e) {} }, 300); }
      if (v.pe) return;   // 问841①：本期没业务不取旁路
      this.aiLoad(v);
      this.riskLoad(seq);
      this.slowLoad(seq);
      this.ldLoad(seq);
      this.lossLoad(seq);
      this.rtLoad(seq);
      if (v.ok && r.period && Array.isArray(r.period.current)) this.whoLoad(seq, r.period.current);
    });
  },

  // AI 研判一行：本周配周研判、本月配月研判；数据不全不研判；W≤0 不出
  aiLoad(v) {
    if (!v.ok || !v.stamps.full || (v.factors === null && /版本不同|取数不完整/.test(v.noSplit))) { this.put({ ai: { line: '数据不全，暂不研判', full: '', can: false } }); return; }
    if (!v.wPos) { this.put({ ai: null }); return; }
    const k = this.data.kind;
    if (k !== 'week' && k !== 'month') { this.put({ ai: null }); return; }
    const seq = this._seq;
    const put = d => {
      if (seq !== this._seq) return;
      const text = d ? String((k === 'week' ? d.weekInsight : d.monthInsight) || '') : '';
      const line = text.split(/[。；\n]/)[0];
      this.put({ ai: text ? { line: line, full: text, can: true, stale: d.stale } : null });   // 2026-10-05 终版合并：J40 早于今天 06:00 的研判标「（非今日）」（d99），18 号重做时漏带
    };
    if (this._aiD !== undefined) { put(this._aiD); return; }
    AI.daily().then(x => { if (seq !== this._seq) return; this._aiD = x || null; put(this._aiD); }, () => put(null));
  },
  aiOpen() { if (this.data.ai && this.data.ai.can) this.setData({ aiShow: true }); },
  aiClose() { this.setData({ aiShow: false }); },

  // 问1093-17：AI 总结——不走模型、不扣额度，按当前所选期间取一份总结报告（ai.sumReport）
  sumRange() {
    const d = this.data, cur = this._r && this._r.period && Array.isArray(this._r.period.current) ? this._r.period.current : null;
    if (d.kind === 'custom') return [d.cStart, d.cEnd];
    return cur && cur[0] && cur[1] ? [String(cur[0]), String(cur[1])] : ['', ''];
  },
  sumOpen() {
    const rg = this.sumRange(), seq = (this._sumSeq = (this._sumSeq || 0) + 1);
    this.setData({ sumShow: true, sumSub: '截至 ' + String(rg[1]).slice(5), sumTitle: sumTitleOf(this.data.kind, rg), sumInfo: [{ k: '单位', v: (function () { try { const b = require('../../utils/curbook.js').get(); if (b && b !== 'self') return b; } catch (e) {} return this.data.scopeTag || '山晋国贸'; }).call(this) }   /* 问1192：公司范围随所选单位（自营＝山晋国贸，其余＝单位全名） */, { k: '期间', v: String(rg[0]).slice(5) + ' 至 ' + String(rg[1]).slice(5) }, { k: '口径', v: '先进先出' }], sumLoading: true, sumErr: '', sumSecs: [], sumNext: [], sumText: '', sumMode: 'rep', sumHasRep: false });
    AI.askFull('sumReport', { from: rg[0], to: rg[1] }).then(r => {
      if (seq !== this._sumSeq) return;
      const dd = r && r.ok && r.data ? r.data : null;
      if (!dd) { this.setData({ sumLoading: false, sumErr: String((r && r.msg) || '这份总结您看不了') }); return; }
      this.setData(Object.assign({ sumLoading: false, sumText: String(dd.text || ''), sumSecs: (dd['节'] || []).map(x => ({ h: String(x['节'] || ''), t: String(x['文'] || '') })), sumNext: (dd['下一步'] || []).map(x => ({ h: String(x['项'] || ''), t: String(x['文'] || '') })) }, sumBuild(dd, rg)));
    }, () => { if (seq === this._sumSeq) this.setData({ sumLoading: false, sumErr: '这份总结暂时取不到，请重试' }); });
  },
  sumClose() { this._sumSeq = (this._sumSeq || 0) + 1; this.setData({ sumShow: false }); },
  sumSwitch(e) { const m = e.currentTarget.dataset.m === 'text' ? 'text' : 'rep'; if (m !== this.data.sumMode) this.setData({ sumMode: m }); },
  sumCopy() {
    const d = this.data; if (!d.sumText) return;
    if (!d.sumHasRep) { const un0 = (d.sumInfo || []).filter(x => x.k === '单位')[0]; if (un0 && un0.v) { wx.setClipboardData({ data: '单位：' + un0.v + '\n' + d.sumText }); return; } wx.setClipboardData({ data: this.data.sumText }); return; }
    const un = (d.sumInfo || []).filter(x => x.k === '单位')[0];   // 问1226：复制的总结带账本／单位名
    const L = [d.sumTitle, un && un.v ? '单位：' + un.v : ''];
    if (d.sumMode === 'rep') {
      L.push(d.sumOverall); d.sumCells.forEach(c => L.push(c.k + ' ' + c.v + (c.d ? '（' + c.d + '）' : '')));
      d.sumPts.forEach(x => L.push(x.t));
      if (d.sumDecide.length) { L.push('需要定的事'); d.sumDecide.forEach(x => L.push(x.t)); }
      if (d.sumSteps.length) { L.push('下一步'); d.sumSteps.forEach(x => L.push(x.t)); }
    } else { d.sumTextSecs.forEach(s => { L.push(s.h); L.push(s.t); }); L.push(d.sumFoot); }
    wx.setClipboardData({ data: L.filter(Boolean).join('\n') });
  },

  // 卡在谁手里：沿用 qTrace 的待办（谁手上压着几件）；拿不到就不出这一组
  whoLoad(seq, range) {
    call('qTrace', { start: range[0], end: range[1] }).then(t => {
      if (seq !== this._seq) return;
      const by = {};
      ((t && t.pending) || []).forEach(x => {
        const n = String((x && x.whoName) || ''); if (!n || !(Number(x.n) > 0)) return;
        const b = by[n] || (by[n] = { n: 0, wMilli: 0, hours: 0 });
        b.n += Number(x.n); b.wMilli += Math.round(Number(x.weight || 0) * 1000); b.hours = Math.max(b.hours, Number(x.maxHours) || Number(x.maxDays || 0) * 24);
      });
      const who = Object.keys(by).map(n => ({ name: n, n: by[n].n, wMilli: by[n].wMilli, hours: by[n].hours }));
      this.setData({ who: who, stuckN: this.data.v.stuck.length + (who.length ? 1 : 0) });
    }, () => {});
  },

  // 问094-6-24：三块 AI 按所选期取数——上周读封存，本周／本月／自选服务端现算实时快照（只公司级；分公司／科室领导这三块本来就不给）
  periodArg() {
    const d = this.data, k = d.kind;
    if (k === 'custom') return { period: { kind: 'custom', start: d.cStart, end: d.cEnd } };
    return k === 'week' || k === 'month' ? { period: { kind: k } } : {};
  },
  // 2026-10-16 G05/G09：亏损风险排行与盈亏注意点——只给公司领导与运维，数只认封存周报快照（ai 云函数 qLossRisk）；读不到整块不出
  riskLoad(seq) {
    if (!this.data.full) return;
    const per = KIND_TAG[this.data.kind] || '本周';   // 问1093-09：角标跟所选期间，不再写死「上周」
    AI.askFull('qLossRisk', this.periodArg()).then(r => {
      if (seq !== this._seq) return;
      this.put({ rk: r && r.ok ? WR.view(r.data) : null, rkPer: per });
    }, () => {});
  },
  // 2026-10-16 G17 滞销规格（周报一节）：数全来自 ai 云函数 qRemind（remind_stock.g17，门槛走配置）；没有最近出库事实就整块不出，不当「没事」
  slowLoad(seq) {
    if (!this.data.full) return;
    AI.askFull('qRemind', {}).then(r => {
      if (seq !== this._seq) return;
      const d = r && r.ok && r.data, top = d && d.slowTop, hit = d && d.slow && d.slow[0];
      if (!top) { this.put({ sl: null }); return; }
      const cells = [{ k: '规格', v: top.spec }, { k: '连续没出货（天）', v: String(top.idleDays) }, { k: '在库（吨）', v: isFinite(Number(top.tons)) ? Number(top.tons).toFixed(3) : String(top.tons) }];
      this.put({ sl: { cells: cells, hit: hit ? { spec: hit.spec, title: hit.spec + ' 已 ' + hit.idleDays + ' 天没出过一吨', cells: hit.grid || [], src: hit.source || '', btn: hit.advice || '看测算', calc: hit.calc || null } : null } });
    }, () => {});
  },
  slowGo() { go('navigateTo', '/pages/aiprio/index', { what: '优先级', hard: true }); },
  // 2026-10-16 G07 出账稿：封存周报快照里的收入／先进先出成本／毛利／亏损单／跌价风险／未开票；读不到整块不出
  ldLoad(seq) {
    if (!this.data.full) return;
    const per = KIND_TAG[this.data.kind] || '本周';   // 问1093-09：标签和角标同一个期间词
    AI.askFull('qLedgerDraft', this.periodArg()).then(r => {
      if (seq !== this._seq) return;
      this.setData({ ld: r && r.ok ? LDV.view(r.data, per) : null });
    }, () => {});
  },
  // 2026-10-16 G22/G23/G27/G28/G29：压价排行／客户毛利／毛利率／进销／改单作废五节——封存周报快照，读不到的节不出
  rtLoad(seq) {
    if (!this.data.full) return;
    AI.askFull('qRemindTrend', this.periodArg()).then(r => {
      if (seq !== this._seq) return;
      this.put({ rt: r && r.ok ? RTV.view(r.data) : null });
    }, () => {});
  },
  // G08 待我确认的亏损单条数（只有公司领导读得到；读不到就不出这一行）
  lossLoad(seq) {
    call('qLossPending', {}).then(d => { if (seq !== this._seq) return; const a = Array.isArray(d) ? d : (d && d.data) || []; this.setData({ lossN: a.length }); }, () => {});
  },
  lossOpen() { go('navigateTo', '/pages/losspending/index', { what: '亏损待确认', hard: true }); },
  ldOpen() { this.setData({ ldShow: true }); },
  ldClose() { this.setData({ ldShow: false }); },
  goBill() { this.setData({ ldShow: false }); this.openSi(); },   // G26 去开票：就地开销项发票弹层（和别的页同一个组件）
  openSi() { this.setData({ siOpen: true, siWrite: require('../../utils/role.js').isSales() }); },
  closeSi() { this.setData({ siOpen: false }); },
  onSiDone() { this.ldLoad(this._seq); },   // 开完票重取出账稿（未开票跟着变）
  ldFull() { this.setData({ ldShow: false }); go('navigateTo', '/pages/ledgerdraft/index', { what: '出账稿', hard: true }); },
  ldCopy() { if (this.data.ld) LDV.copy(this.data.ld.text); },
  ldExport() { if (this.data.ld) LDV.exportText(this.data.ld.text, '出账稿-' + String(this.data.ld.periodText).replace(/\//g, '')); },
  // N17：AI 建议卡——数据变了（研判／亏损风险／滞销／周报五节）就按真实数据重排；默认收起
  put(patch) {
    const m = Object.assign({}, this.data, patch);
    patch.aiCards = AC.build ? AC.build(m) : [];
    if (patch.aiCards.length < 2) patch.cardsOpen = false;
    this.setData(patch);
  },
  cardsToggle() { if (this.data.aiCards.length > 1) this.setData({ cardsOpen: !this.data.cardsOpen }); },
  cardAct(e, force) {
    const c = this.data.aiCards[Number(e.currentTarget.dataset.i)];
    if (!c) return;
    const act = force || c.act;
    if (act === 'calc') { const v = AC.calcCells(c.calc); if (v) this.setData({ calcShow: true, calc: Object.assign({ spec: c.spec }, v) }); }
    else if (act === 'prio') this.slowGo();
    else if (c.act === 'spread') this.onSpreadAct(c);
    else if (c.act === 'ask') this.rkAsk(c);
    else if (act === 'ai') this.aiOpen();
    else if (c.act === 'rows') { try { wx.pageScrollTo({ selector: '#rksec', duration: 300 }); } catch (err) {} }
  },
  // N22 下一步胶囊：只跳现有页，或带好问题去 AI 助手；不新增通知、不改任何单
  cardOpt(e) {
    const c = this.data.aiCards[Number(e.currentTarget.dataset.i)], o = c && c.opts && c.opts[Number(e.currentTarget.dataset.j)];
    if (!o) return;
    if (o.a === 'calc' || o.a === 'prio' || o.a === 'ai') { this.cardAct({ currentTarget: { dataset: { i: e.currentTarget.dataset.i } } }, o.a); }
    else if (o.a === 'flow') go('navigateTo', '/pages/list-tool/index' + (c.spec ? '?spec=' + encodeURIComponent(String(c.spec)) : ''), { what: '流水页', hard: true });   // 问837：二级页带规格筛选、左上返回回本页
    else if (o.a === 'lossp') this.lossOpen();
    else if (o.a === 'est') this.stuckTap({ currentTarget: { dataset: { k: 'est' } } });
    else if (o.a === 'ask') go('navigateTo', '/pages/aiask/index?q=' + encodeURIComponent(String(o.q || '').slice(0, 120)) + '&skill=weekly&byButton=1', { what: 'AI 助手', hard: true });
  },
  calcClose() { this.setData({ calcShow: false }); },
  calcGo() { this.setData({ calcShow: false }); this.slowGo(); },
  // 问094-6-18：亏损风险规格行改半屏，不再行内展开
  rkToggle(e) {
    const k = String(e.currentTarget.dataset.k || ''), rows = this.data.rk && this.data.rk.rows || [];
    const it = rows.filter(x => x.k === k)[0];
    if (!it || !it.hasTest) return;
    this.setData({ rkOpen: k, rkSel: it, rkShow: true, srcOpen: '' });
  },
  rkClose() { this.setData({ rkShow: false, rkOpen: '' }); },
  rkPlanSheet() { this.setData({ rkShow: false, rkOpen: '' }); this.rkPlan(); },
  rkAskSheet() { const it = this.data.rkSel; this.setData({ rkShow: false, rkOpen: '' }); this.rkAsk(it); },
  srcToggle(e) { const k = String(e.currentTarget.dataset.k || ''); this.setData({ srcOpen: this.data.srcOpen === k ? '' : k }); },
  rkPlan() { go('navigateTo', '/pages/plan/index', { what: '提货计划', hard: true }); },
  onSpreadAct(c) {   // G12「看测算」：问题按这张价差卡上的数现拼，进 AI 页自动发（问566）
    const t = c && c.title ? String(c.title) : '', cs = c ? ASKGO.cellsText(c.cells, 4) : '';
    ASKGO.go(t ? '价差「' + t + '」' + (cs ? '：' + cs + '。' : '，') + '这个测算是怎么得出来的？' : '这周的价差测算是怎么得出来的？', 'AI 助手');
  },
  pressPlan() { this.setData({ sheet: false }); this.rkPlan(); },
  pressAsk() { const p = this.data.sd && this.data.sd.press; this.setData({ sheet: false }); this.rkAsk(p ? { press: p } : null); },
  // 问566：卖还是压／压库处置／建议卡三处入口，问题都按当前卡上的数现拼
  rkAsk(src) {
    let q = '';
    if (src && src.press) { q = '压库处置：已超 30 天 ' + (src.press.agedBatches === undefined ? '' : src.press.agedBatches + ' 批，') + '在库 ' + (src.press.agedTons === undefined ? '' : src.press.agedTons + ' 吨，') + '先处理哪些？'; }
    else if (src && src.spec) q = '规格「' + src.spec + '」' + (src.tt ? '在库 ' + src.tt + ' 吨，' : '') + (ASKGO.cellsText(src.cells, 3) ? ASKGO.cellsText(src.cells, 3) + '，' : '') + '卖还是压？';
    else if (src && src.title) q = '「' + src.title + '」' + (ASKGO.cellsText(src.cells, 3) ? '：' + ASKGO.cellsText(src.cells, 3) + '。' : '，') + '应该怎么处理？';
    else q = '这周经营里最该先处理的是什么？';
    ASKGO.go(q, 'AI 助手');
  },

  onPageScroll(e) { this._scrollTop = (e && e.scrollTop) || 0; },

  // 卡在哪：编号由服务端 ref 给；点到的那条没 ref（旧封存）不动
  stuckTap(e) {
    const k = String(e.currentTarget.dataset.k || ''), r = this._r;
    const code = { est: 'ESTIMATE_NOT_SETTLED', settle: 'SALE_SETTLEMENT_PENDING', delay: 'APPROVAL_DELAYED' }[k];
    const b = r && Array.isArray(r.bottlenecks) ? r.bottlenecks.filter(x => x && x.code === code)[0] : null;
    if (!b) return;
    // 2026-10-16 N16：暂估／结算没核有明细行就弹半屏（一单一行），没有（旧封存）照旧跳页
    if ((k === 'est' || k === 'settle') && this.dtNs(k, b)) return;
    RJ.start(k, b, { kind: this.data.kind, cStart: this.data.cStart, cEnd: this.data.cEnd, scrollTop: this._scrollTop || 0 });
  },
  // 8 周走势：切指标只重排已有的封存点，不再取数
  trendPick(e) {
    const k = String(e.currentTarget.dataset.k || 'gross'), r = this._r;
    if (!r || !r.trend || !this.data.v) return;
    this.setData({ trendK: k, 'v.trend': TR.layout(r.trend, k, r.period && r.period.current) });
  },
  // 问811：点开一个周点看那一周的值，再点同一个点收起
  trendDot(e) {
    const i = Number(e.currentTarget.dataset.i), r = this._r;
    if (!r || !r.trend || !this.data.v || !isFinite(i)) return;
    const pk = this.data.v.trend && this.data.v.trend.pick === i ? null : i;
    this.setData({ 'v.trend': TR.layout(r.trend, this.data.trendK, r.period && r.period.current, pk) });
  },
  // 在库货值 ›：进库存页；历史期先明说进的是现在的库存；库龄行 › 点开按规格的库龄货值和口径
  invTap(e) {
    if (String(e.currentTarget.dataset.k) === 'aged') { this.agedOpen(); return; }
    if (String(e.currentTarget.dataset.k) !== 'value') return;
    if (this.dtOpen({ currentTarget: { dataset: { k: 'val' } } })) return;   // 问094-8-08：有按规格明细进统一半屏，旧封存没有才进库存页
    const r = this._r, cut = r && r.period && Array.isArray(r.period.current) ? r.period.current[1] : '';
    RJ.openInventory(cut, today());
  },
  // 问965 C：货值半屏里的口径格（计法、截止、未定价吨、比较点、来源）
  valNoteCells() {
    const r = this._r, I = r && r.inventory;
    if (!I) return null;
    const cells = [{ k: '计法', v: I.valueBasis || '先进先出' }, { k: '截止', v: I.cutoff || (r.period && r.period.current ? r.period.current[1] : '—') }];
    if (num(I.unpricedMilli)) cells.push({ k: '未定价吨', v: tonsOf(I.unpricedMilli) });
    const C = r.inventoryComparison, pc = r.period && r.period.compare;
    cells.push({ k: '比较点', v: Array.isArray(pc) ? pc[1] : '—' });
    cells.push({ k: '来源', v: r.inventoryComparable === false ? '版本不同' : (C && C.source === 'sealed' ? '封存快照' : (C && C.source === 'recomputed' ? '现行口径重算' : '—')) });
    return cells;
  },
  // 口径说明（点开）：计法、截止日、未定价吨
  noteOpen() {
    const r = this._r, I = r && r.inventory;
    if (!I) return;
    const cells = [{ k: '计法', v: I.valueBasis || '先进先出' }, { k: '截止', v: I.cutoff || (r.period && r.period.current ? r.period.current[1] : '—') }];
    if (num(I.unpricedMilli)) cells.push({ k: '未定价吨', v: tonsOf(I.unpricedMilli) });
    // 2026-10-09 周报 D：较比较期的比较点（期末对期末）、来源（封存快照／按现行口径重算）、版本不同不比
    const C = r.inventoryComparison, pc = r.period && r.period.compare;
    const cmp = [{ k: '比较点', v: Array.isArray(pc) ? pc[1] : '—' },
      { k: '来源', v: r.inventoryComparable === false ? '版本不同' : (C && C.source === 'sealed' ? '封存快照' : (C && C.source === 'recomputed' ? '现行口径重算' : '—')) }];
    this.setData({ sheet: true, sheetTitle: '在库货值', sd: { note: cells, note2: cmp } });
  },
  // 问029-5：压库处置半屏——关注档（库龄 21～30 天且够卖 ≥4 周）逐批，下接已超 30 天；没有关注数据（旧封存）就退回按规格库龄
  pressOpen() {
    const r = this._r, I = r && r.inventory, W = I && I.watch;
    if (!I || !W || !Array.isArray(W.rows) || !num(W.quantityMilli)) { this.agedOpen(); return; }
    const rows = W.rows.map((x, j) => ({ k: j, name: specShort(x.specKey), batch: String(x.batch || ''), age: String(x.ageDays), weeks: (Math.round(x.weeks * 10) / 10).toFixed(1), tons: tonsOf(x.quantityMilli) }));
    this.setData({ sheet: true, sheetTitle: '压库处置', sd: { press: { cnt: W.batches, tons: tonsOf(W.quantityMilli), rows: rows,
      agedBatches: String(num(I.aged30Batches) ? I.aged30Batches : 0), agedTons: tonsOf(I.aged30Milli), hit: HR.cells() } } });
  },
  // 2026-10-09 周报 C：库龄货值按规格；吨的来源与计法放这里（不在卡上写灰字）
  agedOpen() {
    const r = this._r, I = r && r.inventory;
    if (!I) return;
    const note = [{ k: '库龄吨', v: '先进先出剩余入库层' }, { k: '货值', v: '剩余吨 × 入库层进价' }, { k: '截止', v: I.cutoff || (r.period && r.period.current ? r.period.current[1] : '—') }];
    const aged = (Array.isArray(I.aged30Specs) ? I.aged30Specs : []).map((x, j) => ({ k: j, name: specShort(x.specKey),
      tons: tonsOf(x.agedMilli), value: num(x.valueFen) ? wanOf(x.valueFen, 3) : '—', un: tonsOf(x.unpricedMilli), unCls: x.unpricedMilli > 0 ? 'warn' : '' }));
    this.setData({ sheet: true, sheetTitle: '库龄 30 天以上', sd: { note: note, aged: aged } });
  },

  // 出库单／批次标签：详情页 ?id= 按单据 _id 打开，权限由详情页自己问（无权／已删明说）
  fxRef(e) { const id = String(e.currentTarget.dataset.id || ''); if (id) go('navigateTo', '/pages/detail/index?id=' + id + '&from=report', { what: '单据详情', hard: true }); },
  todoTap(e) {
    const id = String(e.currentTarget.dataset.id || '');
    if (id === 'loss') this.lossOpen();
    else if (id === 'aged') this.pressOpen();
    else if (id === 'plan') this.rkPlan();
  },

  // 问094-8-02 / 问105：统一半屏（数 / 为什么），卡、数格、行都进这一个；明细表折叠
  dtOpen(e) {
    const d = e.currentTarget.dataset, kind = String(d.k || ''), r = this._r, v = this.data.v;
    let dt = null;
    if (kind === 'spec') dt = Number(d.i) === -1 ? DT.build(r, v, 'gross') : this.dtSpec(Number(d.i));   // 问094-8-02：「其他」行进毛利半屏
    else if (kind === 'mgr') dt = this.dtMgr(String(d.key || ''));
    else if (kind === 'rt') dt = this.dtAlerts();
    else if (kind === 'factor') dt = this.dtFactor(String(d.id || ''));
    else if (kind === 'who') dt = this.dtWho(String(d.key || ''));
    else dt = DT.build(r, v, kind, String(d.key || ''));
    if (!dt) return false;
    this.setData({ dt: dt, dtShow: true, dtFold: kind === 'who', dtAi: null });
    if (this.data.full && dt.why && dt.why.mainId) this.dtAiLoad(this._seq);
    return true;
  },
  // 按规格：出库吨、成本、每吨毛利、合计毛利；折叠里是账面成本层（公司领导／运维才有层，分公司、科室只有规格汇总）
  // 08-03：本规格的量／价／成本三因素（服务端 factors.rows 精确值到分；没有比较期或无该规格行就不出）
  dtSpecFx(sk) {
    const r = this._r, rows = r && r.factors && Array.isArray(r.factors.rows) ? r.factors.rows : null;
    const x = rows && rows.filter(y => y.specKey === sk)[0];
    if (!x) return null;
    const cells = [['vol', 'volume', '销量因素（元）'], ['price', 'price', '售价因素（元）'], ['cost', 'cost', '成本因素（元）']].map(a => {
      const ex = x.exact && x.exact[a[1]];
      let fen = ex ? ratFen(ex) : null;
      if (!num(fen)) fen = x.displayYuan && num(x.displayYuan[a[1]]) ? x.displayYuan[a[1]] * 100 : null;
      return num(fen) ? { k: a[2], v: signed2(fen) } : null;
    });
    return cells.every(Boolean) ? cells : null;
  },
  // 问094-8-08：实时提醒进半屏（一条一行，不点开不丢）
  dtAlerts() {
    const v = this.data.v, al = v && Array.isArray(v.alerts) ? v.alerts : [];
    if (!al.length) return null;
    const ex = this._r && this._r.explain, k = al.findIndex((x, i) => v.alertEx && v.alertEx[i]);
    if (k < 0 || !ex) return null;   // 问842：拿不出原因就没有半屏
    const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : Number(x).toFixed(1));
    const top = ex.items[0], who = top && top.spec && top.spec !== '其他' ? '，主要是 ' + top.spec + ' 拉低 ' + Math.abs(top.deltaPp).toFixed(1) : '';
    return { kind: 'rt', title: '实时提醒', seg1: [], line: '', links: [], why: null, hasFold: false, foldN: 0, foldIds: [],
      ex: { line: al[k] + who + '。', head: ['规格', '本期毛利率（%）', '同期（%）', '拉低（百分点）'],
        rows: ex.items.map(x => ({ spec: x.spec, a: f1(x.nowPct), b: f1(x.basePct), c: f1(x.deltaPp), id: (x.docIds || []).filter(Boolean).length === 1 ? x.docIds.filter(Boolean)[0] : '', go: x.docs && x.docs.length ? 1 : 0 })) } };
  },
  dtSpec(i) {
    const r = this._r;
    if (!r || !Array.isArray(r.specs) || !(i >= 0) || !r.specs[i]) return null;
    const s = r.specs[i], name = specShort(s.specKey), h = metricRow(s);
    const det = Array.isArray(s.details) ? s.details : [];
    return { kind: 'spec', title: name, seg1: [{ k: '出库（吨）', v: h.tons }, { k: '每吨毛利（元）', v: h.gptS, c: h.gptSign }, { k: '合计毛利（元）', v: signed(s.grossFen, yuan2(Math.abs(s.grossFen))), c: cls(s.grossFen) }],
      note: this.dtSpecFx(s.specKey), line: '毛利 ＝ 出库吨 × 每吨毛利（每吨毛利 ＝ 售价 − FIFO 成本 ' + h.cost + '，元/吨）'   /* 问567：不再单列均售价，公式里只留 FIFO 成本这个数 */, links: det.length ? [{ t: '口径', act: 'lnote' }] : [], why: null,
      foldTitle: '成本层', foldHead: ['入 → 出', '吨', '进价（元/吨）', '售价（元/吨）', '每吨毛利（元）'], hasFold: det.length > 0, foldN: det.length, foldIds: [],
      fold: det.map(a => { const q = num(a.quantityMilli) ? a.quantityMilli : null, w = q !== null && q !== 0, g = w && num(a.grossFen) ? a.grossFen * 1000 / q : null;
        return [md(a.inDate) + ' → ' + md(a.outDate) + (a.estimated ? ' 估' : ''), tonsOf(q), w ? perTon(a.cogsFen * 1000 / q) : '—', w ? perTon(a.saleFen * 1000 / q) : '—', g !== null ? signed(g, perTon(Math.abs(g))) : '—']; }),
      // 问875③：逐层一块（首行「入库日 → 出库日」粗 32、估价的层加「估」；下接四格，吨靠左、三个价靠右）；旧 fold 数据照留，页面按 blocks 画
      blocks: det.map(a => { const q = num(a.quantityMilli) ? a.quantityMilli : null, w = q !== null && q !== 0, g = w && num(a.grossFen) ? a.grossFen * 1000 / q : null;
        return { heads: [md(a.inDate) + ' → ' + md(a.outDate)], est: !!a.estimated, id: String(a.inId || ''), cells: [{ k: '吨', v: tonsOf(q), w: 104, l: 1 }, { k: '进价（元/吨）', v: w ? perTon(a.cogsFen * 1000 / q) : '—', w: 168 }, { k: '售价（元/吨）', v: w ? perTon(a.saleFen * 1000 / q) : '—', w: 168 }, { k: '每吨毛利（元）', v: g !== null ? signed(g, perTon(Math.abs(g))) : '—', w: 182 }] }; }) };
  },
  // 谁卖的：点开看该经理名下客户（服务端同口径；分公司、科室领导拿到的是本单位快照）
  dtMgr(key) {
    const r = this._r, m = r && Array.isArray(r.managers) ? r.managers.filter(x => x && x.managerRef === key)[0] : null;
    if (!m || !Array.isArray(m.customers) || !m.customers.length) return null;
    const name = m.managerName || (m.managerRef === 'unassigned' ? '未指定' : '业务经理');
    return { kind: 'mgr', title: name + ' 的客户', seg1: [{ k: '出库（吨）', v: tonsOf(m.quantityMilli) }, { k: '毛利（元）', v: yuan2(m.grossFen), c: cls(m.grossFen) }],
      line: '毛利 ＝ 名下各客户毛利之和', links: [], why: null, foldTitle: '按客户', foldHead: ['客户', '出库（吨）', '毛利（元）'], hasFold: true, foldN: m.customers.length, foldIds: [],
      fold: m.customers.map(c => [String(c.customerName || ''), tonsOf(c.quantityMilli), yuan2(c.grossFen)]) };
  },
  // 问159：卡在谁手里（定稿 问094-1-08c）——按人列待办单数、吨、最久；数取 qTrace 待办，不借待核吨
  dtWho(key) {
    const who = Array.isArray(this.data.who) ? this.data.who : [], me = who.filter(x => x.name === key)[0];
    if (!me) return null;
    const totN = who.reduce((a, x) => a + x.n, 0), totW = who.reduce((a, x) => a + x.wMilli, 0);
    const share = totW > 0 ? (me.wMilli * 100 / totW).toFixed(2) : '—';
    const cells = [{ k: key + '（吨）', v: tonsOf(me.wMilli) }, { k: '最久（小时）', v: String(me.hours) }, { k: '占比（%）', v: share }];
    return { kind: 'who', title: '卡在谁手里', seg1: [{ k: key + '（单）', v: String(me.n) }].concat(cells),
      line: '按岗位合计手上没办完的待办', links: [], why: null,
      act: who.length > 1 || me.n > 0 ? { head: '建议动作', text: key + '手里压着' + me.n + '单，最久' + me.hours + '小时，先催它', btn: '去催办', q: '帮我催办' + key + '手上压着的' + me.n + '单（共' + tonsOf(me.wMilli) + '吨，最久' + me.hours + '小时）' } : null,
      foldTitle: '按人', foldHead: ['谁', '单数（单）', '吨数（吨）', '最久（小时）'], hasFold: true, foldN: who.length, foldIds: [],
      fold: who.map(x => [x.name, String(x.n), tonsOf(x.wMilli), String(x.hours)]).concat([['合计', String(totN), tonsOf(totW), '']]) };
  },
  // 为什么变：量、价、成本逐规格（服务端 factors.rows 精确值，三项相加＝合计）
  dtFactor(id) {
    const r = this._r, f = this.data.v && this.data.v.factors, c = f && f.cells.filter(x => x.id === id)[0];
    if (!r || !c || !c.tap) return null;
    const k = (r.period && r.period.kind) || 'week', fx = fxSheet(r, id, c.fen, PTAG[k] || PTAG.week);
    if (!fx) return null;
    const links = [];
    fx.items.forEach(x => { (x.outs || []).concat(x.ins || []).forEach(o => { if (o.id && links.length < 6) links.push({ t: o.t, act: 'ref', id: o.id }); }); });
    const top = fx.items[0];
    const rows = fx.items.map(x => [x.name, x.v]).concat(fx.rest ? [[fx.rest.name, fx.rest.v]] : []);
    return { kind: 'factor', title: fx.title, seg1: top ? top.cells : [{ k: '合计（元）', v: fx.total }],
      line: { vol: '量因素 ＝ 出库吨变化 × 比较期每吨毛利', price: '价因素 ＝ 本期出库吨 × 售价变化', cost: '成本因素 ＝ 本期出库吨 × 成本变化（成本降低为正）' }[id] + '（' + (top ? top.name : '') + '）',
      links: links, why: { main: { vol: '量', price: '价', cost: '成本' }[id] + '因素' + (c.fen < 0 ? '拉低' : '拉高') + '毛利 ' + yuan2(Math.abs(c.fen)) + ' 元。', cells: [] },
      foldTitle: '逐规格', foldHead: ['规格', '因素（元）'], hasFold: rows.length > 0, foldN: rows.length, foldIds: [], fold: rows };
  },
  // 暂估入库／结算没核：一单一行，点行进单据；结算没核再给「去结算页处理」
  dtNs(k, b) {
    const rows = b && Array.isArray(b.rows) ? b.rows.filter(x => x && x.id) : [];
    if (!rows.length) return false;
    const est = k === 'est', capped = !!(b.ref && b.ref.capped) || rows.length < (b.ref && b.ref.total || 0);
    const dt = { kind: k, title: est ? '暂估入库 ' + (b.ref && b.ref.total || rows.length) + ' 张' : '结算没核 ' + (b.count || rows.length) + ' 批',
      seg1: est ? [{ k: '暂估入库（张）', v: String(b.ref && b.ref.total || rows.length) }].concat(!capped && num(b.quantityMilli) ? [{ k: '吨', v: tonsOf(b.quantityMilli) }] : []) : [{ k: '结算没核（批）', v: String(b.count || rows.length) }],
      line: est ? '暂估 ＝ 已入库、价格还没转实际价的单' : '结算没核 ＝ 已出库、结算还没核定的批', links: est ? [] : [{ t: '去结算页处理', act: 'settle' }], why: null,
      foldTitle: '逐单', foldHead: est ? ['单号', '入库日', '规格', '吨', '暂估价'] : ['批次', '出库日', '规格', '吨', '金额'], hasFold: true, foldN: rows.length,
      foldIds: rows.map(x => x.id),
      fold: rows.map(x => est ? [x.code || '', String(x.date || '').slice(5), specShort(x.spec), tonsOf(x.quantityMilli), num(x.priceFenPerTon) ? grp(String(roundYuanFen(x.priceFenPerTon))) : '']
        : [Array.isArray(x.batches) && x.batches.length ? x.batches.join('、') : '—', String(x.date || '').slice(5), specShort(x.spec), tonsOf(x.quantityMilli), num(x.saleFen) ? wanOf(x.saleFen, 3) + ' 万' : '']),
      // 问875①②：一单一块（首行单号／批次粗 32，多批次一行一个全列；下接四格：日期、规格靠左，吨、金额／暂估价靠右）；旧 fold 数据照留，页面按 blocks 画
      blocks: rows.map(x => ({ heads: est ? [x.code || '—'] : (Array.isArray(x.batches) && x.batches.length ? x.batches.map(String) : ['—']), est: false, id: x.id,
        cells: [{ k: est ? '入库日' : '出库日', v: String(x.date || '').slice(5), w: 120, l: 1 }, { k: '规格', v: specShort(x.spec), w: 0, l: 1 }, { k: '吨数（吨）', v: tonsOf(x.quantityMilli), w: 168 },
          est ? { k: '暂估价（元/吨）', v: num(x.priceFenPerTon) ? perTon(x.priceFenPerTon) : '—', w: 200 } : { k: '金额（万元）', v: num(x.saleFen) ? wanOf(x.saleFen, 3) : '—', w: 200 }] })) };
    this._dtB = b;
    this.setData({ dt: dt, dtShow: true, dtFold: false, dtAi: null });
    return true;
  },
  exRow(e) {
    const i = Number(e.currentTarget.dataset.i), r = this._r && this._r.explain && this._r.explain.items[i];
    const ids = r && Array.isArray(r.docIds) ? r.docIds.filter(Boolean) : [];
    if (ids.length === 1) require('../../utils/route.js').open({ bizType: 'order', bizId: ids[0], from: 'report', what: '这一单' });
    else if (ids.length > 1) this.setData({ dtShow: false }, () => wx.showActionSheet({ itemList: (r.docs || []).slice(0, 6), success: s => require('../../utils/route.js').open({ bizType: 'order', bizId: ids[s.tapIndex], from: 'report', what: '这一单' }) }));
  },
  dtRow(e) {
    const id = String(e.currentTarget.dataset.id || '');
    if (id) require('../../utils/route.js').open({ bizType: 'order', bizId: id, from: 'report', what: '这一单' });
  },
  dtOpenInv(e) { this.dtOpen(e); },
  dtClose() { this.setData({ dtShow: false }); },
  dtFoldTap() { this.setData({ dtFold: !this.data.dtFold }); },
  dtLink(e) {
    const act = String(e.currentTarget.dataset.act || '');
    if (act === 'fq') { this.setData({ dtShow: false }); this.fqGross(); }
    else if (act === 'pend') { this.setData({ dtShow: false }); this.dtOpen({ currentTarget: { dataset: { k: 'pend' } } }); }
    else if (act === 'loss') { this.setData({ dtShow: false }); this.lossOpen(); }
    else if (act === 'aged') { this.setData({ dtShow: false }); this.pressOpen(); }
    else if (act === 'lnote') this.setData({ 'dt.note': this.data.dt.note ? null : [{ k: '口径', v: '账面成本层，非实物批次' }] });
    else if (act === 'vnote') this.setData({ 'dt.note': this.data.dt.note ? null : this.valNoteCells() });   // 问965 C：口径从主页面挪进「货值」半屏
    else if (act === 'ref') this.fxRef(e);
    else if (act === 'fqi') { this.setData({ dtShow: false }); this.fqInv(); }
    else if (act === 'settle') {
      const b = this._dtB;
      this.setData({ dtShow: false });
      if (b) RJ.start('settle', b, { kind: this.data.kind, cStart: this.data.cStart, cEnd: this.data.cEnd, scrollTop: this._scrollTop || 0 });
    }
  },
  // 为什么那一句：AI 改写（只公司领导与运维，不扣额度）。前端 60 秒缓存；失败或没有就只显示程序句，块不隐藏
  dtAiLoad(seq) {
    const k = this.data.kind, key = k + '|' + (k === 'custom' ? this.data.cStart + this.data.cEnd : '');
    const hit = this._dtc && this._dtc.key === key && Date.now() - this._dtc.at < 60000 ? this._dtc.d : null;
    const put = d => { if (seq !== this._seq) return; this.setData({ dtAi: d }); };
    const okV = d => ({ state: 'ok', ai: insightText(d.ai) });
    if (hit) { put(okV(hit)); return; }
    AI.askFull('qReportInsight', this.periodArg()).then(x => {
      // 08-06：三态——ok（混元句＋问 AI）／fail（暂不可用，下为程序句＋重试）／quota（额度用尽＝三格，问 AI 灰掉）
      if (x && x.limit) {
        const q = x.quota || {}, n = v => (num(v) ? String(Math.round(v)) : '—');
        put({ state: 'quota', cells: [{ k: '今日已用（次）', v: n(q.used) }, { k: '今日上限（次）', v: n(q.cap) }, { k: '恢复时刻', v: q.resetText ? String(q.resetText) : '明日 0:00' }] });
        return;
      }
      const d = x && x.ok && x.data && x.data.ready && x.data.source === 'ai' && x.data.ai ? x.data : null;
      if (d) { this._dtc = { key: key, at: Date.now(), d: d }; put(okV(d)); } else put({ state: 'fail' });
    }, () => put({ state: 'fail' }));
  },
  dtRetry() {
    if (!(this.data.dt && this.data.dt.why && this.data.dt.why.mainId)) return;
    this.setData({ dtAi: null });
    this.dtAiLoad(this._seq);
  },
  // 问205-74：建议动作「去催办」——带着该岗位的单数、吨、小时进 AI 助手，由它给催办话术（不新建页）
  dtUrge() {
    const a = this.data.dt && this.data.dt.act;
    if (!a || !a.q) return;
    go('navigateTo', '/pages/aiask/index?q=' + encodeURIComponent(String(a.q).slice(0, 120)) + '&skill=weekly&byButton=1', { what: 'AI 助手', hard: true });
  },
  dtAsk() {   // 08-04：问 AI 带着当前半屏的上下文（期间＋标题＋程序主因）进助手
    const d = this.data.dt;
    if (!d) return;
    const per = KIND_TAG[this.data.kind] || '本周';
    const q = (per + '「' + d.title + '」' + (d.why && d.why.main ? '：' + d.why.main : '') + ' 为什么？').slice(0, 120);
    go('navigateTo', '/pages/aiask/index?q=' + encodeURIComponent(q) + '&skill=weekly&byButton=1', { what: 'AI 助手', hard: true });
  },

  // 问205-01 运营报告导出：期间半屏。单位领导只给上周、本月至今；自选最长 31 天且止日不晚于今天
  expOpen() {
    const d = this.data, t = today(), nc = d.noCustom;
    const wd = (new Date(t + 'T00:00:00Z').getUTCDay() + 6) % 7;
    const mon = shift(t, -wd), lw0 = shift(mon, -7), lw1 = shift(mon, -1);
    const m0 = t.slice(0, 8) + '01', lm1 = shift(m0, -1), lm0 = lm1.slice(0, 8) + '01';
    const mm = s => s.slice(5);
    const opts = [{ k: 'lastWeek', name: '上周', range: mm(lw0) + ' 至 ' + mm(lw1), sealed: true }];
    if (!nc) opts.push({ k: 'lastMonth', name: '上月', range: mm(lm0) + ' 至 ' + mm(lm1), sealed: true });
    opts.push({ k: 'month', name: '本月至今', range: mm(m0) + ' 至 ' + mm(t), sealed: false });
    if (!nc) opts.push({ k: 'custom', name: '自选', range: '最长 ' + MAXSPAN + ' 天', sealed: false });
    this.setData({ expShow: true, expOpts: opts, expKind: 'lastWeek', expStart: shift(t, -6), expEnd: t });
    this.expCalc();
  },
  expClose() { this.setData({ expShow: false }); },
  expPick(e) { this.setData({ expKind: String(e.currentTarget.dataset.k || 'lastWeek') }); this.expCalc(); },
  expStartChg(e) { this.setData({ expStart: e.detail.value }); this.expCalc(); },
  expEndChg(e) { this.setData({ expEnd: e.detail.value }); this.expCalc(); },
  expCalc() {
    const d = this.data, t = today();
    const days = d.expKind === 'custom' && d.expStart && d.expEnd ? daysBetween(d.expStart, d.expEnd) : 0;
    const ok = d.expKind !== 'custom' || (days >= 1 && days <= MAXSPAN && d.expEnd <= t);
    this.setData({ expDays: days, expOk: ok });
  },
  expGo() {
    const d = this.data;
    if (!d.expOk || this._expBusy) return;
    this._expBusy = true;
    const period = d.expKind === 'custom' ? { kind: 'custom', start: d.expStart, end: d.expEnd } : { kind: d.expKind };
    require('../../utils/xls.js').exportOprReport(period).then(() => { this._expBusy = false; this.setData({ expShow: false }); }, () => { this._expBusy = false; });
  },

  sheetClose() { this.setData({ sheet: false }); },
  badOpen() { if (this.data.badOps) this.setData({ badShow: true }); },
  badClose() { this.setData({ badShow: false }); },
  badGo(e) { const id = String(e.currentTarget.dataset.id || ''); if (id) { this.setData({ badShow: false }); go('navigateTo', '/pages/detail/index?id=' + id + '&from=report', { what: '单据详情', hard: true }); } },
  // 问088 L435：怎么算的 › —— 毛利按出库行看先出哪批；库存货值看逐层剩余（只排服务端下发的层）
  fqGross() { const r = this._r, fq = r && FH.gross(r.specs, r.inventory, specShort); if (fq) this.setData({ fq: fq, fqShow: true }); },
  fqInv() { const r = this._r, fq = r && FH.inv(r.inventory); if (fq) this.setData({ fq: fq, fqShow: true }); },
  fqClose() { this.setData({ fqShow: false }); },
});
