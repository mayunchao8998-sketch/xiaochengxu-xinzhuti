// d1310 · Codex 0003 §二第 6 项（P083 中性半屏）：非冻结新版页的 <sheet> 一律显式 neutral（并把本页 lite 传进去，降级帧才认得）；
//   全局默认不改（components/sheet 的 neutral 默认仍 false），冻结宿主（pages/stock、pages/customer、components/pg-spot）一个字不加。
// 判据：
//   n1 组件默认 neutral=false 不动（不连带冻结旧宿主）
//   n2 每个非冻结宿主的 <sheet> 都写 neutral="{{true}}"
//   n3 每个非冻结宿主的 <sheet> 都写 lite="{{lite}}"
//   n4 冻结宿主的 <sheet> 不带 neutral / lite（保持原样）
//   n5 宿主名单打印出来（回报用）
// 跑法：node lab/d1310_sheet_neutral_hosts.js
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const FROZEN = ['pages/stock/', 'pages/customer/', 'pages/wxtask/', 'pages/millstock/', 'components/pg-spot/'];
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function walk(d, out) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (f === 'node_modules') continue; if (fs.statSync(p).isDirectory()) walk(p, out); else if (f.endsWith('.wxml')) out.push(p); } return out; }
const tags = [];
for (const f of walk(MP, [])) {
  const rel = path.relative(MP, f).split(path.sep).join('/');
  const src = fs.readFileSync(f, 'utf8').replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, ' '));
  const re = /<sheet\b[^>]*>/g; let m;
  while ((m = re.exec(src))) tags.push({ rel: rel, line: src.slice(0, m.index).split('\n').length, tag: m[0], frozen: FROZEN.some(x => rel.startsWith(x)) });
}
const sjs = fs.readFileSync(path.join(MP, 'components/sheet/index.js'), 'utf8');
ok(/neutral:\s*\{\s*type:\s*Boolean,\s*value:\s*false\s*\}/.test(sjs), 'n1 组件默认 neutral 仍为 false（全局默认不改）');
const live = tags.filter(t => !t.frozen), fz = tags.filter(t => t.frozen);
const noN = live.filter(t => !/\bneutral="\{\{true\}\}"/.test(t.tag));
ok(live.length > 0 && noN.length === 0, 'n2 非冻结宿主 ' + live.length + ' 处全部显式 neutral' + (noN.length ? '（缺 ' + noN.length + '：' + noN.slice(0, 6).map(t => t.rel + ':' + t.line).join('，') + '）' : ''));
const noL = live.filter(t => !/\blite="\{\{lite\}\}"/.test(t.tag));
ok(noL.length === 0, 'n3 非冻结宿主全部传 lite' + (noL.length ? '（缺 ' + noL.length + '：' + noL.slice(0, 6).map(t => t.rel + ':' + t.line).join('，') + '）' : ''));
const fzBad = fz.filter(t => /\bneutral=|\blite=/.test(t.tag));
ok(fz.length > 0 && fzBad.length === 0, 'n4 冻结宿主 ' + fz.length + ' 处未加 neutral/lite' + (fzBad.length ? '（误加：' + fzBad.map(t => t.rel + ':' + t.line).join('，') + '）' : ''));
const hosts = {}; live.forEach(t => { hosts[t.rel] = (hosts[t.rel] || 0) + 1; });
console.log('  宿主（非冻结）：' + Object.keys(hosts).sort().map(k => k.replace(/\/index\.wxml$/, '').replace(/\.wxml$/, '') + '×' + hosts[k]).join('，'));
console.log('  冻结单列：' + fz.map(t => t.rel + ':' + t.line).join('，'));
console.log(bad ? '\n❌ d1310 ' + bad + ' 项不通过' : '\n✅ d1310 全部通过');
process.exit(bad ? 1 : 0);
