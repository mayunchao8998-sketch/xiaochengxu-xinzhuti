// 一键导出现货图：验它画得出来、分组排序对、而且**一个价字都没有**。
// 最后那条是用户 2026-08-31 定的硬规矩：导出的、对外的、图片一类不带价，
// 只有结算单/采购单/定价单那种本来就讲钱的才带。这条得有闸门守着，不能靠记性。
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const { layout, drawStockCard, W } = require(path.join(ROOT, 'miniprogram/utils/stockcard.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

// 假 2d 画布：只记下画了哪些字，别的都吞掉
function fakeCtx() {
  const texts = [];
  const noop = () => {};
  return {
    texts,
    fillText: (t) => texts.push(String(t)),
    strokeText: (t) => texts.push(String(t)),
    measureText: () => ({ width: 24 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    beginPath: noop, moveTo: noop, lineTo: noop, arcTo: noop, arc: noop, closePath: noop,
    fill: noop, stroke: noop, fillRect: noop, clip: noop, save: noop, restore: noop,
    set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {},
    set font(v) {}, set textAlign(v) {}, set shadowColor(v) {}, set shadowBlur(v) {},
    set shadowOffsetY(v) {}
  };
}

const rows = [
  { spec: 'Φ16×12000', weight: 211.99 }, { spec: 'Φ25×12000', weight: 142.296 },
  { spec: 'Φ25×9000', weight: 107.688 }, { spec: 'Φ20×9000', weight: 97.128 },
  { spec: 'Φ6（盘螺）', weight: 35.36 }, { spec: 'Φ12（盘螺）', weight: 35.08 },
  { spec: 'Φ32×9000', weight: 0 }            // 零结存不画
];

console.log('\n【d28】一键导出现货图');

console.log('\n══ ① 排版 ══');
const lay = layout(rows);
ok(lay.blocks.length === 3, '分了 3 组：' + lay.blocks.map(b => b.name).join(' / '));
ok(lay.blocks[0].name === '12 米定尺' && lay.blocks[0].rows.length === 2, '12 米组 2 行');
ok(lay.blocks[1].rows[0].spec === 'Φ20×9000' && lay.blocks[1].rows[1].spec === 'Φ25×9000', '组内按直径从小到大（09-09 第 29 条）：' + lay.blocks[1].rows.map(r => r.spec).join(' → '));
ok(lay.blocks[0].rows[0].spec === 'Φ16×12000' && lay.blocks[2].rows[0].spec === 'Φ6（盘螺）', '12 米组、盘螺组同样按直径升序');
ok(!JSON.stringify(lay).includes('Φ32×9000'), '零结存的规格不画');
ok(lay.height > 800 && lay.height < 4000, '画布高度按内容算　得 ' + lay.height);

console.log('\n══ ② 画得出来 ══');
const ctx = fakeCtx();
let threw = '';
try {
  drawStockCard(ctx, {
    layout: lay, calM: 8, calD: '31',
    title: '闻喜承岳库 · 现货清单', org: '山晋国际贸易（海南）有限公司',
    nSpec: 6, totalText: '629.542'
  }, lay.height);
} catch (e) { threw = String(e && e.message || e); }
ok(!threw, '画完不报错' + (threw ? '：' + threw : ''));
ok(ctx.texts.length > 10, '画了 ' + ctx.texts.length + ' 段文字');
ok(ctx.texts.some(t => /闻喜承岳库/.test(t)), '抬头是闻喜承岳库');
ok(ctx.texts.some(t => /山晋国际贸易（海南）有限公司/.test(t)), '公司全称一个字不少');
ok(!ctx.texts.some(t => /闻喜一库/.test(t)), '没有旧称呼');
ok(ctx.texts.indexOf('8 月') >= 0 && ctx.texts.indexOf('31') >= 0, '撕页日历画上了');
ok(ctx.texts.some(t => /×12米/.test(t)), '定尺显示成米');

console.log('\n══ ③ 一个价字都不许有 ══');
const all = ctx.texts.join('｜');
// 查的是「有没有印出价格」，不是「有没有出现价字」——
// 脚注那句「报价请联系业务经理」带个价字，但它没有数，是让人来问价的，不算泄价。
// 单查裸的「价」会把它误报，报一次假的，这条断言以后就没人信了。
const BAD = ['元', '￥', '¥', '金额', '单价', '均价', '成本', '毛利', '货值', '税'];
const hit = BAD.filter(w => all.indexOf(w) >= 0);
ok(!hit.length, hit.length ? '出现了：' + hit.join('、') + '　全文：' + all.slice(0, 200) : '没有任何价格字样');
ok(!/\d+\.\d{2}(?!\d)/.test(all.replace(/\d+\.\d{3}/g, '')), '没有两位小数的金额型数字');
ok(!/[￥¥]\s*\d/.test(all), '没有货币符号跟着数字');

console.log(bad ? '\nd28 不通过：' + bad + ' 项' : '\n✅ d28 全过');
process.exit(bad ? 1 : 0);
