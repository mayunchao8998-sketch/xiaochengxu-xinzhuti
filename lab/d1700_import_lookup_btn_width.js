// d1700 · E5d wp5 P052/P055：一键导入、查库存的入口钮宽度照定稿（import 240pt＝480rpx 居中；lookup 280pt＝560rpx 居中，高 104rpx 字 34rpx）
const L = require('./lib1605')('D1700'); const { rd, rule, ok } = L;
console.log('d1700 import／lookup 入口钮');
const iw = rd('miniprogram/pages/import/index.wxss'), lw = rd('miniprogram/pages/lookup/index.wxss');
const pd = rule(iw, '.pd'), pl = rule(iw, '.plink');
ok(/width:\s*480rpx/.test(pd), 'import「选择文件」钮宽 480rpx');
ok(/margin:\s*32rpx auto 0/.test(pd), 'import「选择文件」钮居中');
// 问1044（1aa9f4589）：拍照钮并进白玻璃胶囊坞，宽高、居中改由 .plink.gcap 生效（height 88rpx 热区）；.plink 基础规则里的宽度仍须是 480rpx
const plg = rule(iw, '.plink.gcap');
ok(/width:\s*480rpx/.test(pl) && /width:\s*480rpx/.test(plg) && /margin:\s*16rpx auto 0/.test(plg) && /height:\s*88rpx/.test(plg), 'import「拍照识别报价单」同宽居中');
ok(!/width:\s*100%/.test(pd), '多余块反证：不再通栏 100%');
// 10-17 b86d1a92（间距乙，问003）：两侧 95rpx 取 8 倍数网格改 96rpx，钮宽 750−192＝558rpx，与定稿 560rpx 差 2rpx 在网格取整内
ok(/\.btns\{\s*padding:0 96rpx;/.test(lw.replace(/\s+/g, ' ').replace(/\{ /, '{')), 'lookup 两钮容器两侧 96rpx＝钮宽 558rpx（定稿 560rpx 按 8 网格取整）');
const cap = rule(lw, '.cap');
// 问113-H：字号已改引 var(--fs-*)，按 app.wxss 的 token 值等价换算成 rpx 再比；判定阈值（104rpx、32rpx）不动，换不出数就不通过
const fsTok = css => { const T = {}; (css.match(/--fs-[\w]+:\s*[\d.]+rpx/g) || []).forEach(t => { const m = /^(--fs-[\w]+):\s*([\d.]+)rpx$/.exec(t); T[m[1]] = m[2] + 'rpx'; }); return T; };
const resolveFs = (body, T) => body.replace(/var\((--fs-[\w]+)\)/g, (a, k) => T[k] || a);
const capOk = (body, T) => { const r = resolveFs(body, T); return /height:\s*104rpx/.test(r) && /font-size:\s*32rpx/.test(r); };
const TOK = fsTok(rd('miniprogram/app.wxss'));
ok(capOk(cap, TOK), 'lookup 钮高 104rpx、字 32rpx（var(--fs-*) 按 app.wxss 值换算）');
ok(!capOk(cap, Object.assign({}, TOK, { '--fs-3': '28rpx' })), '反证：app.wxss 的 --fs-3 改成 28rpx 必须红');
ok(!capOk(cap.replace('var(--fs-3)', 'var(--fs-2)'), TOK), '反证：lookup 钮字改引 --fs-2（28rpx）必须红');
ok(!capOk(cap.replace('104rpx', '96rpx'), TOK), '反证：lookup 钮高改 96rpx 必须红');
ok(!capOk(cap, {}), '反证：token 解析不出数必须红');
L.done('d1700');
