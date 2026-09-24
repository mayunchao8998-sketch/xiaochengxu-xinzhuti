// A2 单据识别升级：六类单据的字段结构与现有 settle 识别结果一致，前端拿到可以直接预填。
// 路径：看图模型（visionOk 时）→ 否则「OCR 认字 + 模型按结构整理」。两条都失败就返回空，前端退回老识别。
// 模型输出一律过 normalize：格式、范围不对的字段置空并标「低置信」，交给人核对。
const { normSpec } = require('./specs.js');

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
    schema: '{"no":"发票号码","date":"YYYY-MM-DD","inc":价税合计金额,"buyer":"购买方名称"}'
  },
  outBill: {
    roles: ['keeper', 'admin'],
    title: '库房盖章出库单',
    schema: '{"billNo":"SJTH-YYYYMM-NNN 或空","shipDate":"YYYY-MM-DD","truck":"车牌","rows":[{"spec":"Φ直径×长度","pieces":件数,"weight":吨数}],"total":合计吨数}'
  },
  saleQuote: {
    roles: ['sales', 'admin'],
    title: '给客户的定价单',
    schema: '{"party":"采购方/乙方公司名","deliver":"self|ship|","rows":[{"cat":"螺纹钢|盘螺|高线","dia":整数毫米,"grade":"HRB400E等","price":含税单价}]}'
  },
  lookup: {
    roles: ['sales', 'keeper', 'admin'],
    title: '客户需求清单（问有没有货）',
    schema: '{"rows":[{"cat":"螺纹钢|盘螺|高线","dia":整数毫米,"len":长度毫米或0,"weight":吨数或0}]}'
  }
};

function sysPrompt(kind) {
  const k = KINDS[kind];
  return [
    '你是钢材贸易公司的单据录入员，负责把一张「' + k.title + '」的内容整理成 JSON。',
    '只输出一个 JSON 对象，结构严格为：' + k.schema,
    '规则：1. 只抄单据上看得到的内容，看不清或没有的字段填 null，不要猜；',
    '2. 规格里的直径只可能是 ' + VALID_DIA.join('/') + '；长度一般是 9000 或 12000；',
    '3. 数字去掉千分位逗号和单位；日期统一成 YYYY-MM-DD；',
    '4. 每个字段再给一个把握程度：在对象里加 "_low":["字段路径",...] 列出你没把握的字段，例如 "rows.2.weight"。'
  ].join('\n');
}

const num = v => (v === null || v === undefined || v === '') ? null : (isFinite(Number(String(v).replace(/,/g, ''))) ? Number(String(v).replace(/,/g, '')) : null);
const ymd = v => { const m = String(v || '').match(/(20\d{2})\D{0,3}(\d{1,2})\D{0,3}(\d{1,2})/); return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : null; };
const catN = v => { const s = String(v || ''); return /盘/.test(s) ? '盘螺' : (/高线|线材/.test(s) ? '高线' : (s ? '螺纹钢' : null)); };
const diaN = v => { const n = num(v); return VALID_DIA.indexOf(n) >= 0 ? n : null; };

// 把模型输出校正成固定结构；low 收集没把握 / 被校正掉的字段
function normalize(kind, o) {
  const low = new Set(Array.isArray(o && o._low) ? o._low.map(String) : []);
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
      inc: mark('inc', num(o.inc) > 0 ? num(o.inc) : null), buyer: mark('buyer', o.buyer ? String(o.buyer).trim() : null) };
  } else if (kind === 'outBill') {
    const rs = rows.map((r, i) => {
      const spec = normSpec(r.spec || '');
      const okSpec = /^Φ\d+/.test(spec) && VALID_DIA.indexOf(Number((spec.match(/\d+/) || [])[0])) >= 0;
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
    out = { rows: rows.map((r, i) => ({ cat: mark('rows.' + i + '.cat', catN(r.cat) || '螺纹钢'), dia: mark('rows.' + i + '.dia', diaN(r.dia)),
      len: num(r.len) || 0, weight: num(r.weight) || 0 })) };
  }
  out.low = Array.from(low);
  return out;
}

// 行对齐：按业务键（规格等）把 b 的行排成 a 的顺序，免得模型少认或多认一行后，后面每行都错位算错。
// b 里对不上的行追加在末尾（它们在 a 里没有对应字段，比对时自然不计）。
const ROW_KEY = {
  price: r => (r.category || '') + '|' + r.diameter,
  mill: r => (r.cat || '') + '|' + r.dia + '|' + (r.len || 0),
  outBill: r => String(r.spec || ''),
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
    Object.keys(o).forEach(k => { if (k === 'low' || k.charAt(0) === '_' || ['sum', 'sumOk', 'noTotal', 'label', 'name', 'lines', 'stat', 'noHeader', 'candidates', 'net', 'multi'].indexOf(k) >= 0) return; flatten(o[k], (pre ? pre + '.' : '') + k, acc); });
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

module.exports = { KINDS, VALID_DIA, sysPrompt, normalize, flatten, accuracy, alignRows, ROW_KEY };
