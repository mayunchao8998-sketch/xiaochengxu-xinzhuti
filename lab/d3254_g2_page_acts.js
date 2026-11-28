// d3254 · 问088 G2 页面：L373 小图表只排版不改数、L370 点数只染程序给过的数、L345 回退数格「计划与单据 不变」且无「恢复数据」、
//   L334/L358/L359/L365/L356 动作的流转与挂钩。反证：撤掉任一处，对应断言变红。
const L = require('./lib_d313x');
const F = 'miniprogram/pages/aiask/x088_g2.js';
L.mutate({
  chart3: [F, "c.pts.length < 3", "c.pts.length < 0"],
  tagok: [F, "if (!ok(m[0])) continue;", ""],
  rbcnt: [F, "const rest = msgs.slice(i + 1).filter(", "const rest = msgs.slice(i).filter("],
  bgdup: [F, "if (this._g2bg && this.data.thinking) {", "if (false) {"],
  ownr: [F, "if (!this.mine(m) || m.g2tBusy || m.g2t) return;", "if (m.g2tBusy || m.g2t) return;"],
  hook: ['miniprogram/pages/aiask/index.js', "if (G2.afterAnswer) G2.afterAnswer(this, id, d, req);", ""],
  lp: ['miniprogram/pages/aiask/index.wxml', 'bindlongpress="g2Press"', ''],
  bgent: ['miniprogram/pages/aiask/index.wxml', 'bindtap="g2Bg" aria-role="button">放到后台', 'aria-role="button">放到后台'],
  bggate: ['miniprogram/pages/aiask/index.wxml', 'wx:if="{{g2ok && !incog}}" bindtap="g2Bg"', 'bindtap="g2Bg"'],
  net: ['miniprogram/pages/aiask/index.js', "req, canRetry: true, net: true, done: true, foot: true", "req, canRetry: true, done: true, foot: true"]
});
const path = require('path'), Module = require('module');
const ROOT = L.ROOT, U = p => path.join(ROOT, 'miniprogram/utils', p);
const calls = [];
const fake = (p, ex) => { const f = require.resolve(U(p)); require.cache[f] = { id: f, filename: f, loaded: true, exports: ex }; };
fake('ai.js', { askFull: async (a, r) => { calls.push([a, r]); return { ok: true, data: { no: 'RW-1019-02', label: '待办', state: 'pending', id: 'x1', label2: '' } }; } });
fake('role.js', { getRole: () => 'boss' });
fake('go.js', { go: (m, u) => calls.push(['go', u]) });
global.wx = { showToast: () => {}, setClipboardData: () => {} };
const orig = Module._extensions['.js'];
Module._extensions['.js'] = function (mod, fn) {   // 与 lib 的撤修钩并存：这里只透传
  return orig(mod, fn);
};
const G = require('../' + F);
(async () => {
  // L373
  const pts = [3010, 3025, 3018, 3040].map((v, i) => ({ d: '2026-10-1' + i, v }));
  const cv = G.chartView({ title: '三级螺纹 25 指导价', unit: '元/吨', pts });
  L.ok(cv && /^data:image\/svg\+xml;base64,/.test(cv.uri) && cv.cells.map(c => c.v).join() === '3,040.00,3,010.00,3,040.00', '1 小图表三格取程序数：最高 3,040.00、最低 3,010.00、今日 3,040.00 ' + (cv && cv.cells.map(c => c.v).join()));
  L.ok(cv.cells[0].k === '最高（元/吨）', '2 单位写进标签');
  L.ok(!G.chartView({ title: 't', unit: '元/吨', pts: pts.slice(0, 2) }), '3 少于 3 个点不出图');
  L.ok(Buffer.from(cv.uri.split(',')[1], 'base64').toString().indexOf('<polyline') > 0, '4 手写 base64 可还原成 SVG');
  const tn = G.chartView({ title: '库存', unit: '吨', pts: [86.4, 80, 70].map((v, i) => ({ d: '2026-10-0' + (i + 1), v })) });
  L.ok(tn.cells[0].v === '86.400', '5 吨三位小数 ' + tn.cells[0].v);
  // L370
  const d = { cells: [{ k: '在库', v: '86.400' }], table: [{ '规格': 'A', '吨': '28.000' }] };
  const ok = G.numOk(d);
  const segs = G.tagSegs([{ s: '在库 86.400 吨，待出库 28.000，另有 99.123 吨' }], 'Φ25×9m', ok);
  L.ok(segs.filter(x => x.n).map(x => x.s).join() === '86.400,28.000', '6 只染程序给过的数：' + segs.filter(x => x.n).map(x => x.s).join());
  L.ok(segs.map(x => x.s).join('') === '在库 86.400 吨，待出库 28.000，另有 99.123 吨', '7 染色不改文字');
  // L345
  const msgs = [{ id: 'a', who: 'me', text: 'q1' }, { id: 'b', who: 'ai', kind: 'answer', text: 'r1' }, { id: 'c', who: 'me', text: 'q2' }, { id: 'd', who: 'ai', kind: 'answer', text: 'r2' }];
  const rb = G.rollbackOf(msgs, 'b');
  L.ok(rb && rb.cnt === 2 && rb.keep.length === 2 && rb.keepAns === 1, '8 回到这里：回退 2 条、留 2 条 ' + (rb && rb.cnt));
  const wxml = L.src('miniprogram/pages/aiask/index.wxml');
  L.ok(/计划与单据<\/text><text class="cshv">不变/.test(wxml) && !/恢复数据/.test(wxml), '9 半屏数格「计划与单据 不变」，没有「恢复数据」');
  L.ok(/bindlongpress="g2Press"/.test(wxml), '10 长按回答出菜单');
  // 页面方法
  const mk = (extra) => {
    const pg = { data: Object.assign({ msgs: [{ id: 'q', who: 'me', idk: 'k', text: '三级螺纹 25 还剩几吨' }, { id: 'm1', who: 'ai', idk: 'k', kind: 'answer', done: true, text: '86.400', cells: [{ k: '在库', v: '86.400 吨' }] }], thinking: false }, extra || {}), _sid: 'sid12345678', _idk: 'k',
      mine(m) { return !!m && m.idk === 'k'; }, setData(o) { Object.keys(o).forEach(k => { if (k.indexOf('.') > 0) { const [a, b] = k.split('.'); this.data[a] = Object.assign({}, this.data[a], { [b]: o[k] }); } else this.data[k] = o[k]; }); },
      run(r) { this.ran = r; }, push(m) { this.pushed = m; return 'p1'; }, stopThink() {}, retry() { this.retried = 1; } };
    return G.extend(pg);
  };
  let pg = mk();
  pg.g2Task({ currentTarget: { dataset: { id: 'm1' } } });
  await new Promise(r => setImmediate(r));
  L.ok(pg.data.msgs[1].g2t && pg.data.msgs[1].g2t.no === 'RW-1019-02' && calls.pop()[0] === 'aiAct', '11 交任务中心：回显任务号');
  pg = mk(); pg.data.msgs[1].idk = 'other';
  const n0 = calls.length; pg.g2Task({ currentTarget: { dataset: { id: 'm1' } } });
  L.ok(calls.length === n0, '12 别人身份键的消息不能交');
  pg = mk();
  pg.g2Calib({ currentTarget: { dataset: { id: 'm1' } } }); await new Promise(r => setImmediate(r));
  L.ok(pg.data.msgs[1].g2k === 'pending', '13 存入口径库：待领导确认，不直接生效');
  pg = mk({ thinking: true }); pg._g2cur = { question: '多单比对' };
  pg.g2Bg(); await new Promise(r => setImmediate(r));
  L.ok(pg.data.g2bg && pg.data.g2bg.title === '多单比对' && pg.data.thinking === false, '14 放到后台：出药丸、放开输入');
  pg.data.thinking = true; pg.run({ question: 'x' });
  L.ok(!pg.ran, '15 后台没回来前不并发第二问');
  pg.g2BgEnd(true); await new Promise(r => setImmediate(r));
  L.ok(!pg.data.g2bg && calls.some(c => c[1] && c[1].op === 'bgDone'), '16 后台完成：药丸收起、云端记完成');
  pg = mk(); pg.g2RbOpen({ currentTarget: { dataset: { id: 'm1' } } });
  L.ok(!pg.data.g2rb, '17 最后一条没有可回退的');
  const pg2 = mk(); pg2.data.msgs.push({ id: 'q2', who: 'me', idk: 'k', text: 'q2' }, { id: 'm2', who: 'ai', idk: 'k', kind: 'answer', done: true, text: 'r2' });
  pg2.g2RbOpen({ currentTarget: { dataset: { id: 'm1' } } }); L.ok(pg2.data.g2rb && pg2.data.g2rb.cnt === 2, '18 回退半屏数格：回退对话 2 条');
  pg2.g2RbOk(); L.ok(pg2.data.msgs.length === 2 && pg2.data.rbMark === 'm1', '19 回退后对话截断并标「已回到这里」');
  // 断线
  const idx = L.src('miniprogram/pages/aiask/index.js');
  L.ok(/net: true/.test(idx) && /G2\.afterAnswer\(this, id, d, req\)/.test(idx) && /Page\(X88\.mix\(G2x\(\{/.test(idx), '20 页面挂钩：断线标记、答后挂钩、Page 包一层');
  L.ok(/g2Resume/.test(wxml) && /待确认的口径/.test(wxml), '21 页面有 继续／待确认的口径');
  L.ok(/<view class="pl g2ok" wx:if="\{\{g2ok && !incog\}\}" bindtap="g2Bg" aria-role="button">放到后台<\/view>/.test(wxml), '21b 等待区有「放到后台」入口且只在 g2ok && !incog 时出现（问495-d3742 f162cbca5 重接，取代问469 旧定稿）');
  L.ok(/G2\.extend \? G2\.extend\(o\) : o/.test(idx), '22 演练桩给 {} 时挂钩退成空操作');
  const wx2 = L.src('miniprogram/pages/aiask/index.wxss');
  L.ok(/\.g2i\{/.test(wx2) && /var\(--kbp/.test(wx2) && !/rgba\(0,\s*128/.test(wx2), '23 动作小图标走青瓷染色玻璃 token');
  L.done(__filename, { chart3: 1, tagok: 1, rbcnt: 1, bgdup: 1, ownr: 1, hook: 1, lp: 1, net: 1, bgent: 1, bggate: 1 });
})();
