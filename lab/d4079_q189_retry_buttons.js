// -*- coding: utf-8 -*-
// 问205-72（问189/190）：aiexam 错题/详情、aiqc 读失败要有中文文案＋「重试」钮（热区≥88rpx）；撤修反证
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let bad = 0;
const ok = (n, c) => { if (!c) { console.log('✗ ' + n); bad++; } else console.log('  ✅ ' + n); };
const F = ['wrong', 'detail'].map(n => ({ js: 'miniprogram/pages/aiexam/' + n + '.js', wx: 'miniprogram/pages/aiexam/' + n + '.wxml', ss: 'miniprogram/pages/aiexam/' + n + '.wxss' }))
  .concat([{ js: 'miniprogram/pages/aiqc/index.js', wx: 'miniprogram/pages/aiqc/index.wxml', ss: 'miniprogram/pages/aiqc/index.wxss' }]);
function suite(src) {
  const r = []; const t = (k, c) => r.push([k, !!c]);
  F.forEach(f => {
    const js = src[f.js], wx = src[f.wx], ss = src[f.ss];
    t(f.js + ' 有 retry()', /\bretry\(\)\s*\{/.test(js));
    t(f.wx + ' 错误行带重试钮并绑 retry', /class="rty"[^>]*bindtap="retry"|bindtap="retry"[^>]*class="rty"/.test(wx));
    t(f.ss + ' .rty 热区≥88rpx', /\.rty\s*\{[^}]*min-height:\s*88rpx/.test(ss));
    t(f.js + ' 没有「加载失败，下拉重试」英文/泛词', !/加载失败，下拉重试|'[^']*TypeError[^']*'/.test(js.replace(/\/\/.*$/gm, '')));
  });
  t('错题页文案「没读到错题，请重试」', /没读到错题，请重试/.test(src[F[0].js]));
  t('详情页文案「没读到这道题，请重试」', /没读到这道题，请重试/.test(src[F[1].js]));
  return r;
}
const base = {}; F.forEach(f => [f.js, f.wx, f.ss].forEach(p => { base[p] = rd(p); }));
suite(base).forEach(([k, c]) => ok(k, c));
const mut = (p, a, b) => { const s = Object.assign({}, base); s[p] = s[p].replace(a, b); return s; };
ok('反证：错题页删重试钮须红', suite(mut(F[0].wx, 'bindtap="retry"', 'bindtap="x"')).some(x => !x[1]));
ok('反证：详情页热区压小须红', suite(mut(F[1].ss, /min-height:\s*88rpx/, 'min-height:60rpx')).some(x => !x[1]));
ok('反证：aiqc 删 retry 方法须红', suite(mut(F[2].js, /\bretry\(\)\s*\{/, 'retryX() {')).some(x => !x[1]));
console.log((bad ? '✗' : '✓') + ' d4079 失败 ' + bad);
process.exit(bad ? 1 : 0);
