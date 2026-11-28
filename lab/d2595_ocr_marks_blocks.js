// 演练 d2595 · 问078 终稿：识别格只挂小标不染色；待核对琥珀、人改靛；同色大块 ≤1；状态条不压盖
const { rd, rule, ok, done, tealMax } = require('./d2590_lib');
const css = rd('app.wxss');
const OM = require('../miniprogram/utils/ocrmark.js');
const fills = [...css.matchAll(/\.ocf-(\w+)::before\{background:/g)].map(m => m[1]);
ok(fills.sort().join() === 'edit,low', '只有待核对（low）与人改（edit）整格染色：' + fills.join('、'));
ok(!/\.ocf-ai(?!\w)[^{]*\{[^}]*background/.test(css), '已识别格无底色，只挂小标');
ok(/rgba\(214,168,76,\.40\)/.test(css.match(/\.ocf-low::before\{[^}]*\}/)[0]), '待核对琥珀');
ok(/rgba\(120,138,176,\.36\)/.test(css.match(/\.ocf-edit::before\{[^}]*\}/)[0]), '人改靛');
// 同色块：状态条青瓷一块；其余同色整格由 stained 数决定，示例整屏（2 项明细）染色格数
const m = OM.fresh(['truck', 'ticketNo', 'party', 'rows.0.spec', 'rows.0.pieces', 'rows.0.weight', 'rows.0.heat'], { truck: 'a', ticketNo: 'b', party: 'c', rows: [{ spec: 'x', pieces: 1, weight: 2 }] }, ['rows.0.weight'], {});
const st = OM.stained ? OM.stained(m) : null;
ok(st === 1 || (Array.isArray(st) && st.length === 1) || (st && Object.keys(st).length === 1), '一屏待核对仅 1 格染色（同色最大块 1）');
const ob = rule(rd('components/ocr-bar/index.wxss'), '.ob');
ok(!/position:\s*(absolute|fixed|sticky)/.test(ob) && !/margin[^;]*-\d/.test(ob), '状态条不脱离文档流、无负外边距（不压盖状态栏与货物明细）');
ok(/margin:\s*16rpx 32rpx 32rpx/.test(ob), '状态条页边 32rpx');
ok(tealMax(ob) <= 0.45, '状态条青瓷 ≤ .45');
const bad = css.replace('.ocf-ai{', '.ocf-ai{background:red;') + '.ocf-ai::before{background:red;}';
ok([...bad.matchAll(/\.ocf-(\w+)::before\{background:/g)].map(x => x[1]).sort().join() !== 'edit,low', '反证：已识别格若加底色，染色集合断言变红');
done('d2595');
