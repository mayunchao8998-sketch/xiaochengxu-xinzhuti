// d1611 · E18 路（10-10）：pages/aistats「运行状态」块——六种原因码显示、处理键、领导只读、其余岗位进不去、重试成功回正常、无说明句、.lite
const assert0 = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const assert = Object.assign((...a) => assert0(...a), assert0, { deepStrictEqual: (a, b, m) => assert0.strictEqual(JSON.stringify(a), JSON.stringify(b), m) });
const base = path.join(__dirname, '../miniprogram/pages/aistats/index');
const BJ = s => { const d = new Date(Date.parse(s) + 8 * 3600000).toISOString(); return d.slice(5, 10) + ' ' + d.slice(11, 16); };
const T = '2026-10-09T10:00:00Z';
const mk = (key, name, code, x) => Object.assign({ key, name, code, lastOk: Date.parse(T), fails: 0 }, x || {});
const ROWS = () => [mk('assistant', 'AI 助手', null), mk('daily', '每日批量', 'budget'), mk('guest', '客户侧 AI', 'off', { sw: 'guestEnabled' }), mk('trade', '定时研判', 'sourceUnknown'),
  mk('age', '库龄提醒', 'factMissing'), mk('ping', 'AI 自检', 'timeout', { fails: 2 }), mk('notify', '到期通知', 'notifyFail', { lastOk: null })];
function make(role, rows) {
  let p, reply = { ok: true, data: { model: { model: 'm' } } }, run = { rows: rows || ROWS(), canAct: role === 'admin' };
  const modals = [], sent = [], asked = [], examAsked = [];   // 2026-10-17 运维进页面会多发 examStatus（Q10 模型考试），单独记，不混进本页关心的动作序列
  const s = { byAction: {}, a1: {}, a2: { ai: {}, rule: {} }, b1: {}, b2: {}, l4: {}, roles: [{ role: 'sales', name: '业务经理', limit: { calls: 30, tokens: 50000 }, used: { calls: 30, tokens: 12000 } }] };
  vm.runInNewContext(fs.readFileSync(base + '.js', 'utf8'), {
    Page: x => { p = x; }, console: { error() {} },
    wx: { getDeviceInfo: () => ({ benchmarkLevel: 10 }), showToast() {}, navigateBack() {} },
    require: n => n.endsWith('/lite.js') ? require('./litestub')({ benchmarkLevel: 10 }) : n.endsWith('/ai.js') ? {
      ask: a => { asked.push(a); s.run = run; return Promise.resolve(s); },
      askFull: (a, d) => { (a === 'examStatus' ? examAsked : sent).push([a, d]); return Promise.resolve(reply); }, config: () => Promise.resolve({ enabled: false, guestEnabled: false }) } : n.endsWith('/role.js') ? { getRole: () => role } : { modal: o => modals.push(o) }
  });
  p.setData = (d, cb) => { Object.assign(p.data, d); if (cb) cb(); };
  p.selectComponent = () => ({ play() {} });
  return { p, modals, sent, asked, reply: r => { reply = r; }, setRun: r => { run = r; } };
}
const tick = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const R = f => fs.readFileSync(base + f, 'utf8');
(async () => {
  console.log('\n【d1611】aistats 运行状态块');
  // ① 六种原因码显示（定稿用词）
  const a = make('admin'); a.p.onLoad(); await tick();
  const rr = a.p.data.runRows;
  assert.strictEqual(rr.length, 7);
  const want = { assistant: ['正常', 'ok', '', ''], daily: ['预算用完', 'am', '岗位额度已满', '调额度 ›'], guest: ['总开关已关', 'gr', '运维手动关闭', '去开启 ›'], trade: ['来源不认', 'am', '定时器来源未登记', '查看 ›'],
    age: ['事实源缺', 'am', '库存快照缺少今日', '查看 ›'], ping: ['超时', 'am', '模型 30 秒无回应', '重试 ›'], notify: ['通知失败', 'am', '订阅消息被拒', '查看 ›'] };
  rr.forEach(r => { const w = want[r.key]; assert.deepStrictEqual([r.stateText, r.cls, r.reason, r.act], w, r.key); });
  console.log('  ✅ 六个码＋正常：状态词、胶囊色、原因、处理入口与定稿一致（通知失败只出「查看」：现有没有手动重发）');
  assert.strictEqual(rr[0].cells.length, 1); assert.deepStrictEqual(rr[0].cells[0], { l: '最后成功', v: BJ(T) });
  assert.deepStrictEqual(rr[1].cells.map(c => c.l), ['原因', '最后成功']);
  assert.strictEqual(rr[6].cells[1].v, '—');
  console.log('  ✅ 正常行只有「最后成功」；异常行「原因｜最后成功」；从未成功显示「—」；时间格式 MM-DD HH:mm');
  // ② 处理键
  a.p.onRunAct({ currentTarget: { dataset: { i: 1 } } });
  assert.strictEqual(a.p.data.qOpen, true); assert.strictEqual(a.p.data.qRole, 'sales');
  console.log('  ✅ 调额度＝打开现有岗位额度半屏');
  a.p.setData({ qOpen: false });
  a.p.onRunAct({ currentTarget: { dataset: { i: 2 } } }); await tick();
  assert.deepStrictEqual(a.sent.at(-1), ['setAiConfig', { guestEnabled: true }]);
  console.log('  ✅ 去开启＝本页现有开关（客户侧行翻客户侧开关）');
  const a2 = make('admin', [mk('assistant', 'AI 助手', 'off', { sw: 'enabled' })]); a2.p.onLoad(); await tick();
  a2.p.onRunAct({ currentTarget: { dataset: { i: 0 } } }); await tick();
  assert.deepStrictEqual(a2.sent.at(-1), ['setAiConfig', { enabled: true }]);
  console.log('  ✅ 去开启（总开关）＝ setAiConfig enabled:true');
  a.p.onRunAct({ currentTarget: { dataset: { i: 3 } } });
  assert.strictEqual(a.p.data.rsOpen, true); assert.deepStrictEqual(a.p.data.rsBtns, []);
  console.log('  ✅ 来源不认：查看半屏（只读展示，无处理键）');
  a.p.closeRun(); assert.strictEqual(a.p.data.rsOpen, false);
  a.p.onRunAct({ currentTarget: { dataset: { i: 4 } } });
  assert.deepStrictEqual(a.p.data.rsBtns, []);   // 审核 10-10：定稿事实源缺半屏无键
  a.p.runOp({ currentTarget: { dataset: { op: 'runDaily' } } }); await tick();
  assert.strictEqual(a.sent.at(-1)[0], 'runDaily');
  console.log('  ✅ 事实源缺：查看半屏给「立即生成今日批量」（现有 runOp）');
  a.p.closeRun();
  a.p.onRunAct({ currentTarget: { dataset: { i: 6 } } });
  assert.strictEqual(a.p.data.rsOpen, true); assert.deepStrictEqual(a.p.data.rsBtns, []);
  console.log('  ✅ 通知失败：只出查看，没有重发键');
  a.p.closeRun();
  // ③ 超时：半屏三数格＋立即重试复用 runOp ping；成功回正常
  a.p.onRunAct({ currentTarget: { dataset: { i: 5 } } });
  assert.strictEqual(a.p.data.rsOpen, true); assert.deepStrictEqual(a.p.data.rsBtns, ['ping']);
  assert.deepStrictEqual(a.p.data.rsRow.cells.map(c => c.l), ['原因', '最后成功', '已连续失败']); assert.strictEqual(a.p.data.rsRow.cells[2].v, '2次');
  a.setRun({ rows: ROWS().map(r => r.key === 'ping' ? mk('ping', 'AI 自检', null, { lastOk: Date.parse('2026-10-10T02:21:00Z') }) : r), canAct: true });
  a.reply({ ok: true, data: { model: { model: '合成模型' } } });
  a.p.runOp({ currentTarget: { dataset: { op: 'ping' } } }); await tick();
  assert.strictEqual(a.sent.at(-1)[0], 'ping'); assert.strictEqual(a.p.data.busy, '');
  assert.strictEqual(a.p.data.rsOpen, false);
  const pg = a.p.data.runRows.find(r => r.key === 'ping');
  assert.deepStrictEqual([pg.stateText, pg.cls, pg.act], ['正常', 'ok', '']); assert.deepStrictEqual(pg.cells, [{ l: '最后成功', v: '10-10 10:21' }]);
  console.log('  ✅ 立即重试成功：半屏关、该行回「正常」（A4）');
  // 重试失败：半屏留着、状态仍超时
  const f = make('admin'); f.p.onLoad(); await tick(); f.p.onRunAct({ currentTarget: { dataset: { i: 5 } } });
  f.reply({ ok: false, msg: 'x' }); f.p.runOp({ currentTarget: { dataset: { op: 'ping' } } }); await tick();
  assert.strictEqual(f.p.data.rsOpen, true); assert.strictEqual(f.p.data.runRows[5].stateText, '超时');
  console.log('  ✅ 重试没成功：半屏留着，该行仍「超时」');
  // ④ 领导只读
  const b = make('boss'); b.p.onLoad(); await tick();
  assert.strictEqual(b.p.data.runAct, false); assert.strictEqual(b.p.data.runRows.length, 7);
  assert.ok(b.p.data.runRows.every(r => r.act === ''), '领导行没有处理入口');
  const n0 = b.sent.length; b.p.onRunAct({ currentTarget: { dataset: { i: 5 } } }); b.p.onRunAct({ currentTarget: { dataset: { i: 1 } } });
  assert.strictEqual(b.p.data.rsOpen, false); assert.strictEqual(b.p.data.qOpen, false); assert.strictEqual(b.sent.length, n0);
  b.p.runOp({ currentTarget: { dataset: { op: 'ping' } } }); assert.strictEqual(b.sent.length, n0);
  console.log('  ✅ 领导：状态照看、无处理入口，点也不开半屏、不发请求');
  // 服务端说不能处理（canAct=false）时，运维前端也不出处理键——权限以服务端为准
  const c = make('admin'); c.setRun({ rows: ROWS(), canAct: false }); c.p.onLoad(); await tick();
  assert.strictEqual(c.p.data.runAct, false); assert.ok(c.p.data.runRows.every(r => r.act === ''));
  console.log('  ✅ 处理键以服务端 canAct 为准，不由前端岗位自行放开');
  // ⑤ 其余岗位进不去
  for (const r of ['sales', 'keeper', 'purchase', 'guest', 'wenxi']) {
    const x = make(r); x.p.onLoad(); await tick();
    assert.strictEqual(x.p.data.allowed, false, r); assert.ok(!x.asked.length, r + ' 不取任何统计');
  }
  console.log('  ✅ 业务经理、库管、物采、客户、闻喜库：进不去、一个请求都不发');
  // 读不到：整块不出，不拿 0 顶
  const e = make('admin'); e.setRun(null); e.p.onLoad(); await tick();
  assert.deepStrictEqual(e.p.data.runRows, []);
  console.log('  ✅ 运行状态读不到：整块不出');
  // ⑥ 版面：位置、无说明句、.lite
  const W = R('.wxml').replace(/<!--[\s\S]*?-->/g, '');
  const i1 = W.indexOf('class="glabel">按功能'), i2 = W.indexOf('class="glabel">运行状态'), i3 = W.indexOf('class="glabel">岗位额度');
  assert.ok(i1 > 0 && i2 > i1 && i3 > i2, '运行状态在「按功能」之后、「岗位额度」之前');
  console.log('  ✅ 位置：按功能 → 运行状态 → 岗位额度');
  // 2026-10-17 Q10：运行状态与岗位额度之间多了「模型考试」块及其半屏（d2324 管）；本断言只查运行状态自己的块与半屏，到模型考试开头／考试半屏开头为止
  const iEx = W.indexOf('class="glabel">模型考试'), iExSheet = W.lastIndexOf('<view', W.indexOf('class="rsmask" wx:if="{{admin && exOpen}}"'));
  assert.ok(iEx > i2 && iEx < i3 && iExSheet > W.indexOf('class="rsmask" wx:if="{{rsOpen}}"') && W.indexOf('class="rsmask" wx:if="{{rsOpen}}"') > 0, '模型考试块在运行状态之后、岗位额度之前，考试半屏在运行状态半屏之后');
  const blk = W.slice(i2 - 12, iEx) + W.slice(W.lastIndexOf('<view', W.indexOf('class="rsmask" wx:if="{{rsOpen}}"')), iExSheet)   // 问205-48：中间多了「守则版本回滚」半屏（gvOpen，非运行状态块），本断言只扫运行状态自己的半屏;
  const texts = blk.replace(/\{\{[^}]*\}\}/g, '').replace(/<[^>]*>/g, '\n').split('\n').map(x => x.trim()).filter(Boolean);
  const okTxt = ['运行状态', '原因', '最后成功', '已连续失败', '关闭', '立即重试', '立即生成今日批量', '</block>'];
  const stray = texts.filter(t => okTxt.indexOf(t) < 0);
  assert.deepStrictEqual(stray, [], '运行状态块里只有标签字，没有说明句：' + stray.join('|'));
  assert.ok(!/placeholder|desc|tip/.test(blk));
  console.log('  ✅ 无说明性字句：块内静态字只有标签（' + okTxt.slice(0, 7).join('、') + '）');
  assert.ok(/data-i="\{\{index\}\}"[^>]*bindtap="onRunAct"/.test(blk) && /wx:if="\{\{runAct && item\.act\}\}"/.test(blk), '处理键只在 runAct 时渲染');
  const CSS = R('.wxss');
  assert.ok(/\.lite \.rs\{[^}]*background:#FAF8F4[^}]*border:1rpx solid/.test(CSS.replace(/\s+/g, '')) || /\.lite \.rs\s*\{[^}]*#FAF8F4[^}]*border:\s*1rpx solid/.test(CSS), '.lite：玻璃卡改 #FAF8F4＋描边');
  console.log('  ✅ .lite：运行状态卡 #FAF8F4＋描边，其余同');
  console.log('d1611：运行状态块——六码显示、处理键、领导只读、其余岗位进不去、重试回正常、无说明句、.lite 通过；真机未验');
})().catch(e => { console.error(e); process.exitCode = 1; });
