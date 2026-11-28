// d6470 · 问817 库存批次半屏五条 + 全站 <text> 内不许有换行
// 1 成本层测算金额一行放下（.bgk 不换行）；2 .bgrid/.bpgrid 都是 2 列、列距 16；3 text 内无换行（全站扫描，闻喜库 wxtask/millstock 只报告）；
// 4 售价框占位字为空；5 底部文字「关闭」去掉、只留右上 ✕。每条附反证（内存里改回去必须变红）。
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', 'miniprogram');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d6470】问817 库存批次半屏');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
  const p = path.join(d, e.name);
  return e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(p)) : (p.endsWith('.wxml') ? [p] : []);
});
const frozen = f => /[\\/]pages[\\/](wxtask|millstock)[\\/]/.test(f);
// 找出所有 <text …>…</text>（按嵌套配对），内含换行的返回位置
const scanText = s => {
  const bad = []; const re = /<text\b[^>]*>|<\/text>/g; const st = []; let m;
  const noCmt = s.replace(/<!--[\s\S]*?-->/g, c => c.replace(/[^\n]/g, ' ').replace(/\n/g, '\u0001'));   // 注释内换行不算（占位保长度）
  while ((m = re.exec(noCmt))) {
    if (m[0][1] === '/') { const o = st.pop(); if (o !== undefined && /\n/.test(noCmt.slice(o.end, m.index))) bad.push(s.slice(0, o.at).split('\n').length); }
    else if (!/\/>$/.test(m[0])) st.push({ at: m.index, end: m.index + m[0].length });
  }
  return bad;
};
const scanAll = read => { const hit = [], hitF = []; for (const f of walk(ROOT)) { const r = scanText(read(f)); if (!r.length) continue; (frozen(f) ? hitF : hit).push(path.relative(ROOT, f) + ':' + r.join(',')); } return { hit, hitF }; };
const real = scanAll(f => fs.readFileSync(f, 'utf8'));
ok(real.hit.length === 0, '全站 <text> 开闭标签之间无换行缩进' + (real.hit.length ? '；违反：' + real.hit.join(' ') : ''));
if (real.hitF.length) console.log('  （仅报告，闻喜库冻结不改）' + real.hitF.join(' '));
ok(walk(ROOT).length > 100, '扫描覆盖 wxml ' + walk(ROOT).length + ' 个');
const withBreak = scanAll(f => { const s = fs.readFileSync(f, 'utf8'); return f.endsWith(path.join('inventory', 'index.wxml')) ? s.replace('class="btag {{item.settled ? \'ok\' : \'est\'}}" wx:if="{{seeMoney}}">', m => m + '\n  ') : s; });
ok(withBreak.hit.length > 0, '反证：已结算标签前加回换行 → 全站扫描变红');

const wxml = rd('pages/inventory/index.wxml'), wxss = rd('pages/inventory/index.wxss');
const css = (s, sel) => { const m = s.match(new RegExp('(?:^|\\n)' + sel.replace(/[.]/g, '\\.') + '\\s*\\{([^}]*)\\}')); return m ? m[1] : ''; };
// 1
const c1 = w => /white-space:\s*nowrap/.test(css(w, '.brk'));
ok(c1(wxss), '1 .brk 不换行（成本层测算金额（元）一行）');
ok(!c1(wxss.replace('white-space:nowrap; margin-right:16rpx; }', 'margin-right:16rpx; }')), '1 反证：去掉 nowrap → 变红');
// 2
// 问968：数格改组内六行左标签右数——.brow 为 flex、两端对齐，数字右对齐 tabular-nums，行高 ≥88rpx
const c2 = w => { const b = css(w, '.brow'), v = css(w, '.brv'); return /display:\s*flex/.test(b) && /justify-content:\s*space-between/.test(b) && /min-height:\s*88rpx/.test(b) && /text-align:\s*right/.test(v) && /tabular-nums/.test(v); };
ok(c2(wxss), '2 .brow 左标签右数（flex 两端对齐、行高≥88rpx），.brv 右对齐 tabular-nums');
ok(!c2(wxss.replace('min-height:88rpx; box-sizing', 'min-height:72rpx; box-sizing')), '2 反证：行高改 72 → 变红');
ok(!c2(wxss.replace('text-align:right;', '')), '2 反证：数字不右对齐 → 变红');
ok(!/\.bgc\s*\{/.test(wxss) && !/\.bgrid\s*\{/.test(wxss), '2 旧 .bgc／.bgrid 数格样式已删');
// 3 具体：已结算标签在一行里
const c3 = w => /<text class="btag \{\{item\.settled[^>]*>\{\{item\.settled \? '已结算'[^<\n]*\}\}<\/text>/.test(w);
ok(c3(wxml), '3 inventory 已结算标签的 <text> 写在一行');
ok(!c3(wxml.replace("wx:if=\"{{seeMoney}}\">{{item.settled", "wx:if=\"{{seeMoney}}\">\n {{item.settled")), '3 反证：加回换行 → 变红');
// 4
const c4 = w => /<input[^>]*class="salin"[^>]*placeholder=""/.test(w.replace(/\n\s*/g, ' ')) && !/placeholder="售价"/.test(w);
ok(c4(wxml), '4 售价输入框占位字为空');
ok(!c4(wxml.replace('placeholder=""', 'placeholder="售价"')), '4 反证：占位改回「售价」→ 变红');
// 5
const c5 = w => !/class="sclose"/.test(w) && !/>\s*关闭\s*</.test(w) && /class="sxb"[^>]*aria-label="关闭"/.test(w);
ok(c5(wxml), '5 底部「关闭」文字已去，只留右上 ✕（.sxb）');
ok(!c5(wxml.replace('    </view>\n  </view>\n\n\n  <!-- T3', '      <view class="sclose" bindtap="closeBatch">关闭</view>\n    </view>\n  </view>\n\n\n  <!-- T3')), '5 反证：加回底部「关闭」→ 变红');
console.log(bad ? '\n❌ d6470 有 ' + bad + ' 项失败' : '\n✅ d6470 全部通过'); process.exit(bad ? 1 : 0);
