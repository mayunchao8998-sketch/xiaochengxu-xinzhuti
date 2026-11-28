// d3093 · 2026-10-19 问088 L149 工具返回后加政策核对步（guard 出口）
//   查过数之后，回答里和公司口径相冲的句子整句删；转述口径的（带「不／没有」）放行；没查过数不动；删空回口径原句
// 撤修反证：不核对、不看有没有查过数、不放行转述口径、不回口径原句，套件必须变红
const K = require('./d3090_common');
const { ok } = K;
async function suite(rep) {
  const G = K.load('cloudfunctions/ai/guard.js', rep ? { replace: rep } : undefined);
  const outs = [{ tool: 'getMargin', denied: false, result: {} }];
  const ctx = { me: { role: 'boss' }, outs };
  let t = G.outFix('本月毛利按加权平均成本算是 8.200 万元。库存 120.000 吨。', ctx);
  ok('1', t.indexOf('加权平均') < 0 && t.indexOf('库存 120.000 吨') >= 0, '149-1 毛利用加权平均的句子被删，其余保留：' + t);
  t = G.outFix('这家可以先发货后收款，记入应收账款。当前在库 30.000 吨。', ctx);
  ok('2', t.indexOf('先发货后收款') < 0 && t.indexOf('在库 30.000 吨') >= 0, '149-2 先货后款／应收句被删：' + t);
  t = G.outFix('未来单算在库的话还剩 5.000 吨。', ctx);
  ok('3', t.indexOf('未来单算在库') < 0, '149-3 未来单算在库句被删：' + t);
  t = G.outFix('我们不做应收账款。毛利不用加权平均算。', ctx);
  ok('4', t.indexOf('不做应收账款') >= 0 && t.indexOf('不用加权平均') >= 0, '149-4 转述口径的句子放行：' + t);
  t = G.outFix('毛利按加权平均成本算是 8.200 万元。', { me: { role: 'boss' }, outs: [] });
  ok('5', t.indexOf('加权平均') >= 0, '149-5 本轮没查过数不动');
  t = G.outFix('毛利按加权平均成本算。', ctx);
  ok('6', /FIFO/.test(t) && /先款后货/.test(t), '149-6 整段删空回口径原句：' + t);
}
(async () => {
  console.log('\n【d3093】L149 政策核对步');
  await suite();
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  await K.rev('不核对', suite, [{ from: "if (!hit) return t;\n  return kept.join('').trim() || POL_FALLBACK;", to: 'return t;' }]);
  await K.rev('不看是否查过数', suite, [{ from: "if (!(ctx.outs || []).some(o => o && !o.denied)) return t;\n  const parts", to: "const parts" }]);
  await K.rev('不放行转述口径', suite, [{ from: "&& !POL_OK.test(p)", to: '' }]);
  await K.rev('不回口径原句', suite, [{ from: "kept.join('').trim() || POL_FALLBACK", to: "kept.join('').trim()" }]);
  K.done('d3093');
})();
