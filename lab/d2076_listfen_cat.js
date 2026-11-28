// d2076 · remind_stock.listFenOn 同期挂牌价按直径加品类取（盘螺不吃螺纹钢的价）；D2076_REVERT=1 为撤修反证
const { ok, T } = require('./remind_h');
const { load } = require('./load');
const REVERT = process.env.D2076_REVERT === '1';
const R = load('cloudfunctions/ai/remind_stock.js', REVERT ? { replace: [
  { from: "Number(p.diameter) === dia && String(p.category || '') === cat &&", to: "Number(p.diameter) === dia &&" }] } : {});
const px = (dia, cat, date, mill) => ({ diameter: dia, category: cat, date, mill, spread: 100 });
const P = [px(8, '螺纹钢', '2026-09-10', 3600), px(8, '盘螺', '2026-09-10', 3800), px(20, '螺纹钢', '2026-09-10', 3500), px(8, '高线', '2026-09-10', 3900)];
console.log('【d2076 listFenOn 品类】');
ok(R.listFenOn(P, '盘螺 Φ8', '2026-09-11') === 370000, '盘螺 Φ8 取盘螺的价 3700，不取螺纹钢 3500');
ok(R.listFenOn(P, 'Φ8×9000', '2026-09-11') === 350000, '螺纹钢 Φ8 取螺纹钢的价');
ok(R.listFenOn(P, '高线 Φ8', '2026-09-11') === 380000, '高线 Φ8 取高线的价');
ok(R.listFenOn([px(8, '螺纹钢', '2026-09-10', 3600)], '盘螺 Φ8', '2026-09-11') === null, '只有螺纹钢价时盘螺读不到（返回空，不借用）');
ok(R.listFenOn(P, 'Φ20×9000', '2026-09-11') === 340000, '直径 20 照常');
console.log(T.bad ? '\nd2076 ❌ ' + T.bad + ' 项不过' + (REVERT ? '（撤修模式）' : '') : '\nd2076 ✅ 全过');
process.exit(T.bad ? 1 : 0);
