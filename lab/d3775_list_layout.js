// 10-28 Fable 裁：检查四「单行加省略号」系误写判据（与 E03 定稿 flex-wrap:wrap、问077 不切字冲突），已对准定稿并加禁省略号／禁裁切，更严不是放宽。
// 10-28 修：汇总条标签含 {{条件 ? '采购' : '采购（万元）'}}（问146 8ce6d5f4 所致），旧判据把模板源码当文字量宽；现取两分支较宽者量，判据不放宽（最宽仍为「采购（万元）」6 字）。
// d3775 流水页排版：汇总条四格不溢出、业务经理格只显姓名且不折行、筛选行默认三枚一行、长文字在钮内折行不切字（E03 定稿、问077）、页边 32rpx、台账五格标签单行，
// 以及全站不得用间隔点串值（静态断言）。
// 反证：把每处修正换回旧写法，对应检查必须变红（脚本内用字符串替换造旧版，替换没发生也算失败）。
// 宽度模型（rpx）：汉字／全角 1em，数字 0.6em，逗号句点 0.3em，空格 0.3em，大写字母 0.65em，其他 0.6em。
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0, n = 0;
const ok = (m, v) => { n++; if (!v) { bad++; console.log('✗', m); } };

// ---------- 小工具 ----------
function emW(s) {
  let w = 0;
  for (const ch of String(s)) {
    if (/[\u2e80-\u9fff\uff00-\uffef\u3000-\u303f]/.test(ch)) w += 1;
    else if (/[0-9]/.test(ch)) w += 0.6;
    else if (/[,.]/.test(ch)) w += 0.3;
    else if (ch === ' ') w += 0.3;
    else if (/[A-Z]/.test(ch)) w += 0.65;
    else if (ch === '/' || ch === '%') w += 0.5;
    else w += 0.6;
  }
  return w;
}
function parseCss(src) {
  const t = src.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(t))) {
    const decls = {};
    m[2].split(';').forEach(d => { const i = d.indexOf(':'); if (i > 0) decls[d.slice(0, i).trim()] = d.slice(i + 1).replace(/!important/, '').trim(); });
    m[1].split(',').forEach(s => rules.push({ sel: s.trim().replace(/\s+/g, ' '), decls }));
  }
  return rules;
}
// 同一选择器多处出现时后写的覆盖前写的
function cssOf(rules, sel, prop) {
  let v; rules.forEach(r => { if (r.sel === sel && r.decls[prop] !== undefined) v = r.decls[prop]; }); return v;
}
// 问113-H：字号已改引 var(--fs-*)，按 app.wxss 的 token 值等价换算成 rpx（换不出数仍是 NaN，不跳过、不放宽）
const FS_TOK = {}; (require('fs').readFileSync(path.join(ROOT, 'app.wxss'), 'utf8').match(/--fs-[\w]+:\s*[\d.]+rpx/g) || []).forEach(t => { const m = /^(--fs-[\w]+):\s*([\d.]+)rpx$/.exec(t); FS_TOK[m[1]] = m[2] + 'rpx'; });
const px = v => { let t = String(v || '').trim(); const vm = /^var\((--fs-[\w]+)\)$/.exec(t); if (vm) t = FS_TOK[vm[1]] || t; const m = /^(-?[\d.]+)rpx$/.exec(t); return m ? Number(m[1]) : NaN; };
function stripWxmlComments(s) { return s.replace(/<!--[\s\S]*?-->/g, ''); }
function stripJsComments(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(l => l.replace(/(^|[^:'"\\])\/\/.*$/, '$1')).join('\n');
}
const PAGE = 750, MARGIN = 32, INNER = PAGE - 2 * MARGIN;   // 686

// ---------- 检查一：汇总条（行数／合计／销售／采购）每种格数、每种岗位都放得下 ----------
function checkStrip(wxss, wxml) {
  const errs = []; const r = parseCss(wxss);
  const fv = px(cssOf(r, '.fv', 'font-size')), pad = px(cssOf(r, '.fc', 'padding').split(/\s+/)[1]);
  const first = px((cssOf(r, '.fc:first-child', 'flex') || '').split(/\s+/)[2]);
  const nowrap = cssOf(r, '.fv', 'white-space') === 'nowrap' && cssOf(r, '.fl', 'white-space') === 'nowrap';
  const fcnt = cssOf(r, '.fcnt', 'margin') || '';
  if (!(fv >= 24)) errs.push('数字字号 ' + fv);
  if (!nowrap) errs.push('.fv／.fl 未 nowrap');
  if (/^0 8rpx/.test(fcnt)) errs.push('.fcnt 左右多缩 8rpx');
  const strip = stripWxmlComments(wxml);
  // 标签可以是 {{cond ? '甲' : '乙'}}（问146：销售已挂万元时采购格只写「采购」）：两个分支都要放得下，取较宽者
  const widest = t => { const tm = /^\{\{[^?]+\?\s*'([^']*)'\s*:\s*'([^']*)'\s*\}\}$/.exec(t.trim()); return tm ? (emW(tm[1]) >= emW(tm[2]) ? tm[1] : tm[2]) : t; };
  const cellRe = cls => [...strip.matchAll(new RegExp('<view class="' + cls + '"([^>]*)>\\s*<text class="fl">([^<]+)<\\/text>', 'g'))].map(m => ({ cond: m[1], label: widest(m[2]) }));
  const cells = cellRe('fc');                       // 原四格块（行数／合计／销售／采购），流水页让位给 .fcx 时仍在非流水视图用
  const fx = cellRe('fxc');                         // 问926-02：流水顶部色框块 .fcx 的格（问926 R1 起：大数两格＋笔数三格＋直发一格；旧：大数三格含采购，共 7）
  if (cells.length !== 4 || cells.filter(c => /（笔）$/.test(c.label)).length) errs.push('原块格数 ' + cells.length + '，应为 行数／合计／销售／采购 四格一个都不能少，笔数格不再放这里');
  // 二轮修1102 项7：笔数格里出库／入库／未结算三格常显，直发格只在 fCnt.direct 非零时出（问926-02 起搬进 .fcx 的 .fxs 行）
  const biCells = fx.filter(c => /（笔）$/.test(c.label));
  // 问926 退补（11-12）：采购大数恢复，格数改回 7（R1 一版曾改 6，现行更严于 R1 一版，与改前同）
  if (fx.length !== 7 || biCells.length !== 4) errs.push('.fcx 格数 ' + fx.length + '（其中笔数格 ' + biCells.length + '），应为 合计／销售／采购 三个大数＋出库／入库／未结算／直发 四个笔数');   // R1 一版：fx.length !== 6
  if (fx.filter(c => !/（笔）$/.test(c.label)).map(c => c.label).join() !== '合计（吨）,销售（万元）,采购（万元）') errs.push('.fcx 大数三格须为 合计（吨）／销售（万元）／采购（万元）');   // R1 一版：…,销售（万元）（采购大数曾删，已恢复）
  const dCell = biCells.filter(c => c.label === '直发（笔）');
  if (dCell.length !== 1 || !/^\s*wx:if="\{\{fCnt\.direct\}\}"\s*$/.test(dCell[0].cond)) errs.push('直发（笔）格须恰一格且只挂 wx:if="{{fCnt.direct}}"');
  if (biCells.filter(c => c.label !== '直发（笔）' && c.cond.trim()).length) errs.push('出库／入库／未结算（笔）三格不得加条件');
  // 各岗位：库管 2 格、业务经理（销售＋采购都有时 4 格，只有一类时 3 格）、领导 4 格
  const roles = { '库管（行数、合计 两格）': 2, '业务经理（只销售或只采购 三格）': 3, '业务经理／领导（四格，最坏）': 4 };
  Object.keys(roles).forEach(name => {
    const k = roles[name];
    const other = Math.max(1, k - 1);
    const colW = (INNER - first) / other - 2 * pad;      // 非首格可用宽度（k=2 时只有一个大格）
    const needNum = emW('99,999.999') * fv;               // 十个字符（比 9,999.999 多一位）
    if (k >= 3 && !(colW >= needNum)) errs.push(name + ' 数字需 ' + needNum.toFixed(0) + ' 可用 ' + colW.toFixed(0));
    cells.slice(1).forEach(c => { if (!(colW >= emW(c.label) * 24)) errs.push(name + ' 标签「' + c.label + '」放不下'); });
    if (!(first - 2 * pad >= emW('99999') * fv)) errs.push('行数列放不下五位数');
  });
  return errs;
}
// ---------- 检查二：各岗位的筛选页签放得下（含「未结算」不被挤出） ----------
function checkTabs(wxss, wxml) {
  const errs = []; const strip = stripWxmlComments(wxml);
  const blocks = [...strip.matchAll(/<scroll-view class="lflt"[^>]*>([\s\S]*?)<\/scroll-view>/g)].map(m => m[1]);
  if (blocks.length !== 2) errs.push('页签块数 ' + blocks.length);
  const r = parseCss(wxss);
  const lpad = px(cssOf(r, '.lflt', 'padding')), cmg = px((cssOf(r, '.lchip', 'margin') || '').split(/\s+/)[1]);
  const cpad = px((cssOf(r, '.lchip', 'padding') || '0').split(/\s+/)[1] || '0rpx') || 0;
  const fs_ = px(cssOf(r, '.lchip', 'font-size'));
  // 带「来自看板」的筛选页签会多出一枚，总数不固定：页签必须按内容定宽不缩（放不下就横滑），不能挤扁文字
  if (!/^1 0 auto$/.test(cssOf(r, '.lchip', 'flex') || '')) errs.push('.lchip 不是按内容定宽不缩');
  if (cssOf(r, '.lchip', 'white-space') !== 'nowrap') errs.push('.lchip 可折行');
  if (!(cpad >= 16)) errs.push('.lchip 左右内距不足 16rpx');
  blocks.forEach((b, bi) => {
    const labels = [...b.matchAll(/<view class="lchip[^"]*"[^>]*>([^<{]+)<\/view>/g)].map(m => m[1].trim()).filter(Boolean);
    const total = labels.reduce((a, l) => a + emW(l) * fs_ + 2 * cpad + 2 * cmg, 0);
    if (!(total <= INNER - 2 * lpad)) errs.push('第 ' + (bi + 1) + ' 块静态页签共需 ' + total.toFixed(0) + ' 超过 ' + (INNER - 2 * lpad));
  });
  return errs;
}
// ---------- 检查三：业务经理格只显姓名，姓名不折行 ----------
function checkWho(flow, wxss, wxml, idxJs) {
  const errs = [];
  const f = flow.replace(/\/\/.*$/gm, '');
  if (/salesLabel[^;]*\+\s*['"]\s*[·]/.test(f)) errs.push('flowview 仍拼接间隔点');
  if (!/personName\(/.test(f)) errs.push('flowview 没有取姓名的函数');
  if (!/who:[^\n]*personName\(/.test(f)) errs.push('业务经理格 who 没走 personName');
  if (/who:[^\n]*salesLabel\s*\|\|\s*o\.salesManager\s*\|\|/.test(f)) errs.push('who 直接取了带单位的 salesLabel');
  if (!/salesManager:\s*FV\.personName\(/.test(stripJsComments(idxJs))) errs.push('index.js 的 salesManager 仍带单位');
  const r = parseCss(wxss);
  if (cssOf(r, '.bl-gt', 'white-space') !== 'nowrap') errs.push('.bl-gt 可折行');
  if (cssOf(r, '.bl-gt', 'word-break') !== 'keep-all') errs.push('.bl-gt 缺 word-break:keep-all');
  if (cssOf(r, '.bl-gt', 'text-overflow') !== 'ellipsis') errs.push('.bl-gt 缺省略号');
  const w = stripWxmlComments(wxml);
  if (/·/.test(w)) errs.push('流水页 wxml 出现间隔点');
  return errs;
}
// ---------- 检查四：筛选行与页边 ----------
function checkFilterRow(wxss, wxml) {
  const errs = []; const r = parseCss(wxss);
  if (px((cssOf(r, '.page', 'padding') || '').split(/\s+/)[1]) !== 32) errs.push('页边不是 32rpx');
  const mrow = (cssOf(r, '.mrow', 'padding') || '').split(/\s+/);
  if (mrow[1] !== '0' && mrow[1] !== undefined && mrow[1] !== '0rpx') errs.push('.mrow 左右多缩 ' + mrow[1]);
  // 2026-11-11 问954：问818（bd703fd44／8ce0c39b0，用户定）把 E03 的「折行不切字」改成「三枚同一行等高 72rpx、文字不折行带省略号、未选值钮不收缩」，原判据已过期；照现行定稿重钉，且逐项钉死（更严）
  if (cssOf(r, '.mleft', 'flex-wrap') !== 'nowrap') errs.push('.mleft 须一行不折行（问818）');
  if (cssOf(r, '.mleft', 'flex') !== '0 0 100%') errs.push('.mleft 须占满整行 flex:0 0 100%');
  { const fb = cssOf(r, '.fchip.fbig', 'flex') || ''; if (fb !== '0 1 auto') errs.push('客户、规格胶囊须 flex:0 1 auto（长值可收缩）'); if (cssOf(r, '.fchip.fbig', 'min-width') !== '0') errs.push('.fchip.fbig 缺 min-width:0'); if (cssOf(r, '.fchip.fbig', 'max-width') !== '100%') errs.push('.fchip.fbig 缺 max-width:100%'); if (cssOf(r, '.fchip.fbig:not(.on)', 'flex-shrink') !== '0') errs.push('未选值的钮须 flex-shrink:0（短标签不被切字）'); }
  if (px(cssOf(r, '.mpick', 'height')) !== 72 || px(cssOf(r, '.fchip.fbig', 'height')) !== 72) errs.push('月份选择器与客户／规格钮须同高 72rpx');
  if (cssOf(r, '.fct', 'white-space') !== 'nowrap' || cssOf(r, '.fct', 'overflow') !== 'hidden' || cssOf(r, '.fct', 'text-overflow') !== 'ellipsis') errs.push('胶囊文字须不折行、超出省略号（问818）');
  if (px(cssOf(r, '.exp', 'height')) < 88) errs.push('导单按钮热区不足 88rpx');
  // 问583：问285（873c2a4b6，问320 用户「全部通过」）把导单并成汇总行右端的「导出」(.sumrow/.sumex)，.exps 自那时起 wxml 已无、成死 CSS，问576（92d7e579c）删死 CSS 后原判据落空；
  //   改钉活元素（判据仍是「导出入口整行右对齐、热区 ≥88、间距 8 倍数、不浮在筛选行上方」）：两处 .sumrow 都有 .sumex 且绑 exportMenu，.sumrow flex＋space-between，.sumex 不伸展，wxml 不许再出 .exps/.exp 旧入口
  { const wm = stripWxmlComments(wxml); const rows = wm.match(/<view class="sumrow"[^\n]*/g) || [];
    if (rows.length !== 2 || !rows.every(l => /<view class="sumex" bindtap="exportMenu"><text class="zl gi"><\/text>导出<\/view><\/view>$/.test(l.trim()))) errs.push('导出入口不在汇总行右端（.sumrow 末位 .sumex）');
    if (/class="exps?[\s"]/.test(wm)) errs.push('流水页仍有旧导单入口 .exps/.exp');
    if (cssOf(r, '.sumrow', 'display') !== 'flex' || cssOf(r, '.sumrow', 'justify-content') !== 'space-between' || cssOf(r, '.sumex', 'flex') !== 'none') errs.push('导单按钮没有整行右对齐');
    if (!(px(cssOf(r, '.sumex', 'min-height')) >= 88)) errs.push('导出入口热区不足 88rpx'); }
  if (!/^transparent/.test(cssOf(r, '.exp', 'background') || '') || !/^transparent/.test(cssOf(r, '.mpick', 'background') || '')) errs.push('筛选区月份或导单仍带底块');
  if (cssOf(r, '.exps', 'order') === '-1') errs.push('导单按钮仍浮在筛选行上方右对齐');
  // 间距 8 的倍数（本批改到的几条）
  ['.mrow', '.exps', '.sumrow', '.sumex', '.fchip.fbig', '.mpick'].forEach(s => {   // 问583：加扫导出入口活元素 .sumrow/.sumex
    ['padding', 'margin', 'gap', 'margin-top', 'margin-left'].forEach(p => {
      String(cssOf(r, s, p) || '').split(/\s+/).forEach(v => { if (/rpx$/.test(v) && px(v) % 8 !== 0) errs.push(s + ' ' + p + ' 不是 8 的倍数 ' + v); });
    });
  });
  // 三枚在一行：月份 + 客户 + 规格 宽度模型
  const mv = emW('2026 年 10 月') * 28 + 8 + 24 + 2 * 16;
  const chip = (INNER - mv - 2 * 8) / 2 - 2 * 16 - 8 - 24;
  if (!(chip >= emW('客户：全部') * 28)) errs.push('客户：全部 在一行里放不下，可用 ' + chip.toFixed(0));
  const w = stripWxmlComments(wxml);
  if (!/class="fct">客户\{\{/.test(w) || !/class="fct">规格\{\{/.test(w)) errs.push('胶囊文字没包 .fct');
  return errs;
}
// ---------- 检查五：台账五格标签单行、数字同基线、估价标不撑高 ----------
function checkLedger(wxss, wxml) {
  const errs = []; const r = parseCss(wxss);
  if (cssOf(r, '.lcols5', 'flex-wrap') !== 'wrap') errs.push('台账五格没排成两行');
  if (cssOf(r, '.lcols5 .lck', 'white-space') !== 'nowrap') errs.push('台账标签可折行');
  if (!/33\.3333%/.test(cssOf(r, '.lcols5 .lc', 'flex') || '')) errs.push('前三格不是三等分');
  if (!/50%/.test(cssOf(r, '.lcols5 .lc:nth-child(n+4)', 'flex') || '')) errs.push('后两格不是二等分');
  if (cssOf(r, '.lcx .lest', 'margin-top')) errs.push('估价标仍用 margin-top 撑高');
  if (cssOf(r, '.lvr', 'display') !== 'flex' || cssOf(r, '.lvr', 'align-items') !== 'baseline') errs.push('货值与估价标不在同一基线');
  const strip = stripWxmlComments(wxml);
  const blocks = strip.split('<view class="lcols lcols5">').slice(1);
  if (blocks.length < 2) errs.push('找不到两处五格');
  const inner = INNER - 2 * 40;   // .card 左右内距 40rpx
  blocks.forEach(b => {
    const labels = [...b.matchAll(/<text class="lck">([^<]+)<\/text>/g)].map(m => m[1]).slice(0, 5);
    if (labels.length !== 5) errs.push('五格标签数 ' + labels.length);
    labels.forEach((l, i) => {
      const cw = (i < 3 ? inner / 3 : inner / 2) - 8;
      if (!(cw >= emW(l) * 24)) errs.push('标签「' + l + '」需 ' + (emW(l) * 24).toFixed(0) + ' 可用 ' + cw.toFixed(0));
    });
  });
  if (!/<view class="lvr">[\s\S]*?class="lest"[\s\S]*?<\/view>/.test(strip)) errs.push('估价标没进 .lvr');
  return errs;
}
// ---------- 检查六：全站（除去别人在改的页、闻喜库、客户现货首屏）不得用间隔点串值 ----------
// 例外：millstock／import 是闻喜库分支（冻结，一字不改，其间隔点为静态文案）；customer／pg-spot 是客户现货首屏（冻结）；approve 的「所属单位 · 姓名 · 岗位」是 D13 用户本人定的人员称呼，待用户另行裁定
const SKIP = /^pages\/approve\/index\.wxml$|^pages\/millstock\/|^pages\/import\/index\.wxml$|^pages\/unitstock\/|^pages\/(wxtask|stock|report|aiask|aiprio|aistats|f088g|pickup-tool|planexport|saleinvoice|add|add-tool|monthtrial)\/|^pages\/ext\/fee\/|^pages\/customer\/|^components\/pg-spot\//;
function walk(dir, out) {
  fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).forEach(e => {
    const rel = dir + '/' + e.name;
    if (e.isDirectory()) walk(rel, out); else if (/\.(wxml|js)$/.test(e.name)) out.push(rel);
  });
  return out;
}
function dotHits(files, read) {
  const hits = [];
  files.forEach(f => {
    if (SKIP.test(f)) return;
    const src = read(f);
    const body = f.endsWith('.wxml') ? stripWxmlComments(src) : stripJsComments(src);
    body.split('\n').forEach((l, i) => {
      if (!/·/.test(l)) return;
      const t = l.replace(/吨·天/g, '');          // 吨·天 是计量单位名，不是串值
      const t2 = t.replace(/\[[^\]]*·[^\]]*\]/g, '');   // 搜索归一化的正则字符集不是显示文案
      const t3 = t2.replace(/\.replace\(\/·\/g, ' '\)/g, '');   // 2026-11-01 续合并3 裁定：只放行把「·」换成空格的这一种写法（问285-02 车牌），其余写法照红
      if (/·/.test(t3)) hits.push(f + ':' + (i + 1));
    });
  });
  return hits;
}
function checkNoDots(read) {
  const files = walk('pages', []).concat(walk('components', []));
  const hits = dotHits(files, read);
  return hits.map(h => '间隔点串值 ' + h);
}
// ---------- 检查七：其他页的数格 ----------
function checkSweep(read) {
  const errs = []; let r;
  r = parseCss(read('pages/aioutcome/index.wxss'));
  if (cssOf(r, '.grid4', 'flex-wrap') !== 'wrap' || !/50%/.test(cssOf(r, '.grid4 .g1', 'flex') || '')) errs.push('aioutcome 四格没排成 2×2');
  if (px(cssOf(r, '.grid3 .gv', 'font-size')) > 32) errs.push('aioutcome 三格数字过大');
  r = parseCss(read('pages/aioutcome/detail.wxss'));
  if (cssOf(r, '.grid4', 'flex-wrap') !== 'wrap') errs.push('aioutcome/detail 四格没排成 2×2');
  r = parseCss(read('pages/aiqc/index.wxss'));
  if (cssOf(r, '.nc', 'flex-direction') !== 'column' || cssOf(r, '.nc', 'justify-content') !== 'space-between') errs.push('aiqc 标签折行时数字不在同一底线');
  r = parseCss(read('pages/recap/index.wxss'));
  if (px(cssOf(r, '.cg .cv', 'font-size')) > 32) errs.push('recap 数格数字过大');
  return errs;
}

// ---------- 取当前文件 ----------
const cur = () => ({
  wxss: rd('pages/list/index.wxss'), wxml: rd('pages/list/index.wxml'), flow: rd('pages/list/flowview.js'), idx: rd('pages/list/index.js'),
});
const C = cur();
const show = (name, errs) => { ok(name + (errs.length ? '：' + errs.join('；') : ''), errs.length === 0); };
show('汇总条各格数各岗位放得下', checkStrip(C.wxss, C.wxml));
show('各岗位页签放得下（含未结算）', checkTabs(C.wxss, C.wxml));
show('业务经理格只显姓名且不折行', checkWho(C.flow, C.wxss, C.wxml, C.idx));
show('筛选行默认一行、长文字折行不切字、页边 32rpx、导单按钮对齐', checkFilterRow(C.wxss, C.wxml));
show('台账五格标签单行、数字同基线', checkLedger(C.wxss, C.wxml));
show('全站无间隔点串值', checkNoDots(rd));
show('其他页数格', checkSweep(rd));

// ---------- 行为：personName 与 rowMoney ----------
{
  const FV = require(path.join(ROOT, 'pages/list/flowview.js'));
  ok('personName 去掉单位', FV.personName('贸易分公司 · 李京') === '李京');
  ok('personName 只有姓名原样', FV.personName('姚旭升') === '姚旭升');
  ok('personName 空值', FV.personName('') === '');
  const m = FV.rowMoney({ mode: 'out', totalWeight: 10, salesLabel: '贸易分公司 · 姚旭升', saleAmount: 1, items: [] });
  if (m.has) ok('rowMoney.who 只含姓名', m.who === '姚旭升' && !/·/.test(m.who));
}

// ---------- 反证：换回旧写法必须变红 ----------
function mut(src, from, to, what) { ok('反证造旧版失败（' + what + '）', src.includes(from)); return src.replace(from, to); }
function red(name, errs) { ok('反证：' + name + ' 应变红', errs.length > 0); }
{
  // 汇总条：旧版数字 48rpx、无首列定宽、无 nowrap、左右多缩 8rpx
  let w = mut(C.wxss, 'font-size:var(--fs-3);line-height:48rpx', 'font-size:48rpx;line-height:64rpx', '汇总条字号');
  red('汇总条旧字号 48rpx', checkStrip(w, C.wxml));
  w = mut(C.wxss, '.fcnt{display:flex;margin:0 0 16rpx;', '.fcnt{display:flex;margin:0 8rpx 16rpx;', '汇总条边距');
  red('汇总条旧边距', checkStrip(w, C.wxml));
  w = mut(C.wxss, '.fc{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;padding:8rpx 8rpx;}', '.fc{flex:1;display:flex;flex-direction:column;align-items:center;padding:8rpx 24rpx;}', '汇总条列');
  w = w.replace('.fc:first-child{flex:0 0 112rpx;}', '');
  red('汇总条旧列宽', checkStrip(w, C.wxml));
  // 页签
  red('页签旧的等分压缩', checkTabs(C.wxss.replace('flex:1 0 auto', 'flex:1 1 0'), C.wxml));
  red('页签字号放大后放不下', checkTabs(C.wxss.replace('font-size:var(--fs-2);color:var(--gray);background:transparent;white-space:nowrap;', 'font-size:40rpx;color:var(--gray);background:transparent;white-space:nowrap;'), C.wxml));
  // 业务经理格
  let f = mut(C.flow, "(personName(o.salesLabel || o.salesManager) || '—')", "String(o.salesLabel || o.salesManager || '—')", 'who 旧写法');
  red('业务经理旧取值（带单位）', checkWho(f, C.wxss, C.wxml, C.idx));
  w = mut(C.wxss, '.bl-gt{font-size:var(--fs-2);white-space:nowrap;word-break:keep-all;', '.bl-gt{font-size:28rpx;white-space:normal;', '.bl-gt 旧写法');
  red('业务经理格可折行', checkWho(C.flow, w, C.wxml, C.idx));
  red('旧 index.js 的 salesManager', checkWho(C.flow, C.wxss, C.wxml, C.idx.replace('FV.personName(o.salesLabel || o.salesManager)', "o.salesLabel || o.salesManager || ''")));
  red('流水 wxml 混入间隔点', checkWho(C.flow, C.wxss, C.wxml + '\n<text>{{a}} · {{b}}</text>', C.idx));
  // 筛选行
  w = mut(C.wxss, '.mleft{display:flex;flex-wrap:nowrap;', '.mleft{display:flex;flex-wrap:wrap;', '.mleft 折行旧写法');
  red('三枚折行', checkFilterRow(w, C.wxml));
  w = mut(C.wxss, '.fct{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}', '.fct{flex:1 1 auto;min-width:0;white-space:normal;overflow-wrap:anywhere;}', '.fct 折行旧写法');
  red('胶囊文字折行', checkFilterRow(w, C.wxml));
  w = mut(C.wxss, '.fchip.fbig:not(.on){flex-shrink:0;}', '.fchip.fbig:not(.on){flex-shrink:1;}', '未选值钮可收缩');
  red('未选值钮可收缩', checkFilterRow(w, C.wxml));
  // 问583：.exps 已随问285 成死 CSS 被删，反证改造活元素：导出不靠右、导出伸展、热区缩、导出挪到汇总句前、wxml 加回旧 .exps 入口，各须变红
  w = mut(C.wxss, '.sumrow{display:flex;align-items:center;justify-content:space-between;', '.sumrow{display:flex;align-items:center;justify-content:flex-start;', '.sumrow 不靠右');
  red('导出入口不靠右', checkFilterRow(w, C.wxml));
  w = mut(C.wxss, '.sumex{flex:none;margin-left:16rpx;min-height:88rpx;', '.sumex{flex:1;margin-left:16rpx;min-height:88rpx;', '.sumex 伸展');
  red('导出入口伸展整行', checkFilterRow(w, C.wxml));
  w = mut(C.wxss, '.sumex{flex:none;margin-left:16rpx;min-height:88rpx;', '.sumex{flex:none;margin-left:12rpx;min-height:64rpx;', '.sumex 热区');
  red('导出入口热区 64、间距 12', checkFilterRow(w, C.wxml));
  red('导出挪到汇总句前', checkFilterRow(C.wxss, mut(C.wxml, '<view class="sumrow" wx:else><view class="sumtx"></view><view class="sumex" bindtap="exportMenu"><text class="zl gi"></text>导出</view></view>', '<view class="sumrow" wx:else><view class="sumex" bindtap="exportMenu"><text class="zl gi"></text>导出</view><view class="sumtx"></view></view>', '导出挪前')));
  red('加回旧 .exps 入口', checkFilterRow(C.wxss, C.wxml + '\n<view class="exps"><view class="exp" bindtap="exportDay">按日导单</view></view>'));
  w = mut(C.wxss, '.mrow{display:flex;justify-content:space-between;align-items:flex-start;padding:0 0 16rpx;}', '.mrow{display:flex;justify-content:space-between;align-items:flex-start;padding:0 8rpx 24rpx;}', '.mrow 旧边距');
  red('页边多缩 8rpx', checkFilterRow(w, C.wxml));
  red('胶囊文字没包 .fct', checkFilterRow(C.wxss, C.wxml.replace('<text class="fct">客户{{', '<text>客户{{')));
  // 台账
  w = mut(C.wxss, '.lcols5 .lck{white-space:nowrap;', '.lcols5 .lck{white-space:normal;', '台账标签旧写法');
  red('台账标签折行', checkLedger(w, C.wxml));
  w = mut(C.wxss, '.lcols5{flex-wrap:wrap;', '.lcols5{flex-wrap:nowrap;', '台账排布');
  red('台账五格挤一行', checkLedger(w, C.wxml));
  red('估价标不在 .lvr', checkLedger(C.wxss, C.wxml.replace('<view class="lvr">', '<view class="lvx">')));
  // 全站间隔点
  const fake = f_ => (f_ === 'pages/register/index.wxml' ? '<view class="stn">{{me.name}} · {{me.position}}</view>' : rd(f_));
  red('register 旧的「姓名 · 岗位」', checkNoDots(fake));
  // 其他页数格
  const sw = (file, from, to) => f_ => (f_ === file ? rd(f_).replace(from, to) : rd(f_));
  red('aioutcome 旧四格一行', checkSweep(sw('pages/aioutcome/index.wxss', '.grid4 .g1{flex:0 0 50%;box-sizing:border-box;}', '')));
  red('aiqc 旧标签折行错位', checkSweep(sw('pages/aiqc/index.wxss', 'flex-direction:column; justify-content:space-between;', '')));
  red('recap 旧 40rpx', checkSweep(sw('pages/recap/index.wxss', '.cg .cv{ font-size:var(--fs-3);', '.cg .cv{ font-size:40rpx;')));
}

// 问1081-26：待批页拆「单位 · 姓名」的解析必须还原出服务端拼之前的原值（单位、姓名各一格）；分隔符只取 custname.DOT，页面代码不手写
{
  const lsrc = rd('pages/planapprove/logic.js'), i = lsrc.indexOf('function mgrOf('), j = lsrc.indexOf('\n', i);
  const SRV = require('../cloudfunctions/api/custname.js'), CLI = require('../miniprogram/utils/custname.js');
  const mgrOf = new Function('CUSTN', lsrc.slice(i, j) + '; return mgrOf;')(CLI);
  const cases = [['张三', 'sales', '', '集采分公司'], ['李四', 'sales', '', '贸易分公司'], ['王五', 'sales', '', ''], ['买买提·艾力', 'sales', '', '物资贸易总部']];
  cases.forEach(c => {
    const lab = SRV.whoLabel(c[0], c[1], c[2], c[3]), got = mgrOf(lab);
    ok('待批页拆分还原服务端原值：服务端串「' + lab + '」→ 单位「' + c[3] + '」姓名「' + c[0] + '」（实际 ' + JSON.stringify(got) + '）', !!got && got.n === c[0] && got.u === c[3]);
  });
  ok('待批页拆分：空值给 null', mgrOf('') === null && mgrOf(undefined) === null);
  ok('待批页代码不手写间隔点分隔符', !/split\(' · '\)/.test(lsrc));
}

console.log(bad ? ('d3775 未通过 ' + bad + ' 项（共 ' + n + ' 项）') : ('d3775 全绿 ' + n + ' 项'));
process.exit(bad ? 1 : 0);
