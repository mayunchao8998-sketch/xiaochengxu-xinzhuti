// d1596 · E11c P092：第二圈扩散环。03 稿 .rg.r2 错 -1.2s，参数同第一圈（缩放 .6→2.6、80% 收、(.2,.8,.2,1)、2.4s）。
// 做法（只改 wxss，不改 wxml）：两圈都画在 ::after 的两层径向渐变上，--s1/--a1、--s2/--a2 用 @property 注册成数，
// 第二圈同一组关键帧换变量名、animation-delay -1.2s（半周期）。客户现货冻结点（mboard-dot／cu-mine-dot）保持旧单环。
// 静态查 wxss；动态：自起 Chrome 对 03 稿 13 个时间点逐点比（脚本 render_out/motion/p092_diff.py）。D1596_ROOT 可指向别的目录做撤修红。
const L = require('./lib159')('D1596'); const { rd, ok } = L;
const fs = require('fs'), path = require('path'), cp = require('child_process');
console.log('d1596 第二圈扩散环');
const app = rd('miniprogram/app.wxss'), ap = rd('miniprogram/pages/approve/index.wxss');
const FZ = /mboard-dot|cu-mine-dot/;
// 静态
ok(['--s1', '--a1', '--s2', '--a2'].every(n => new RegExp('@property ' + n + '\\{syntax:\'<number>\'').test(app)), 'app.wxss 注册 --s1/--a1/--s2/--a2 为数（才能被关键帧插值）');
const A = L.kf(app, 'v2ringa'), B = L.kf(app, 'v2ringb');
ok(A === '@keyframesv2ringa{0%{--s1:.6;--a1:.85}80%,100%{--s1:2.6;--a1:0}}', '第一圈关键帧：.6→2.6、.85→0、80% 收');
ok(B === '@keyframesv2ringb{0%{--s2:.6;--a2:.85}80%,100%{--s2:2.6;--a2:0}}', '第二圈关键帧：参数同第一圈（变量名 s2/a2）');
const an = L.lines(app, /animation:var\(--an,v2ringa /).concat(L.lines(ap, /rlast-dot::after\{[^}]*v2ringa /));
const AN = /v2ringa 2\.4s cubic-bezier\(\.2,\.8,\.2,1\) infinite,v2ringb 2\.4s cubic-bezier\(\.2,\.8,\.2,1\) -1\.2s infinite\)/;
ok(an.length >= 3 && an.every(l => AN.test(l)), '两圈同 2.4s、同缓动，第二圈 animation-delay -1.2s（半周期），' + an.length + ' 处（全局红／琥珀＋approve 上次驳回点）');
const bases = L.lines(app, /::after\{display:var\(--af,block\);content:'';position:absolute;left:calc\(-80%/).concat(L.lines(ap, /rlast-dot::after\{display:var\(--af,block\);content:'';position:absolute;left:calc\(-80%/));
ok(bases.length >= 3 && bases.every(l => /var\(--s1\)/.test(l) && /var\(--s2\)/.test(l) && /var\(--a1\)/.test(l) && /var\(--a2\)/.test(l) && /--rc:\d+,\d+,\d+/.test(l)), '::after 两层径向渐变都在：s1/a1 与 s2/a2 各一层，' + bases.length + ' 处');
ok(!bases.some(l => FZ.test(l)), '冻结点（mboard-dot／cu-mine-dot）不在新两圈规则里');
const fzbase = L.lines(app, /::after\{display:var\(--af,block\)/).filter(l => FZ.test(l.split('{')[0]));
ok(fzbase.length >= 1 && fzbase.every(l => /border:3rpx solid/.test(l) && !/var\(--s1\)/.test(l)), '冻结点 ::after 仍是旧单环（border 3rpx）');
ok(L.lines(app, /animation:var\(--an,v2ringf 3\.2s cubic-bezier\(\.4,0,\.2,1\) infinite\)/).every(l => FZ.test(l.split('{')[0])) && L.kf(app, 'v2ringf') === '@keyframesv2ringf{0%{opacity:.85;transform:scale(.9)}70%,100%{opacity:0;transform:scale(2.3)}}', '冻结点仍用 v2ringf 3.2s');
const nm = s => s.replace(/@media \(prefers-reduced-motion:no-preference\)\{[\s\S]*?\n\}/g, '');
ok(!/v2ring[ab]/.test(nm(app).replace(/@keyframes v2ring[ab][^\n]*/g, '')) && !/rlast-dot::after\{[^}]*animation/.test(nm(ap).replace(/@media \(prefers-reduced-motion:reduce\)\{[^\n]*\}\s*\}/g, '')), '两圈动画只在 no-preference 内（减弱动态不挂）');
ok(/\.lite[^{]*\{[^}]*--an:none/.test(app), '.lite 经 --an:none 关两圈');
const sk = rd('lab/v2skin.py');
ok(/RING2_AN = "v2ringa 2\.4s cubic-bezier\(\.2,\.8,\.2,1\) infinite,v2ringb 2\.4s cubic-bezier\(\.2,\.8,\.2,1\) -1\.2s infinite"/.test(sk) && /v2ringb\{0%\{--s2:\.6;--a2:\.85\}/.test(sk), '生成器 v2skin.py 同值');
// 动态
const ch = '/Applications/Google Chrome.app';
const script = path.join(L.ROOT, 'lab/render_out/motion/p092_diff.py');
if (!fs.existsSync(ch)) console.log('  - 本机无 Chrome，动态跳过');
else if (!fs.existsSync(script)) ok(false, '缺 p092_diff.py');
else {
  const out = '/tmp/d1596_' + process.pid + '.json';
  const r = cp.spawnSync('python3', [script, out], { cwd: path.dirname(script), encoding: 'utf8', timeout: 150000 });
  ok(r.status === 0 && fs.existsSync(out), '逐点实测跑通');
  if (fs.existsSync(out)) {
    const j = JSON.parse(fs.readFileSync(out, 'utf8')), rows = j.rows;
    ok(rows.length === 13, '13 个时间点（' + rows.length + '）');
    const miss = rows.filter(x => x.ring2[1] === null || x.warn_ring2[1] === null).length;
    ok(miss === 0, '两圈都在：13 点里第二圈缺 ' + miss + ' 点');
    ok(rows.length && j.worst <= 0.01, '对 03 稿逐点最大差 ' + j.worst + ' ≤ 0.01');
    // 相位差半周期：任一时刻第二圈值＝第一圈在 +1200ms 处的值
    const at = (t, k) => { const x = rows.find(y => Math.abs(y.t - t) < 1); return x && x[k][1]; };
    const same = (a, b) => a && b && Math.abs(a.op - b.op) < .01 && Math.abs(a.sc - b.sc) < .01;
    ok(same(at(0, 'ring2'), at(1200, 'ring1')) && same(at(1200, 'ring2'), at(0, 'ring1')) && same(at(600, 'ring2'), at(1800, 'ring1')) && same(at(1800, 'ring2'), at(600, 'ring1')), '相位差半周期（2 圈互换 1200ms 处值相等）');
    ok(!same(at(0, 'ring1'), at(0, 'ring2')) && !same(at(600, 'ring1'), at(600, 'ring2')), '两圈不同相（0、600ms 两圈值不同）');
    fs.unlinkSync(out);
  }
  // 减弱动态与 .lite 动画数为 0（build_motion 的 anim_count，P092）
  const c = cp.spawnSync('python3', ['-c', "import build_motion as B,json;print(json.dumps({'normal':B.anim_count('P092','',False),'reduce':B.anim_count('P092','',True),'lite':B.anim_count('P092','lite',False)}))"], { cwd: path.dirname(script), encoding: 'utf8', timeout: 150000 });
  let cn = null; try { cn = JSON.parse(c.stdout.trim().split('\n').pop()); } catch (e) {}
  ok(cn && cn.reduce === 0 && cn.lite === 0 && cn.normal > 0, '动画数：正常 ' + (cn && cn.normal) + '、减弱动态 ' + (cn && cn.reduce) + '、.lite ' + (cn && cn.lite) + '（后两者须为 0）');
}
L.done('d1596');
