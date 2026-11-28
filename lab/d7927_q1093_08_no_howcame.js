// 问1093-08（问897，用户 11-11 原话「但凡有这个怎么来的这个提示，全部删除」）：全站不再渲染「怎么来的」小标题和等式条；「为什么」「出处」段照留。
// MUT=1：把一处删掉的渲染放回去，应变红（撤修反证）。
const fs = require('fs'), path = require('path');
let bad = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MUT = process.env.MUT === '1';
const mp = path.join(__dirname, '..', 'miniprogram/');
const rd = f => fs.readFileSync(mp + f, 'utf8');
const strip = s => s.replace(/<!--[\s\S]*?-->/g, '');
const walk = (d, o) => { fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p, o); } else if (/\.wxml$/.test(e.name)) o.push(p); }); return o; };
console.log('\n【d7927】问1093-08 删「怎么来的」' + (MUT ? '（反证）' : ''));
let files = walk(mp, []);
let hit = [];
files.forEach(f => { let s = strip(fs.readFileSync(f, 'utf8')); if (MUT && /components\/xplain\/index\.wxml$/.test(f)) s += '<view class="xp-k">怎么来的</view>'; if (/怎么来的/.test(s) || /part="how"/.test(s) || /part === 'how'/.test(s) || /class="xp-eq/.test(s)) hit.push(path.relative(mp, f)); });
ok(hit.length === 0, '全部 wxml（去注释）不出现「怎么来的」、part how、等式条' + (hit.length ? '：' + hit.join('、') : ''));
const rep = strip(rd('pages/report/index.wxml'));
ok(!/\{\{dt\.line\}\}/.test(rep) && /dt\.seg1/.test(rep) && /为什么/.test(rep), '经营报告半屏：「怎么来的」行没了，数格与「为什么」在');
const xp = rd('components/xplain/index.wxml');
ok(/part === 'why' && ws/.test(xp) && /part === 'why' && src/.test(xp) && /出处/.test(xp), 'xplain：「为什么」「出处」照留');
['pages/list/index.wxml', 'pages/list-tool/index.wxml'].forEach(f => ok(/<xplain part="why"/.test(rd(f)) && !/\{\{ex\.how\}\}/.test(strip(rd(f))), f + '：为什么在、ex.how 不渲染'));
ok(!/怎么来的/.test(strip(rd('components/xsheet/index.wxml'))) && /part="why"/.test(rd('components/xsheet/index.wxml')), 'xsheet（detail、stock、monthtrial、losspending 用）：只留为什么');
console.log(bad ? '\n❌ d7927 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ d7927 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
