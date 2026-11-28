// 2026-10-04 R11-R5-d54（任务书 R11：历史异字形只读盘点）。
// 只读、离线：只读一个目录下的本地 JSON 导出（数组，或 {orders:[...]} 这类带数组的对象），不连云库、不写任何数据文件。
// 按字段把「看着一样、字节不同」的原串分进同一组：
//   全角半角、空格（含全角空格、不换行空格）、Φ φ ф ∅ ⌀ Ø、x × * ✕、括号全半角（含【】〔〕［］）、繁简、同音近形（内置一小撮，可用 --homophone 追加）。
// 字段（四类，类内合并比较，类间不比）：
//   customer 客户名  customerName / party / company / customer
//   spec     规格    spec（含 items[].spec）
//   unit     单位名  orgUnit / unitName
//   manager  业务经理名 salesManager / salesLabel / operatorLabel
// 用法：node tools/variant_scan.js <导出目录> [--out 报告.txt] [--json] [--homophone 额外形近组.json] [--force]
//   报告含真名：一律写文件并 chmod 600（--out 指定，缺省写系统临时目录 os.tmpdir() 下 variant_scan_report-<时间>.txt），stdout 只出摘要、不含原串。
//   报告路径若已存在，整条 realpath（跟随符号链接）后与导出目录比；不许落在导出目录里面；写之前 lstat，符号链接或硬链接数 > 1 一律拒绝。报错里的文件名换成哈希。.gitignore 已加 variant_scan_report-*。
//   报告文件已存在要 --force，且不许写进导出目录。
//   --json 报告改成 JSON（同样写文件、600、stdout 只摘要）。--homophone 文件内容：[["己","已"],...]，每组互为形近。
// 退出码：0 没有异字形组；3 有异字形组；1 用法或文件错。
// 报告里含原串（真客户名、真经理名）：只在本机看，不要贴进聊天或文档。
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { insideDir, writeSafe } = require('./_safeio.js');
const tagOf = f => 'file-' + crypto.createHash('sha256').update(String(f)).digest('hex').slice(0, 16);

const FIELDS = {
  customer: ['customerName', 'party', 'company', 'customer'],
  spec: ['spec'],
  unit: ['orgUnit', 'unitName'],
  manager: ['salesManager', 'salesLabel', 'operatorLabel']
};
const CAT_NAME = { customer: '客户名', spec: '规格', unit: '单位名', manager: '业务经理名' };

// 繁→简（常见于贸易、钢材、地名、单位名；不求全，缺的用 --homophone 补成形近组）
const T2S = (function () {
  const t = '國貿業晉東華藝鋼鐵順鍍鋅線盤螺帶筒開關廠區縣鎮東車輛運輸倉儲電商務總門長萬與興發環電專體聯網號領導審計財務資產體術測試學術護欄會員經濟營設備價錢額結算賬帳據廢處規範標準記錄訂單貨優惠質檢驗種類藍綠黃紅';
  const s = '国贸业晋东华艺钢铁顺镀锌线盘螺带筒开关厂区县镇东车辆运输仓储电商务总门长万与兴发环电专体联网号领导审计财务资产体术测试学术护栏会员经济营设备价钱额结算账账据废处规范标准记录订单货优惠质检验种类蓝绿黄红';
  const m = {}, a = Array.from(t), b = Array.from(s);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) m[a[i]] = b[i];
  return m;
})();
// 内置同音近形：同组字归成组内第一个字
const HOMO_BUILTIN = [['己', '已', '巳'], ['末', '未'], ['戊', '戌', '戍'], ['日', '曰'], ['土', '士'], ['千', '干'], ['〇', '○']];
const PHI = /[φϕфΦ∅⌀ØøΦ]/g;           // 统一成 Φ（Φ 在 NFKC 下不变；ϕ 会被 NFKC 折成 φ，下面再统一）
const MUL = /[×✕✖⨯xX*＊]/g;            // 乘号家族统一成 x

function reasonsOf(raw, homoMap, cat) {
  const r = [];
  if (/[！-～]/.test(raw) || /　/.test(raw)) r.push('全角半角');
  if (/\s| |　|​|﻿/.test(raw)) r.push('空格');
  if (cat === 'spec' && /[φϕфΦ∅⌀Øø]/.test(raw)) r.push('Φ类');
  if (cat === 'spec' && /[×✕✖⨯xX*＊]/.test(raw)) r.push('乘号类');
  if (/[（）【】〔〕［］\[\]()]/.test(raw)) r.push('括号');
  if (Array.from(raw).some(c => T2S[c])) r.push('繁体');
  if (Array.from(raw).some(c => homoMap[c] && homoMap[c] !== c)) r.push('形近字');
  return r;
}

function buildHomo(extra) {
  const m = {};
  HOMO_BUILTIN.concat(extra || []).forEach(g => g.forEach(c => { m[c] = g[0]; }));
  return m;
}

// 归一键：两个原串键相同 = 视为同一个东西的异写
function normKey(raw, homoMap, cat) {
  let s = String(raw);
  s = s.normalize('NFKC');                                  // 全角→半角、兼容字符
  s = s.replace(/[\s 　​﻿]+/g, '');      // 空格全去
  s = s.replace(/[【〔［\[]/g, '(').replace(/[】〕］\]]/g, ')');
  if (cat === 'spec') { s = s.replace(PHI, 'Φ'); s = s.replace(MUL, 'x'); }   // Φ、乘号只在规格里归一，免得误并英文名
  s = Array.from(s).map(c => T2S[c] || c).map(c => homoMap[c] || c).join('');
  return s.toLowerCase();
}

function* walk(v, field) {   // 产出 [字段名, 值]，递归进数组与对象
  if (Array.isArray(v)) { for (const x of v) { if (typeof x === 'string') yield [field, x]; else yield* walk(x, field); } return; }   // 数组里的字符串元素也要扫
  if (v && typeof v === 'object') {
    for (const k of Object.keys(v)) {
      const x = v[k];
      if (typeof x === 'string') yield [k, x]; else if (x && typeof x === 'object') yield* walk(x, k);
    }
  }
}

function catOf(field) { for (const c of Object.keys(FIELDS)) if (FIELDS[c].indexOf(field) >= 0) return c; return ''; }

// 核心：values = [{field, value, file}] → 报告对象
function scan(values, extraHomo) {
  const homo = buildHomo(extraHomo);
  const g = {};   // cat → key → raw → {n, fields:Set}
  values.forEach(v => {
    const cat = catOf(v.field); if (!cat) return;
    const raw = String(v.value); if (!raw.trim()) return;
    const k = normKey(raw, homo, cat); if (!k) return;
    const c = (g[cat] = g[cat] || {}), grp = (c[k] = c[k] || {}), e = (grp[raw] = grp[raw] || { n: 0, fields: new Set() });
    e.n++; e.fields.add(v.field);
  });
  const out = { total: {}, groups: [] };
  Object.keys(FIELDS).forEach(cat => {
    let n = 0;
    Object.keys(g[cat] || {}).forEach(k => {
      const grp = g[cat][k], raws = Object.keys(grp);
      n += raws.length;
      if (raws.length < 2) return;
      raws.sort((a, b) => grp[b].n - grp[a].n || (a < b ? -1 : 1));
      out.groups.push({ category: cat, key: k, variants: raws.map(r => ({ raw: r, count: grp[r].n, fields: Array.from(grp[r].fields).sort(), reasons: reasonsOf(r, homo, cat), codepoints: Array.from(r).map(c => c.codePointAt(0) > 127 ? 'U+' + c.codePointAt(0).toString(16).toUpperCase() : '').filter(Boolean).join(' ') })) });
    });
    out.total[cat] = n;   // 该类不同原串的个数
  });
  out.groups.sort((a, b) => a.category < b.category ? -1 : a.category > b.category ? 1 : b.variants.length - a.variants.length);
  return out;
}

function render(rep) {
  const L = ['异字形盘点（只读）', ''];
  Object.keys(FIELDS).forEach(c => L.push(CAT_NAME[c] + '：不同原串 ' + (rep.total[c] || 0) + ' 个，异字形组 ' + rep.groups.filter(x => x.category === c).length + ' 组'));
  L.push('');
  rep.groups.forEach((x, i) => {
    L.push('[' + (i + 1) + '] ' + CAT_NAME[x.category] + '  归一后：' + x.key);
    x.variants.forEach(v => L.push('    ' + JSON.stringify(v.raw) + '  出现 ' + v.count + ' 次  字段 ' + v.fields.join('/') + '  差异 ' + (v.reasons.join('、') || '（与归一键同形）') + (v.codepoints ? '  码点 ' + v.codepoints : '')));
  });
  if (!rep.groups.length) L.push('没有发现异字形组。');
  return L.join('\n') + '\n';
}

function readDir(dir) {
  const vals = [];
  const files = fs.readdirSync(dir).filter(f => /\.json$/i.test(f)).sort();
  if (!files.length) throw new Error('导出目录里没有 .json 文件');
  files.forEach(f => {
    let j; try { j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { const m = /position (\d+)/.exec(e.message || ''); throw new Error(tagOf(f) + ' 读不了，字符位置 ' + (m ? m[1] : '未知')); }   // 只报文件名和位置，不带原文
    for (const [field, value] of walk(j)) vals.push({ field, value, file: f });
  });
  return { vals, files };
}

function summary(rep, file) {
  const L = ['异字形盘点摘要（不含原串）'];
  Object.keys(FIELDS).forEach(c => L.push(CAT_NAME[c] + '：不同原串 ' + (rep.total[c] || 0) + ' 个，异字形组 ' + rep.groups.filter(x => x.category === c).length + ' 组'));
  L.push('完整报告（含原串，权限 600）：' + file);
  return L.join('\n') + '\n';
}

function main(argv) {
  const a = argv.slice(2), pos = [], opt = {};
  for (let i = 0; i < a.length; i++) { if (a[i] === '--json' || a[i] === '--force') opt[a[i].slice(2)] = true; else if (/^--(out|homophone)$/.test(a[i])) opt[a[i].slice(2)] = a[++i]; else pos.push(a[i]); }
  if (pos.length !== 1) { console.error('用法：node tools/variant_scan.js <导出目录> [--out 报告] [--json] [--homophone 文件] [--force]'); return 1; }
  const dir = path.resolve(pos[0]);
  try {
    if (!fs.statSync(dir).isDirectory()) throw new Error('不是目录');
    let extra = []; if (opt.homophone) { extra = JSON.parse(fs.readFileSync(opt.homophone, 'utf8')); if (!Array.isArray(extra)) throw new Error('--homophone 内容须是数组的数组'); }
    const { vals } = readDir(dir);
    const rep = scan(vals, extra);
    const text = opt.json ? JSON.stringify(rep, null, 2) + '\n' : render(rep);
    // 报告含真名：一律写文件、权限 600，stdout 只出摘要（不含任何原串）。缺省文件落在当前目录，带时间戳。
    const o = path.resolve(opt.out || path.join(os.tmpdir(), 'variant_scan_report-' + new Date().toISOString().replace(/[:.]/g, '-') + (opt.json ? '.json' : '.txt')));
    if (insideDir(o, dir)) throw new Error('报告不许写进导出目录');
    if (fs.existsSync(o) && !opt.force) throw new Error('报告文件已存在，加 --force 才覆盖');
    writeSafe(o, text);   // 符号链接、硬链接数 > 1 拒绝（--out 指到导出文件的链接不会覆盖源文件）
    process.stdout.write(summary(rep, o));
    return rep.groups.length ? 3 : 0;
  } catch (e) { console.error('错误：' + e.message); return 1; }
}

module.exports = { insideDir, scan, normKey, buildHomo, render, FIELDS };
if (require.main === module) process.exit(main(process.argv));
