// d1637 · E13c 条5（inventory）：首屏深块内容靠左（23-inventory 主页定稿；原为居中）。渲染器不画 flex 居中，所以同时核样式与展开页
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand.js');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const css = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/inventory/index.wxss'), 'utf8');
const rule = sel => { const m = css.match(new RegExp('(?:^|\\n)' + sel.replace(/\./g, '\\.') + '\\s*\\{([^}]*)\\}')); return m ? m[1] : ''; };
ok(/text-align:\s*left/.test(rule('.ht')), '.ht 靠左');
ok(/text-align:\s*left/.test(rule('.hv')), '.hv（在库合计大数）靠左');
ok(/justify-content:flex-start/.test(rule('.hgrid')), '.hgrid（库存占用／规格）从左起排');
ok(/align-items:flex-start/.test(rule('.hgc')), '.hgc 格内左对齐');
ok(/text-align:left/.test(rule('.hsub')), '.hsub 靠左');
ok(!/text-align:\s*center/.test(rule('.hv') + rule('.ht') + rule('.hsub')), '深块三处不再 text-align:center');
const d = JSON.parse(fs.readFileSync(path.join(__dirname, 'render_out/ai_t/_data/p23n_inventory.json'), 'utf8'));
ok(/class="hero"/.test(pageHtml(d.page, d.data)), '展开页仍有深块');
console.log(bad ? '❌ d1637 失败 ' + bad + ' 项' : '✅ d1637 全部通过'); process.exit(bad ? 1 : 0);
