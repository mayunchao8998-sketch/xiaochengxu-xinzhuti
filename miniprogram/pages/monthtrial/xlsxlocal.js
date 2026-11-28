// 2026-10-23 问088 L434：本机读 .xlsx（zip＋deflate＋XML 全在手机里做，文件不上传、不入库）。只取第一张表的文本／数字格，够做对账列识别。
// 输入 Uint8Array，输出二维数组（行×列，字符串）。读不了（加密、非 zip、压缩方式不认）抛 Error，由页面说「读不了这份表」。
function u16(b, i) { return b[i] | (b[i + 1] << 8); }
function u32(b, i) { return (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0; }
const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CL = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
function build(lens) {
  const cnt = new Array(16).fill(0), offs = new Array(16).fill(0), sym = [];
  lens.forEach(function (l) { cnt[l]++; });
  cnt[0] = 0;
  for (let i = 1; i < 16; i++) offs[i] = offs[i - 1] + cnt[i - 1];
  lens.forEach(function (l, s) { if (l) sym[offs[l]++] = s; });
  return { cnt: cnt, sym: sym };
}
function inflate(src, start, outSize) {
  const out = new Uint8Array(outSize);
  let pos = start, bit = 0, bits = 0, o = 0;
  function get(n) {
    while (bit < n) { bits |= src[pos++] << bit; bit += 8; }
    const v = bits & ((1 << n) - 1); bits >>>= n; bit -= n; return v;
  }
  function dec(h) {
    let code = 0, first = 0, index = 0;
    for (let len = 1; len < 16; len++) {
      code |= get(1);
      const c = h.cnt[len];
      if (code - c < first) return h.sym[index + (code - first)];
      index += c; first += c; first <<= 1; code <<= 1;
    }
    throw new Error('压缩数据不对');
  }
  let fixedL = null, fixedD = null;
  let last = 0;
  while (!last) {
    last = get(1);
    const type = get(2);
    if (type === 0) {
      bits = 0; bit = 0;
      const len = u16(src, pos); pos += 4;
      for (let i = 0; i < len; i++) out[o++] = src[pos++];
    } else if (type === 1 || type === 2) {
      let hl, hd;
      if (type === 1) {
        if (!fixedL) { const l = []; let i = 0; for (; i < 144; i++) l.push(8); for (; i < 256; i++) l.push(9); for (; i < 280; i++) l.push(7); for (; i < 288; i++) l.push(8); fixedL = build(l); fixedD = build(new Array(30).fill(5)); }
        hl = fixedL; hd = fixedD;
      } else {
        const nlen = get(5) + 257, ndist = get(5) + 1, ncode = get(4) + 4, lens = new Array(19).fill(0);
        for (let i = 0; i < ncode; i++) lens[CL[i]] = get(3);
        const hc = build(lens), all = [];
        while (all.length < nlen + ndist) {
          const s = dec(hc);
          if (s < 16) all.push(s);
          else { let rep, v = 0; if (s === 16) { v = all[all.length - 1]; rep = 3 + get(2); } else if (s === 17) rep = 3 + get(3); else rep = 11 + get(7); for (let k = 0; k < rep; k++) all.push(v); }
        }
        hl = build(all.slice(0, nlen)); hd = build(all.slice(nlen));
      }
      for (;;) {
        let s = dec(hl);
        if (s < 256) out[o++] = s;
        else if (s === 256) break;
        else {
          s -= 257;
          const len = LB[s] + get(LE[s]), ds = dec(hd), dist = DB[ds] + get(DE[ds]);
          for (let k = 0; k < len; k++) { out[o] = out[o - dist]; o++; }
        }
      }
    } else throw new Error('压缩数据不对');
  }
  return out;
}
function utf8(b) {
  let s = '';
  for (let i = 0; i < b.length;) {
    const c = b[i++];
    if (c < 128) s += String.fromCharCode(c);
    else if (c < 224) s += String.fromCharCode(((c & 31) << 6) | (b[i++] & 63));
    else if (c < 240) { s += String.fromCharCode(((c & 15) << 12) | ((b[i] & 63) << 6) | (b[i + 1] & 63)); i += 2; }
    else { const cp = ((c & 7) << 18) | ((b[i] & 63) << 12) | ((b[i + 1] & 63) << 6) | (b[i + 2] & 63); i += 3; const x = cp - 0x10000; s += String.fromCharCode(0xD800 + (x >> 10), 0xDC00 + (x & 1023)); }
  }
  return s;
}
function unzip(b) {
  let e = b.length - 22;
  while (e >= 0 && u32(b, e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('不是 xlsx');
  const n = u16(b, e + 10), files = {};
  let p = u32(b, e + 16);
  for (let i = 0; i < n; i++) {
    if (u32(b, p) !== 0x02014b50) throw new Error('不是 xlsx');
    const method = u16(b, p + 10), csize = u32(b, p + 20), usize = u32(b, p + 24), nl = u16(b, p + 28), el = u16(b, p + 30), cl = u16(b, p + 32), lo = u32(b, p + 42);
    const name = utf8(b.subarray(p + 46, p + 46 + nl));
    files[name] = { method: method, csize: csize, usize: usize, lo: lo };
    p += 46 + nl + el + cl;
  }
  return files;
}
function entry(b, files, name) {
  const f = files[name]; if (!f) return null;
  const ds = f.lo + 30 + u16(b, f.lo + 26) + u16(b, f.lo + 28);
  if (f.method === 0) return utf8(b.subarray(ds, ds + f.usize));
  if (f.method !== 8) throw new Error('压缩方式不认');
  return utf8(inflate(b, ds, f.usize));
}
function unesc(s) { return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(Number(d)); }).replace(/&amp;/g, '&'); }
function colIdx(ref) { const m = /^([A-Z]+)/.exec(ref) || ['', 'A']; let n = 0; for (let i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64); return n - 1; }
function rowsOf(bytes) {
  const files = unzip(bytes);
  const ss = [], sx = entry(bytes, files, 'xl/sharedStrings.xml');
  if (sx) (sx.match(/<si>[\s\S]*?<\/si>|<si\/>/g) || []).forEach(function (si) { ss.push(unesc((si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map(function (t) { return t.replace(/<[^>]+>/g, ''); }).join(''))); });
  const name = Object.keys(files).filter(function (k) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(k); }).sort()[0];
  const sh = name ? entry(bytes, files, name) : null;
  if (!sh) throw new Error('没找到工作表');
  const rows = [];
  (sh.match(/<row[\s\S]*?<\/row>/g) || []).forEach(function (r) {
    const row = [];
    (r.match(/<c [^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []).forEach(function (c) {
      const ref = (/ r="([A-Z]+\d+)"/.exec(c) || [])[1] || '', t = (/ t="(\w+)"/.exec(c) || [])[1] || '', v = (/<v>([\s\S]*?)<\/v>/.exec(c) || [])[1];
      let val = '';
      if (t === 's' && v !== undefined) val = ss[Number(v)] || '';
      else if (t === 'inlineStr') val = unesc((c.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map(function (x) { return x.replace(/<[^>]+>/g, ''); }).join(''));
      else if (v !== undefined) val = unesc(v);
      row[colIdx(ref)] = val;
    });
    rows.push(row);
  });
  return rows;
}
module.exports = { rowsOf: rowsOf, inflate: inflate, unzip: unzip };
