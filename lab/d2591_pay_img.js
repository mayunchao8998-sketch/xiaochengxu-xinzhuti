// 演练 d2591 · 问079 同类：客户银行流水上传小图（pp-tw / pp-img）
// 加载中青瓷玻璃加图标；失败外层不染色、内层琥珀「加载失败」；不许灰底。
const { rd, rule, ok, done, tealMax, hasFileIcon, greyBlock } = require('./d2590_lib');
for (const f of ['pages/plan/index', 'pages/add-tool/pg-plan/index']) {
  console.log('\n── ' + f);
  const css = rd(f + '.wxss'), wx = rd(f + '.wxml');
  const tw = rule(css, '.pp-tw'), img = rule(css, '.pp-img'), ov = rule(css, '.pp-badover'), bad = rule(css, '.pp-tw.bad');
  const bf = rule(css, '.pp-tw::before');
  ok(/rgba\(92,170,172,\.34\)/.test(tw) && tealMax(tw) <= 0.45, '外层青瓷玻璃（≤.45）');
  ok(!greyBlock(tw) && !greyBlock(img) && !greyBlock(ov), '外层、图、失败块无灰底');
  ok(hasFileIcon(bf) && /z-index:\s*-1/.test(bf), '加载中线性文件图标（z-index -1 垫在图下）');
  ok(/background:\s*none/.test(bad) && /display:\s*none/.test(rule(css, '.pp-tw.bad::before')), '失败时外层不染色、图标收起（避免青琥珀叠成橄榄色）');
  ok(/rgba\(214,168,76,\.40\)/.test(ov) && /var\(--warnfg\)/.test(ov), '失败块琥珀');
  ok(/pp-tw \{\{imgErr\['p' \+ i\] \? 'bad' : ''\}\}/.test(wx), 'wxml 失败时给外层加 bad');
  ok(/pp-badover" wx:if="\{\{imgErr\['p' \+ i\]\}\}">加载失败</.test(wx) && !/图片加载失败/.test(wx), '失败字「加载失败」');
  ok(!(!greyBlock(tw.replace('rgba(92,170,172,.34)', '#EDE8E0') + 'background:#EDE8E0')), '反证：外层改回 #EDE8E0 灰底后断言变红');
  ok(!hasFileIcon(bf.replace(/var\(--cel-ink\)/g, '')), '反证：去掉图标色后图标断言变红');
}
done('d2591');
