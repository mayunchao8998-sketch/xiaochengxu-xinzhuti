// 问818：流水页筛选胶囊 —— 文字不折行带省略号、客户胶囊限宽、三钮一行等高居中；含反证
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..');
const wxss = fs.readFileSync(R + '/miniprogram/pages/list/index.wxss', 'utf8');
const wxml = fs.readFileSync(R + '/miniprogram/pages/list/index.wxml', 'utf8');
let ok = 0, bad = 0;
const t = (n, c) => { if (c) ok++; else { bad++; console.log('✗ ' + n); } };
const rule = (s, sel) => { const m = s.match(new RegExp('(?:^|\\n)' + sel.replace(/[.]/g, '\\.') + '\\s*\\{([^}]*)\\}')); return m ? m[1] : ''; };
function check(label, x, w) {
  const fct = rule(x, '.fct'), cust = rule(x, '.fchip.fcust'), left = rule(x, '.mleft'), eq = rule(x, '.mpick,.fchip.fbig');
  const r = [];
  r.push(['fct 不折行', /white-space:\s*nowrap/.test(fct)]);
  r.push(['fct 省略号', /text-overflow:\s*ellipsis/.test(fct) && /overflow:\s*hidden/.test(fct) && /min-width:\s*0/.test(fct)]);
  r.push(['客户胶囊限宽', /max-width:\s*\d+rpx/.test(cust)]);
  r.push(['一行不折', /flex-wrap:\s*nowrap/.test(left) && /align-items:\s*center/.test(left)]);
  r.push(['月份与胶囊等高', /height:\s*72rpx/.test(eq)]);
  r.push(['未选值的钮不收缩', /\.fchip\.fbig:not\(\.on\)\{\s*flex-shrink:\s*0/.test(x)]);
  r.push(['客户胶囊挂 fcust', /fchip fbig fcust/.test(w)]);
  r.push(['全部态不带「：全部」', !/\|\|\s*'全部'/.test(w)]);
  return r.map(([n, c]) => [label + n, c]);
}
check('正向：', wxss, wxml).forEach(([n, c]) => t(n, c));
// 反证：改坏任一处必须变红
const inRule = (x, sel, a, b) => { const m = x.match(new RegExp('(?:^|\\n)' + sel.replace(/[.]/g, '\\.') + '\\s*\\{[^}]*\\}')); return m ? x.replace(m[0], m[0].replace(a, b)) : x; };
const muts = [
  ['去掉 nowrap', inRule(wxss, '.fct', 'white-space:nowrap;', ''), wxml, 'fct 不折行'],
  ['去掉省略号', inRule(wxss, '.fct', 'text-overflow:ellipsis;', ''), wxml, 'fct 省略号'],
  ['去掉限宽', wxss.replace('.fchip.fcust{max-width:320rpx;}', '.fchip.fcust{}'), wxml, '客户胶囊限宽'],
  ['允许折行', inRule(wxss, '.mleft', 'flex-wrap:nowrap', 'flex-wrap:wrap'), wxml, '一行不折'],
  ['去掉等高', inRule(wxss, '.mpick,.fchip.fbig', 'height:72rpx;', ''), wxml, '月份与胶囊等高'],
  ['去掉未选值不收缩', wxss.replace('.fchip.fbig:not(.on){flex-shrink:0;}', ''), wxml, '未选值的钮不收缩'],
  ['去掉 fcust', wxss, wxml.replace('fchip fbig fcust', 'fchip fbig'), '客户胶囊挂 fcust'],
  ['恢复「：全部」', wxss, wxml.replace("fCust ? '：' + fCust : ''", "fCust || '全部'"), '全部态不带「：全部」'],
];
muts.forEach(([n, x, w, key]) => {
  const r = check('反证：', x, w).filter(([nn]) => nn === '反证：' + key);
  t('反证「' + n + '」必须变红', r.length === 1 && r[0][1] === false);
});
console.log((bad ? '✗ ' : '✓ ') + 'd6462 问818 筛选胶囊：' + ok + ' 项过，' + bad + ' 项红');
process.exit(bad ? 1 : 0);
