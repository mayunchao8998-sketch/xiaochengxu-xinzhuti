// d3773 · 遮罩遮挡与半屏滚动静态守卫（用户令「遮罩遮挡，检查其他地方有没有类似问题并修复」「半屏向上滑，滑不上进去」）
// 规矩：底部渐进模糊带高＝anchor＋安全区（页签条默认 anchor 156）；滚动区底部必须让出「带高＋安全区」，最后一行内容在遮罩上沿之上。
// 覆盖：
//   ① 页自带 <fade-blur anchor=N>：该页 .page 底内距 ≥ N（+安全区）；bar 模式交页签条（默认 156）
//   ② （空缺）components/sheet 与页签条为冻结／他人守卫区，只列不改
//   ③ 页签页上的半屏：流水 .dsheet／.xsheet、看板 .ksheet 底内距 ≥ 156rpx＋安全区
//   ④ 半屏滚动区：scroll-view 必须 scroll-y 且有定高上限（max-height/height），不许只写 flex:1;min-height:0；scroll-view 自身不带 catchtouchmove
//   ⑤ 讲解层「出处」芯片图标不是空框
// 反证：内存里把加的内距改回旧值、把定高删掉、把 !hide 去掉、给 scroll-view 加 catchtouchmove，必须红。
// 点名不碰：pages/wxtask；他人在修：pages/report、pages/aiask、components/ocr-tag、pages/ext/fee、pages/f088g/cust（只列不断言）。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const SKIP = /^pages\/(wxtask|report|aiask|ext\/fee|f088g\/cust)\b/;
const MUT = process.env.D3773_MUT || '';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function rd(rel) {
  let s = fs.readFileSync(path.join(MP, rel), 'utf8');
  const sub = (re, to) => { const t = s.replace(re, to); if (t === s) { console.log('  ❌ 反证 ' + MUT + ' 没落地（变异串在 ' + rel + ' 里找不到）＝死探针'); process.exit(1); } s = t; };
  if (MUT === 'M1' && rel === 'pages/list/index.wxss') sub(/(\.xsheet\{[^}]*?)calc\(176rpx/, '$1calc(24rpx');
  if (MUT === 'M2' && rel === 'pages/list/index.wxss') sub(/\.dsc\s*\{\s*min-height:\s*0;\s*max-height:[^;]*;/, '.dsc{min-height:0;');
  if (MUT === 'M4' && rel === 'pages/list/index.wxml') sub('class="xsc" style="flex:0 1 auto;min-height:0"', 'class="xsc" catchtouchmove="noop"');
  if (MUT === 'M6' && rel === 'components/xplain/index.wxss') sub(/\n\s*background:linear-gradient\(rgba\(31,90,92,\.6\)[^\n]*?\}/, ' }');
  if (MUT === 'M7' && rel === 'pages/inventory/index.wxss') sub(/\.slist \{[^}]*\}/, '.slist { flex: 1; min-height: 0; }');
  if (MUT === 'M8' && rel === 'pages/list/index.wxss') sub(/(\.dsheet\{[^}]*?)calc\(176rpx/, '$1calc(96rpx');
  if (MUT === 'M9' && rel === 'pages/saleinvoice/index.wxss') sub('calc(344rpx', 'calc(264rpx');
  return s;
}
const BAND = 156; // 页签条默认带高 rpx（不含安全区）
const bottomOf = v => { // padding 值串 → 底内距 rpx（calc(Nrpx + env…) 取 N；纯 Nrpx 取 N）
  const p = v.trim().replace(/!important/, '').trim();
  const parts = []; let dep = 0, cur = '';
  for (const ch of p) { if (ch === '(') dep++; if (ch === ')') dep--; if (/\s/.test(ch) && !dep) { if (cur) parts.push(cur); cur = ''; } else cur += ch; }
  if (cur) parts.push(cur);
  const b = parts.length === 1 ? parts[0] : parts.length === 2 ? parts[0] : parts[2];
  const m = b.match(/(\d+)rpx/); return m ? Number(m[1]) : null;
};
const safe = v => /env\(safe-area-inset-bottom\)/.test(v);
function padRule(css, selRe) { // 取某选择器规则里 padding(-bottom) 的最后一次写法
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  css = css.replace(/@import\s+[^;]*;/g, '');   // 问1276-03：问1044（64b1e7b0c）起页首有 @import "./icons44.wxss";，不剥掉会黏进首条选择器致 .page 认不出（只修解析，断言一字不松）
  let out = null; const re = /([^{}]+)\{([^}]*)\}/g; let m;
  while ((m = re.exec(css))) {
    if (!selRe.test(m[1].trim())) continue;
    const pb = m[2].match(/padding-bottom\s*:\s*([^;}]+)/), p = m[2].match(/(?:^|[;\s])padding\s*:\s*([^;}]+)/);
    const cur = pb ? { n: bottomOf(pb[1]), safe: safe(pb[1]) } : p ? { n: bottomOf(p[1]), safe: safe(p[1]) } : null;
    if (cur && cur.n !== null) out = cur;
  }
  return out;
}
console.log('【d3773】遮罩遮挡与半屏滚动' + (MUT ? '（反证 ' + MUT + '）' : ''));
// ① 页自带条
const walk = d => fs.readdirSync(path.join(MP, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]);
const pagesWxml = walk('pages').filter(f => f.endsWith('.wxml'));
const skipped = [];
console.log('— ① 页自带 fade-blur：页底内距 ≥ 带高');
pagesWxml.forEach(f => {
  const x = rd(f); const m = x.match(/<fade-blur(?![^>]*\bbar=)[^>]*anchor="(\d+)"/); if (!m) return;
  if (SKIP.test(f)) { skipped.push(f); return; }
  const anchor = Number(m[1]); if (anchor === 0) return;
  const base = f.replace(/\.wxml$/, '');
  const wxss = fs.existsSync(path.join(MP, base + '.wxss')) ? base + '.wxss' : null; if (!wxss) return;
  const css = rd(wxss); const r = padRule(css, /^\.page(\.v\d+)?$/) || padRule(css, /^\.pg$/);
  ok(r && r.n !== null && r.n >= anchor && r.safe, f + ' 带高 ' + anchor + ' / 页底内距 ' + (r ? r.n : '无') + (r && r.safe ? '＋安全区' : ''));
});
console.log('— ①b 页签条 bar 模式（页签条那一层的 anchor）：宿主 .page 底内距 ≥ anchor');
pagesWxml.concat(walk('components').filter(f => f.endsWith('.wxml'))).forEach(f => {
  if (/^pages\/customer\/|^components\/pg-spot\//.test(f)) return; // 客户现货首屏冻结，只列不断言
  const x = rd(f); const m = x.match(/<fade-blur[^>]*\bbar=[^>]*anchor="(\d+)"/); if (!m || SKIP.test(f)) return;
  const wxss = f.replace(/\.wxml$/, '.wxss'); const r = padRule(rd(wxss), /^\.page(\.v\d+)?$/);
  if (!r) return; ok(r.n >= Number(m[1]) && r.safe, f + ' bar 带高 ' + m[1] + ' / 页底内距 ' + r.n + (r.safe ? '＋安全区' : ''));
});
if (skipped.length) console.log('  （他人在修，只列不断言：' + skipped.join('、') + '）');
// ② components/sheet 挂在页签页上的底内距缺口：d3693 守「工作区不碰 components/sheet（归问110-03）」，本鉴只列不改，见交回报告
// ③ 页签页半屏底内距
console.log('— ③ 页签页上的半屏底内距 ≥ ' + BAND + 'rpx＋安全区');
[['pages/list/index.wxss', /^\.dsheet$/, '流水 .dsheet'], ['pages/list/index.wxss', /^\.xsheet$/, '流水 .xsheet（讲解层）'], ['pages/stock/index.wxss', /^\.ksheet$/, '看板 .ksheet（只读断言）']].forEach(([f, re, n]) => {
  const r = padRule(rd(f), re); ok(r && r.n >= BAND && r.safe, n + ' 底内距 ' + (r ? r.n : '无') + (r && r.safe ? '＋安全区' : ''));
});
// ④ 半屏滚动区定高、不被 catchtouchmove 盖住
console.log('— ④ 半屏滚动区：scroll-y＋定高上限，scroll-view 自身不带 catchtouchmove');
function scrollChecks(wxmlRel, wxssRel, tagged) {
  const x = rd(wxmlRel), c = rd(wxssRel);
  const tags = x.match(/<scroll-view[^>]*>/g) || [];
  tagged.forEach(cls => {
    const t = tags.find(t => new RegExp('class="[^"]*\\b' + cls + '\\b').test(t));
    ok(!!t && /\bscroll-y\b/.test(t), wxmlRel + ' .' + cls + ' 是 scroll-y');
    ok(!!t && !/catchtouchmove/.test(t) && !/style="[^"]*flex:1/.test(t), wxmlRel + ' .' + cls + ' 不带 catchtouchmove、不靠 flex:1 撑');
    const re = new RegExp('(^|[}\\s])\\.' + cls + '\\s*\\{[^}]*[{;\\s](max-)?height\\s*:'); ok(re.test(c), wxssRel + ' .' + cls + ' 有 max-height／height');
  });
}
scrollChecks('pages/list/index.wxml', 'pages/list/index.wxss', ['dsc', 'xsc']);
ok(!/<scroll-view[^>]*style="flex:1;min-height:0"/.test(rd('pages/list/index.wxml')), '流水 wxml 不再有只写 flex:1;min-height:0 的 scroll-view');
// 看板 .ksheet／客户 .page 150 属冻结区（d1785⑤、d869 逐字一致），本鉴只列不改，见交回报告
ok(/\.slist \{[^}]*max-height:/.test(rd('pages/inventory/index.wxss')), '库存 .slist 有 max-height');
ok(/\.sheet-sc\{[^}]*max-height:/.test(rd('components/sheet/index.wxss')) && /<scroll-view scroll-y class="sheet-sc">/.test(rd('components/sheet/index.wxml')), 'components/sheet 的 .sheet-sc 有 max-height、scroll-y、无 catchtouchmove');
ok(/\.acf-list\{[^}]*max-height:/.test(rd('components/ai-confirm/index.wxss')), 'ai-confirm 的 .acf-list 有 max-height');
// ⑤ 出处图标
console.log('— ⑤ 出处芯片图标');
ok(/\.xp-docico\{[^}]*background:linear-gradient/.test(rd('components/xplain/index.wxss')), '⑤ .xp-docico 有字线，不是空框');
// 闻喜库零改动（只确认本鉴不读它）
console.log('— 冻结：pages/wxtask 本鉴不读、不改（git diff 另验）');
if (bad) { console.log('\n❌ d3773 有 ' + bad + ' 处不对'); process.exit(1); }
console.log('\n✅ d3773 全过');
