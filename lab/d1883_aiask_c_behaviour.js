// d1883 · 2026-10-15 C01～C07 页面行为（真 aiText，桩 askFull）
// 钉住：回答是 blocks（不再整块文字）；逐字流出按段落；长回答只打结论、全文进面板；选项行变胶囊；
//   点选项＝普通提问；点自己的问题改了重问会把这条和后面的收掉；没用抽屉记本机；停止键放弃迟到的回答；欢迎页胶囊按服务端 suggest 给
// 用法：node lab/d1883_aiask_c_behaviour.js
const fs = require('fs'), path = require('path'), vm = require('vm');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const tick = () => new Promise(r => setImmediate(r));
const real = n => require(path.join(__dirname, '..', 'miniprogram', 'utils', n));
function make(role) {
  let p; const store = {}, asks = [], clip = [];
  const ctx = { Page: o => p = o, console, setTimeout, clearTimeout, setInterval, clearInterval,
    wx: { getDeviceInfo: () => ({ platform: 'ios', benchmarkLevel: 50 }), getWindowInfo: () => ({ windowHeight: 800 }), getSystemInfoSync: () => ({}),
      getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; }, setClipboardData: o => { clip.push(o.data); o.success && o.success(); }, showToast() {}, pageScrollTo() {}, getAccessibilitySetting: () => ({}) },
    require: n => n.endsWith('/x793_keep.js') ? require('../miniprogram/pages/aiask/x793_keep.js') : /^\.\/x088b_\w+\.js$/.test(n) ? require(path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask', n.slice(2))) : n.endsWith('/lite.js') ? require('./litestub')({ platform: 'ios', benchmarkLevel: 50 })
      : n.endsWith('/ai.js') ? { config: () => Promise.resolve({ on: true, leftCalls: 9 }),
          askFull: (k, req) => { if (k === 'quickList') return Promise.resolve({ ok: true, data: { quicks: [{ key: 'a', label: 'A', ask: 'A' }], suggest: [{ key: 's0', label: '甲', ask: '甲' }, { key: 's1', label: '乙', ask: '乙' }] } });
            if (k === 'qRemind' || k === 'qRemindTrend' || k === 'aiJobGet' || k === 'chipTick') return Promise.resolve({ ok: true, data: { items: [], job: null } });   // 2026-10-16 欢迎页后台读（提醒／趋势提醒／接着做）不是提问，不进 asks
            return new Promise(r => asks.push({ req, r })); } }
      : n.endsWith('/x088a_local.js') ? { prefGet: () => '' }   // 10-25 桩跟上：问088补 L315 起 index.js 提问时带 PREFL.prefGet('ask')，空串＝默认仓库，不改被测逻辑
      : n.endsWith('/role.js') ? { getRole: () => role }
      : n.endsWith('/micguard.js') ? { watchPrivacy() {}, unwatchPrivacy() {}, ensure: d => d && d(), goSetting() {}, toast() {}, HINT_HOLD: '按住说话' }   // 问871：页面 onLoad／onUnload 调 MIC，桩跟上（同 lab/_n15_fake.js）
      : n.endsWith('/draft.js') ? { aiKey: () => 'k1' }
      : n.endsWith('/x088a_input.js') ? require(path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask', 'x088a_input.js')) : n.endsWith('/aiText.js') ? require(path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask', 'aiText.js')) : n.endsWith('/remindDeck.js') ? require(path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask', 'remindDeck.js')) : n.endsWith('/ansfm.js') ? require(path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask', 'ansfm.js')) : n.endsWith('/x088_carry.js') ? require(path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask', 'x088_carry.js')) : /^\.\/(aicomp|x088_cp|pk|x745_fit|brief187)\.js$/.test(n) ? require(path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask', n.slice(2))) : n.endsWith('/curbook.js') ? require(path.join(__dirname, '..', 'miniprogram', 'utils', 'curbook.js')) : {} };   // 问1305-142：复制带账标（tagCopy ← curbook.get），桩给 {} 会让 copyMsg 抛错被吞、剪贴板空，改给真模块；问092-22 fb：页面已直接用 aicomp／x088_cp 的纯函数，桩给 {} 会让 askFull 抛错，改给真模块，断言不动
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/index.js'), 'utf8'), ctx);
  p.data = JSON.parse(JSON.stringify(p.data)); p.setData = (o, cb) => { Object.keys(o).forEach(k => { if (/[\[.]/.test(k)) return; p.data[k] = o[k]; }); cb && cb(); };
  return { p, asks, store, clip };
}
(async () => {
  console.log('\n【d1883】C01～C07 页面行为');
  const h = make('sales'); const p = h.p;
  p.onLoad(); p.reduce = true; await tick(); await tick();
  ok(p.data.chips.length === 2 && p.data.chips[0].label === '甲', 'C04 欢迎胶囊取服务端 suggest');
  // 提问 → 回答
  p.run({ question: '问1' }, '问1'); await tick();
  ok(p.data.thinking === true, 'C03 等待中 thinking');
  ok(h.asks.length === 1, '发出一次提问');
  const txt = '库存 58.4 吨。其余正常。\n选项：先对账（推荐）｜先开票';
  h.asks[0].r({ ok: true, data: { text: txt, steps: [], pick: { kind: 'next', lead: '', pid: '', opts: [{ oid: 'o1', t: '先对账', send: '先对账', act: 'send', tone: 'rec' }, { oid: 'o2', t: '先开票', send: '先开票', act: 'send' }] } } }); await tick(); await tick();   // 问168：选项走 pick-list（服务端 pick），不再从正文「选项：」行拆
  const a = p.data.msgs.filter(m => m.who === 'ai')[0];
  ok(a && Array.isArray(a.blocks) && a.blocks.length >= 1, 'C02 回答是 blocks');
  ok(a.pk && a.pk.opts.length === 2 && a.pk.opts[0].tone === 'rec' && a.options === undefined && !JSON.stringify(a.blocks).includes('选项'), 'C11 选项走 pick-list 且标推荐，正文不含「选项」行（问168）');
  ok(a.blocks[0].segs[0].b === false && a.blocks[0].segs[1].b === true && a.blocks[0].segs[1].s === '58.4 吨' && !a.blocks[0].segs.slice(2).some(x => x.b), 'C07 只有「数＋单位」粗体、不再整句加粗（问164）');
  ok(!a.long, '短回答不进面板');
  // 点选项 = 普通提问
  p.tapPick({ currentTarget: { dataset: { id: a.id } }, detail: { oid: 'o1' } }); await tick();
  ok(h.asks.length === 2 && h.asks[1].req.question === '先对账', 'C11 点选项＝一次普通提问');
  // 停止：放弃迟到的回答
  const n0 = p.data.msgs.length;
  p.stopAsk(); await tick();
  ok(p.data.thinking === false, 'C03 停止键停掉等待');
  h.asks[1].r({ ok: true, data: { text: '迟到的回答。', steps: [] } }); await tick(); await tick();
  ok(p.data.msgs.length === n0, 'C03 停止后迟到的回答不落页');
  // 改了重问
  const me = p.data.msgs.find(m => m.who === 'me');
  p.editMe({ currentTarget: { dataset: { id: me.id } } });
  ok(p.data.editId === me.id && p.data.input === '问1', '补充6 点自己的问题：文字回到底部输入栏，editId 标出被改的气泡');
  p.setData({ input: '问1改' });
  p.send(); await tick();
  ok(p.data.editId === '', '补充6 发出后编辑标记清掉');
  ok(h.asks.length === 3 && h.asks[2].req.question === '问1改', 'C06 改了重问发出新问句');
  ok(p.data.msgs.filter(m => m.who === 'me').length === 1 && p.data.msgs[0].text === '问1改', 'C06 旧的这条和后面的收掉');
  // 长回答
  h.asks[2].r({ ok: true, data: { text: '结论在这。' + '很长的内容。'.repeat(80), steps: [], table: [{ a: 1 }] } }); await tick(); await tick();
  const L = p.data.msgs.filter(m => m.who === 'ai').pop();
  ok(L.long === true && L.blocks.length === 1, 'C05 长回答只留结论块、全文进面板');
  p.openPanel({ currentTarget: { dataset: { id: L.id } } });
  ok(p.data.panel && p.data.panel.blocks.length >= 1, 'C05 打开文稿面板');
  p.copyMsg({ currentTarget: { dataset: { id: L.id } } });
  ok(h.clip.length === 1 && /^账本：自营\n/.test(h.clip[0]) && h.clip[0].replace(/^账本：[^\n]*\n/, '').indexOf('结论在这') === 0 && h.clip[0].indexOf('**') < 0, 'C05 复制是干净的全文（问1305-142：复制首行带账标，其后正文仍从结论起）');
  p.closePanel(); ok(p.data.panel === null, 'C05 关面板');
  // 没用抽屉
  p.markBad({ currentTarget: { dataset: { id: L.id } } });
  ok(p.data.drawer === L.id, 'C06 点没用开抽屉');
  p.submitBad(); ok(p.data.drawer === L.id, 'C06 没选原因不能提交');
  p.pickBad({ currentTarget: { dataset: { i: 0 } } }); p.submitBad();
  ok(p.data.drawer === '' && Array.isArray(h.store.aiBadMsgs) && h.store.aiBadMsgs.length === 1, 'C06 选了原因提交只记本机');
  // 逐字流出（不减弱动态效果）
  const g = make('sales'); const q = g.p; 
  q.onLoad(); q.reduce = false; await tick(); await tick();
  q.run({ question: 'x' }, 'x'); await tick();
  g.asks[0].r({ ok: true, data: { text: '第一句。\n第二段在后面。', steps: [] } }); await tick(); await tick();
  ok(q.data.typing === true, 'C03 逐字流出开始');
  await new Promise(r => setTimeout(r, 90));
  const part = q.data.typeText;
  ok(part.length > 0 && part.length < 12, 'C03 正在一个字一个字出：' + JSON.stringify(part));
  q.finishType(); ok(q.data.typing === false, 'C03 点屏幕出全文');
  console.log('\n' + (bad ? '❌ 失败 ' + bad : '✅ 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
