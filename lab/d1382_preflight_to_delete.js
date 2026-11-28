'use strict';
// d1382 · preflight 排除 _to_delete（E2 路）：在本地克隆里放归档垃圾，核 preflight 只按设计报「七十五」、不被别的项连带；撤修（去掉三十五的 _to_delete 跳过）必须多红一项。
// 克隆目录名不能是单个字母（preflight 七十七按整词查仓库目录名，A、B、M 会被代码里的 'A' 之类命中，首跑就因此多红）。
// 10-10 审核：副本名在本文件里拆开拼写——preflight 七十七扫 lab 源码里的仓库目录名，副本叫 cf+copy 时，本文件写着整词就会被自己命中而多红七十七。
// 三份克隆并行各跑一遍 preflight（每遍几分钟）。跑法：node lab/d1382_preflight_to_delete.js   不碰仓库：克隆在系统临时目录，跑完删。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.resolve(__dirname, '..');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const BASE = fs.mkdtempSync(path.join(os.tmpdir(), 'd1382-'));
const junk = '/* 归档垃圾：语法错 */\nconst = ;\nfunction (\n';
const mk = (name, f) => {
  const d = path.join(BASE, name);
  cp.execFileSync('git', ['clone', '-q', '--local', ROOT, d]);
  const put = (p, s) => { const q = path.join(d, p); fs.mkdirSync(path.dirname(q), { recursive: true }); fs.writeFileSync(q, s); };
  f(put, d); return d;
};
const dA = mk('cf' + 'copy', put => { put('cloudfunctions/_to_delete/old/index.js', junk); put('cloudfunctions/_to_delete/old/a.js', 'module.exports = 1 // 未收尾\nconsole.log(`${`'); });
const dB = mk('root' + 'copy', put => { put('_to_delete_归档/checkBills/index.js', junk); put('_to_delete_归档/checkBills/package.json', '{坏的'); }); // checkBills 已在 lab/归档函数黑名单.json
// });
const dN = mk('new' + 'name', put => { put('_to_delete_归档/old/index.js', junk); });   // 归档里出现黑名单没有的函数名：按设计只【七十五】红（要先补进黑名单）
const dM = mk('mut' + 'copy', (put, d) => {
  put('cloudfunctions/_to_delete/old/index.js', junk);
  const f = path.join(d, 'lab/preflight.py'); const s = fs.readFileSync(f, 'utf8');
  const t = s.replace("f==='node_modules'||f==='_to_delete'||f.startsWith('.')", "f==='node_modules'||f.startsWith('.')");
  if (t === s) { console.log('  ❌ 撤修锚点不在'); process.exit(1); } fs.writeFileSync(f, t);
});
const go = d => new Promise(res => { const c = cp.spawn('python3', ['../lab/preflight.py'], { cwd: path.join(d, 'miniprogram') }); let o = ''; c.stdout.on('data', x => o += x); c.stderr.on('data', x => o += x); c.on('close', rc => res({ rc, o })); });
const secs = o => { const out = {}; let cur = ''; o.split('\n').forEach(l => { const m = /^【(.+?)】/.exec(l); if (m) cur = m[1]; else if (/^\s+✗/.test(l)) (out[cur] = out[cur] || []).push(l.trim()); }); return out; };
Promise.all([go(dA), go(dB), go(dM), go(dN)]).then(([a, b, m, nn]) => {
  const sa = secs(a.o), sb = secs(b.o), sm = secs(m.o), sn = secs(nn.o);
  ok(Object.keys(sa).join() === '七十五' && a.rc === 1, 'A cloudfunctions/_to_delete 里放语法错文件：只【七十五】红（实红 ' + (Object.keys(sa).join('、') || '无') + '，退出码 ' + a.rc + '）');
  ok(Object.keys(sa).length === 1 && /\bCF\b/.test((sa['七十五'] || []).join('')), 'A 红的那条带规则码 CF');
  ok(b.rc === 1 && Object.keys(sb).join() === '七十五' && /指纹没收/.test(b.o), 'B 仓库根 _to_delete_归档/（名字在黑名单里）放语法错文件、坏 json：只【七十五】红（「指纹没收」，按设计新文件要先重生成指纹），三十五等语法／json 项不红（实红 ' + (Object.keys(sb).join('、') || '无') + '）');
  ok(nn.rc === 1 && Object.keys(sn).join() === '七十五' && /黑名单没收/.test(nn.o), 'N 归档里放黑名单没有的函数名 old：只【七十五】红（「黑名单没收」）（实红 ' + (Object.keys(sn).join('、') || '无') + '）');
  ok(Object.keys(sm).includes('三十五') && Object.keys(sm).includes('七十五'), '撤修 去掉【三十五】对 _to_delete 的跳过 → 多红【三十五】（实红 ' + (Object.keys(sm).join('、') || '无') + '）');
  if (process.env.D1382_DEBUG) console.log(b.o.split('\n').filter(l => /✗|共 \d+ 条|七十九/.test(l)).join('\n'));
  fs.rmSync(BASE, { recursive: true, force: true });
  console.log('\n' + (bad ? '❌ d1382 有 ' + bad + ' 处不对（共 ' + n + ' 条）' : '✅ d1382 全过（' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
});
