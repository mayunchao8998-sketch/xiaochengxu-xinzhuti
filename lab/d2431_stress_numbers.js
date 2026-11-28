// d2431：压测「数字节点」三项检查（断行/重叠/出框）加「挤字」的钉子。
// A 合成夹具：干净页检查器全空；断行、重叠、出框、挤字各一份坏夹具，必须报出（每项一条反证）。
// B 已提交的压测结果 JSON：18 页 × 2 宽，数字断行/重叠/出框/挤字全 0（scrollWidth 本身不算）。
// 说明：不改检查器的话本演练即证检查器能报；改弱检查器则反证夹具变绿，本演练变红。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const SRC = require('./d2431_numcheck_inject.js').src;
const CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let fails = 0, pass = 0;
function ok(c, m) { if (c) { pass++; console.log('  ok  ' + m); } else { fails++; console.log('  FAIL ' + m); } }
function run(body, tag) {
  const html = '<!doctype html><meta charset=utf-8><style>body{margin:0;font:16px sans-serif}</style>' + body +
    '<pre id=o></pre><script>' + SRC + ';var r=numCheck();document.getElementById("o").textContent="@@"+JSON.stringify(r)+"@@";</script>';
  const f = '/tmp/d2431_' + tag + '.html'; fs.writeFileSync(f, html);
  const r = cp.spawnSync('perl', ['-e', 'alarm 60; exec @ARGV', CH, '--headless=new', '--disable-gpu', '--user-data-dir=/tmp/d2431_ud_' + tag, '--window-size=640,800', '--dump-dom', 'file://' + f], { encoding: 'utf8', maxBuffer: 1 << 24 });
  cp.spawnSync('rm', ['-rf', '/tmp/d2431_ud_' + tag, f]);
  const m = /@@(.*?)@@/s.exec((r.stdout || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
  if (!m) throw new Error('渲染无结果 ' + tag + ' ' + (r.stderr || '').slice(0, 200));
  return JSON.parse(m[1]);
}
console.log('A 合成夹具');
const clean = run('<div style="display:flex;width:400px"><div style="flex:1;white-space:nowrap">12,345.678</div><div style="flex:1;white-space:nowrap">8</div></div><div style="width:300px">某某钢铁贸易有限责任公司山西分公司</div>', 'clean');
ok(clean.n >= 2 && !clean.wrap.length && !clean.overlap.length && !clean.clip.length && !clean.squeeze.length, '干净夹具：数字节点 ' + clean.n + '，四项全空');
const wrap = run('<div style="width:60px;word-break:break-all">12,345,678.90</div>', 'wrap');
ok(wrap.wrap.length >= 1, '反证断行：数字被折成多行时报出 ' + JSON.stringify(wrap.wrap));
const ov = run('<div style="position:relative;height:40px"><span style="position:absolute;left:0;top:0">12,345.678</span><span style="position:absolute;left:30px;top:0">12,345.678</span></div>', 'ov');
ok(ov.overlap.length >= 1, '反证重叠：两个数字节点盒相交时报出 ' + JSON.stringify(ov.overlap));
const clip = run('<div style="width:50px;overflow:hidden"><div style="white-space:nowrap">12,345,678.90</div></div>', 'clip');
ok(clip.clip.length >= 1, '反证出框：数字超出父盒/裁剪祖先时报出 ' + JSON.stringify(clip.clip));
const sq = run('<div style="width:24px;word-break:break-all;font-size:16px">某某钢铁贸易有限公司</div>', 'sq');
ok(sq.squeeze.length >= 1, '反证挤字：名称被挤成一字一行时报出 ' + JSON.stringify(sq.squeeze));
console.log('B 已提交压测结果');
const dir = path.join(__dirname, '..', 'docs', '设计', '间距改前改后-20261017', '间距丁');
const J = JSON.parse(fs.readFileSync(path.join(dir, '压测结果.json'), 'utf8'));
ok(J.length === 18, '压测结果共 ' + J.length + ' 页');
let bad = [];
J.forEach(p => ['320', '430'].forEach(w => { const n = p.res[w] && p.res[w].num; if (!n) bad.push(p.no + '@' + w + ' 无数字检查'); else if (n.wrapN || n.overlapN || n.clipN || n.squeezeN) bad.push(p.no + '@' + w + ' ' + [n.wrapN, n.overlapN, n.clipN, n.squeezeN].join('/')); }));
ok(!bad.length, '18 页 × 2 宽 断行/重叠/出框/挤字全 0 ' + bad.join('; '));
console.log('d2431 ' + (fails ? '红' : '绿') + ' pass=' + pass + ' fail=' + fails);
process.exit(fails ? 1 : 0);
