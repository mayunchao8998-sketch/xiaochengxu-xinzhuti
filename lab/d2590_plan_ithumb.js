// 演练 d2590 · 问078/079 同类：plan 与 pg-plan 的银行流水小图（pp-ithumb）
// 加载中青瓷加深（≤.45）加描边；失败琥珀、「失败」两字不折行；不许灰底。
const { rd, rule, ok, done, tealMax, greyBlock } = require('./d2590_lib');
for (const f of ['pages/plan/index', 'pages/add-tool/pg-plan/index']) {
  console.log('\n── ' + f);
  const css = rd(f + '.wxss'), wx = rd(f + '.wxml');
  const t = rule(css, '.pp-ithumb'), b = rule(css, '.pp-bad.pp-ithumb');
  ok(tealMax(t) === 0.45, '小图青瓷最深 .45（不超 .45）');
  ok(/box-shadow:var\(--sh-glass\),var\(--sh-ring\)/.test(t), '小图带描边（问113-G：2rpx 青瓷描边归 --sh-ring）');
  ok(!greyBlock(t), '小图无灰底');
  ok(/rgba\(214,168,76,\.40\)/.test(b) && /color:var\(--red-11\)/.test(b), '失败块琥珀染色、失败字红 --red-11（问1143 颜色规范，原 --warnfg）');
  ok(/white-space:\s*nowrap/.test(b) && /font-size:\s*var\(--fs-1\)/.test(b), '失败字不折行、字号 24rpx（--fs-1）');
  ok(/pp-ithumb pp-bad[^>]*>失败</.test(wx) && !/pp-ithumb pp-bad[^>]*>加载失败</.test(wx), '小图失败字只写「失败」');
  // 撤修反证
  ok(!(tealMax(t.replace(/\.45/g, '.34').replace(/\.32/g, '.17')) === 0.45), '反证：加深撤回后最深变回 .34，断言变红');
  ok(!(/rgba\(214,168,76,\.40\)/.test(b.replace(/214,168,76/g, '92,170,172'))), '反证：失败块改回青瓷后琥珀断言变红');
  ok(!/nowrap/.test(b.replace('white-space:nowrap', '')), '反证：去掉 nowrap 后不折行断言变红');
}
done('d2590');
