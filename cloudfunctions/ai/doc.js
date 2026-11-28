// A2 单据识别升级：六类单据的字段结构与现有 settle 识别结果一致，前端拿到可以直接预填。
// 路径：看图模型（visionOk 时）→ 否则「OCR 认字 + 模型按结构整理」。两条都失败就返回空，前端退回老识别。
// 模型输出一律过 normalize：格式、范围不对的字段置空并标「低置信」，交给人核对。
const { normSpec } = require('./specs.js');

const WB = require('./weighbill.js');   // 问088 L090：磅单类（新逻辑放新模块，这里只挂接）
const VALID_DIA = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 32, 36, 40];
const KINDS = {
  price: {
    roles: ['purchase', 'admin'],
    title: '建龙每日指导价表',
    schema: '{"sheetDate":"YYYY-MM-DD","rows":[{"category":"螺纹钢|盘螺|高线","diameter":整数毫米,"mill":整数元每吨}]}'
  },
  mill: {
    roles: ['purchase', 'admin'],
    title: '建龙钢厂库存表',
    // 与 settle.parseMillImage 同结构：螺纹钢按长度一行、三列库存（e4 厂内400E / e5 厂内500E / ty 太原）；盘螺高线一行一个数
    schema: '{"sheetDate":"YYYY-MM-DD","rows":[{"cat":"螺纹钢","dia":整数毫米,"len":长度毫米,"e4":厂内400E吨数,"e5":厂内500E吨数,"ty":太原吨数} 或 {"cat":"盘螺|高线","dia":整数毫米,"stock":吨数}]}'
  },
  saleInvoice: {
    roles: ['sales', 'admin'],
    title: '增值税发票（我方开给客户的销项票）',
    schema: '{"no":"发票号码","date":"YYYY-MM-DD","inc":价税合计金额,"taxRate":税率小数如0.13,"buyer":"购买方名称"}'
  },
  outBill: {
    roles: ['keeper', 'admin'],
    title: '库房盖章出库单',
    schema: '{"billNo":"SJTH-YYYYMM-NNN 或空","shipDate":"YYYY-MM-DD","truck":"车牌","rows":[{"spec":"Φ直径×长度","pieces":件数,"weight":吨数}],"total":合计吨数}'
  },
  saleQuote: {
    roles: ['sales', 'admin'],
    title: '给客户的定价单',
    schema: '{"party":"采购方/乙方公司名","deliver":"self（自提）|ship（送货到厂、送到工地）|空","rows":[{"cat":"螺纹钢|盘螺|高线","dia":整数毫米,"grade":"HRB400E等","price":含税单价}]}'
  },
  // 问044：入库登记（库管）、进项发票（物采）。入库单据拍照识别的字段同 pages/add 现有输入项；磅单另成一类 weighBill（问088 L090，见 weighbill.js）
  inBill: {
    roles: ['keeper', 'admin'],
    title: '入库登记单据（到货入库单）',
    schema: '{"truck":"车牌","ticketNo":"单号","party":"对方单位（供货单位）","rows":[{"spec":"Φ直径×长度","pieces":件数,"weight":理论重量吨数,"heat":"炉批号或空"}]}'
  },
  inInvoice: {
    roles: ['purchase', 'admin'],
    title: '增值税发票（供货方开给我方的进项票）',
    schema: '{"no":"发票号码","date":"YYYY-MM-DD","inc":价税合计金额,"tax":税额}'
  },
  lookup: {
    roles: ['sales', 'keeper', 'admin'],
    title: '客户需求清单（问有没有货）',
    schema: '{"rows":[{"cat":"螺纹钢|盘螺|高线","dia":整数毫米,"len":长度毫米或0,"weight":吨数或0}]}'
  },
  weighBill: WB.KIND   // 问088 L090：磅单（车牌、毛重、皮重、净重、时间）
};

function sysPrompt(kind) {
  const k = KINDS[kind];
  return [
    '你是钢材贸易公司的单据录入员，负责把一张「' + k.title + '」的内容整理成 JSON。',
    '只输出一个 JSON 对象，结构严格为：' + k.schema,
    '规则：1. 只抄单据上看得到的内容，看不清或没有的字段填 null，不要猜；',
    '2. 规格里的直径只可能是 ' + VALID_DIA.join('/') + '；长度一般是 9000 或 12000；',
    '3. 数字去掉千分位逗号和单位；日期统一成 YYYY-MM-DD；',
    '4. 每个字段再给一个把握程度：在对象里加 "_low":["字段路径",...] 列出你没把握的字段，例如 "rows.2.weight"。',
    '5. 数量只抄单据上印出来的数；凭图目测、估算出来的数不要填，填 null，并在 "_est":["字段路径",...] 里列出。'
  ].join('\n') + (kind === 'weighBill' ? WB.RULE : '');
}

// 问088 L081：数量类字段路径（rows.N.pieces／weight／stock／e4／e5／ty／mill／price，及 total、inc、tax）
const QTY_FIELD = /(^|\.)(pieces|weight|stock|e4|e5|ty|total|inc|tax|mill|price|gross|tare|netWt)$/;
function dropPaths(o, paths) {
  const c = JSON.parse(JSON.stringify(o));
  paths.forEach(p => {
    const ks = p.split('.'); let cur = c;
    for (let i = 0; i < ks.length - 1 && cur != null; i++) cur = cur[ks[i]];
    if (cur != null && typeof cur === 'object') cur[ks[ks.length - 1]] = null;
  });
  return c;
}
const num = v => (v === null || v === undefined || v === '') ? null : (isFinite(Number(String(v).replace(/,/g, ''))) ? Number(String(v).replace(/,/g, '')) : null);
// 2026-10-16：日期要真实存在（13 月、2 月 30 日不放行，进「没把握」让人核）
const ymd = v => { const m = String(v || '').match(/(20\d{2})\D{0,3}(\d{1,2})\D{0,3}(\d{1,2})/); if (!m) return null; const t = m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2), d = new Date(t + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === t ? t : null; };
const catN = v => { const s = String(v || ''); return /盘/.test(s) ? '盘螺' : (/高线|线材/.test(s) ? '高线' : (/螺|纹|筋|HRB|钢/i.test(s) ? '螺纹钢' : null)); };   // 2026-10-16：认不出的品类名不再一律当螺纹钢，进「没把握」
// 问941：规格合法＝（盘螺|高线）可选前缀＋Φ直径，直径在 VALID_DIA 内；盘螺Φ8 与 settle 规则路径 outBillRows 的写法一致，不再被判成 null
const specOk = sp => /^(盘螺|高线)?Φ\d+/.test(sp) && VALID_DIA.indexOf(Number((sp.match(/\d+/) || [])[0])) >= 0;
const diaN = v => { const n = num(v); return VALID_DIA.indexOf(n) >= 0 ? n : null; };

// 把模型输出校正成固定结构；low 收集没把握 / 被校正掉的字段
function normalize(kind, o, opts) {
  o = o || {};
  // 问088 L081：数量字段只收单据印出来的数。模型在 _est 里点名的（目测、估算的）数量字段一律置空并标低置信，不进任何数量字段
  const est = Array.isArray(o._est) ? o._est.map(String).filter(p => QTY_FIELD.test(p)) : [];
  if (est.length) o = dropPaths(o, est);
  const low = new Set((Array.isArray(o && o._low) ? o._low.map(String) : []).concat(est));
  const mark = (path, v) => { if (v === null) low.add(path); return v; };
  o = o || {};
  const rows = Array.isArray(o.rows) ? o.rows : [];
  let out;
  if (kind === 'price') {
    out = { sheetDate: mark('sheetDate', ymd(o.sheetDate)), rows: rows.map((r, i) => {
      const cat = catN(r.category), dia = diaN(r.diameter), mill = num(r.mill);
      return { category: mark('rows.' + i + '.category', cat), diameter: mark('rows.' + i + '.diameter', dia),
        label: dia ? (cat === '螺纹钢' || !cat ? 'Φ' + dia : 'Φ' + dia + '（' + cat + '）') : '',
        mill: mark('rows.' + i + '.mill', mill >= 1500 && mill <= 9000 ? Math.round(mill) : null) };
    }) };
  } else if (kind === 'mill') {
    const t = (v, path) => { const n = num(v); return mark(path, n !== null && n >= 0 ? n : null); };
    out = { sheetDate: mark('sheetDate', ymd(o.sheetDate)), rows: rows.map((r, i) => {
      const cat = catN(r.cat), dia = diaN(r.dia), p = 'rows.' + i + '.';
      if (cat === '螺纹钢' || !cat) {
        const len = num(r.len) || 0;
        return { cat: mark(p + 'cat', cat), dia: mark(p + 'dia', dia), len, name: dia ? 'Φ' + dia + '×' + len : '', multi: true,
          e4: t(r.e4, p + 'e4'), e5: t(r.e5, p + 'e5'), ty: t(r.ty, p + 'ty') };
      }
      return { cat, dia: mark(p + 'dia', dia), name: dia ? cat + 'Φ' + dia : '', multi: false, stock: t(r.stock, p + 'stock') };
    }) };
  } else if (kind === 'saleInvoice') {
    const no = String(o.no || '').replace(/\D/g, '');
    out = { no: mark('no', no.length >= 8 ? no : null), date: mark('date', ymd(o.date)),
      inc: mark('inc', num(o.inc) > 0 ? num(o.inc) : null), taxRate: mark('taxRate', num(o.taxRate) > 0 && num(o.taxRate) <= 1 ? num(o.taxRate) : null), buyer: mark('buyer', o.buyer ? String(o.buyer).trim() : null) };
  } else if (kind === 'inBill') {
    const rs = rows.map((r, i) => {
      const spec = normSpec(r.spec || '');
      const okSpec = specOk(spec);
      const pc = num(r.pieces), w = num(r.weight);
      return { spec: mark('rows.' + i + '.spec', okSpec ? spec : null),
        pieces: mark('rows.' + i + '.pieces', pc !== null && pc >= 0 && pc < 5000 ? Math.round(pc) : null),
        weight: mark('rows.' + i + '.weight', w !== null && w > 0 && w < 60 ? Number(w.toFixed(3)) : null),
        heat: r.heat ? String(r.heat).replace(/\s/g, '').toUpperCase() : '' };
    });
    out = { truck: mark('truck', o.truck ? String(o.truck).replace(/\s/g, '').toUpperCase() : null),
      ticketNo: mark('ticketNo', o.ticketNo ? String(o.ticketNo).replace(/\s/g, '') : null),
      party: mark('party', o.party ? String(o.party).trim() : null), rows: rs };
  } else if (kind === 'inInvoice') {
    const no = String(o.no || '').replace(/\D/g, '');
    const inc = num(o.inc), tax = num(o.tax);
    out = { no: mark('no', no.length >= 8 ? no : null), date: mark('date', ymd(o.date)),
      inc: mark('inc', inc > 0 ? inc : null), tax: mark('tax', tax !== null && tax >= 0 && (!(inc > 0) || tax < inc) ? tax : null) };
  } else if (kind === 'outBill') {
    const rs = rows.map((r, i) => {
      const spec = normSpec(r.spec || '');
      const okSpec = specOk(spec);
      const pc = num(r.pieces), w = num(r.weight);
      return { spec: mark('rows.' + i + '.spec', okSpec ? spec : null),
        pieces: mark('rows.' + i + '.pieces', pc !== null && pc >= 0 && pc < 500 ? Math.round(pc) : null),
        weight: mark('rows.' + i + '.weight', w !== null && w > 0 && w < 60 ? Number(w.toFixed(3)) : null) };
    });
    const bn = String(o.billNo || '').toUpperCase().match(/SJTH-?\d{6}-?\d{3}/);
    const total = num(o.total);
    const sum = Number(rs.reduce((a, r) => a + (r.weight || 0), 0).toFixed(3));
    out = { billNo: bn ? bn[0].replace(/^SJTH-?(\d{6})-?(\d{3})$/, 'SJTH-$1-$2') : '', shipDate: mark('shipDate', ymd(o.shipDate)),
      truck: mark('truck', o.truck ? String(o.truck).replace(/\s/g, '').toUpperCase() : null), rows: rs,
      total: total, sum, sumOk: !(total > 0) || Math.abs(total - sum) <= 0.02, noTotal: !(total > 0) };
    if (!out.sumOk) rs.forEach((r, i) => low.add('rows.' + i + '.weight'));
  } else if (kind === 'saleQuote') {
    out = { party: mark('party', o.party ? String(o.party).replace(/\s/g, '') : null),
      deliver: o.deliver === 'self' || o.deliver === 'ship' ? o.deliver : '',
      rows: rows.map((r, i) => {
        const p = num(r.price);
        return { cat: mark('rows.' + i + '.cat', catN(r.cat)), dia: mark('rows.' + i + '.dia', diaN(r.dia)),
          grade: r.grade ? String(r.grade).toUpperCase().replace(/\s/g, '') : '',
          price: mark('rows.' + i + '.price', p >= 1500 && p <= 9000 ? Math.round(p) : null) };
      }) };
  } else if (kind === 'lookup') {
    out = { rows: rows.map((r, i) => ({ cat: (mark('rows.' + i + '.cat', catN(r.cat)) || '螺纹钢'), dia: mark('rows.' + i + '.dia', diaN(r.dia)),
      len: num(r.len) || 0, weight: num(r.weight) || 0 })) };
  } else if (kind === 'weighBill') {
    out = WB.normalize(o, mark);   // 问088 L090：毛重−皮重＝净重，对不上三格标低置信（不改值）
    WB.check(out).forEach(p => low.add(p));
    if (out.timeNoClock) low.add('time');
  }
  // 问088-L096 发票算术校验：税额／(价税合计−税额) 必须落在现行税率上，销项票税率必须是现行税率；对不上只标低置信、不改值
  const RATE_CHECK = true;
  if (RATE_CHECK) {
    const RATES = [0.13, 0.09, 0.06, 0.05, 0.03, 0.01];
    if (kind === 'inInvoice' && out.inc > 0 && out.tax > 0) {
      const base = out.inc - out.tax;
      if (!(base > 0) || !RATES.some(x => Math.abs(out.tax - base * x) <= 0.06)) { low.add('tax'); low.add('inc'); out.arithOk = false; }
    }
    if (kind === 'saleInvoice' && out.taxRate !== null && out.taxRate !== undefined && !RATES.some(x => Math.abs(out.taxRate - x) <= 0.0005)) { low.add('taxRate'); out.arithOk = false; }
  }
  // 问1228-03：H19 程序硬拦层——车号／单号格式、规格长度、单件重、重复行，不过就置空并标低置信（待人工填）
  if (!(opts && opts.noGuard === true)) { const gh = require('./docguard.js').guard(kind, out, low); if (gh.length) out.guarded = gh; }
  if (est.length) { out.est = est.slice(); est.forEach(p => low.add(p)); }
  // 问088 L087：模型输出被截断（finish_reason 为 length）时，缺的字段是「没读完」，不是「单据上没有」——标 truncated，整张低置信，缺字段不当空值放行
  if (opts && opts.truncated === true) { out.truncated = true; low.add(Array.isArray(out.rows) ? 'rows' : 'truncated'); }
  out.low = Array.from(low);
  // 问044-⑩：模型自己报「看不清」（_low 里点名）而最后又没读出值的字段，页面标「看不清」；根本没点名的空字段标「未识别」
  const said = Array.isArray(o && o._low) ? o._low.map(String) : [];
  const pick = (x, p) => String(p).split('.').reduce((a, k) => (a == null ? undefined : a[k]), x);
  out.blur = said.filter(p => { const v = pick(out, p); return v === null || v === undefined || String(v).trim() === ''; });
  return out;
}

// 行对齐：按业务键（规格等）把 b 的行排成 a 的顺序，免得模型少认或多认一行后，后面每行都错位算错。
// b 里对不上的行追加在末尾（它们在 a 里没有对应字段，比对时自然不计）。
const ROW_KEY = {
  price: r => (r.category || '') + '|' + r.diameter,
  mill: r => (r.cat || '') + '|' + r.dia + '|' + (r.len || 0),
  outBill: r => String(r.spec || ''),
  inBill: r => String(r.spec || ''),
  saleQuote: r => (r.cat || '') + '|' + r.dia + '|' + (r.grade || ''),
  lookup: r => (r.cat || '') + '|' + r.dia + '|' + (r.len || 0)
};
function alignRows(kind, a, b) {
  const f = ROW_KEY[kind];
  if (!f || !a || !b || !Array.isArray(a.rows) || !Array.isArray(b.rows)) return b;
  const pool = b.rows.slice();
  const rows = a.rows.map(ra => {
    const i = pool.findIndex(rb => rb && f(rb) === f(ra));
    return i >= 0 ? pool.splice(i, 1)[0] : null;
  });
  return Object.assign({}, b, { rows: rows.concat(pool) });
}

// 准确率比对：把结果摊平成「字段路径 → 值」，与人工最终值逐项比。只比最终值里有的字段。
function flatten(o, pre, acc) {
  acc = acc || {};
  if (o === null || o === undefined) return acc;
  if (Array.isArray(o)) { o.forEach((x, i) => flatten(x, (pre ? pre + '.' : '') + i, acc)); return acc; }
  if (typeof o === 'object') {
    Object.keys(o).forEach(k => { if (k === 'low' || k === 'blur' || k.charAt(0) === '_' || ['sum', 'sumOk', 'noTotal', 'label', 'name', 'lines', 'stat', 'noHeader', 'candidates', 'net', 'multi', 'est', 'truncated', 'dup', 'src', 'noCheck', 'netOk', 'diffKg', 'timeNoClock', 'guarded'].indexOf(k) >= 0) return; flatten(o[k], (pre ? pre + '.' : '') + k, acc); });
    return acc;
  }
  acc[pre] = o;
  return acc;
}
function same(a, b) {
  if (a === null || a === undefined || a === '') return b === null || b === undefined || b === '';
  if (typeof a === 'number' || typeof b === 'number') return Math.abs(Number(a) - Number(b)) < 0.0015;
  return String(a).replace(/\s/g, '') === String(b).replace(/\s/g, '');
}
function accuracy(result, final, kind) {
  const f = flatten(final), r = flatten(kind ? alignRows(kind, final, result) : result);
  const keys = Object.keys(f).filter(k => f[k] !== null && f[k] !== undefined && f[k] !== '');
  const hit = keys.filter(k => same(r[k], f[k])).length;
  return { total: keys.length, hit, rate: keys.length ? Math.round(hit / keys.length * 1000) / 1000 : null };
}

// 问044 留痕：人改过的格＝识别给了值、人最终提交的值与它不同。逐字段 {field, ai, final}；识别没给值的格（人手填）不记。
// 数字按数值比（"12.48" 与 12.480 算同一个值，不算改）。只由云端 docConfirm 写。
const looseNum = v => (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.replace(/,/g, '').trim())) ? Number(v.replace(/,/g, '')) : v;
function editedOf(kind, ai, final) {
  if (!ai || !final) return [];
  const a = flatten(ai), f = flatten(kind ? alignRows(kind, ai, final) : final);
  const out = [];
  Object.keys(a).forEach(k => {
    if (a[k] === null || a[k] === undefined || a[k] === '') return;
    const x = looseNum(a[k]), y = looseNum(f[k] === undefined ? null : f[k]);
    if (!same(x, y)) out.push({ field: k, ai: a[k], final: f[k] === undefined ? null : f[k] });
  });
  return out.slice(0, 100);
}
// 提交时仍未确认的数字字段名：只收形如 rows.0.weight / truck 的路径，去重、最多 100 个
function cleanFieldNames(v) {
  const seen = {};
  return (Array.isArray(v) ? v : []).map(String).filter(x => /^[A-Za-z][\w.]{0,39}$/.test(x) && !seen[x] && (seen[x] = 1)).slice(0, 100);
}


// ---------- 问088 单据识别后端补强（全部纯函数，不带界面；只给收发料之外的单据） ----------
// L084 先判类型再抽字段：kind 传 'auto' 时，由 OCR 文字给每类单据打分，在 cands（本岗位本文件目录允许的类型）里选
const KIND_HINTS = {
  price: [/指导价/, /建龙/, /每日/, /螺纹钢|盘螺|高线/],
  mill: [/库存/, /建龙/, /厂内|太原/, /400E|500E/],
  saleInvoice: [/增值税/, /发票/, /购买方|购\s*买\s*方/, /销售方|销\s*售\s*方/],
  inInvoice: [/增值税/, /发票/, /购买方|购\s*买\s*方/, /销售方|销\s*售\s*方/],
  outBill: [/出库单|出库/, /SJTH-?\d{6}/i, /车牌|车号/, /库房|盖章/],
  inBill: [/入库|到货/, /单号|编号/, /供货单位|发货单位|供应商/, /炉批?号|炉号/],
  saleQuote: [/定价单|报价单/, /甲方|乙方/, /采购方/, /含税|单价/],
  lookup: [/需求|询价|有没有货|求购/, /规格/, /数量|吨/],
  weighBill: [/磅单|过磅|地磅|称重/, /毛重/, /皮重/, /净重/]
};
const OUR_NAME = /山晋国贸/;
function guessKind(lines, cands) {
  const text = (Array.isArray(lines) ? lines : [String(lines || '')]).join('\n');
  const list = (cands || []).filter(k => KIND_HINTS[k]);
  if (!list.length) return { kind: null, why: '没有可选的单据类型' };
  const score = {};
  list.forEach(k => { score[k] = KIND_HINTS[k].reduce((a, re) => a + (re.test(text) ? 1 : 0), 0); });
  // 销项票与进项票文字一样：看我方名称紧跟在「购买方」还是「销售方」之后（OCR 行内按从左到右，标签在前、名称在后）
  if (list.indexOf('saleInvoice') >= 0 && list.indexOf('inInvoice') >= 0) {
    const me = text.search(OUR_NAME);
    if (me >= 0) {
      const before = text.slice(0, me), lastOf = re => { let i = -1, m; const g = new RegExp(re.source, 'g'); while ((m = g.exec(before))) i = m.index; return i; };
      const buy = lastOf(/购买方|购\s*买\s*方/), sell = lastOf(/销售方|销\s*售\s*方/);
      if (buy > sell) score.inInvoice += 2; else if (sell > buy) score.saleInvoice += 2;   // 我方在「购买方」后＝供货方开给我方的进项票；在「销售方」后＝销项票
    }
  }
  const rank = list.slice().sort((a, b) => score[b] - score[a]);
  const best = rank[0], second = rank[1];
  if (list.length === 1) return { kind: best, score: score[best], why: '' };
  if (score[best] < 2) return { kind: null, why: '没认出是哪类单据，请选择类型后再识别', score };
  if (second && score[second] === score[best]) return { kind: null, why: '单据类型不明确（可能是' + KINDS[best].title + '或' + KINDS[second].title + '），请选择类型后再识别', score };
  return { kind: best, score: score[best], why: '' };
}

// L089 低把握字段二次读：把 low 里「某一行的某字段」找出来，按行号合并，最多 maxRows 行
function lowRowIdx(low, maxRows) {
  const seen = {}, out = [];
  (low || []).forEach(p => { const m = /^rows\.(\d+)\./.exec(String(p)); if (m && !seen[m[1]]) { seen[m[1]] = 1; out.push(Number(m[1])); } });
  return out.sort((a, b) => a - b).slice(0, maxRows || 6);
}
function rereadPrompt(kind, idxs) {
  return sysPrompt(kind) + '\n6. 这是第二次核读：只重读第 ' + idxs.map(i => i + 1).join('、') + ' 行（rows 下标 ' + idxs.join('、') + '），仍输出完整结构，rows 里只放这几行，按这个顺序；逐字对照原文，看不清填 null。';
}
// 二次读结果并回：只在二次读读出了值、且过了同一道 normalize（范围、格式）时才替换；替换后该字段不再算低置信
function applyReread(kind, result, idxs, raw2) {
  if (!result || !Array.isArray(result.rows) || !raw2 || !Array.isArray(raw2.rows)) return { result, fixed: [] };
  const n2 = normalize(kind, Object.assign({}, raw2, { _low: [] }));
  const fixed = [], low = new Set(result.low || []);
  idxs.forEach((ri, j) => {
    const a = result.rows[ri], b = n2.rows[j];
    if (!a || !b) return;
    Object.keys(a).forEach(k => {
      if (['heat', 'label', 'name', 'multi'].indexOf(k) >= 0) return;
      const path = 'rows.' + ri + '.' + k;
      if (low.has(path) && b[k] !== null && b[k] !== undefined && b[k] !== '') {
        a[k] = b[k];
        low.delete(path); fixed.push(path);
      }
    });
  });
  result.low = Array.from(low);
  if (result.blur) result.blur = result.blur.filter(p => low.has(p));
  return { result, fixed };
}

// L092 可引用内容：OCR 每行一块，编号 b1、b2…（不改送模型的文字）
function toBlocks(lines) {
  return (lines || []).map((t, i) => ({ id: 'b' + (i + 1), text: String(t === null || t === undefined ? '' : t) })).filter(b => b.text.trim());
}
// 字段指针：识别结果里每个有值的字段，程序在块里找它出处（数值按去千分位后的数字串、文字按去空白后的子串），找到记 {id,text}；找不到不记
const POINT_SKIP = /(^|\.)(low|blur|est|truncated|dup|src|sum|sumOk|noTotal|label|name|multi|arithOk)(\.|$)/;
// 2026-10-23 问088 L051：第四个参数 docCode（上传文件名或单号）给了，每个指针多带 ptr＝{t:'doc',c,i,j}（来源类型＋单号＋行下标，0 起左闭右开）；摘录文字由程序按指针取原行；不给则输出与从前一字不差
function pointers(result, blocks, maxFields, docCode) {
  const flat = flatten(result), out = {};
  const sq = x => String(x).replace(/[\s,，]/g, '');
  const bs = (blocks || []).map(b => ({ id: b.id, text: b.text, sq: sq(b.text) }));
  Object.keys(flat).filter(k => !POINT_SKIP.test(k)).slice(0, maxFields || 120).forEach(k => {
    const v = flat[k];
    if (v === null || v === undefined || v === '') return;
    if (typeof v === 'number' && Math.abs(v) < 10 && Number.isInteger(v)) return;   // 单个小整数几乎每行都有，指不准
    // 数值按「整个词」对：块内按空白切词、去千分位后与数值相等才算（不拿 12 去撞 12345）
    const hit = typeof v === 'number'
      ? bs.find(b => String(b.text).split(/\s+/).some(w => /^-?[\d,]+(\.\d+)?$/.test(w) && Number(w.replace(/,/g, '')) === v))
      : bs.find(b => sq(v) && b.sq.indexOf(sq(v)) >= 0);
    if (hit) {
      out[k] = { id: hit.id, text: hit.text.slice(0, 60) };
      const pt = docCode ? require('./ragsrc.js').fromBlockId(docCode, hit.id) : null;
      if (pt) out[k].ptr = pt;
    }
  });
  return out;
}

// L093 结构化结果当追问上下文：只含识别出的字段，不带图、不带 OCR 全文；确认过的用人最终值
function factsText(kind, rec) {
  if (!rec) return '';
  const src = rec.final || rec.ai;
  if (!src) return '';
  const f = flatten(src), lows = new Set((rec.low || []));
  const lines = Object.keys(f).filter(k => f[k] !== null && f[k] !== undefined && f[k] !== '').slice(0, 200).map(k => k + '=' + f[k] + (lows.has(k) && !rec.final ? '（没把握）' : ''));
  return (KINDS[kind] ? KINDS[kind].title : String(kind)) + '，' + (rec.final ? '人工确认值' : '识别值') + '：\n' + lines.join('\n');
}

// L097 查重键：发票号、出库单号、入库单号（程序比，不靠模型）
function dupKeyOf(kind, result) {
  if (!result) return null;
  if ((kind === 'saleInvoice' || kind === 'inInvoice') && result.no) return { kind, field: 'no', value: String(result.no) };
  if (kind === 'outBill' && result.billNo) return { kind, field: 'billNo', value: String(result.billNo) };
  if (kind === 'inBill' && result.ticketNo) return { kind, field: 'ticketNo', value: String(result.ticketNo) };
  return null;
}

module.exports = { KIND_HINTS, guessKind, lowRowIdx, rereadPrompt, applyReread, toBlocks, pointers, factsText, dupKeyOf, QTY_FIELD, KINDS, VALID_DIA, sysPrompt, normalize, flatten, accuracy, alignRows, ROW_KEY, editedOf, cleanFieldNames };
