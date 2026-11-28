// -*- coding: utf-8 -*-
// 问197-10 晨会总览直答：纯函数 morning。判据：按岗位出清单；白名单外的项不出；被拒/报错/空项整项省；不用「·」；工具文本原样不改数；反证。
const path = require('path');
const M = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'morning.js'));
let n = 0, okc = 0;
const ok = (c, m) => { n++; if (c) okc++; console.log((c ? '  ✅ ' : '  ❌ ') + m); };
const T = (s) => ({ text: s });
function run(X) {
  ok(X.wants('晨会总览') && X.wants('早上情况汇报') && !X.wants('帮我写一个很长很长很长的晨会发言稿给大家看看') && !X.wants('库存多少'), '问法识别：短句才接，写稿/别的不接');
  ok(X.plan('guest', ['getStock']) === null && X.plan('nobody', ['getStock']) === null, '客户与无清单岗位不出总览');
  const keeperAll = ['getArrivals', 'getStock', 'getMargin', 'getApprovals'];
  const pk = X.plan('keeper', keeperAll);
  ok(pk && pk.map(x => x[1]).join() === 'getArrivals,getStock', '库管只有到货与库存，不含毛利/审批');
  const pb = X.plan('boss', ['getApprovals', 'getMargin', 'getStock']);
  ok(pb.map(x => x[1]).join() === 'getApprovals,getMargin,getStock', '领导清单按白名单裁剪且保序');
  const r = X.compose('boss', ['getApprovals', 'getMargin', 'getStock'], {
    getApprovals: T('待批 3 单'), getMargin: T('本月毛利 12.345 万元 · FIFO'), getStock: { error: '没有权限' }
  });
  ok(r && r.shown.join() === 'getApprovals,getMargin' && r.dropped.join() === 'getStock', '被拒的库存整项省，不写「暂无」');
  ok(r && /待我审批\n待批 3 单/.test(r.text) && /毛利（FIFO）\n本月毛利 12\.345 万元/.test(r.text), '标签在上、工具原文在下，数字一字不改');
  ok(r && !/ · /.test(r.text), '不用「·」串数字');
  ok(X.compose('boss', ['getStock'], { getStock: { denied: true } }) === null, '全无可用项返回 null，回落原流程');
  ok(X.compose('boss', ['getStock'], {}) === null, '没取到数返回 null');
}
run(M);
// 反证：把 usable 换成放行一切，则被拒项会混进总览，断言应红
const X2 = Object.assign({}, M, { compose: (role, allowed, results) => {
  const p = M.plan(role, allowed); if (!p) return null;
  const sh = [], dr = [], b = [];
  p.forEach(x => { const r = results && results[x[1]]; if (r) { sh.push(x[1]); b.push(x[0] + '\n' + (r.text || JSON.stringify(r))); } else dr.push(x[1]); });
  return sh.length ? { text: b.join('\n\n'), shown: sh, dropped: dr } : null; } });
const keep = [n, okc]; const lg = console.log; let red = 0; console.log = s => { if (/❌/.test(s)) red++; };
run(X2); console.log = lg; n = keep[0]; okc = keep[1];
ok(red > 0, '反证：放行被拒项后断言变红（' + red + ' 项）');
console.log('\n共 ' + n + ' 项，通过 ' + okc + '，失败 ' + (n - okc));
process.exit(n === okc ? 0 : 1);
