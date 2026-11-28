// d2128 看板「今日进出」车流块已删（2026-10-16 用户：「圈住的，删掉。整个小程序」）
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'miniprogram');
let bad = 0;
function walk(d) {
  for (const n of fs.readdirSync(d)) {
    const f = path.join(d, n), st = fs.statSync(f);
    if (st.isDirectory()) { if (n !== 'node_modules') walk(f); continue; }
    if (!/\.wxml$/.test(n)) continue;
    const s = fs.readFileSync(f, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    if (/class="lanewrap|今日暂无进库|今日暂无出库|>今日进出</.test(s)) { console.log('✗ 仍有今日进出：' + path.relative(root, f)); bad++; }
  }
}
walk(root);
// 反证：把块塞回去应当被抓到
const probe = '<view class="lanewrap"><view class="glabel">今日进出</view></view>';
const caught = /class="lanewrap|>今日进出</.test(probe);
if (!caught) { console.log('✗ 反证没抓到'); bad++; }
console.log(bad ? '失败 ' + bad : '全部通过 2');
process.exit(bad ? 1 : 0);
