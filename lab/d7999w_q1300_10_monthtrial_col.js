// -*- coding: utf-8 -*-
// d7999w · 问1300-10：月末试结表项目列定宽＋省略，金额／日期列右对齐；去掉省略须红。
const fs = require('fs'), path = require('path');
const P = path.join(__dirname, '..', 'miniprogram/pages/monthtrial/index.wxss');
const css = fs.readFileSync(P, 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rule = (src, sel) => { const m = src.match(new RegExp('(^|\\n)' + sel.replace('.', '\\.') + '\\{([^}]*)\\}')); return m ? m[2] : ''; };
function check(src, tag) {
  const c0 = rule(src, '.c0'), c1 = rule(src, '.c1');
  return [
    [/flex:0 0 160rpx/.test(c0) && /width:160rpx/.test(c0), tag + '项目列定宽 160rpx 不伸缩'],
    [/overflow:hidden/.test(c0) && /text-overflow:ellipsis/.test(c0) && /white-space:nowrap/.test(c0), tag + '项目列单行、溢出省略'],
    [/text-align:right/.test(c1) && /width:208rpx/.test(c1), tag + '日期、金额列定宽右对齐'],
  ];
}
console.log('\n【d7999w 问1300-10 月末试结项目列】');
check(css, '').forEach(x => ok(x[0], x[1]));
const wxml = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/monthtrial/index.wxml'), 'utf8');
ok(/class="c0">\{\{item\.name\}\}/.test(wxml), '项目名用 c0 列');
['overflow:hidden;', 'text-overflow:ellipsis;', 'width:160rpx;'].forEach(f => {
  const m = css.replace(rule(css, '.c0'), rule(css, '.c0').split(f).join(''));
  ok(check(m, '').some(x => !x[0]), '反证：去掉 ' + f + ' 后变红');
});
console.log(bad ? '\n✗ d7999w 有失败 ' + bad : '\n✓ d7999w 全部通过'); process.exit(bad ? 1 : 0);
