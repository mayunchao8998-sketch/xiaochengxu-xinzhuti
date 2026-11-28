// d1591 · E11b 路 P090：主按钮扫光改为按下即起（定稿 01：触发＝按下，900ms，cubic-bezier(.2,.8,.2,1)，@keyframes sweep -140%→300% skewX(-18deg)）。
// 原做法：按下瞬时跳到起点、松手才扫。新做法：:active 上挂动画，静止位在右侧外（300%），无松手过渡。
const L = require('./lib159')('D1591'); const { rd, ok } = L;
console.log('d1591 主按钮按下即扫光');
const app = rd('miniprogram/app.wxss');
const fx = L.lines(app, /:active::before\{/).filter(l => /translateX|animation/.test(l));
const act = L.lines(app, /^\.v1\.v1 \.dbtn\.in:active::before/)[0] || '';
const base = L.lines(app, /^\.v1\.v1 \.dbtn\.in::before,/)[0] || '';
ok(/\{animation:fxsweep 900ms cubic-bezier\(\.2,\.8,\.2,1\);\}\s*$/.test(act), ':active::before 挂 fxsweep 900ms cubic-bezier(.2,.8,.2,1)（按下即起）');
ok(!/transition/.test(act) && !/transition/.test(base), '扫光层没有「松手才扫」的 transition');
ok(/transform:translateX\(300%\) skewX\(-18deg\);\}\s*$/.test(base) || /transform:translateX\(300%\) skewX\(-18deg\);/.test(base), '静止位在右侧外 translateX(300%) skewX(-18deg)，不出现在按钮上');
const want = L.norm((L.design.match(/@keyframes sweep\{[^\n]*/) || [''])[0]).replace('@keyframessweep', '@keyframesfxsweep');
ok(want && L.kf(app, 'fxsweep') === want, '@keyframes fxsweep 等于定稿 sweep：' + want);
ok(/width:55%/.test(base) && /rgba\(255,255,255,\.62\)/.test(base), '光带 55% 宽、.62 白，同定稿 .sw');
const i = app.indexOf('/* ==V2 动效 begin'), mq = app.indexOf('@media (prefers-reduced-motion:no-preference){', i), mqEnd = app.indexOf('@media (prefers-reduced-motion:reduce)', mq);
ok(i > 0 && app.slice(mq, mqEnd).includes(':active::before{animation:fxsweep'), '扫光动画在 no-preference 内（减弱动态不动）');
ok(/display:var\(--af,block\)/.test(base) && /\.lite\{--fx:none;\}/.test(app), '.lite 仍经 --af 关光层');
ok(/fxsweep 900ms/.test(rd('lab/v2fx.py')) && !/transition:none/.test((rd('lab/v2fx.py').match(/':active::before'\)[^\n]*/) || [''])[0]), '生成器 v2fx.py 同值');
L.done('d1591');
