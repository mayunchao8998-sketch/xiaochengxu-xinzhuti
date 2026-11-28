// d1804 · aiask 前端：⑭输入框 maxlength＝服务端 1000 字上限 ⑮失败话术按服务端码分开、优先用服务端 msg ⑯「有用／没用」上报：仓内无现成上报接口，不新建集合（本演练只钉「没有新增集合」）
// REVERT=1 载入 07c8783c 旧版，必须有红。
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const { mk, ROOT } = require('./d1800_base');
const { ok, done } = mk();
const rd = rel => process.env.REVERT ? cp.execFileSync('git', ['show', '07c8783c:' + rel], { cwd: ROOT, maxBuffer: 1 << 26 }).toString('utf8') : fs.readFileSync(path.join(ROOT, rel), 'utf8');
function make(resp) {
  let p;
  const ctx = { Page: o => p = o, console, setTimeout, clearTimeout, setInterval, clearInterval,
    wx: { getDeviceInfo: () => ({ platform: 'ios' }), getWindowInfo: () => ({ windowHeight: 800 }), getSystemInfoSync: () => ({}), showToast() {}, pageScrollTo() {}, getStorageSync: () => [], setStorageSync() {}, removeStorageSync() {} },
    require: n => n.endsWith('/x793_keep.js') ? require('../miniprogram/pages/aiask/x793_keep.js') : /^\.\/x088b_\w+\.js$/.test(n) ? require(path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask', n.slice(2))) : n.endsWith('/lite.js') ? require('./litestub')({ platform: 'ios' }) : n.endsWith('/ai.js') ? { config: () => new Promise(() => {}), askFull: () => Promise.resolve(resp) }
      : n.endsWith('/x088a_local.js') ? { prefGet: () => '' }   // 10-25 桩跟上：问088补 L315 起 index.js 提问时带 PREFL.prefGet('ask')，空串＝默认仓库，不改被测逻辑
      : n.endsWith('/role.js') ? { getRole: () => 'sales' } : n.endsWith('/draft.js') ? { aiKey: () => 'k' } : n.endsWith('/go.js') ? { go() {} } : n.endsWith('/aiText.js') ? require(path.join(ROOT, 'miniprogram/pages/aiask/aiText.js')) : n.endsWith('/aicomp.js') ? require(path.join(ROOT, 'miniprogram/pages/aiask/aicomp.js')) : {} };   // 10-24 桩跟上：乙组问088 起 index.js 依赖 aicomp.js 纯函数，用真模块不用空桩
  vm.runInNewContext(rd('miniprogram/pages/aiask/index.js'), ctx);
  p.data = JSON.parse(JSON.stringify(p.data)); p.setData = (o, cb) => { Object.assign(p.data, o); if (cb) cb(); };
  p.idGuard = () => true; p.startThink = () => {}; p.stopThink = () => {}; p.toBottom = () => {}; p.finishType = () => {}; p._rq = 1; p._idk = 'k';
  return p;
}
const failText = async (resp, rn) => { const p = make(resp); if (rn) p._rn = rn; p.run({ question: '问' }, '问'); await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r)); const m = p.data.msgs.filter(x => x.kind === 'fail').pop(); return { m, p }; };
(async () => {
  const wxml = rd('miniprogram/pages/aiask/index.wxml');
  const ta = (wxml.match(/<textarea[^>]*class="inp"[^>]*>/) || wxml.match(/<textarea[^>]*>/) || [''])[0];
  // 问276 L039：q0 那行前面加了 bareA／corrA 两个分支，锚点改到「点选问句截取」这一段；同时钉死 e.question 的每一处截取都是同一个上限（只加严）
  const idx = fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai/index.js'), 'utf8');
  const srv = (/pickV \? String\(pickV\.opt\.send\)\.trim\(\)\.slice\(0,\s*(\d+)\)/.exec(idx) || [])[1];
  const qCuts = (idx.split('\n').slice(0, 2900).join('\n').match(/String\(e\.question \|\| ''\)\.trim\(\)\.slice\(0,\s*(\d+)\)/g) || []).map(x => /(\d+)\)$/.exec(x)[1]);
  ok(qCuts.length >= 4 && qCuts.every(x => x === srv), '14 服务端对 e.question 的（主入口 2900 行内）每一处截取上限都一致（' + qCuts.length + ' 处）');
  ok(srv === '1000', '14 前提：服务端问句上限 ' + srv);
  ok(new RegExp('maxlength="' + srv + '"').test(ta), '14 输入框 maxlength 与服务端上限一致（' + (/maxlength="(\d+)"/.exec(ta) || [, '未设'])[1] + '）');
  let r = await failText({ ok: false, limit: true, msg: '今天问 AI 的次数用完了（每天 20 次），明天可以接着问。' });
  ok(r.m && /次数用完了（每天 20 次）/.test(r.m.text) && r.p.data.usedUp === true, '15 次数用完：用服务端的话并锁输入（' + (r.m && r.m.text) + '）');
  r = await failText({ ok: false, limit: true });
  ok(r.m && r.m.text === '今天的次数用完了，明天再来', '15 次数用完且服务端没给话：兜底「今天的次数用完了」');
  r = await failText({ ok: false, fallback: true, msg: 'AI 这会儿连不上，您照常用小程序就行，过会儿再问' });
  ok(r.m && /连不上/.test(r.m.text) && !/次数用完/.test(r.m.text) && r.p.data.usedUp !== true, '15 服务繁忙：用服务端的话、不当成次数用完、不锁输入（' + (r.m && r.m.text) + '）');
  r = await failText({ ok: false, fallback: true });
  ok(r.m && r.m.text === '服务繁忙，请稍后再试', '15 服务繁忙且没给话：兜底「服务繁忙，请稍后再试」（实得 ' + (r.m && r.m.text) + '）');
  // 10-24 随乙组问088 L376：纯网络类失败（含前端超时的英文 msg）先自动重试，不立刻出失败气泡；断言按重试语义拆两段，英文 timeout 任何时候都不给人看
  {
    const p0 = make({ ok: false, msg: 'timeout' }); p0.run({ question: '问' }, '问'); await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
    ok(p0.data.retry && p0.data.retry.n === 1 && !p0.data.msgs.some(x => /timeout/.test(String(x.text || ''))) && !JSON.stringify(p0.data.retry).includes('timeout'), '15 前端超时先自动重试（第 1 次），界面上没有英文 timeout');
    p0.retryStop();
  }
  r = await failText({ ok: false, msg: 'timeout' }, 3);
  ok(r.m && !/timeout/.test(r.m.text) && r.m.text === '网络不稳，没有查到', '15 前端自己超时的英文 msg 不给人看（重试用完后出失败气泡）');
  // 16：仓内无现成上报接口——只钉「没有新建集合」
  const coll = fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai/index.js'), 'utf8');
  ok(!/aiFeedback|aifeedback|ai_feedback/.test(coll) && !/feedback/i.test(rd('miniprogram/pages/aiask/index.js').replace(/谢谢反馈/g, '')), '16 未新建反馈集合／接口（本项记「没做」：仓内没有现成的踩／上报接口）');
  done('d1804');
})().catch(e => { console.log('  ❌ 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
