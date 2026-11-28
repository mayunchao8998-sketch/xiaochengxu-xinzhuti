// d809 · 2026-10-04 X-18（分享卡片直达别人的单）：
// ① 静态：app.js 默认转发路径只指欢迎页、不带任何单号；没有页面/组件自带带参的 onShareAppMessage；详情、列表、审批页在 SHARE_HIDE 里
// ② 动态：intent.fromQuery 对外来 intentId 一律不认，只按 bizType/bizId 重建
// ③ 服务端：别人的单号直开，与不存在的号同一句「无权限或不存在」
// 样本 FAKE_ 前缀，本地桩
const fs = require('fs'), path = require('path');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === 'node_modules' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
(async () => {
  console.log('\n【d809】X-18 分享卡片不带单号');
  const app = R('app.js');
  ok(/var SHARE_PATH = '\/pages\/welcome\/index';/.test(app), '默认转发路径只指欢迎页（无参数）');
  const hide = (app.match(/var SHARE_HIDE = \{[\s\S]*?\};/) || [''])[0];
  ok(['detail', 'list', 'approve', 'profit', 'settle', 'stock'].every(p => hide.indexOf("'pages/" + p + "/index'") >= 0), '详情、列表、审批、利润、结算、看板都在隐藏转发名单里');
  const mp = path.join(__dirname, '..', 'miniprogram');
  const own = walk(mp).filter(f => /\.js$/.test(f) && /onShareAppMessage|onShareTimeline/.test(fs.readFileSync(f, 'utf8')) && !/app\.js$|pagecomp\.js$/.test(f));
  // 问088 L390 窄白名单：只放出账稿一页，精确路径，不许通配
  const SHARE_ALLOW = ['pages/ledgerdraft/index.js'];
  const shareFnOf = src => { const i = src.search(/onShareAppMessage\s*\(/); if (i < 0) return ''; let j = src.indexOf('{', i), d = 0, k = j; for (; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) break; } return src.slice(i, k + 1); };
  // 判分：返回问题清单，空＝合格
  const shareJudge = (files, allow, ldSrc) => {
    const errs = [];
    if (allow.some(x => /[*?]/.test(x) || x.slice(-3) !== '.js' || x.indexOf('pages/') !== 0 || x.split('/').length !== 3)) errs.push('白名单必须是精确的单页路径，不许通配');
    const rel = files.map(f => f.replace(/\\/g, '/'));
    const extra = rel.filter(f => allow.indexOf(f) < 0);
    if (extra.length) errs.push('白名单外自带转发：' + extra.join(','));
    const fn = shareFnOf(ldSrc);
    if (!fn) errs.push('出账稿页没有 onShareAppMessage');
    const paths = (fn.match(/path:\s*[^,}]+/g) || []);
    if (!paths.length) errs.push('转发没有 path');
    paths.forEach(x => {
      const ok1 = /^path:\s*'\/pages\/ledgerdraft\/index'$/.test(x.trim());
      const ok2 = /^path:\s*'\/pages\/ledgerdraft\/index\?share='\s*\+\s*r\.data\.sid\s*$/.test(x.trim());
      if (!ok1 && !ok2) errs.push('转发 path 只能是本页或 ?share=服务端分享号：' + x.trim());
    });
    const lit = fn.match(/'[^']*'/g) || [];
    if (lit.some(x => /[?&](?!share=)[A-Za-z_]+=|&/.test(x) || /openid|[?&](id|code|no|billNo)=/i.test(x))) errs.push('path 带了 share 以外的参数或 openid');
    if (/openid|\._id|\bid\b|billNo|orderNo|\.code\b/i.test(fn.replace(/title:[^;]*?'出账稿 '/, ''))) errs.push('转发函数里引用了单据 id／openid／单号，分享号只能取服务端字段 r.data.sid');
    if (!/ldShare/.test(fn)) errs.push('分享号必须由服务端 ldShare 生成');
    return errs;
  };
  const ldRel = 'pages/ledgerdraft/index.js', ldSrc = fs.readFileSync(path.join(mp, ldRel), 'utf8');
  const ownRel = own.map(f => path.relative(mp, f));
  const judged = shareJudge(ownRel, SHARE_ALLOW, ldSrc);
  ok(own.length > 0 && ownRel.indexOf(ldRel) >= 0, '白名单页确实自带转发（白名单不是摆设）');
  ok(judged.length === 0, '没有白名单外的页面或组件自带转发；出账稿页转发 path 只带服务端分享号 share：' + judged.join('；'));
  // 反证三组：每组必须判红
  const mut1 = ldSrc.replace("'/pages/ledgerdraft/index?share=' + r.data.sid", "'/pages/ledgerdraft/index?share=' + r.data.sid + '&id=xx'");
  ok(mut1 !== ldSrc && shareJudge(ownRel, SHARE_ALLOW, mut1).length > 0, '反证：path 加 &id=xx 判红');
  const mut1b = ldSrc.replace("'/pages/ledgerdraft/index?share=' + r.data.sid", "'/pages/ledgerdraft/index?share=' + this.data.v._id");
  ok(mut1b !== ldSrc && shareJudge(ownRel, SHARE_ALLOW, mut1b).length > 0, '反证：分享号拿单据 _id 拼判红');
  ok(shareJudge(ownRel.concat(['pages/detail/index.js']), SHARE_ALLOW, ldSrc).length > 0, '反证：另一页加 onShareAppMessage 判红');
  ok(shareJudge(ownRel, ['pages/*/index.js'], ldSrc).length > 0 && shareJudge(ownRel, ['pages/ledgerdraft/*'], ldSrc).length > 0, '反证：白名单改成通配判红');
  ok(!/SHARE_PATH[^;]*[?&](id|plan|cs|settle|intentId)=/.test(app), '转发路径里没有 id / plan / cs / settle / intentId 参数');

  const intent = require('../miniprogram/utils/intent.js');
  const a = intent.fromQuery({ intentId: 'FAKE_I', id: 'FAKE_O1' }), b = intent.fromQuery({ intentId: 'FAKE_I', bizType: 'order', bizId: 'FAKE_O1' });
  ok(a && a.bizType === 'order' && a.bizId === 'FAKE_O1' && !('intentId' in a) && !('id' in a && a.intentId), '外来 intentId 不认：只按单号重建');
  ok(b && b.bizId === 'FAKE_O1' && !('intentId' in b) && intent.fromQuery({ intentId: 'FAKE_I' }) === null, '只有 intentId 没有单号：不重建');

  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const mu = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_' + id, role, status: 'active', phoneVerified: true }, x || {});
  S.users = [mu('s1', 'sales'), mu('s2', 'sales'), mu('g', 'guest', { company: 'FAKE_甲', companyKey: 'fakeja', companyRole: 'owner' })];
  for (const c of ['orders', 'plans', 'requests', 'counters', 'oplogs']) S[c] = [];
  S.orders = [{ _id: 'FAKE_O1', _openid: 'o-s1', salesOpenid: 'o-s1', status: 'pending', rows: [], logs: [] }];
  S.plans = [{ _id: 'FAKE_P1', _openid: 'o-s1', salesOpenid: 'o-s1', status: 'pending', rows: [], trucks: [], logs: [] }];
  const go = async (w, ev) => { as(w); return api.main(ev); };
  const NOPE = '无权限或不存在';
  for (const [act, own1, miss] of [['qOrderDoc', 'FAKE_O1', 'FAKE_NONE'], ['qPlanDoc', 'FAKE_P1', 'FAKE_NONE']]) {
    const o = await go('o-s1', { action: act, id: own1 }), t = await go('o-s2', { action: act, id: own1 }), m = await go('o-s2', { action: act, id: miss }), g = await go('o-g', { action: act, id: own1 });
    ok(o.ok, act + '：本人开本人的单：成功');
    ok(!t.ok && t.msg === NOPE && JSON.stringify(t) === JSON.stringify(m), act + '：别的业务经理拿到号直开：「' + t.msg + '」，与不存在的号逐字相同');
    ok(!g.ok && !/FAKE_O1|FAKE_P1/.test(JSON.stringify(g)), act + '：别家客户拿到号：拒：' + g.msg);
  }
  console.log(bad ? '\n❌ d809 有 ' + bad + ' 项不过' : '\n✅ d809 全部通过');
  process.exit(bad ? 1 : 0);
})();
