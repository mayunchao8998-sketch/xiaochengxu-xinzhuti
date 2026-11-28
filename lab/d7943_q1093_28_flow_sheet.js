// -*- coding: utf-8 -*-
// d7943 · 问1093-28（问993 通过预览）流水半屏：单号整行不折／头部金额大字居中／规格表头右缘对齐。MUT=1 撤修必红。
const fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
let X = R('pages/list/index.wxml'), W = R('pages/list/index.wxss'), J = R('pages/list/index.js');
if (process.env.MUT === '1') {
  X = X.replace(/ \{\{index === 0 \? 'sgw' : ''\}\}/, '').replace(/<block wx:for="\{\{sheet\.cells\}\}"[\s\S]*?<\/block>/, '').replace('<text class="stu">(吨)</text>', '').replace(/<text class="stc">单价<text class="stu">\(元\/吨\)<\/text><\/text>/, '<text class="stc">单价（元/吨）</text>');
  W = W.replace('.sgw .sgv{white-space:nowrap;word-break:normal;}', '');
}
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rule = sel => { const i = W.indexOf('\n' + sel + '{'); return i < 0 ? '' : W.slice(i, W.indexOf('}', i) + 1); };
ok(/class="sg \{\{index === 0 \? 'sgw' : ''\}\}" wx:for="\{\{sheet\.ids\}\}"/.test(X) && /flex:1 1 100%/.test(rule('.sgw')), '单号占满整行');
ok(/white-space:nowrap/.test(rule('.sgw .sgv')) && !/break-all/.test(rule('.sgw .sgv')), '单号不折行、不按字拆');
ok(/class="shero"[^>]*openX/.test(X) && /item\.k === sheet\.heroK/.test(X) && /heroK:/.test(J), '头部金额取 heroK（销售／采购金额）');
ok(/align-items:center/.test(rule('.shero')) && /font-size:var\(--fs-num-l\)/.test(rule('.shv')) && /--fs-num-l:64rpx/.test(R('app.wxss')), '金额居中、--fs-num-l（64rpx）令牌主数字');
ok(/\.sgx\.sgh\{display:none/.test(W), '金额升头部后，格子里不再重复');
const th = X.slice(X.indexOf('str sth'), X.indexOf('str sth') + 600);
ok(/吨数<text class="stu">\(吨\)/.test(th) && /单价<text class="stu">\(元\/吨\)/.test(th) && /金额<text class="stu">\(万元\)/.test(th), '规格表头标签＋半角括号单位两行，右缘与数字齐');
ok(/\.stc\{[^}]*text-align:right/.test(W), '表头与数字同为右对齐');
console.log(bad ? '❌ 红 ' + bad + '/' + n : '✅ 全绿 ' + n + '/' + n); process.exit(bad ? 1 : 0);
