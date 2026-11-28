// d3380 · 问088 L336 旁问入口与半屏（主对话草稿旁）。
// 判据：草稿旁有「旁问」入口→半屏（草稿未动标、答案、继续旁问）；旁问走 utils/aside.js 的 asideAsync，不带历史和会话号、不记忆；
// 答案只在半屏里，不进 msgs；草稿不变；客户岗位一律留痕；.lite 降级帧；热区 ≥ 88rpx。
// 反证：撤掉任一处（入口、半屏、不接 aside、带历史、答案进主对话、不核草稿不变、去 lite、热区变小），本演练变红。
const L = require('./lib_d313x');
L.mutate({
  entry: ['miniprogram/pages/aiask/index.wxml', 'bindtap="openAside"', 'bindtap="noop"'],
  sheet: ['miniprogram/pages/aiask/index.wxml', 'show="{{asideShow}}" mask-close', 'show="{{false}}" mask-close'],
  wire: ['miniprogram/pages/aiask/index.js', 'ASIDE.asideAsync(m.form || {}, q,', 'Promise.resolve({ answer: null }).then(() => ({}), q,'],
  nohist: ['miniprogram/pages/aiask/index.js', "askFull('assistant', { question: qq, noMem: true })", "askFull('assistant', { question: qq, history: this.history() })"],
  leak: ['miniprogram/pages/aiask/index.js', "this.setData({ asideBusy: false, asideRes: { q: q, text: o.answer || '', fail: !o.answer }, asideQ: '' });", "this.setData({ asideBusy: false, asideRes: { q: q, text: o.answer || '', fail: !o.answer }, asideQ: '' }); this.push({ who: 'ai', kind: 'answer', text: o.answer });"],
  untouched: ['miniprogram/pages/aiask/aside.js', "draftUntouched: JSON.stringify(doc) === snap };\n}\nmodule", "draftUntouched: true };\n}\nmodule"],
  guest: ['miniprogram/pages/aiask/aside.js', "if (role === 'guest' && typeof log === 'function') log({ q: String(q || ''), a });\n  return { answer: a, draftUntouched: JSON.stringify(doc) === snap };\n}\nmodule", "return { answer: a, draftUntouched: JSON.stringify(doc) === snap };\n}\nmodule"],
  lite: ['miniprogram/pages/aiask/index.wxss', '.lite .asb,', '.xlite .asb,'],
  hot: ['miniprogram/pages/aiask/index.wxss', '.asb{ min-height:88rpx;', '.asb{ min-height:48rpx;']
});
const A = require('../miniprogram/pages/aiask/aside.js');
(async () => {
  const form = { cars: [{ rows: [{ spec: '三级螺纹 25', weight: 20 }] }], totalWeight: '20.000' };
  const snap = JSON.stringify(form);
  const logs = [];
  const a = await A.asideAsync(form, '三级螺纹 25 还有多少可用', async () => '在库 86.400 吨，待出 28.000 吨，可用 58.400 吨', 'sales', x => logs.push(x));
  L.ok(a.draftUntouched && JSON.stringify(form) === snap && /58\.400/.test(a.answer) && logs.length === 0, '1 旁问：答案回来、草稿不变、非客户不额外留痕');
  const g = await A.asideAsync(form, '价格多少', async () => '略', 'guest', x => logs.push(x));
  L.ok(g.draftUntouched && logs.length === 1 && logs[0].q === '价格多少', '2 客户岗位旁问一律留痕');
  const f = await A.asideAsync(form, 'x', async () => { throw new Error('断网'); }, 'sales', null);
  L.ok(f.answer === null && f.draftUntouched, '3 问不成回 null、草稿不动');
  const dirty = { cars: [{ rows: [] }] };
  const bad = await A.asideAsync(dirty, 'x', async () => { dirty.cars[0].rows.push({}); return '改了'; }, 'sales', null);
  L.ok(bad.draftUntouched === false, '3b 答案路径若动了草稿，必须被识别出来');
  const wx = L.src('miniprogram/pages/aiask/index.wxml'), js = L.src('miniprogram/pages/aiask/index.js'), ss = L.src('miniprogram/pages/aiask/index.wxss');
  L.ok(/class="asb" data-id="\{\{item\.id\}\}" bindtap="openAside"/.test(wx) && />\s*<view class="asi"><\/view>旁问<\/view>/.test(wx), '4 草稿旁有「旁问」入口');
  L.ok(/show="\{\{asideShow\}\}" mask-close="\{\{false\}\}" confirm-close="\{\{!!asideQ\}\}" title="旁问"/.test(wx) && /草稿未动/.test(wx) && !/继续旁问…/.test(wx) && !/<input class="asin"[^>]*placeholder/.test(wx) && /cursor-spacing="160"/.test(wx.slice(wx.indexOf('asideShow'))), '5 半屏：标题旁问、草稿未动标、旁问输入框空框不写字（问340）且带键盘间距');
  L.ok(/ASIDE\.asideAsync\(m\.form \|\| \{\}, q,/.test(js) && /askFull\('assistant', \{ question: qq, noMem: true \}\)/.test(js) && !/asideGo[\s\S]{0,900}this\.history\(\)/.test(js), '6 接 aside：不带历史、不带会话号、不记忆');
  L.ok(!/asideGo[\s\S]{0,1200}this\.push\(/.test(js), '7 答案不进主对话 msgs');
  L.ok(/\.asb\{ min-height:88rpx;/.test(ss) && /\.lite \.asb,/.test(ss), '8 入口热区 88rpx、.lite 降级帧');
  L.done(__filename, { entry: 1, sheet: 1, wire: 1, nohist: 1, leak: 1, untouched: 1, guest: 1, lite: 1, hot: 1 });
})().catch(e => { console.error(e); process.exit(2); });
