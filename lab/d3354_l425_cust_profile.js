// d3354 · 问088 L425 客户档案上下文：每人每客户一份，问 AI 时自动带上（进上下文不进守则），按人隔离，可编辑可清除。
// 反证：MUT=<名> 重跑，撤修后必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const L = require('./lib_d313x');
const { ok, src } = L;
const MUTS = {
  who_scope: ['cloudfunctions/ai/custprof.js', "where({ userId: me._id })", "where({})"],
  name_only: ['cloudfunctions/ai/custprof.js', "s.indexOf(String(r.name)) >= 0)", "true)"],
  incog: ['cloudfunctions/ai/custprof.js', "(opts && opts.incognito)", "false"],
  role: ['cloudfunctions/ai/custprof.js', "const ROLES = ['sales', 'boss', 'admin'];", "const ROLES = ['sales', 'boss', 'admin', 'keeper', 'purchase', 'guest'];"],
  cap: ['cloudfunctions/ai/custprof.js', "N_MAX = 2;", "N_MAX = 9;"],
  api_role: ['cloudfunctions/api/custprof.js', "var ROLES = ['sales', 'boss', 'admin'];", "var ROLES = ['sales', 'boss', 'admin', 'keeper', 'purchase'];"],
  api_pay: ['cloudfunctions/api/custprof.js', "if (pay !== PAY)", "if (false)"],
  api_own: ['cloudfunctions/api/index.js', "if (e.of !== me._id) { if (op !== 'list' && op !== 'get') return fail(NOPE_MSG); if (!full) return fail(NOPE_MSG); uid = e.of; }", "if (e.of !== me._id) { uid = e.of; }"],
  api_full: ['cloudfunctions/api/index.js', "(me.role === 'boss' && unitScope(me) === null)", "(me.role === 'boss')"],
  api_clear: ['cloudfunctions/api/index.js', "where({ _id: CP.docId(me._id, name), userId: me._id }).remove()", "where({ userId: me._id }).remove()"],
  cap_ai: ['cloudfunctions/ai/index.js', "if (ctx.cp) r.data.cp = ctx.cp;", ""],
  ai_ctx: ['cloudfunctions/ai/index.js', "(cpR.block ? '\\n' + llm.neutralize(cpR.block) : '')", "''"],
  gate: ['shared/writegate.js', "custProfile: 'safe',", ""],
  page_cap: ['miniprogram/pages/aiask/index.wxml', 'bindtap="cpOpen"', ''],
  page_clear: ['miniprogram/pages/aiask/index.wxml', 'bindtap="cpClear"', '']
};
L.mutate(MUTS);
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const AM = MUTS[process.env.MUT || ''];
const ai = load('cloudfunctions/ai/index.js', AM && AM[0] === 'cloudfunctions/ai/index.js' ? { replace: [{ from: AM[1], to: AM[2] }] } : undefined);
const api = load('cloudfunctions/api/index.js', AM && AM[0] === 'cloudfunctions/api/index.js' ? { replace: [{ from: AM[1], to: AM[2] }] } : undefined);
const llm = require(path.join(L.ROOT, 'cloudfunctions/ai/llm.js'));
let SEEN = [];
llm._setModel(async p => { SEEN.push(p); const msg = { role: 'assistant', content: '好的。' }; return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } }; });
const ctxText = () => { const p = SEEN[0]; return p ? JSON.stringify(p.messages) : ''; };
const ask = async (who, q, extra) => { SEEN = []; as(who); const r = await ai.main(Object.assign({ action: 'assistant', question: q }, extra || {})); return (r && r.data) || r || {}; };
const capi = (who, extra) => { as(who); return api.main(Object.assign({ action: 'custProfile' }, extra || {})); };
const P1 = { name: '某某钢构', specs: ['三级螺纹 25', '盘螺 8'], usualQty: 40, lastPrice: 4000, interval: 7 };
const rows = uid => (S.ai_cust_profile || []).filter(r => r.userId === uid);
(async () => {
  console.log('\n【d3354】问088 L425 客户档案上下文' + (process.env.MUT ? '（撤修：' + process.env.MUT + '）' : ''));
  seed(S); S.ai_cust_profile = [];
  let r = await capi('o-sA', { op: 'save', profile: P1 });
  ok(r && r.ok && rows('sA').length === 1 && rows('sA')[0].usualQty === 40 && rows('sA')[0].pay === '先款后货', '业务经理存一份档案：落在 ai_cust_profile，带本人 userId，付款先款后货');
  r = await capi('o-sA', { op: 'get', name: '某某钢构' });
  const g = r.data && r.data.profile;
  ok(g && g.name === '某某钢构' && g.usualQty === 40 && g.lastPrice === 4000 && g.interval === 7 && g.specs.length === 2 && !('userId' in g), '读回来：数全对，不下发 userId');
  r = await capi('o-sA', { op: 'save', profile: Object.assign({}, P1, { lastPrice: 4100.126 }) });
  ok(r.data.profile.lastPrice === 4100.13 && rows('sA').length === 1, '再存同名：覆盖不新增，元取 2 位');
  // 校验
  const bad = async (p, why) => { const x = await capi('o-sA', { op: 'save', profile: p }); ok(!x.ok, why); };
  await bad(Object.assign({}, P1, { pay: '月结' }), '付款只认先款后货，月结（应收类）拒收');
  await bad(Object.assign({}, P1, { specs: ['1', '2', '3', '4', '5', '6', '7'] }), '偏好规格最多 6 个');
  await bad(Object.assign({}, P1, { name: 'a' }), '客户名太短拒收');
  await bad(Object.assign({}, P1, { usualQty: -1 }), '常提量为负拒收');
  await bad(Object.assign({}, P1, { interval: 1.5 }), '提货间隔必须是整数天');
  // 权限与隔离
  for (const who of ['o-k', 'o-p', 'o-g']) { r = await capi(who, { op: 'list' }); ok(!r.ok, '无权岗位（库管、物采、客户）不能用：' + who); }
  r = await capi('o-sB', { op: 'get', name: '某某钢构' });
  ok(r.ok && r.data.profile === null, '别的业务经理按名读不到我的档案');
  r = await capi('o-sB', { op: 'list', of: 'sA' });
  ok(!r.ok, '业务经理不能借 of 看别人的档案');
  r = await capi('o-bE', { op: 'list', of: 'sA' });
  ok(!r.ok, '分公司领导不能看别人的档案');
  r = await capi('o-bT', { op: 'list', of: 'sA' });
  ok(r.ok && r.data.list.length === 1 && r.data.mine === false, '公司领导可以看别人的档案');
  r = await capi('o-a', { op: 'get', of: 'sA', name: '某某钢构' });
  ok(r.ok && r.data.profile && r.data.profile.name === '某某钢构', '运维可以看别人的档案');
  r = await capi('o-bT', { op: 'save', of: 'sA', profile: P1 });
  ok(!r.ok && rows('sA').length === 1 && rows('bT').length === 0, '公司领导不能替别人改档案');
  r = await capi('o-bT', { op: 'clear', of: 'sA', name: '某某钢构' });
  ok(!r.ok && rows('sA').length === 1, '公司领导不能替别人清档案');
  // 问 AI：带上
  let d = await ask('o-sA', '某某钢构 这周要什么货');
  ok(ctxText().indexOf('【客户档案') >= 0 && ctxText().indexOf('偏好规格 三级螺纹 25、盘螺 8') >= 0 && ctxText().indexOf('常提量 40.000 吨') >= 0 && ctxText().indexOf('上次价 4,100.13 元/吨') >= 0, '问句提到该客户：档案进上下文（吨 3 位、元 2 位千分位）');
  ok(Array.isArray(d.cp) && d.cp[0] === '某某钢构', '回答带 cp 名单，前端出「已带上」胶囊');
  d = await ask('o-sA', '这周要什么货');
  ok(ctxText().indexOf('【客户档案') < 0 && !(d.cp && d.cp.length), '问句没提到客户：不带');
  d = await ask('o-sB', '某某钢构 这周要什么货');
  ok(ctxText().indexOf('【客户档案') < 0 && !(d.cp && d.cp.length), '别人问：带不上我的档案');
  d = await ask('o-sA', '某某钢构 这周要什么货', { incognito: true });
  ok(ctxText().indexOf('【客户档案') < 0 && !(d.cp && d.cp.length), '无痕不带档案');
  // 条数、岗位、多份
  S.ai_cust_profile.push({ _id: 'sA__乙钢构', userId: 'sA', name: '乙钢构', specs: [], pay: '先款后货' }, { _id: 'sA__丙钢构', userId: 'sA', name: '丙钢构', specs: [], pay: '先款后货' }, { _id: 'sA__某某钢构', userId: 'sA', name: '某某钢构', specs: ['盘螺 8'], pay: '先款后货' });
  d = await ask('o-sA', '乙钢构、丙钢构、某某钢构 各要多少');
  ok(d.cp.length === 2 && (ctxText().match(/钢构：/g) || []).length === 2, '一次最多带 2 份档案');
  S.ai_cust_profile.push({ _id: 'k__乙钢构', userId: 'k', name: '乙钢构', specs: [], pay: '先款后货' }, { _id: 'gu__乙钢构', userId: 'gu', name: '乙钢构', specs: [], pay: '先款后货' });
  d = await ask('o-k', '乙钢构 要多少'); ok(ctxText().indexOf('【客户档案') < 0 && !(d.cp && d.cp.length), '库管不带档案');
  d = await ask('o-g', '乙钢构 要多少'); ok(ctxText().indexOf('【客户档案') < 0 && !(d.cp && d.cp.length), '客户不带档案');
  S.ai_cust_profile = [{ _id: 'sA__某某钢构', userId: 'sA', name: '某某钢构', specs: [], usualQty: 40, lastPrice: 4100.13, interval: 7, pay: '先款后货' }, { _id: 'sA__乙钢构', userId: 'sA', name: '乙钢构', specs: [], pay: '先款后货' }];
  // 守则不增
  ok(!/客户档案/.test(src('cloudfunctions/ai/guide.js')) && !/客户档案/.test(src('cloudfunctions/ai/guide_shots.json')), '守则与示范库里没有档案内容（长度、条数不加）');
  // 清除
  r = await capi('o-sB', { op: 'clear', name: '某某钢构' });
  ok(rows('sA').length === 2, '别人清不掉我的档案');
  r = await capi('o-sA', { op: 'clear', name: '某某钢构' });
  ok(r.ok && rows('sA').length === 1 && rows('sA')[0].name === '乙钢构', '本人清除：只删这一份，别的档案还在');
  d = await ask('o-sA', '某某钢构 这周要什么货');
  ok(ctxText().indexOf('【客户档案') < 0, '清除后问 AI 不再带上');
  // 登记
  ok(/custProfile: 'safe'/.test(src('shared/writegate.js')) && /custProfile: 'safe'/.test(src('cloudfunctions/api/writegate.js')), '停写闸登记：custProfile 归 safe');
  ok(/REG\.custprof = \{/.test(src('cloudfunctions/api/fieldreg.js')) && /custprof: true/.test(src('cloudfunctions/api/fieldreg.js')), '字段登记：custprof 出口登记并强制');
  ok(/'ai_cust_profile'[,\]]/.test(src('cloudfunctions/ai/data.js')) && !/ai_cust_profile/.test(src('cloudfunctions/ai/index.js').split('\n').filter(l => /AI_COLLS|const C =/.test(l)).join('\n')), 'AI 只读登记，不进写白名单');
  ok(/ai_cust_profile/.test(src('cloudfunctions/api/custprof.js')) && /custProfile/.test(src('cloudfunctions/api/route_meta.js')), '路由表含 custProfile');
  // 页面
  const w = src('miniprogram/pages/aiask/index.wxml'), j = src('miniprogram/pages/aiask/index.js');
  ok(/bindtap="cpOpen"/.test(w) && /已带上/.test(w), '页面：「已带上 某某 档案」胶囊，点开抽屉');
  ok(/bindtap="cpClear"/.test(w) && /bindtap="cpEditOn"/.test(w) && /bindtap="cpClose"/.test(w) && /bindtap="cpSave"/.test(w), '页面：抽屉有清除、编辑、完成，编辑里有保存');
  ok(/call\('custProfile', \{ op: 'clear'/.test(j) && /call\('custProfile', \{ op: 'save'/.test(j), '页面：清除、保存都走 api custProfile');
  // 2026-10-31：「已带上 某某 档案」后来改成纯文字链（.cpb 无底色、无描边、无模糊，问AI 页重做），没有玻璃就没有可降级的东西；
  // 钉成「有玻璃必须有 .lite 降级，没玻璃（纯文字）则无需」，往后谁给 .cpb 加回玻璃而不写 .lite 就红
  { const cw = src('miniprogram/pages/aiask/index.wxss'); const cpbRule = (cw.match(/\n\.cpb\{[^}]*\}/) || [''])[0];
    const glass = /backdrop-filter|background|border:/.test(cpbRule);
    ok(!!cpbRule && (glass ? /\.cpb\.lite\{/.test(cw) : true), '页面：胶囊要么是纯文字链（无底色描边模糊），要么有 .lite 降级');
    const isGlass = (r) => /backdrop-filter|background|border:/.test(r);
    ok(isGlass('.cpb{ background:rgba(1,1,1,.3); }') && !isGlass('.cpb{ color:red; }'), '页面：判玻璃的写法自检（带底色算有玻璃、纯文字算没有）'); }
  L.done(__filename, MUTS);
})();
