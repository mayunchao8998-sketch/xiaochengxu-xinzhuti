// d6450 · 问814 全站 textarea（闻喜库 wxtask、millstock 除外）都带 disable-default-padding
// 原因：iOS 真机 textarea 自带内距，字比旁边按钮中线偏低，开发者工具看不出来
// 反证：去掉任意一个 → 必须变红（内存里模拟，不改文件）
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', 'miniprogram');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d6450】问814 textarea 去默认内距');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
  const p = path.join(d, e.name);
  return e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(p)) : (p.endsWith('.wxml') ? [p] : []);
});
const frozen = f => /[\\/]pages[\\/](wxtask|millstock)[\\/]/.test(f);
const scan = read => {
  const miss = []; let n = 0;
  for (const f of walk(ROOT)) {
    if (frozen(f)) continue;
    const tags = read(f).match(/<textarea\b[^>]*>/g) || [];
    tags.forEach(t => { n++; if (!/disable-default-padding/.test(t)) miss.push(path.relative(ROOT, f)); });
  }
  return { n, miss };
};
const r = scan(f => fs.readFileSync(f, 'utf8'));
ok(r.n >= 21, '全站 textarea 共 ' + r.n + ' 个（闻喜库除外）');   // 问1184-03：下限 28→21＝原数减去问1184-02 删掉的 pages/unitstock（detail 5＋fixes 3）与 pages/ext/plan（1）共 9 个 textarea 的当前实数，以后不得再少
ok(r.miss.length === 0, '全部带 disable-default-padding' + (r.miss.length ? '；缺：' + r.miss.join(',') : ''));
ok(/<textarea[^>]*id="qa-inp"[^>]*disable-default-padding|<textarea[^>]*disable-default-padding[^>]*id="qa-inp"/.test(fs.readFileSync(path.join(ROOT, 'pages/aiask/index.wxml'), 'utf8')), '问AI 输入条 #qa-inp 带 disable-default-padding');
// 反证：对每个文件各去掉第一个 → 都得变红
let all = true; const files = walk(ROOT).filter(f => !frozen(f) && /<textarea\b/.test(fs.readFileSync(f, 'utf8')));
for (const target of files) {
  const x = scan(f => { const s = fs.readFileSync(f, 'utf8'); return f === target ? s.replace(/<textarea\b[^>]*>/, t => t.replace(/\s*disable-default-padding(="[^"]*"|=\{\{[^}]*\}\})?/, '')) : s; });
  if (x.miss.length === 0) { all = false; console.log('    未变红：' + target); }
}
ok(all, '反证：任一文件去掉一个 disable-default-padding 都变红（' + files.length + ' 个文件）');
console.log(bad ? '\n❌ d6450 有 ' + bad + ' 处红' : '\n✅ d6450 全绿'); process.exit(bad ? 1 : 0);
