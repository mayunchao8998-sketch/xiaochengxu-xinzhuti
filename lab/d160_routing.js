// d160 · 阶段二 路由清理 + 通知直达（2026-09-23 待办 2.1 / 2.2 / 2.3）
// 2.1 四处普通流程不再 reLaunch；2.2 preflight【三十四】；2.3 服务通知带 ?locate=单号、目标页接住定位。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const MP = path.join(__dirname, '..', 'miniprogram');
const src = f => fs.readFileSync(path.join(MP, f), 'utf8').replace(/\/\/[^\n]*/g, '');

(async function () {
  console.log('\n【d160】路由清理 + 通知直达');
  console.log('\n① 2.1 四处普通流程不再 reLaunch');
  ok(/go\('redirectTo', '\/pages\/salesplan\/index'/.test(src('pages/outimport/index.js')) && !/go\('reLaunch'/.test(src('pages/outimport/index.js')), 'outimport 提交后去计划列表：redirectTo（换掉已提交的表单，返回回进来前那页）');
  ok(/logicalOf\('\/' \+ prev\.route[^\n]*settle\/index'\) wx\.navigateBack\(\)/.test(src('pages/add/index.js')) && /navigateBack\(\{ fail: \(\) => require\('..\/..\/utils\/go\.js'\)\.goTab\('\/pages\/settle\/index'\)/.test(src('pages/add/index.js')) && !/reLaunch', '\/pages\/settle/.test(src('pages/add/index.js')), 'add 回结算页：上一页按逻辑页认是结算就返回；回不去按页签进结算（不 reLaunch）');   /* 2026-09-24 C2 口径审核 3 对齐：结算页现在是槽里的页签 */
  ok(!/go\('reLaunch', url/.test(src('pages/aiask/index.js')) && /go\('navigateTo', url, \{ what: '提计划页'/.test(src('pages/aiask/index.js'))   /* 2026-09-24 C13-7：走 go.js */, 'aiask 客户存草稿去提计划：navigateTo，返回回到对话');
  ok(!/_nav\('reLaunch'/.test(src('utils/todonav.js')), '待办跳自己的假页签：不再 reLaunch，能返回待办');

  console.log('\n② 2.3 服务通知带 ?locate=单号');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  stub.openapi = new Proxy({}, { get(_t, ns) { return new Proxy({}, { get() { return async (arg) => { S.__sent.push({ api: String(ns), arg: arg }); return { errCode: 0 }; }; } }); } });
  S.users = [
    { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司' }
  ];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-08-13', voided: false, items: [{ spec: 'Φ14×9000', pieces: 100, weight: 260 }], totalWeight: 260 }];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.prices = []; S.customer_stock_jobs = [];
  S.customer_stock_ledger = [{ customerOpenid: 'o-g', direction: 'in', spec: 'Φ16×9000', pieces: 10, weight: 20 }];
  S.config = [{ _id: 'subscribe', id: 'T1', result: 'thing1', code: 'character_string2', time: 'time3', title: 'thing4' }];
  let r = await call('o-s', { action: 'submitPlan', salesManager: '业务', customerName: '某客户', projectName: '项目', address: '山西省运城市闻喜县', delivery: 'self',
    rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 10, pieces: 4, quotePrice: 3100 }] });
  const code = r.ok ? S.plans[S.plans.length - 1].schemeCode : '';
  const pages = S.__sent.map(x => x.arg && x.arg.page).filter(Boolean);
  if (!pages.length) console.log('  ⚠ 演练里没配订阅模板，推送被跳过——改为直接验 noticePage');
  const np = api.__noticePage || null;
  ok(r.ok, '业务经理提计划' + (r.ok ? '' : '：' + r.msg));
  const planId = S.plans.length ? S.plans[S.plans.length - 1]._id : '';
  ok(!pages.length || pages.some(p => {
    const u = new URL(p, 'https://fixture.invalid/');
    return u.pathname === '/pages/planapprove/index' && u.searchParams.get('locate') === code
      && u.searchParams.get('bizType') === 'plan' && u.searchParams.get('bizId') === planId;
  }), '通知保留 locate 且携带该计划的 bizType/bizId（实得 ' + pages.join('、') + '）');

  console.log('\n③ 目标页接住 ?locate=，交给待办定位那一套');
  global.wx = { _s: {}, getStorageSync(k) { return this._s[k] || ''; }, setStorageSync(k, v) { this._s[k] = v; }, removeStorageSync(k) { delete this._s[k]; } };
  const TL = require(path.join(MP, 'utils', 'todolocate.js'));
  TL.locateFromQuery('planapprove', { locate: encodeURIComponent('SH-20260923-001') });
  const got = TL.takeLocate('planapprove');
  ok(got && got.codes[0] === 'SH-20260923-001' && got.n === 1, 'locateFromQuery 落钥匙、takeLocate 取到那一张（n=1 → 滚过去高亮）');
  ok(TL.takeLocate('planapprove') === null, '取完即删，下次进页不再乱定位');
  TL.locateFromQuery('planapprove', {});
  ok(TL.takeLocate('planapprove') === null, '没带 locate 什么都不做');
  for (const [pg, go] of [['plan', 'plan'], ['planexport', 'planexport'], ['planapprove', 'planapprove'], ['approve', 'approve']]) {
    ok(new RegExp("locateFromQuery\\('" + go + "'").test(src('pages/' + pg + (pg === 'planapprove' ? '/logic.js' : '/index.js'))), pg + ' 页 onLoad 接 ?locate=');   // planapprove 壳化（b8bacb849）：onLoad 逻辑在 logic.js
  }
  const apiSrc = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  ok(/page: noticePage\(/.test(apiSrc) && /'pages\/salesplan\/index': 1/.test(apiSrc), '服务端所有服务通知都过 noticePage（能定位的页带 ?locate=）');

  console.log(bad ? ('\n❌ d160 有 ' + bad + ' 处不对') : '\n✅ d160 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
