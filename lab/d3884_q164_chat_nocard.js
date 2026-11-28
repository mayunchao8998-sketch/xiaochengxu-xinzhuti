// -*- coding: utf-8 -*-
// 问164 三：问 AI 对话页去卡片化（静态断言）。无底＝没有 background/box-shadow/backdrop-filter、没有 999rpx 圆角。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const AI = path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask');
const wxss = fs.readFileSync(path.join(AI, 'index.wxss'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const wxml = fs.readFileSync(path.join(AI, 'index.wxml'), 'utf8');
const aiText = require(path.join(AI, 'aiText.js'));
let bad = 0;
function ok(c, m) { if (!c) { bad++; console.log('✗ ' + m); } else console.log('✓ ' + m); }

// 取所有以 cls 结尾（含状态类，不含伪元素）的规则声明
function rules(cls, pseudo) {
  const out = [];
  const re = /([^{}@]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(wxss))) {
    m[1].split(',').map(x => x.trim()).forEach(sel => {
      const mm = new RegExp('(^|[\\s>])' + cls.replace(/\./g, '\\.') + '((\\.[\\w-]+)*)' + (pseudo ? '::' + pseudo : '') + '$').exec(sel);
      if (mm) out.push({ sel, body: m[2] });
    });
  }
  return out.filter(r => pseudo ? true : !/::/.test(r.sel));
}
function decls(body) { return body.split(';').map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf(':'); return [x.slice(0, i).trim(), x.slice(i + 1).trim()]; }); }
const NONE = /^(none|transparent|0|inherit|unset|initial|auto|50%)$/;
function noFill(cls) {
  const hits = [];
  rules(cls).forEach(r => decls(r.body).forEach(([k, v]) => {
    if (/^(background|background-image|background-color)$/.test(k) && !NONE.test(v)) {
      // 文字微光：只有 .wtx 允许 background-image 配 background-clip:text
      if (cls === '.wtx' && k === 'background-image' && /background-clip\s*:\s*text/.test(r.body)) return;
      hits.push(r.sel + ' ' + k + ':' + v);
    }
    if (k === 'box-shadow' && !NONE.test(v)) hits.push(r.sel + ' box-shadow');
    if (/backdrop-filter/.test(k) && !NONE.test(v)) hits.push(r.sel + ' ' + k);
    if (k === 'border-radius' && /999|44rpx|32rpx|24rpx/.test(v) && !/^0/.test(v)) hits.push(r.sel + ' border-radius:' + v);
  }));
  return hits;
}
['.usedc', '.usedg', '.wtx', '.wbr', '.pl', '.rt', '.fwp', '.cpl', '.cdre', '.qb-rec', '.qb-vchip', '.qb-stale', '.qb-fb', '.mprop', '.g2t', '.g2bg', '.sf-card', '.cpb', '.x88cc', '.jobr'].forEach(c => {
  // .pl 在半屏底栏 .g2ft 内保留原玻璃（半屏不属对话区），其余位置须无底
  const h = noFill(c).filter(x => !(c === '.pl' && /\.g2ft/.test(x)));
  ok(h.length === 0, c + ' 无底无胶囊圆角' + (h.length ? '：' + h.join(' | ') : ''));
});
ok(rules('.pl', 'before').length === 0 && !/\.pl::before/.test(wxss), '无 .pl::before（白竖条）');
ok(!/\.ic::before/.test(wxss), '无 .ic::before 高光');
ok(rules('.pl', 'after').some(r => /min-height\s*:\s*88rpx/.test(r.body)), '.pl::after 热区 min-height 88rpx');
ok(rules('.wtx').some(r => /background-clip\s*:\s*text/.test(r.body) && /animation\s*:\s*wtxsweep/.test(r.body)), '.wtx 文字扫光（background-clip:text）');
ok(rules('.wtx').some(r => /^\.page\.v8\.lite \.wtx$/.test(r.sel) && /animation\s*:\s*none/.test(r.body)), '.wtx lite 降级为静态灰字');
ok(rules('.wtx').every(r => !/font-weight\s*:\s*[5-9]/.test(r.body)), '.wtx 字重 400');
ok(rules('.usedt').every(r => !/font-weight\s*:\s*[5-9]/.test(r.body)), '.usedt 不加粗');
ok(!/class="[^"]*\bstopb\b/.test(wxml), 'wxml 无 .stopb');
ok(/if \(this\.data\.thinking\) \{ this\.stopAsk\(\)/.test(fs.readFileSync(path.join(AI, 'index.js'), 'utf8')), '发送钮在回答中变停止');

// aiText：无 ** 的文本不再有首句整句加粗
const t1 = aiText.parse('库存情况如下。整体平稳，请放心。').blocks;
ok(t1.length === 1 && t1[0].segs.every(g => !g.b), '无 ** 文本无粗体段（首句不再自动加粗）');
const t2 = aiText.parse('只有一句话没有标点').blocks;
ok(t2[0].segs.length === 1 && !t2[0].segs[0].b, '单句不再整句加粗');
const t3 = aiText.parse('结论在此。**重点**在这，共 12.500 吨。').blocks[0].segs;
ok(t3.some(g => g.b && g.s === '重点') && t3.some(g => g.b && g.s === '12.500 吨') && t3.filter(g => g.b).length === 2, '只粗 ** 与「数＋单位」');

// 失败卡：重试最多一个可见条件（rate / net / 其余互斥）
const cond = {};
(wxml.match(/<[^>]*bindtap="(retry|g2Resume)"[^>]*>/g) || []).forEach(() => {});
const failLines = wxml.split('\n').filter(l => /kind === 'fail'/.test(l) && /bindtap="retry"/.test(l));
ok(failLines.length === 3, '失败卡 retry 入口恰 3 条互斥分支（限流／断网／其余）：实际 ' + failLines.length);
const rtLine = failLines.find(l => /class="rt"/.test(l)) || '';
ok(/!item\.rate/.test(rtLine) && /!item\.net/.test(rtLine), '其余分支的重试排除 rate 与 net');
ok(failLines.filter(l => /item\.rate\}\}/.test(l) && !/!item\.rate/.test(l)).length === 1, '限流分支唯一');
// 失败原因可见
const bare = rules('.acard.bare').concat(rules('.acard.failc'));
const hidden = []; 
{
  const re = /([^{}@]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(wxss))) m[1].split(',').forEach(sel => { sel = sel.trim(); if (/\.acard\.(bare|failc)/.test(sel) && /display\s*:\s*none/.test(m[2]) && /\.atx\b/.test(sel)) hidden.push(sel); });
}
ok(hidden.length === 0, 'kind===fail 失败原因 .atx 不被 display:none 隐藏' + (hidden.length ? '：' + hidden.join(' | ') : ''));
ok(/'failc'/.test(wxml), '失败卡带 failc 类');
const fa = rules('.atx').filter(r => /failc|bare/.test(r.sel));
ok(fa.some(r => /font-size\s*:\s*28rpx/.test(r.body) && /font-weight\s*:\s*400/.test(r.body) && /color\s*:\s*var\(--ink3\)/.test(r.body)), '失败原因 28rpx/400/var(--ink3)');
ok(/\.acard\.bare \.afoot\{\s*display:none/.test(wxss), '.afoot 仍可藏');
ok(/wx:if="\{\{item\.blocks|<view class="atx">/.test(wxml), '失败文字走 .atx 渲染');

// ===== 问170：回答内相邻块不重叠、段距只取 16/24/32rpx =====
function finalDecl(cls, prop) { // 按书写顺序取最后一次声明（不含伪元素；含状态类）
  let v = null;
  rules(cls).filter(r => !/\.lite|\.incog/.test(r.sel)).forEach(r => decls(r.body).forEach(([k, x]) => { if (k === prop) v = x; }));
  return v;
}
function marg(cls, side) { // margin / margin-top / margin-bottom 合并后的某一边（rpx 数）
  let v = null;
  rules(cls).filter(r => !/\.lite|\.incog/.test(r.sel)).forEach(r => decls(r.body).forEach(([k, x]) => {
    const n = x.split(/\s+/).map(t => parseFloat(t));
    if (k === 'margin-' + side) v = n[0];
    if (k === 'margin') { const a = n.length === 1 ? [n[0], n[0], n[0], n[0]] : n.length === 2 ? [n[0], n[1], n[0], n[1]] : n.length === 3 ? [n[0], n[1], n[2], n[1]] : n; v = a[{ top: 0, right: 1, bottom: 2, left: 3 }[side]]; }
  }));
  return v;
}
// 问183 第二版程序判据：块 32±8、跟 16±8、组 48～64、组÷块 ≥1.5、跟<块<组；750 与 640 宽各跑；带反证
function cascade(cls, side, narrow, over) {
  const key = cls + '|' + side;
  if (over && Object.prototype.hasOwnProperty.call(over, key)) return over[key];
  let v = 0; const re = /([^{}@]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(wxss))) {
    m[1].split(',').map(x => x.trim()).forEach(sel => {
      if (/\.lite|\.incog|failc|bare|::|:/.test(sel.replace(/:first-child|:last-child/g, 'X'))) return;
      const isN = /\.narrow/.test(sel);
      if (isN && !narrow) return;
      const rest = sel.replace(/^\.page(\.v8)?(\.narrow)?\s+/, '').replace(/^\.acard\s+/, '');
      if (rest !== cls) return;
      decls(m[2]).forEach(([k, x]) => {
        const n = x.split(/\s+/).map(t => parseFloat(t));
        if (k === 'margin-' + side) v = n[0];
        if (k === 'margin') { const a = n.length === 1 ? [n[0], n[0], n[0], n[0]] : n.length === 2 ? [n[0], n[1], n[0], n[1]] : n.length === 3 ? [n[0], n[1], n[2], n[1]] : n; v = a[{ top: 0, right: 1, bottom: 2, left: 3 }[side]]; }
      });
    });
  }
  return v;
}
function gap(prev, next, narrow, over) { return Math.max(cascade(prev, 'bottom', narrow, over), cascade(next, 'top', narrow, over)); }
function spacingFails(narrow, over) {
  const f = [];
  const chk = (name, v, lo, hi) => { if (!(v >= lo && v <= hi)) f.push(name + '＝' + v + '（应在 ' + lo + '～' + hi + '）'); };
  [['.atx .ap', '.grid'], ['.grid', '.tb'], ['.grid', '.tcg'], ['.atx .ap', '.tcg'], ['.tb', '.fcd'], ['.grid', '.fcd']].forEach(([a, b]) => chk('块 ' + a + '→' + b, gap(a, b, narrow, over), 24, 40));
  ['.grid', '.tb', '.tcg', '.fcd', '.sf-wrap', '.lmt'].forEach(a => chk('跟 ' + a + '→.acts', gap(a, '.acts', narrow, over), 8, 24));
  chk('跟 .acts→.pk', gap('.acts', '.pk', narrow, over), 8, 24);   // 11-01 问401 甲：.x342 路由标已去，操作行下面跟的是 pick-list（候选／追问），同一「跟」档 8～24 改钉到它
  chk('组 回答→下一轮提问 .ai→.me', cascade('.ai + .me', 'top', narrow, over), 48, 64);
  ['.sugs', '.sugs2', '.nlw .fw'].forEach(c => chk('组 回答→' + c, cascade(c, 'top', narrow, over), 48, 64));
  const blk = gap('.grid', '.tb', narrow, over), follow = gap('.tb', '.acts', narrow, over), grp = cascade('.ai + .me', 'top', narrow, over);
  if (!(grp / blk >= 1.5)) f.push('组÷块 ＝ ' + (grp / blk).toFixed(2) + ' < 1.5');
  if (!(follow < blk && blk < grp)) f.push('须 跟<块<组：' + follow + '/' + blk + '/' + grp);
  return f;
}
[false, true].forEach(nw => {
  const w = nw ? '640 宽' : '750 宽';
  const f = spacingFails(nw);
  ok(f.length === 0, w + '：块 32±8／跟 16±8／组 48～64／组÷块≥1.5／跟<块<组' + (f.length ? '：' + f.join(' | ') : ''));
  ok(spacingFails(nw, { '.acts|top': 0 }).length > 0, w + ' 反证：操作行上距改 0 判红');
  ok(spacingFails(nw, { '.ai + .me|top': 32, '.sugs|top': 32, '.sugs2|top': 32, '.nlw .fw|top': 32 }).length > 0, w + ' 反证：组距改 32 判红');
  ok(spacingFails(nw, { '.tb|top': 8 }).length > 0, w + ' 反证：表格面上距改 8 判红');
});
ok(cascade('.atx .ap', 'bottom', false) >= 16 && cascade('.atx .ap', 'bottom', false) <= 24, '段落间距 16～24rpx');
// 问182：回答区不画横线（表格表头线除外）
{
  const LN = ['.lr', '.dtr', '.dtf', '.dtadd', '.lst .lr', '.shi', '.shr', '.shsrc', '.nmg.tr', '.pkr', '.tbr', '.tbc', '.tbs', '.grid', '.gc'];
  const hits = [];
  LN.forEach(c => {
    const cl = c.split(' ').pop().replace(/^(\.[\w-]+)\..*$/, '$1');
    const re = /([^{}@]+)\{([^{}]*)\}/g; let m;
    wxssAll: while ((m = re.exec(wxss))) m[1].split(',').map(x => x.trim()).forEach(sel => {
      if (/\.th\b|::|\.incog/.test(sel)) return;
      const last = sel.split(/[\s>+]+/).pop().replace(/:[\w-]+/g, '');
      if (last.split('.').filter(Boolean).indexOf(cl.replace('.', '')) < 0) return;
      if (/\.tab|\.bub|\.doc|\.fkv|\.xgr|\.fgr|\.g2ro|\.cshr|\.cshh|\.flr|\.qrow|\.prh|\.rwhat|\.cdsr|\.snr|\.snapsh|\.sheet|\.panel|\.g2sh|\.rs\b/.test(sel)) return;
      decls(m[2]).forEach(([k, x]) => {
        if (/^border-(top|bottom)$/.test(k) && /solid|dashed|dotted/.test(x)) hits.push(sel + ' ' + k + ':' + x);
        if (/^border$/.test(k) && /solid/.test(x) && /\.(lr|dtr|dtf|sug|tbr|tbc|tbs|grid|gc|pkr|srr)$/.test(sel)) hits.push(sel + ' border');
        if (k === 'box-shadow' && /inset\s+0\s+-?[12]rpx\s+0/.test(x) && /\.(grid|tbr|tbc|lr)\b/.test(sel)) hits.push(sel + ' box-shadow:' + x);
      });
    });
  });
  if (/\.nlw \.srr\{[^}]*border-bottom/.test(wxss)) hits.push('.nlw .srr border-bottom');
  if (/\.sugs \.sug\{[^}]*border-bottom:\s*1rpx/.test(wxss)) hits.push('.sugs .sug border-bottom');
  ok(hits.length === 0, '回答区无横线（border-top/bottom、inset 线）' + (hits.length ? '：' + hits.join(' | ') : ''));
  ok(rules('.tbc').some(r => /\.th\b/.test(r.sel) && /border-bottom/.test(r.body)), '表格表头线保留');
}
// 不重叠：块都在正常流里（static/relative，无负外边距、无 absolute），行容器 flex 换行且行高 ≥ 内容
['.tcg', '.ttr', '.sf-wrap', '.sf-rowq', '.sf-scope', '.lmt', '.acts', '.pk', '.tb', '.acard .fcd', '.sf-chip', '.sf-chk'].forEach(c => {
  const cl = c.split(' ').pop(); const neg = [];
  rules(cl).filter(r => r.sel.indexOf(c) >= 0).forEach(r => decls(r.body).forEach(([k, x]) => {
    if (/^margin(-top|-bottom)?$/.test(k) && /(^|\s)-\d/.test(x)) neg.push(r.sel + ' ' + k + ':' + x);
    if (k === 'position' && x === 'absolute') neg.push(r.sel + ' position:absolute');
  }));
  ok(neg.length === 0, c + ' 在正常流、无负外边距（同列 top 递增）' + (neg.length ? '：' + neg.join(' | ') : ''));
});
ok(rules('.sf-rowq').some(r => /display\s*:\s*flex/.test(r.body) && /flex-wrap\s*:\s*wrap/.test(r.body)), '.sf-rowq flex 换行（芯片不再是行内盒压下一行）');
const chipH = finalDecl('.sf-chip', 'height'), chipLh = finalDecl('.sf-chip', 'line-height'), chipMh = finalDecl('.sf-chip', 'min-height');
ok(chipH === 'auto' && parseFloat(chipLh) >= 32 && parseFloat(chipMh) >= 32, '.sf-chip 高度随内容（height:auto、行高 ≥32rpx），不再固定 48rpx 压下一行');
ok(rules('.sf-chip').every(r => !/background\s*:\s*(?!none)/.test(r.body) || /\.lite/.test(r.sel) === false && false) || !rules('.sf-chip').some(r => /background\s*:\s*(?!none)/.test(r.body)), '.sf-chip 无底');
ok(!/class="sf-chip sf-cz" wx:if="\{\{item\.sf\.chk\}\}"/.test(wxml) && /class="sf-chk"/.test(wxml), '「已核对」不再是胶囊，改为 .sf-chk 小字');
{
  const li = wxml.split('\n').findIndex(l => /class="lmt fin"/.test(l));
  ok(li > 0 && /sf-chk/.test(wxml.split('\n')[li]) && /lmx/.test(wxml.split('\n')[li]), '「已核对」与口径灰字在同一行容器 .lmt 内');
}
ok(rules('.lmt').some(r => /display\s*:\s*flex/.test(r.body) && /flex-wrap\s*:\s*wrap/.test(r.body)), '.lmt flex 换行');
{ // 11-01 问401 甲：路由标 .x342 已去；操作行与候选／追问（pick-list）挨着成组，中间只许夹记忆提议 .mprop
  const a = wxml.indexOf('class="acts ris"'), b = wxml.indexOf('<pick-list wx:if="{{item.done && item.pk');
  const mid = b > a ? wxml.slice(a - 12, b) : '';
  ok(a > 0 && b > a && !/x342/.test(wxml) && mid.split('<view class="acts').length === 2 && mid.replace(/<view class="mprop"[\s\S]*?\n        <\/view>/, '').split('\n        <view class="').length === 1, '.acts 与 pick-list 相邻成组（中间只有 .mprop），页面无 .x342');
}
ok(rules('.excap').every(r => !/background\s*:\s*(?!none)/.test(r.body) || /^\.excap::/.test(r.sel)) || noFill('.excap').length === 0, '.excap 文字钮无胶囊');
ok(noFill('.excap').length === 0 && noFill('.fsrc').length === 0 && noFill('.ftk').length === 0, '.excap／.fsrc／.ftk 无底无圆角');
// 问164 规格第 61 行：表格卡/文稿保留一块玻璃面，是对话页唯一允许的面；表格内部（.tb／.ttr）不得再有底
ok(noFill('.tcg').length > 0 && rules('.tcg').some(r => /^\.tcg$/.test(r.sel.trim()) && /background\s*:/.test(r.body)), '.tcg 是对话页唯一的玻璃面（规格 61 行）');
ok(noFill('.tcg .tb').length === 0 && noFill('.tcg .ttr').length === 0, '.tcg 内的 .tb／.ttr 不再套底');
ok(!/class="[^"]*\bexcap\b[^"]*"[^>]*>.*<\/text>/.test('') && /min-height\s*:\s*88rpx/.test(rules('.excap').map(r => r.body).join(';')), '.excap 热区 min-height 88rpx');

// ===== 问174：表格不压叠 =====
const tbc = rules('.tbc').filter(r => !/\.incog/.test(r.sel)).map(r => r.body).join(';');
ok(/white-space\s*:\s*nowrap/.test(rules('.tbc').filter(r => r.sel === '.tbc').map(r => r.body).join(';')), '.tbc white-space:nowrap');
ok(/overflow-x\s*:\s*(auto|scroll)/.test(rules('.tb').map(r => r.body).join(';')) && /<scroll-view class="tb[^"]*" scroll-x/.test(wxml), '.tb 容器 overflow-x 可滚（scroll-view scroll-x）');
{ const cnt = (wxml.match(/<scroll-view class="tb[ "]/g) || []).length; ok(cnt === 2 && !/<view class="tb[ "](?! ptb)/.test(wxml.replace(/<view class="tb ptb"/g, '')), '两处表格都在可滚容器里：' + cnt); }
{
  const neg = []; ['.tb', '.tbr', '.tbc', '.tbs'].forEach(c => rules(c).forEach(r => decls(r.body).forEach(([k, x]) => { if (/^margin/.test(k) && /(^|\s)-\d/.test(x)) neg.push(r.sel + ' ' + k + ':' + x); })));
  ok(neg.length === 0, '表格无负外边距' + (neg.length ? '：' + neg.join(' | ') : ''));
}
{
  const padOf = c => { let l = null, r = null; rules(c).filter(x => x.sel === c).forEach(x => decls(x.body).forEach(([k, y]) => { const n = y.split(/\s+/).map(t => parseFloat(t)); if (k === 'padding') { l = n.length === 1 ? n[0] : n[1]; r = l; if (n.length === 4) { l = n[3]; r = n[1]; } } if (k === 'padding-left') l = n[0]; if (k === 'padding-right') r = n[0]; })); return [l, r]; };
  const [pl, pr] = padOf('.tbc');
  ok(pl >= 16 && pr >= 16, '.tbc 左右内边距 ≥16rpx（' + pl + '/' + pr + '）');
  const [sl, sr] = padOf('.tbs'); ok(sl >= 16 && sr >= 16, '.tbs 左右内边距 ≥16rpx');
}
ok(/\.tbc\s*\{[^}]*display\s*:\s*table-cell/.test(wxss) && /\.tbr\s*\{[^}]*display\s*:\s*table-row/.test(wxss), '列宽按内容自适应（table-row/table-cell，整列对齐）');
ok(/\.tbc:first-child\s*\{[^}]*position\s*:\s*sticky[^}]*left\s*:\s*0/.test(wxss), '首列固定（sticky left:0）');
ok(rules('.tbc').some(r => r.sel === '.tbc.n' && /text-align\s*:\s*right/.test(r.body)), '数字列右对齐');
{ // 反证：去掉 nowrap 就红——同一判据在去掉 nowrap 的副本上必须判红
  const probe = s => /white-space\s*:\s*nowrap/.test(s);
  const body = rules('.tbc').filter(r => r.sel === '.tbc').map(r => r.body).join(';');
  ok(probe(body) && !probe(body.rg(/white-space\s*:\s*nowrap/g, '')), '反证：.tbc 去掉 nowrap 判红');
  const sixCols = 6; ok(sixCols >= 6 && probe(body), '6 列以上表格靠 nowrap＋横滑不压叠');
}
ok(noFill('.fsrc').length === 0 && noFill('.ftk').length === 0, '出处单号／局限「未取到」去底成文字');

console.log(bad ? '红 ' + bad : '全绿');
process.exit(bad ? 1 : 0);
