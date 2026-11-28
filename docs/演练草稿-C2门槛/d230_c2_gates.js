// d230 · C2 三道交付门槛 + C3 消息直达（演练断言-C2批 §一、§八；规格-全站导航地图 R5；设计 09-24 草稿，给代码抄进 lab/）
// 先红后绿。09-24 补：resolveBiz 断网不放行（审核定，出「网络不通」+ 重试）、intent.js 真本 8 条。TODO（代码定名后改）：一次性路由意图的存法（这里假定 wx 本地存 key 'routeIntent'：{bizType, bizId, at}）、「这一单你看不到」「这次定位已失效」的 data 字段名 denied / expired
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 0));
const SB = { _id: 'u-sB', _openid: 'o-sB', role: 'sales', status: 'active', name: '业务经理 B', orgUnit: '电商分公司', phoneVerified: true };
const BIZ = /JH-T-A|运城中铁|10000000001|12\.000/;
function run(opts) {
  const calls = [], frames = [], switches = [], asked = [];
  let meResolve = null;
  const pg = mkPage('pages/detail/index.js', {
    me: opts.meReady ? SB : null,
    call: (a, d) => {
      calls.push(a);
      if (a === 'me') return new Promise(r => { meResolve = r; });
      // 2026-09-24 代码已落 resolveBiz（C2 批 1-1）：桩按有权 / 无权回，无权与不存在同一句
      if (a === 'resolveBiz') { asked.push(d && d.bizId); if (opts.netFail && opts.netFail()) return Promise.reject(Object.assign(new Error('还没确认是否提交上'), { errMsg: 'cloud.callFunction:fail request:fail timeout' })); }
      if (a === 'resolveBiz') return Promise.resolve(opts.docOk ? { ok: true, currentId: 'PA', parent: '/pages/planapprove/index' } : { ok: false, reason: '无权限或不存在', parent: '/pages/planapprove/index' });
      if (a === 'qPlanDoc') return opts.docOk ? Promise.resolve({ plan: { _id: 'PA', schemeCode: 'JH-T-A', customerName: '运城中铁', totalWeight: 12 } }) : Promise.reject(new Error('无权限或不存在'));
      return Promise.resolve({});
    }
  });
  const sd = pg.setData.bind(pg); pg.setData = (d, cb) => { frames.push(JSON.stringify(d)); return sd(d, cb); };
  wx.switchTab = o => switches.push(o.url); wx.reLaunch = o => switches.push('reLaunch:' + o.url);
  return { pg, calls, frames, switches, asked, resolveMe: u => meResolve && meResolve({ user: u }) };
}
(async () => {
  console.log('\n【d230】C2 门槛');

  console.log('\n门槛 1 · 无权时 0 次取数、0 帧业务内容（冷启动带意图，身份还没核准）');
  let t = run({ meReady: false, docOk: false });
  t.pg.onLoad({ plan: 'PA', from: 'notice' }); t.pg.onShow(); await flush();
  ok(t.calls.filter(a => a === 'qPlanDoc').length === 0, '1-1 身份没核准前：qPlanDoc 0 次（现在 ' + t.calls.filter(a => a === 'qPlanDoc').length + ' 次）');
  t.resolveMe(SB); await flush(); await flush();
  ok(!t.frames.some(f => BIZ.test(f)), '1-2 无权：setData 历史里没有一帧带单号 / 客户 / 吨数');
  ok(/看不到|denied/.test(JSON.stringify(t.pg.data)), '1-3 落在父列表 +「这一单你看不到」（字段 TODO）');

  console.log('\n门槛 2 · 意图过期不静默回首页签');
  wx.setStorageSync && wx.setStorageSync('routeIntent', { bizType: 'plan', bizId: '', at: Date.now() - 11 * 60 * 1000 });
  t = run({ meReady: true, docOk: false });
  t.pg.onLoad({}); t.pg.onShow(); await flush();
  ok(t.switches.length === 0, '2-2 意图过期、入口也没了：不 switchTab / reLaunch 回第一个页签（现在：' + (t.switches.join('、') || '没跳') + '）');
  ok(/定位已失效|expired/.test(JSON.stringify(t.pg.data)), '2-2 页面出「这次定位已失效」+「重试」「去所属列表」（字段 TODO）');

  console.log('\n门槛 1 · 有权的照常打开（不回归）');
  t = run({ meReady: true, docOk: true });
  t.pg.onLoad({ plan: 'PA', from: 'list' }); t.pg.onShow(); await flush(); await flush();
  ok(t.calls.filter(a => a === 'qPlanDoc').length >= 1, '1-6 有权：照常调 qPlanDoc 打开详情');

  // ── 审核 09-24 定：resolveBiz 网络失败不放行 ──
  console.log('\n门槛 1 · 问能不能看时断网：不放行（审核 09-24 定）');
  let net = true;
  t = run({ meReady: true, docOk: false, netFail: () => net });
  t.pg.onLoad({ plan: 'PA', from: 'notice' }); t.pg.onShow(); await flush(); await flush();
  ok(t.calls.filter(a => a === 'qPlanDoc').length === 0, '1-8 resolveBiz 断网：不调详情接口（现在 ' + t.calls.filter(a => a === 'qPlanDoc').length + ' 次）——原来断网就放行');
  ok(!t.frames.some(f => BIZ.test(f)), '1-8 断网：没有一帧业务内容');
  const WXML = require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/pages/detail/index.wxml'), 'utf8');
  const dj = JSON.stringify(t.pg.data);
  ok(/网络不通/.test(WXML) && /net/i.test(Object.keys(t.pg.data).filter(k => t.pg.data[k] === true).join(',')), '1-8 断网：出「网络不通」+ 重试（字段 TODO，按 data 里名字带 net 的开关认）');
  ok(t.pg.data.expired !== true && !/定位已失效/.test(dj), '1-8 断网不说「这次定位已失效」（那句只给真过期）');
  ok(t.pg.data.denied !== true, '1-8 断网不说「这一单你看不到」（没问到，不等于无权）');
  net = false; const n0 = t.asked.length;
  if (typeof t.pg.retryGate === 'function') t.pg.retryGate(); else t.pg.onShow();   // TODO 重试方法名按代码定
  await flush(); await flush();
  ok(t.asked.length > n0, '1-8 点重试：再问一次 resolveBiz（' + n0 + ' → ' + t.asked.length + ' 次）');

  // ── 一次性路由意图（utils/intent.js 真本；C2 批 §一 门槛 2、施工单 2-1）──
  console.log('\n意图 · utils/intent.js');
  const IT = require('../miniprogram/utils/intent.js');
  const realNow = Date.now; let clock = realNow();
  Date.now = () => clock;
  IT.clearAll();
  const i1 = IT.make({ bizType: 'plan', bizId: 'PA', from: 'notice' }), i2 = IT.make({ bizType: 'cs', bizId: 'CS1', from: 'notice' });
  ok(i1 && i2 && i1.intentId !== i2.intentId && /^it/.test(i1.intentId), '2-3 两条先后点：各一条、各自的本机 intentId');
  const g1 = IT.take(), g2 = IT.take(), g3 = IT.take();
  ok(g1 && g1.bizId === 'PA' && g2 && g2.bizId === 'CS1' && g3 === null, '2-3 后一条不覆盖前一条；取了就删（' + [g1 && g1.bizId, g2 && g2.bizId, g3].join(' / ') + '）');
  IT.make({ bizType: 'plan', bizId: 'PB' });
  clock += 11 * 60 * 1000;
  ok(IT.take() === null && IT.lastExpired() && IT.lastExpired().bizId === 'PB', '2-1 本机意图 10 分钟过期：取不到，记下「刚过期了一条」');
  ok(IT.make({ bizType: 'xx', bizId: 'PA' }) === null && IT.make({ bizType: 'plan', bizId: '' }) === null, '认不出的类型、没有单号：不记');
  ok(IT.fromQuery({ intentId: 'itFAKE' }) === null, '2-5 外部链接只带 intentId：一律不认（fromQuery 回空）');
  const fq = IT.fromQuery({ intentId: IT.make({ bizType: 'plan', bizId: 'PA' }).intentId, plan: 'PB' });
  ok(fq && fq.bizId === 'PB', '2-5 外部带了本机一条的 intentId 也不认：按链接上的对象 PB 重建（现在 ' + (fq && fq.bizId) + '）');
  Date.now = realNow; IT.clearAll();
  // 2-1 过期但入口还带着对象：重建、重新核权
  IT.make({ bizType: 'plan', bizId: 'PA' }); Date.now = () => realNow() + 11 * 60 * 1000;
  t = run({ meReady: true, docOk: true });
  t.pg.onLoad({ plan: 'PA', from: 'notice' }); t.pg.onShow(); await flush(); await flush();
  Date.now = realNow;
  ok(t.asked.indexOf('PA') >= 0 && t.calls.filter(a => a === 'qPlanDoc').length >= 1 && t.pg.data.expired !== true, '2-1 意图过期、页面还带着 plan=PA：重建并重新核权，照常打开，不出「已失效」');
  // 静态：页面、app 不读外部 intentId；登出 / 换账号 / 退出预览清意图
  const fs2 = require('fs'), path2 = require('path'), MP2 = path2.join(__dirname, '..', 'miniprogram');
  const walk2 = (d, o) => { fs2.readdirSync(d).forEach(n => { const p = path2.join(d, n); if (fs2.statSync(p).isDirectory()) { if (n !== 'node_modules') walk2(p, o); } else if (/\.js$/.test(n)) o.push(p); }); return o; };
  const JS = walk2(MP2, []).filter(f => !/utils\/intent\.js$/.test(f));
  const rd = JS.filter(f => /(q|query|options|opts|e)\.intentId\b/.test(fs2.readFileSync(f, 'utf8'))).map(f => path2.relative(MP2, f));
  ok(!rd.length, '2-5 静态：没有页面从链接参数读 intentId（' + (rd.join('、') || '无') + '）');
  const clr = ['pages/welcome/index.js', 'pages/mine/index.js'].filter(f => fs2.existsSync(path2.join(MP2, f)) && /clearAll\(/.test(fs2.readFileSync(path2.join(MP2, f), 'utf8')));
  ok(clr.length === 2, '登出（welcome）、退出预览（运维「我的」）都清意图 clearAll（现在：' + (clr.join('、') || '都没有') + '）');

  console.log(bad ? '\n❌ d230 有 ' + bad + ' 处不对' : '\n✅ d230 全部通过');
  process.exit(bad ? 1 : 0);
})();
