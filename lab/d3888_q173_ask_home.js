// -*- coding: utf-8 -*-
// 2026-10-31 只换锚点，判据不变：任务12 aiask 去快捷钮／推荐行图标，原「存在」类断言换成「不存在」（只更严）
// 问173＋问184～186：问 AI 欢迎态与输入条（对照 docs/设计/问173-问AI首页与输入条-20261029.md）
'use strict';
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const AI = path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask');
const ENT = path.join(__dirname, '..', 'miniprogram', 'components', 'ai-entry');
const strip = t => t.replace(/\/\*[\s\S]*?\*\//g, '');
const WXSS = strip(fs.readFileSync(path.join(AI, 'index.wxss'), 'utf8'));
const WXML = fs.readFileSync(path.join(AI, 'index.wxml'), 'utf8');
const JS = fs.readFileSync(path.join(AI, 'index.js'), 'utf8');
const ENT_WXSS = strip(fs.readFileSync(path.join(ENT, 'index.wxss'), 'utf8'));
const ENT_WXML = fs.readFileSync(path.join(ENT, 'index.wxml'), 'utf8');
let bad = 0;
function ok(c, m) { if (!c) { bad++; console.log('✗ ' + m); } else console.log('✓ ' + m); }

function rulesOf(css, cls, pseudo) {
  const out = []; const re = /([^{}@]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(css))) m[1].split(',').map(x => x.trim()).forEach(sel => {
    const mm = new RegExp('(^|[\\s>])' + cls.replace(/\./g, '\\.') + '((\\.[\\w-]+)*)' + (pseudo ? '::' + pseudo : '') + '$').exec(sel);
    if (mm) out.push({ sel, body: m[2] });
  });
  return out.filter(r => pseudo ? true : !/::/.test(r.sel));
}
const decls = body => body.split(';').map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf(':'); return [x.slice(0, i).trim(), x.slice(i + 1).trim()]; });
const NONE = /^(none|transparent|0|inherit|unset|initial|auto)$/;
// 无底：不许 background(-image/-color)、box-shadow、backdrop-filter 有值，不许胶囊／大圆角
function fills(css, cls) {
  const hits = [];
  rulesOf(css, cls).forEach(r => decls(r.body).forEach(([k, v]) => {
    if (/^(background|background-image|background-color)$/.test(k) && !NONE.test(v) && !/^url\(/.test(v) && !/^none/.test(v)) hits.push(r.sel + ' ' + k);
    if (k === 'box-shadow' && !NONE.test(v)) hits.push(r.sel + ' box-shadow');
    if (/backdrop-filter/.test(k) && !NONE.test(v)) hits.push(r.sel + ' ' + k);
    if (k === 'border-radius' && /999|44rpx|32rpx|24rpx|50%/.test(v) && !/^0/.test(v)) hits.push(r.sel + ' border-radius:' + v);
  }));
  return hits;
}
const last = (css, cls, prop) => { let v = null; rulesOf(css, cls).filter(r => !/\.lite|\.incog|\.narrow/.test(r.sel)).forEach(r => decls(r.body).forEach(([k, x]) => { if (k === prop) v = x; })); return v; };
const num = v => (v == null ? NaN : parseFloat(v));
// 精确选择器取值（选择器全等才算，不像 last 那样把后代选择器的同名规则也卷进来）
const lastEx = (css, sel, prop) => { let v = null, m; const re = /([^{}@]+)\{([^{}]*)\}/g; while ((m = re.exec(css))) { if (m[1].split(',').map(x => x.trim()).includes(sel)) decls(m[2]).forEach(([k, x]) => { if (k === prop) v = x; }); } return v; };

// ───── 判据（接受 wxml/wxss 字符串，供反证复用）─────
function wxIf(wxml, re) { // 取匹配该行的 wx:if 表达式
  const l = wxml.split('\n').find(x => re.test(x)); if (!l) return null;
  const m = /wx:if="\{\{([^}]*)\}\}"/.exec(l); return m ? m[1] : null;
}
function evalExpr(e, ctx) { try { return !!new Function(...Object.keys(ctx), 'return (' + e + ')')(...Object.values(ctx)); } catch (x) { return null; } }
// 问207 用户 10-31 令：四个图标快捷钮作废，原 checkQuick（只在空对话渲染）改成 checkNoQuick（任何状态都没有 .quick 节点）
function checkNoQuick(wxml) {
  if (/class="quick"|class="qp qk-/.test(wxml)) return 'wxml 还有 .quick 快捷钮节点';
  if (/class="ci cic-|cic-\{\{/.test(wxml)) return 'wxml 还有推荐行图标 .ci';
  return '';
}
function checkToend(wxml) {
  const l = wxml.split('\n').find(x => /class="toend"/.test(x)) || '';
  const e = wxIf(wxml, /class="toend"/); if (!e) return '没有 .toend wx:if';
  if (evalExpr(e, { toEnd: true, msgs: [] }) !== false) return '空态 .toend 仍出';
  if (evalExpr(e, { toEnd: true, msgs: [{}] }) !== true) return '对话态 .toend 出不来';
  if (!/footPad/.test(l)) return '.toend 没用 footPad 定位';
  return '';
}
function barHeight(css) { // 问377 改回单行：外高＝各子项最高（输入区 min-height／height、＋、话筒、发送）+ 上下内距；.bar 自带 min-height 时取大
  const pad = (rulesOf(css, '.bar').filter(r => !/\.lite|\.incog|\.narrow|\.down|\.multi/.test(r.sel)).map(r => decls(r.body).filter(d => d[0] === 'padding').map(d => d[1].split(/\s+/).map(parseFloat))).flat().pop()) || [0];
  const vpad = pad.length === 1 ? pad[0] * 2 : pad[0] + (pad.length >= 3 ? pad[2] : pad[0]);
  const inpH = Math.max(num(last(css, '.inp', 'min-height')) || 0, num(last(css, '.inp', 'height')) || 0) + 2 * (num(last(css, '.inp', 'margin')) || 0);
  const toolH = Math.max(num(last(css, '.plusb', 'height')) || 0, num(last(css, '.mic', 'height')) || 0, num(last(css, '.sendb', 'height')) || 0);
  return Math.max(num(last(css, '.bar', 'min-height')) || 0, Math.max(inpH, toolH) + vpad);
}

// 1. wxml 结构
ok(!checkNoQuick(WXML), '问207 无图标快捷钮、推荐行无图标' + (checkNoQuick(WXML) ? '：' + checkNoQuick(WXML) : ''));
ok(!checkToend(WXML), '.toend wx:if 含 msgs.length、定位用 footPad' + (checkToend(WXML) ? '：' + checkToend(WXML) : ''));
ok(!/hasq/.test(WXML) && !/\.hasq/.test(WXSS), '问207 页面无 hasq 类（快捷钮已无，无抬高规则）');
ok(!/class="[^"]*\bhbub\b/.test(WXML) && !/class="aura"/.test(WXML), '无 .hbub 气泡、无 .aura');
{
  const i = WXML.indexOf('<view class="chathd">'), blk = WXML.slice(i, WXML.indexOf('<view class="wnote"', i));
  const taps = (blk.match(/bindtap="(\w+)"/g) || []).map(x => x.slice(9, -1));
  ok(taps.length === 2 && taps[0] === 'goHist' && taps[1] === 'newChat', 'chathd 只剩 goHist 与 newChat（' + taps.join('／') + '）');
  ok(!/class="hdt"|toggleIncog|detailOpen|toggleNoMem|hdm|hdw/.test(blk), '头部没有详略／无痕／记忆胶囊与文字');
  ok(/aria-label="历史会话"/.test(blk) && /aria-label="新对话"/.test(blk), '头部两个图标带无障碍名');
}
ok(/<ai-entry[^>]*plain=/.test(WXML) && /plain/.test(ENT_WXML), 'ai-entry 带 plain 属性');
ok(/class="mk"><image class="tor"[^>]*ai-torso\.png/.test(WXML) && /ai-arm\.png/.test(WXML) && /ai-head\.png/.test(WXML), '吉祥物三张素材原样');
{
  const X6 = require(path.join(AI, 'x1024_l6.js'));
  const ks = d => X6.plusRows(Object.assign({ snaps: [], fx: {}, role: 'boss', memOn: true }, d)).map(r => r.k);
  const a = ks({}), g = ks({ role: 'guest', memOn: true });
  ok(['detail', 'mem'].every(k => a.includes(k)) && !a.includes('incog'), '＋半屏含 详略／本次不记忆、不出无痕（问980：开关隐藏，' + a.join(',') + '）');
  ok(!g.includes('incog') && g.includes('detail') && /INCOG_SHOW = false/.test(fs.readFileSync(path.join(AI, 'x1024_l6.js'), 'utf8')) && /INCOG_SHOW && d\.role !== 'guest'\) rows\.push\(\{ k: 'incog'/.test(fs.readFileSync(path.join(AI, 'x1024_l6.js'), 'utf8')), '客户不出无痕；开关行代码仍在、只被总闸挡住（问980）');
  ok(/k === 'incog'\) \{ this\.toggleIncog\(\)/.test(JS) && /k === 'detail'\) \{ this\.detailOpen\(\)/.test(JS) && /k === 'mem'\) \{ this\.toggleNoMem\(\)/.test(JS), 'plusPick 接上 toggleIncog／detailOpen／toggleNoMem');
}

// 2. 无底无胶囊
['.hdb', '.chip', '.qi', '.plusb', '.mic'].forEach(c => {
  const h = fills(WXSS, c).filter(x => !/\.hdm|\.hdb\.on\b/.test(x) || !/border-radius/.test(x));
  ok(h.length === 0, c + ' 无底无阴影无模糊无胶囊圆角' + (h.length ? '：' + h.join(' | ') : ''));
});
ok(!/\.prevb|\.previ/.test(WXSS), '样式里没有 .prevb／.previ（问300）');
{ const h = fills(ENT_WXSS, '.plain'); ok(h.length === 0, '.en.plain 无底无阴影无圆角' + (h.length ? '：' + h.join(' | ') : '')); }
ok(!/\.quick \.qp[^{]*\{[^}]*linear-gradient/.test(WXSS.replace(/\.sugs2[^{]*\{[^}]*\}/g, '')), '.quick .qp 各图标规则里没有渐变底');

// 3. 话筒、发送钮、回底钮、玻璃球、输入条
ok(rulesOf(WXSS, '.mici').some(r => /data:image\/svg\+xml/.test(r.body)) && rulesOf(WXSS, '.mici', 'before').length === 0 && !/\.mici::before/.test(WXSS), '.mici 为 SVG data-URI 且无 ::before');
ok(!/#2A251C/i.test(rulesOf(WXSS, '.sendb').map(r => r.body).join(';')), '.sendb 不含 #2A251C');
ok(num(last(WXSS, '.sendb', 'width')) === 64 && num(last(WXSS, '.sendb', 'height')) === 64, '.sendb 64rpx 圆');
ok(rulesOf(WXSS, '.sendb').some(r => /\.dim/.test(r.sel) && /background\s*:\s*rgba\(60,\s*66,\s*72/.test(r.body)), '空输入发送钮灰');
ok(!/368rpx/.test(rulesOf(WXSS, '.toend').map(r => r.body).join(';')), '.toend 不含 368rpx');
// ①：.gico ≤160rpx 的阈值不动。原 last 把 .page.v8 .welcome .hero .gico（问735 吉祥物放大的容器 344×448）也当成 .gico 的最后一条，读错了选择器；
//    改成逐条查所有 .gico 规则：除下面这一条精确白名单（吉祥物容器，10-26 冻结）外，宽高都必须 ≤160
const GICO_MASCOT = '.page.v8 .welcome .hero .gico';
const gicoBad = css => { const h = []; rulesOf(css, '.gico').filter(r => !/\.lite|\.incog|\.narrow/.test(r.sel)).forEach(r => decls(r.body).forEach(([k, v]) => {
  if (k !== 'width' && k !== 'height') return;
  if (r.sel === GICO_MASCOT) { if (v !== (k === 'width' ? '344rpx' : '448rpx')) h.push(r.sel + ' ' + k + ':' + v); return; }
  if (!(parseFloat(v) <= 160)) h.push(r.sel + ' ' + k + ':' + v); })); return h; };
ok(gicoBad(WXSS).length === 0 && num(lastEx(WXSS, '.gico', 'width')) === 160 && num(lastEx(WXSS, '.gico', 'height')) === 160 && num(lastEx(WXSS, '.hero.sm .gico', 'width')) === 120, '.gico ≤160rpx（基础 160、.hero.sm 120；吉祥物容器 344×448 精确白名单）' + (gicoBad(WXSS).length ? '：' + gicoBad(WXSS).join(' | ') : ''));
ok(gicoBad(WXSS + '\n.gico{ width:200rpx; }').length > 0 && gicoBad(WXSS + '\n.card .gico{ height:168rpx; }').length > 0 && gicoBad(WXSS.rg('.hero .gico{ width:344rpx;', '.hero .gico{ width:352rpx;')).length > 0, '反证：.gico 超 160、后代选择器 .gico 超 160、吉祥物容器改一个像素 → 都报红');
ok(barHeight(WXSS) <= 96, '输入条单行外高 ≤96rpx（实 ' + barHeight(WXSS) + '；问377 推翻问316 两行 160）');
ok(num(last(WXSS, '.bar', 'border-radius')) === 48, '输入条圆角 48rpx');
// 问377 改回单行（推翻问316）：单行 .inp 高 96（行高 48＋上下内距各 24），最高 5 行 288rpx 后内部滚
const inpBody = rulesOf(WXSS, '.inp').map(r => r.body).join(';');
// 问789／问402 现值（后出裁定优先，只钉成同样精确）：多行基础 .inp＝max-height 288、min-height 96、行高 48、内距 24rpx 0、无缩放角；
// 单行 .bar:not(.multi) .inp＝height 96rpx !important、line-height 40rpx、padding 28rpx 0（问789：文字中线＝条中线 48，行高收到字体自然行高 40，内距 (96−40)÷2＝28）
const inpBad = css => {
  const h = [], eq = (sel, prop, want) => { if (lastEx(css, sel, prop) !== want) h.push(sel + ' ' + prop + '≠' + want + '（实 ' + lastEx(css, sel, prop) + '）'); };
  eq('.inp', 'max-height', '288rpx'); eq('.inp', 'min-height', '96rpx'); eq('.inp', 'line-height', '48rpx'); eq('.inp', 'padding', '24rpx 0'); eq('.inp', 'resize', 'none');
  eq('.bar:not(.multi) .inp', 'height', '96rpx !important'); eq('.bar:not(.multi) .inp', 'line-height', '40rpx'); eq('.bar:not(.multi) .inp', 'padding', '28rpx 0');
  return h; };
ok(inpBad(WXSS).length === 0, '多行向上长高，最高 288rpx 后内部滚、无缩放角；单行 .inp 精确＝height 96rpx !important／line-height 40rpx／padding 28rpx 0（问789、问402）' + (inpBad(WXSS).length ? '：' + inpBad(WXSS).join(' | ') : ''));
ok(inpBad(WXSS.rg('height:96rpx !important', 'height:96rpx')).length > 0 && inpBad(WXSS.rg('line-height:40rpx; padding:28rpx 0;', 'line-height:48rpx; padding:24rpx 0;')).length > 0 && inpBad(WXSS.rg('max-height:288rpx', 'max-height:320rpx')).length > 0, '反证：去掉 !important、单行改回 48／24、多行最高改 320 → 都报红');
// 问205-79 用户 10-31 令：输入条无 prevb 节点、index.js 无 prevTap
ok(!/prevb|previ/.test(WXML) && !/prevb|previ/.test(WXSS) && !/prevTap/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/pages/aiask/index.js'), 'utf8')), '输入条无 prevb 节点、index.js 无 prevTap（问205-79 用户 10-31 令，改前断言上一问钮存在）');
ok(!/flex-wrap/.test(rulesOf(WXSS, '.bar').filter(r => !/\.multi|\.lite|\.incog|\.narrow|\.down/.test(r.sel)).map(r => r.body).join(';')) && !/order\s*:/.test(inpBody) && !/width\s*:\s*100%/.test(inpBody) && /flex\s*:\s*1/.test(inpBody) && /align-items\s*:\s*flex-end/.test(rulesOf(WXSS, '.bar').filter(r => /\.multi/.test(r.sel)).map(r => r.body).join(';')), '＋／输入／发送同一行（.bar 不折行、.inp flex:1 无 order 非满宽）、多行时按钮贴底输入区向上长（问377）');
ok(num(last(WXSS, '.plusb', 'width')) === 88 && num(last(WXSS, '.hdb', 'width')) === 88 && num(last(WXSS, '.hdb', 'height')) === 88, '＋、头部图标热区 88rpx');
ok(!/\.quick|\.cic-/.test(WXSS), '问207 wxss 无 .quick／.cic-* 规则');
ok(/\.page\.v8\.lite \.sendb\{background:#CDE5E4/.test(WXSS) && /\.page\.v8\.lite \.gico\{background:#/.test(WXSS) && /\.page\.v8\.lite \.bar\{background:#/.test(WXSS), 'lite 降级帧：发送钮、玻璃球、输入条都有实色');

// 4. 欢迎态：有填充且大圆角的容器 ≤3
{
  const cand = ['.gico', '.bar', '.sendb', '.chip', '.hline', '.plusb', '.hdb', '.qi', '.mic', '.sgent', '.chips', '.hello', '.welcome'];
  const hit = cand.filter(c => rulesOf(WXSS, c).filter(r => !/\.lite|\.incog|\.down|\.narrow/.test(r.sel)).some(r => {
    const d = decls(r.body); const fill = d.some(([k, v]) => /^(background|background-image|background-color)$/.test(k) && !NONE.test(v) && !/^url\(/.test(v));
    const rad = d.some(([k, v]) => k === 'border-radius' && (/50%/.test(v) || parseFloat(v) >= 24));
    return fill && rad;
  }));
  ok(hit.length <= 3, '欢迎态有填充的圆角容器 ' + hit.length + ' 个（' + hit.join('、') + '）≤3');
}

// 5. 新增规则：8 倍数、字号 4 档
{
  const dims = ['.hdb', '.plusb', '.sendb', '.bar', '.inp', '.gico', '.mk', '.qi', '.hline', '.toend', '.mic'];
  // 精确白名单（选择器、属性、值全等，只这三条）：单行 .inp 内距 28rpx 0＝问789；.mk 宽 150／.hero.sm .mk 高 150＝吉祥物（10-26 冻结，不动）
  const DIM_OK = ['.bar:not(.multi) .inp|padding|28rpx 0', '.mk|width|150rpx', '.hero.sm .mk|height|150rpx'];
  const dimBad = css => { const badd = [];
  dims.forEach(c => rulesOf(css, c).filter(r => !/\.lite|\.incog|\.narrow/.test(r.sel)).forEach(r => decls(r.body).forEach(([k, v]) => {
    if (!/^(width|height|min-height|max-height|min-width|padding|margin)(-(top|bottom|left|right))?$/.test(k) || (k === 'width' && /\.welcome|seg-ask/.test(r.sel))) return;   // 欢迎区整页宽 686 为既有页边宽
    if ((r.sel === '.bar' && k === 'padding' && v === '4rpx 16rpx') || (r.sel === '.inp' && k === 'margin' && v === '20rpx 0')) return;   // 问205-69：单行外高 96＝4＋(20＋48＋20)＋4 的唯一拆法，4pt 网格成立；仅此两条豁免，其余仍须 8 的倍数
    if (DIM_OK.includes(r.sel + '|' + k + '|' + v)) return;
    v.split(/\s+/).forEach(t => { const m = /^(-?[\d.]+)rpx$/.exec(t); if (m && Math.abs(+m[1]) % 8 !== 0 && +m[1] !== 0) badd.push(r.sel + ' ' + k + ':' + t); });
  }))); return badd; };
  const badd = dimBad(WXSS);
  ok(badd.length === 0, '问173 涉及的尺寸全是 8 的倍数（精确白名单三条：单行 .inp 内距 28rpx 0、.mk 宽 150、.hero.sm .mk 高 150）' + (badd.length ? '：' + badd.join(' | ') : ''));
  ok(dimBad(WXSS + '\n.card .mk{ width:150rpx; }').length > 0 && dimBad(WXSS.rg('.mk{ position:relative; width:150rpx;', '.mk{ position:relative; width:154rpx;')).length > 0 && dimBad(WXSS + '\n.hero .mk{ height:150rpx; }').length > 0 && dimBad(WXSS.rg('padding:28rpx 0;', 'padding:30rpx 0;')).length > 0, '反证：白名单外的 150、白名单项改成 154／30 → 都报红（不扩成范围）');
  // 精确白名单一条：.page.v8 .welcome .hello .hline 首屏大标题 font-size 56rpx／line-height 72rpx（问735 吉祥物放大后的首屏，8 的倍数、合 4pt 网格）；别的类、别的值不放行
  const fsBad = css => { const fs0 = [];
  ['.hline', '.chip', '.cl', '.hdb', '.inp', '.aigen'].forEach(c => rulesOf(css, c).filter(r => !/\.lite|\.incog|\.narrow/.test(r.sel)).forEach(r => decls(r.body).forEach(([k, v]) => { if (k === 'font-size' && ![24, 28, 32, 40].includes(parseFloat(v)) && !(r.sel === '.page.v8 .welcome .hello .hline' && v === '56rpx')) fs0.push(r.sel + ' ' + v); })));
  return fs0; };
  const fs0 = fsBad(WXSS);
  ok(lastEx(WXSS, '.page.v8 .hello .hline', 'line-height') === '56rpx' && lastEx(WXSS, '.page.v8 .welcome .hello .hline', 'font-size') === '56rpx' && lastEx(WXSS, '.page.v8 .welcome .hello .hline', 'line-height') === '72rpx', '.hline 精确：基础行高 56rpx；首屏大标题 56rpx／行高 72rpx（问735）');
  ok(fsBad(WXSS + '\n.chip{ font-size:56rpx; }').length > 0 && fsBad(WXSS.rg('font-size:56rpx; line-height:72rpx', 'font-size:60rpx; line-height:72rpx')).length > 0 && fsBad(WXSS + '\n.page.v8 .hello .hline{ font-size:56rpx; }').length > 0, '反证：别的类 56、首屏标题改 60、别的 .hline 选择器 56 → 都报红');
  rulesOf(WXSS, '.qp').filter(r => /\.quick/.test(r.sel)).forEach(r => decls(r.body).forEach(([k, v]) => { if (k === 'font-size' && ![24, 28, 32, 40].includes(parseFloat(v))) fs0.push(r.sel + ' ' + v); }));
  ok(fs0.length === 0, '字号只用 24／28／32／40' + (fs0.length ? '：' + fs0.join(' | ') : ''));
}
// 去说明性灰字／「·」串
ok(!/常用问题仍然可以点|账面成本层，不是实物批次|与上表一致|文稿 · 点开/.test(WXML), '说明性灰字已删（问189～191）');
// 问439 用户定「撤失败任务入口」（74741f6d3 已撤）：原断言「flRetry 已定义」反转为「失败明细一整套都不存在」（只更严）
const FL_RE = /\bfl(Retry|Open|Close|Load|Err|Rows|Show)\b|\bflrt\b/;
ok(!FL_RE.test(JS) && !FL_RE.test(WXML) && !FL_RE.test(WXSS), 'flRetry 及失败任务入口（flOpen／flClose／flLoad／flErr／flRows／flShow／.flrt）不存在（问439）');
ok(FL_RE.test(JS + '\n flRetry() {}') && FL_RE.test(WXML + '<view bindtap="flOpen"></view>') && FL_RE.test(WXSS + '.flrt{color:red}'), '反证：补回 flRetry／flOpen／.flrt 任一 → 报红');

// 6. 反证：改坏必须报红
{
  const m1b = WXML.rg('<view class="aigen">', '<scroll-view class="quick" scroll-x></scroll-view><view class="aigen">');
  ok(m1b !== WXML && !!checkNoQuick(m1b), '反证：快捷钮节点又出 → 报红');
  const m2 = WXML.rg('wx:if="{{toEnd && msgs.length}}"', 'wx:if="{{toEnd}}"');
  ok(m2 !== WXML && !!checkToend(m2), '反证：空态 .toend 仍出 → 报红');
  const m3 = WXSS.rg(/(\.bar\{ min-height:)96rpx/, '$1200rpx'), m3b = WXSS.rg(/(\.inp\{[^}]*?min-height:)96rpx/, '$1150rpx'), m3c = WXSS.rg(/(\.bar\{ min-height:96rpx;)/, '$1 flex-wrap:wrap;'), m3d = WXSS.rg(/(\.inp\{) flex:1; min-width:0;/, '$1 order:-1; width:100%;');
  ok(m3 !== WXSS && barHeight(m3) > 96, '反证：输入条高 200 → 报红（单行 ≤96）');
  ok(m3b !== WXSS && barHeight(m3b) > 96, '反证：输入区 .inp 撑到 150 → 报红');
  ok(m3c !== WXSS && /flex-wrap/.test(rulesOf(m3c, '.bar').map(r => r.body).join(';')), '反证：.bar 折行（两行式）→ 报红');
  ok(m3d !== WXSS && /order\s*:/.test(rulesOf(m3d, '.inp').map(r => r.body).join(';')), '反证：.inp 改回 order:-1 width:100%（两行式）→ 报红');
  const m4 = WXSS + '\n.hdb{ border-radius:999rpx; background:#fff; }';
  ok(fills(m4, '.hdb').length > 0, '反证：.hdb 重新加胶囊底 → 报红');
  const m5 = WXSS + '\n.chip{ box-shadow:0 0 8rpx #000; }';
  ok(fills(m5, '.chip').length > 0, '反证：.chip 重新加阴影 → 报红');
}
console.log(bad ? '\n❌ d3888 有 ' + bad + ' 处不对' : '\n全绿');
process.exit(bad ? 1 : 0);
