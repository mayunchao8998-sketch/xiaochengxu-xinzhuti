// d1592 · E11b 路 P092：扩散环关键帧照 03 稿 @keyframes ring（缩放 .6→2.6、80% 收、透明度 .85→0）；光晕 halo、计数胶囊 bdb 同定稿。
// 客户现货冻结点用旧环关键帧（v2ringf：.9→2.3、70% 收）不动。
const L = require('./lib159')('D1592'); const { rd, ok } = L;
console.log('d1592 环/光晕关键帧');
const grab = n => L.norm((L.design.match(new RegExp('@keyframes ' + n + '\\{[^\\n]*')) || [''])[0].replace(/\}(?=@keyframes|$).*$/, '')).replace(/@keyframes\w+/, '');
const dn = n => { const s = L.design.split('\n').find(l => l.startsWith('@keyframes ' + n + '{')) || ''; return L.norm(s); };
for (const [f, label] of [['miniprogram/app.wxss', 'app.wxss'], ['miniprogram/custom-tab-bar/index.wxss', '底栏 wxss']]) {
  const c = rd(f);
  ok(L.kf(c, 'v2ring') === dn('ring').replace('@keyframesring', '@keyframesv2ring'), label + '：v2ring 等于定稿 ring（' + dn('ring') + '）');
  ok(L.kf(c, 'v2halo') === dn('halo').replace('@keyframeshalo', '@keyframesv2halo'), label + '：v2halo 等于定稿 halo');
  ok(L.kf(c, 'v2bdb') === dn('bdb').replace('@keyframesbdb', '@keyframesv2bdb'), label + '：v2bdb 等于定稿 bdb');
}
const app = rd('miniprogram/app.wxss');
ok(L.kf(app, 'v2ringf') === '@keyframesv2ringf{0%{opacity:.85;transform:scale(.9)}70%,100%{opacity:0;transform:scale(2.3)}}', '冻结点环关键帧 v2ringf 保持旧值（.9→2.3、70%）');
const sk = rd('lab/v2skin.py');
ok(/scale\(\.6\)\}80%,100%\{opacity:0;transform:scale\(2\.6\)/.test(sk), '生成器 v2skin.py KEYFRAMES 同值');
L.done('d1592');
