// 问001 K 系列青瓷落地演练公共件：按「选择器＋必含声明」找规则，撤修＝把命中规则整条删掉后同一判断必须转红。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const read = f => fs.readFileSync(path.join(MP, f), 'utf8');
function rules(s) { const out = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m; while ((m = re.exec(s))) out.push({ sels: m[1].replace(/\/\*[\s\S]*?\*\//g, '').split(',').map(x => x.trim()), body: m[2], text: m[0] }); return out; }
const hit = (s, sel, needles) => rules(s).filter(r => r.sels.includes(sel) && needles.every(n => r.body.includes(n)));
function ruleSpec(f, sel, needles, msg) {
  return { msg: msg || `${f} ${sel} 含 ${needles.join(' ｜ ')}`, f, test: s => hit(s, sel, needles).length > 0, mut: s => { let o = s; for (const r of hit(s, sel, needles)) o = o.split(r.text).join(''); return o; } };
}
function textSpec(f, re, msg) { return { msg, f, test: s => re.test(s), mut: s => s.replace(re, '') }; }
function main(name, specs, extra) {
  let fail = 0; const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { fail++; console.log('  ✗ ' + m); } };
  for (const sp of specs) ok(sp.test(read(sp.f)), sp.msg);
  if (extra) extra(ok);
  console.log('\n══ 反证（撤修）══');
  for (const sp of specs) { const s = read(sp.f); const m = sp.mut(s); ok(m !== s && !sp.test(m), '撤修后转红：' + sp.msg); }
  console.log(fail ? `❌ ${name} 有 ${fail} 处失败` : `✅ ${name} 全过`);
  process.exit(fail ? 1 : 0);
}
module.exports = { ROOT, MP, read, rules, hit, ruleSpec, textSpec, main, cp };
