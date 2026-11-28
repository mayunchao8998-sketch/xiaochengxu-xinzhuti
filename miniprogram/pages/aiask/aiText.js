// 问 AI 页：回答文字的排版解析（2026-10-15 C02/C07/C11，设计 docs/设计/编号预览-20261015/C）。
//   纯函数，不碰页面：把一段回答拆成「段落 / 小标题」，粗体只给 **…** 里的字和「数＋单位」，
//   末尾的「选项：」行不进正文（选项由 pick-list 出，问168）。接口返回的文字原样，这里只负责怎么摆。
'use strict';

// 问412：中文与英文、数字交界补半角空格（只在展示层加空格，字不改；日期、年月日号、「第」后的数不拆）
const spaceCJK = (t) => t
  .replace(/([\u4e00-\u9fff])(?=[A-Za-z0-9\u03a6])/g, (m, h) => (/[年月日号第]/.test(h) ? h : h + ' '))
  .replace(/([A-Za-z0-9%])(?=[\u4e00-\u9fff])/g, (m, c, i, all) => (/[年月日号时分秒周]/.test(all.charAt(i + 1)) || /第[0-9.,]*$/.test(all.slice(0, i)) ? c : c + ' '));
function segs(line, links) {
  const out = [];
  const rest = spaceCJK(String(line));
  // 粗体只给两类：**…** 里的字、「数＋单位」；其余一律常规字重（问164：不再自动整句加粗）
  const re = /\*\*([^*]+)\*\*/g;
  let m, last = 0;
  const plain = (t) => {
    const ru = /\d[\d,]*(?:\.\d+)?\s?(?:万吨|万元|吨|元|%|件|根|车|单|天|笔)/g;
    let k = 0, u;
    while ((u = ru.exec(t))) {
      if (u.index > k) dates(t.slice(k, u.index));
      out.push({ s: u[0], b: true });
      k = u.index + u[0].length;
    }
    if (k < t.length) dates(t.slice(k));
  };
  // 问412（11-01）：日期整块不拆行——只在展示层把日期切成单独一段标 nw，字一个不改
  const dates = (t) => {
    const rd = /(?:\d{4}-)?\d{1,2}-\d{1,2}(?![\d.])/g;
    let k = 0, u;
    while ((u = rd.exec(t))) {
      if (u.index > 0 && /[\d.]/.test(t[u.index - 1])) continue;
      if (u.index > k) out.push({ s: t.slice(k, u.index), b: false });
      out.push({ s: u[0], b: false, nw: true });
      k = u.index + u[0].length;
    }
    if (k < t.length) out.push({ s: t.slice(k), b: false });
  };
  while ((m = re.exec(rest))) {
    if (m.index > last) plain(rest.slice(last, m.index));
    out.push({ s: m[1], b: true });
    last = m.index + m[0].length;
  }
  if (last < rest.length) plain(rest.slice(last));
  return links && links.length ? linkify(out, links) : out;
}

// 问412：数格已摆出全部数字时，正文只留结论一句（第一段第一句，切在第一个句号处；其余数字都在格里）
function lead1(blocks) {
  const b = (Array.isArray(blocks) ? blocks : []).filter(x => x && x.t === 'p')[0];
  if (!b) return blocks;
  const segsOut = []; let done = false;
  b.segs.forEach(g => {
    if (done) return;
    const k = g.nw ? -1 : g.s.indexOf('。');
    if (k >= 0) { segsOut.push(Object.assign({}, g, { s: g.s.slice(0, k + 1) })); done = true; } else segsOut.push(g);
  });
  return [{ t: 'p', segs: segsOut }];
}

// 问338／问290：结论段只首句粗（Claude 样式「首句粗」）；这里只给首句的分段打 fs 标记、在第一个句号处切开，不改模型原话
function fsMark(block) {
  if (!block || !Array.isArray(block.segs)) return block;
  const out = []; let done = false;
  block.segs.forEach(g => {
    if (done || !g || typeof g.s !== 'string') { out.push(g); return; }
    const k = g.nw || g.l ? -1 : g.s.indexOf('。');
    if (k >= 0) {
      out.push(Object.assign({}, g, { s: g.s.slice(0, k + 1), fs: true }));
      if (k + 1 < g.s.length) out.push(Object.assign({}, g, { s: g.s.slice(k + 1) }));
      done = true;
    } else out.push(Object.assign({}, g, { fs: true }));
  });
  return Object.assign({}, block, { segs: out });
}

// 问261-3：服务端核过的单号（links）在正文里变可点分段：l＝号、k＝plan／order、i＝单据 id；不在 links 里的号保持纯文字
function linkify(list, links) {
  const out = [];
  list.forEach(g => {
    let rest = g.s, hit = true;
    while (hit && rest) {
      hit = false;
      let best = null;
      links.forEach(L => {
        const c = String(L && L.code || '');
        if (!c || !L.id) return;
        for (let k = rest.indexOf(c); k >= 0; k = rest.indexOf(c, k + 1)) {
          const a = rest.charAt(k - 1), b = rest.charAt(k + c.length);
          if (!/[A-Za-z0-9-]/.test(a) && !/[A-Za-z0-9-]/.test(b)) { if (!best || k < best.k) best = { k: k, L: L, c: c }; break; }
        }
      });
      if (best) {
        if (best.k > 0) out.push({ s: rest.slice(0, best.k), b: g.b });
        out.push({ s: best.c, b: g.b, l: best.c, lk: best.L.kind === 'plan' ? 'plan' : 'order', li: String(best.L.id) });
        rest = rest.slice(best.k + best.c.length); hit = true;
      }
    }
    if (rest) out.push({ s: rest, b: g.b });
  });
  return out;
}

function parse(text, opt) {
  const src = String(text == null ? '' : text);
  const lines = src.split('\n');
  const blocks = [];
  lines.forEach(raw => {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) return;
    if (/^\s*选项\s*[：:]/.test(line)) return;   // 问168：选项走 pick-list，这行不进正文
    const h = /^\s*#{1,3}\s+(.+)$/.exec(line);
    if (h) { blocks.push({ t: 'h', segs: [{ s: h[1], b: false }] }); return; }
    blocks.push({ t: 'p', segs: segs(line.replace(/^\s*[-*•]\s+/, ''), opt && opt.links) });
  });
  return { blocks, options: [] };
}

// 长内容进文稿面板（C05）：只看正文本身字多、行多；表格行数不触发（问1180：答案一句、只因带了明细表就挂文稿卡）
function isLong(text) {
  const t = String(text || '');
  const lines = t.split('\n').filter(x => x.trim()).length;
  return t.length > 360 || lines > 12 ;
}
function docTitle(text) {
  const first = String(text || '').split('\n').map(x => x.replace(/^\s*#{1,3}\s+/, '').replace(/\*\*/g, '').trim()).filter(Boolean)[0] || '回答全文';
  // 2026-10-29 括号里的期间（如「本月（2026-10-01 至 2026-10-20）」）整段去掉，免得标题截成半截
  const clean = first.replace(/[（(][^）)]*[）)]?/g, '').replace(/\s+/g, ' ').trim() || first;
  const cut = clean.search(/[。：:？?]/);
  const t = (cut > 0 ? clean.slice(0, cut) : clean).slice(0, 36);   // 问412（11-01）：标题完整显示、过长折两行（原 18 字截断），36 字约两行
  return t || '回答全文';
}
// 2026-10-29 文稿：服务端 brief（标题／meta／分节／要点／结论）整形成面板用的结构；前端只排版，不算数、不补数，不合规返回 null（面板退回按模型原文排）
const bs = (v, n) => String(v === undefined || v === null ? '' : v).slice(0, n || 40);
const barr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);

function briefTbl(t) {
  if (!t || !Array.isArray(t.head) || !Array.isArray(t.rows) || !t.rows.length) return null;
  return {
    head: t.head.slice(0, 6).map(h => ({ t: bs(h && h.t, 12), n: !!(h && h.n) })),
    rows: t.rows.slice(0, 12).map((r, i) => ({ i, cells: barr(r && r.cells, 6).map(c => ({ t: bs(c && c.t, 20), n: !!(c && c.n) })) }))
  };
}
// 返回 { title, lead, meta:[{k,v}], secs:[{h,sub,cells:[{k,v}],tbl}], pts:[string] }；不合规返回 null
function shapeBrief(b) {
  if (!b || typeof b !== 'object' || !bs(b.title) || !Array.isArray(b.secs) || !b.secs.length) return null;
  const secs = b.secs.slice(0, 8).map(x => ({
    h: bs(x && x.h, 16), sub: bs(x && x.sub, 60),
    cells: barr(x && x.cells, 3).map(c => ({ k: bs(c && c.k, 16), v: bs(c && c.v, 16) })),
    tbl: briefTbl(x && x.tbl)
  })).filter(x => x.h && (x.cells.length || x.tbl));
  if (!secs.length) return null;
  return {
    title: bs(b.title, 36), lead: bs(b.lead, 120),
    meta: barr(b.meta, 4).map(m => ({ k: bs(m && m.k, 8), v: bs(m && m.v, 24) })).filter(m => m.k && m.v),
    secs, pts: barr(b.pts, 8).map(x => bs(x, 80)).filter(Boolean)
  };
}
// 复制：标题、期间、分节（数格逐行「标签 数」，表按制表符）、要点
function briefCopy(d) {
  if (!d) return '';
  const out = [d.title];
  if (d.meta.length) out.push(d.meta.map(m => m.k + '：' + m.v).join('　'));
  d.secs.forEach(x => {
    out.push('', x.h + (x.sub ? '（' + x.sub + '）' : ''));
    x.cells.forEach(c => out.push(c.k + '\t' + c.v));
    if (x.tbl) { out.push(x.tbl.head.map(h => h.t).join('\t')); x.tbl.rows.forEach(r => out.push(r.cells.map(c => c.t).join('\t'))); }
  });
  if (d.pts.length) { out.push('', '要点'); d.pts.forEach(p => out.push(p)); }
  return out.join('\n');
}
// 复制：正文去掉 ** 和 ## 标记，选项行不进；带表时表按制表符接在后面
function copyText(text, table) {
  const body = String(text || '').split('\n').filter(l => !/^\s*选项\s*[：:]/.test(l)).map(l => l.replace(/\*\*/g, '').replace(/^\s*#{1,3}\s+/, '')).join('\n').trim();
  const rows = Array.isArray(table) ? table : [];
  if (!rows.length) return body;
  const cols = Object.keys(rows[0]);
  const t = [cols.join('\t')].concat(rows.map(r => cols.map(c => (r[c] === undefined || r[c] === null ? '' : r[c])).join('\t'))).join('\n');
  return body + '\n\n' + t;
}

// 2026-10-16 C02/C10 表体：服务端 table（[{列名: 值}]）原样排成「灰列头＋细线行」，数字列右对齐；不改值、不补列、不算数
// 超过 12 行只排前 12 行（全表在「导出 Excel」里）；没有行就没有表
function tblView(tbl) {
  const rows = Array.isArray(tbl) ? tbl.filter(r => r && typeof r === 'object') : [];
  if (!rows.length) return null;
  const cols = Object.keys(rows[0]);
  const isNum = v => /^-?\d[\d,]*(\.\d+)?$/.test(String(v).trim());
  const cell = (r, c) => (r[c] === undefined || r[c] === null ? '' : String(r[c]));
  const num = cols.map(c => { const vs = rows.map(r => cell(r, c)).filter(x => x !== ''); return vs.length > 0 && vs.every(isNum); });
  // 数字列后面紧跟文字列（吨数｜进度）：文字列 g＝留一道间隔，数和字不挤在一格里
  const gap = cols.map((c, i) => i > 0 && num[i - 1] && !num[i]);
  return { head: cols.map((c, i) => ({ t: c, n: num[i], g: gap[i] })), rows: rows.slice(0, 12).map((r, ri) => ({ i: ri, cells: cols.map((c, i) => ({ t: cell(r, c), n: num[i], g: gap[i] })) })) };
}
// 问385 114/120（217-3b 定稿）：在途计划半屏＝顶部两个中性数格（在途吨数、计划张数）＋单行计划列表（单号／吨数／状态）。
//   只认回答里写了「在途计划」且表里有「计划单」「吨数」两列；吨数合计只把表里已有的数相加，位数 3 位；有一行不是数就不出吨数格
function transitView(tbl, text) {
  const rows = Array.isArray(tbl) ? tbl.filter(r => r && typeof r === 'object') : [];
  if (!rows.length || !/在途计划/.test(String(text || ''))) return null;
  const cols = Object.keys(rows[0]);
  const cn = cols.indexOf('计划单') >= 0 ? '计划单' : '', ct = cols.indexOf('吨数') >= 0 ? '吨数' : '', cs = cols.indexOf('状态') >= 0 ? '状态' : '';
  if (!cn || !ct) return null;
  const num = v => { const t = String(v === undefined || v === null ? '' : v).replace(/,/g, '').trim(); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; };
  const ns = rows.map(r => num(r[ct]));
  const ok = ns.every(n => !isNaN(n));
  const cells = [];
  if (ok) cells.push({ k: '在途（吨）', v: (ns.reduce((a, b) => a + Math.round(b * 1000), 0) / 1000).toFixed(3).replace(/\B(?=(\d{3})+(?!\d))/g, ',') });
  cells.push({ k: '计划（张）', v: String(rows.length) });
  const fmt = (r, n) => (isNaN(n) ? String(r[ct] === undefined ? '' : r[ct]) : n.toFixed(3));
  return { cells, rows: rows.slice(0, 50).map((r, i) => ({ i, no: String(r[cn]), t: fmt(r, ns[i]), st: cs ? String(r[cs] === undefined || r[cs] === null ? '' : r[cs]) : '' })) };
}
// 2026-10-16 C02/C06「去原页 ›」：本条回答用到的工具 → 已有的页面。**全项目只留这一张表**；表里没有的工具不出胶囊，不新建页面
// 全是二级页（navigateTo）。取本条回答里第一个对得上的工具
const ORIGIN = {
  getStock: { text: '库存页', url: '/pages/inventory/index' }, stock: { text: '库存页', url: '/pages/inventory/index' },
  getMyPlans: { text: '我的计划', url: '/pages/myplan/index' }, myPlans: { text: '我的计划', url: '/pages/myplan/index' },
  getWxTasks: { text: '提货任务', url: '/pages/wxtask/index' }, wxTasks: { text: '提货任务', url: '/pages/wxtask/index' },
  getPrices: { text: '指导价', url: '/pages/prices/index' }, guidePrice: { text: '指导价', url: '/pages/prices/index' }
};
function originOf(steps, intent) {
  const list = (Array.isArray(steps) ? steps.filter(x => x && !x.denied).map(x => x.tool) : []).concat(intent ? [intent] : []);
  for (let i = 0; i < list.length; i++) if (Object.prototype.hasOwnProperty.call(ORIGIN, list[i])) return Object.assign({}, ORIGIN[list[i]]);
  return null;
}

// 2026-10-17 P83-2 补充二帧 14「缺数据」：库存类工具查了、结果表是空的（steps 里该工具没有 n）→ 回答下方出「去导入」，落在现有一键导入页。
//   只认库存类工具；只给能进导入页的岗位（采购、领导、运维）；工具被拒（denied）不算缺数据。不改服务端口径。
const IMPORT_TOOLS = { getStock: 1, stock: 1 };
const IMPORT_ROLES = ['purchase', 'boss', 'admin'];
function importOf(steps, role) {
  if (IMPORT_ROLES.indexOf(role) < 0) return null;
  const hit = (Array.isArray(steps) ? steps : []).some(x => x && !x.denied && IMPORT_TOOLS[x.tool] === 1 && !(Number(x.n) > 0));
  return hit ? { text: '去导入', url: '/pages/import/index', what: '一键导入页' } : null;
}
// 帧 18「被纠正」：用户这句是在纠正上一条回答（以「不对／不是／错了／改成／应该是／我是说」开头、短句），且前面已有回答 → 新回答前缀「改了：」。
//   服务端已自带「改了：」就不重复（新旧都收）。
const FIX_RE = /^\s*(不对|不是|错了|搞错|改成|应该是|我是说|我说的是)/;
function isFix(q, hasPrev) { const s = String(q === undefined || q === null ? '' : q); return !!hasPrev && s.length <= 40 && FIX_RE.test(s); }
function fixText(text, fix) { const s = String(text === undefined || text === null ? '' : text); return fix && s && !/^\s*改了：/.test(s) ? '改了：' + s : s; }

// 2026-10-19 P83-2 上传文件（xlsx／PDF）：大小上限与服务端 cloudfunctions/ai/filetext.js 同数（5 MB／10 MB）；超限先在端上报出具体数字，不白传
const FILE_MAX = { xlsx: 5 * 1024 * 1024, pdf: 10 * 1024 * 1024, docx: 5 * 1024 * 1024 };   // 问162-02：docx 只给报告核数用
function fileExt(name) { const m = /\.([A-Za-z0-9]+)$/.exec(String(name === undefined || name === null ? '' : name)); const x = m ? m[1].toLowerCase() : ''; return x === 'xlsx' || x === 'pdf' || x === 'docx' ? x : ''; }
function fileTooBig(size, ext) {
  const lim = FILE_MAX[ext]; if (!lim) return '只支持 xlsx 和 PDF 文件';
  const n = Number(size);
  return n > lim ? '文件 ' + (n / 1048576).toFixed(2) + ' MB，超过上限 ' + (lim / 1048576) + ' MB' : '';
}
// 文件卡副行：共几页；文字被截断时写「已截断」
function fileSub(d) { const n = Number(d && d.pages) || 0; return (n > 0 ? '共 ' + n + ' 页' : '') + (d && d.truncated ? (n > 0 ? '　' : '') + '已截断' : ''); }

// 问1226-03：复制带账本名（自营／集采／本部，取当前所选账），三家各自一份不混；账本名取不到就不加
function bookTag(k) { try { return !k || k === 'self' ? '自营' : require('../../utils/bookunits.js').short(k); } catch (e) { return ''; } }
function tagCopy(text, k) { const t = bookTag(k), s = String(text == null ? '' : text); return t && s ? '账本：' + t + '\n' + s : s; }
module.exports = { bookTag, tagCopy, parse, lead1, fsMark, isLong, docTitle, shapeBrief, briefCopy, copyText, tblView, transitView, originOf, importOf, isFix, fixText, FILE_MAX, fileExt, fileTooBig, fileSub };
