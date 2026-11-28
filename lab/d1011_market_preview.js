// 25-market七帧：取不到报价不能冒充持平；lite翻牌必须去玻璃阴影。
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..'), base = path.join(root, 'miniprogram/pages/market/index');
function make(value, fail) {
  let p;
  vm.runInNewContext(fs.readFileSync(base + '.js', 'utf8'), {
    Page: x => { p = x; }, console: { error() {} },
    wx: { getDeviceInfo: () => ({ benchmarkLevel: 10 }) }, getApp: () => ({ globalData: {} }),
    require: name => name.endsWith('/lite.js') ? require('./litestub')({ benchmarkLevel: 10 }) : name.endsWith('/api.js') ? { call: () => fail ? Promise.reject(new Error('网络故障')) : Promise.resolve({ items: value }) } :
      name.endsWith('/specs.js') ? { specShort: s => s } : { diaOf: () => 25, catOf: () => '螺纹' }
  });
  p.setData = d => Object.assign(p.data, d);
  return p;
}
const tick = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
(async () => {
  for (const [chg, tone, text] of [[12, 'up', '行情较上期上行。'], [-8, 'down', '行情较上期回调。'], [0, 'flat', '行情较上期持平。']]) {
    const p = make([{ dia: 25, cat: '螺纹', chg }]);
    p.onLoad({ spec: '测试规格' }); await tick();
    assert.strictEqual(p.data.tone, tone); assert.strictEqual(p.data.judge, text);
    assert.strictEqual(p.data.hasChg, chg !== 0); assert.strictEqual(p.data.lite, true);
  }
  for (const items of [[], [{ dia: 25, cat: '螺纹', chg: null }], [{ dia: 25, cat: '螺纹', chg: Infinity }]]) {
    const p = make(items); p.onLoad({ spec: '测试规格' }); await tick();
    assert.strictEqual(p.data.b, null, '没有有效行情须落空态，不得显示持平');
    assert.strictEqual(p.data.judge, ''); assert.strictEqual(p.data.error, '');
  }
  const p = make([], true); p.onLoad({ spec: '测试规格' }); await tick();
  assert.strictEqual(p.data.error, '行情没取到，请稍后再试'); assert.strictEqual(p.data.judge, '');
  const malformed = make(null); malformed.onLoad({ spec: '测试规格' }); await tick();
  assert.strictEqual(malformed.data.error, '行情没取到，请稍后再试', '损坏回包不能冒充真实空行情');
  const n = make([]); n.onLoad({}); await tick();
  assert.strictEqual(n.data.error, '没拿到品种信息，请从「现货行情」页重新点进来。');
  const css = fs.readFileSync(base + '.wxss', 'utf8');
  assert(/\.lite \.flap\s*\{[^}]*background:\s*#[0-9a-f]+[^}]*box-shadow:\s*none/i.test(css));
  console.log('d1011：行情七帧及缺值不冒充持平通过；真机未验');
})().catch(e => { console.error(e); process.exitCode = 1; });
// P084 Codex0003§二7：降级判定统一走 utils/lite.js，按本演练机型桩跑真判定
