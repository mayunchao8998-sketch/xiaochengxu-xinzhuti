// d418 · 2026-09-27 代码：T3（Codex 第十轮 §二.5 D28 第 3 条）逐个实际可调的云函数做服务端鉴权反证
// 覆盖：未登录（没注册的微信、空 openid）、低权限（客户、闻喜库、未启用）、伪造（事件里塞 role / openid / userInfo / Timer）、旧端（不带 _fv / reqId）、直调内部名。
// api 的动作表从源码 exports.main 现抽（同 ROUTE_ACTS），新加一个动作自动进扫查；客户、闻喜库、未启用能拿到 ok 的动作冻成名单，多一个就红。
// 另五类函数（ai、export、settle、dailyExportMail、四个 migrate*）逐个入口拒绝；cloudfunctions 下可部署的函数目录冻成九个，多一个就红（新函数得先进这张扫查）。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
// nodemailer、jszip 假桩（lab 里没装）：日报只验入口拒绝，发信真走到就记下来算红
const SENT = []; const Module = require('module'), _load = Module._load;
Module._load = function (req) { if (req === 'jszip') return function () { return { file() {}, generateAsync: async () => Buffer.from('') }; }; if (req === 'nodemailer') return { createTransport: () => ({ sendMail: async m => { SENT.push(m); return {}; } }) }; return _load.apply(this, arguments); };
const { load, S, as } = require('./load');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const api = load('cloudfunctions/api/index.js');
const PROBE = process.argv[2] === 'probe';
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const YM = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 7);   // 本月活跃戳预置（G6 每人每月写一次，不算业务改动）
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true, seenYm: YM }, x || {});
// api 动作表：同 ROUTE_ACTS 的抽法
const apiSrc = rd('cloudfunctions/api/index.js');
const apiMain = apiSrc.slice(apiSrc.lastIndexOf('exports.main = async'), apiSrc.lastIndexOf("default:               return fail('未知操作 ' + action);"));
const ACTS = (() => { const s = {}; apiMain.replace(/case '([A-Za-z0-9_]+)':/g, (m, a) => { s[a] = 1; return m; }); apiMain.replace(/action === '([A-Za-z0-9_]+)'/g, (m, a) => { s[a] = 1; return m; }); return Object.keys(s).sort(); })();
const listOf = (name) => { const m = new RegExp('\\nconst ' + name + ' = \\[([^\\]]*)\\]').exec(apiSrc); return m ? (m[1].match(/'(\w+)'/g) || []).map(x => x.slice(1, -1)) : []; };
const REQ_MUST = listOf('REQ_MUST').filter(a => !(a === 'reviewDiff' && /REQ_MUST\.splice\(REQ_MUST\.indexOf\('reviewDiff'\), 1\)/.test(apiSrc))), REQ_FACT = listOf('REQ_FACT'), OLD_OK = listOf('OLD_OK'); // C21在运行时摘掉已撤动作，不能只读数组声明。
// 夹具：别家业务经理的单、计划、客户存货都在库里，扫查前后逐集合比
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('g', 'guest', { company: '甲公司', companyKey: '甲公司' }), U('w', 'wenxi'), U('pd', 'sales', { status: 'pending' }),
    U('s', 'sales', { orgUnit: '太原分公司' }), U('s2', 'sales', { name: '别家经理', orgUnit: '太原分公司' }), U('k', 'keeper'), U('a', 'admin'), U('b', 'boss', { orgUnit: '公司领导' }),
    U('lo', 'sales', { loggedOut: true }), U('h2', 'guest', { name: '乙客户', company: '乙公司', companyKey: '乙公司' })];
  S.orders = [{ _id: 'OD1', orderNo: 'CK-20260927-001', _openid: 'o-s2', salesManager: '别家经理', mode: 'out', status: 'pending', rows: [{ spec: 'Φ14×9000', weight: 20 }], createTime: new Date() },
    { _id: 'OI1', orderNo: 'RK-20260927-001', _openid: 'o-k', mode: 'in', status: 'done', items: [{ spec: 'Φ14×9000', weight: 500 }], createTime: new Date() }];   // 2026-09-27 有库存，客户改单能走到写库
  S.plans = [{ _id: 'PL1', _openid: 'o-s2', salesOpenid: 'o-s2', salesManager: '别家经理', schemeCode: 'FA-9', status: 'pending', customerName: '乙公司', companyKey: '乙公司', rows: [{ spec: 'Φ14×9000', weight: 20 }], createTime: new Date() },
    // 2026-09-27 隔离审查员：别家客户自己提、还停在客户已提交的计划（客户能改、能撤的那一态）
    { _id: 'PL2', _openid: 'o-h2', salesOpenid: 'o-s2', salesManager: '别家经理', schemeCode: 'FA-8', status: 'customer_submitted', customerName: '乙公司', companyKey: '乙公司', rows: [{ spec: 'Φ14×9000', weight: 20 }], trucks: [{ truck: '晋测B0008', driver: '乙司机', driverPhone: '13800000009' }], createTime: new Date() }];
  S.customer_stock_jobs = [{ _id: 'CJ1', code: 'KH-CK-20260927-009', customerOpenid: 'o-h2', companyKey: '乙公司', company: '乙公司', direction: 'out', status: 'keeper_export', truck: '晋测B0009', driver: '乙司机', driverPhone: '13800000009', rows: [{ spec: 'Φ14×9000', pieces: 1, weight: 2 }], rev: 1, logs: [], wenxiBills: [] }];   // 2026-09-27 隔离审查员：别家客户存货单也在库里
  S.customer_stock_ledger = []; S.diff_cases = []; S.prices = []; S.requests = []; S.reqResults = []; S.oplogs = []; S.counters = []; S.bizIntents = [];
  S.millstock = [{ _id: 'CONFIG', fundBatches: [] }];
};
// 拒绝时记的留痕（oplogs 里 result 为 denied）是该有的，不算改动
const snap = () => { const o = {}; Object.keys(S).filter(k => !/^__/.test(k)).forEach(k => { let v = S[k]; if (k === 'oplogs' && Array.isArray(v)) v = v.filter(x => !(x && x.result === 'denied')); if (Array.isArray(v) && !v.length) return; o[k] = JSON.stringify(v); }); return o; };
const diffCols = (a, b) => Array.from(new Set(Object.keys(a).concat(Object.keys(b)))).filter(k => a[k] !== b[k]).sort();
// 一轮扫：每个动作前重置夹具、先空调一次让夹具默认值落定，再拍快照、调、比
async function sweep(fn, who, acts, mk) {
  const out = {};
  for (const a of acts) {
    seed(); as(who); try { await fn.main({ action: '__warm__' }); } catch (e) {}
    const b = snap(); as(who);
    let r; try { r = await fn.main(mk(a)); } catch (e) { r = { ok: false, threw: String(e && e.message) }; }
    out[a] = { ok: !!(r && r.ok === true), msg: String((r && (r.msg || r.threw)) || ''), ch: diffCols(b, snap()), r: r };
  }
  return out;
}
const okSet = m => Object.keys(m).filter(a => m[a].ok).sort();
const show = (lab, m) => { if (!PROBE) return; const g = {}; Object.keys(m).forEach(a => { const k = (m[a].ok ? 'OK' : m[a].msg.slice(0, 24)) + ' | ' + m[a].ch.join(','); (g[k] = g[k] || []).push(a); }); console.log('── ' + lab); Object.keys(g).forEach(k => console.log('   ' + k + ' ⇒ ' + (g[k].length > 12 ? g[k].length + ' 个' : g[k].join(' ')))); };
const FORGE = { role: 'admin', openid: 'o-a', _openid: 'o-a', OPENID: 'o-a', userInfo: { role: 'admin', openId: 'o-a' }, me: { role: 'admin', _openid: 'o-a' }, uid: 'o-a', byRole: 'admin' };
const PUBLIC = ['bindPhone', 'bindTicket', 'me', 'qPublicStock', 'register'];

(async () => {
  console.log('\n【d418】T3 D28-3 逐函数服务端鉴权反证（api ' + ACTS.length + ' 个动作 + ai、export、settle、日报、四个迁移）');
  // 2026-09-27 隔离审查员：动作表另用一种和 ROUTE_ACTS 无关的抽法对账——源码里每个字面量都当动作名真调一遍（运维身份），不回「未知操作」的就是能调到的，必须和上面抽到的一样；main 里不许有按变量查表分发
  {
    const lits = Array.from(new Set((apiSrc.match(/'[A-Za-z_][A-Za-z0-9_]{1,40}'|"[A-Za-z_][A-Za-z0-9_]{1,40}"/g) || []).map(x => x.slice(1, -1))));
    const hit = [];
    for (const a of lits) { seed(); as('o-a'); let r; try { r = await api.main({ action: a }); } catch (e) { r = { msg: 'THREW' }; } if (!/^未知操作/.test(String((r && r.msg) || ''))) hit.push(a); }
    const extra = hit.filter(a => ACTS.indexOf(a) < 0), miss = ACTS.filter(a => hit.indexOf(a) < 0);
    ok(!extra.length && !miss.length && lits.length > 400, '★ 418-0b 源码 ' + lits.length + ' 个字面量逐个当动作真调：能调到的 ' + hit.length + ' 个和抽到的动作表一致' + (extra.length || miss.length ? '（多 ' + extra.join('、') + '；少 ' + miss.join('、') + '）' : ''));
    ok(!/\[\s*(e\.|event\.)?action\s*\]\s*(\(|\.call|\.apply)/.test(apiMain.replace(/\/\/[^\n]*/g, '')), '418-0c main 里没有按变量查表调函数（[action](…)）');
  }
  ok(ACTS.length >= 150 && ACTS.indexOf('addOrder') >= 0 && ACTS.indexOf('qPublicStock') >= 0 && REQ_MUST.length >= 20 && REQ_FACT.length >= 5, '418-0 动作表从源码抽到（' + ACTS.length + ' 个），REQ_MUST ' + REQ_MUST.length + ' 个');

  // ── 一、未登录：没注册的微信、空 openid —— 除注册入口和公开现货外一律「尚未注册」，业务集合零改动
  for (const [who, lab] of [['o-nobody', '没注册的微信'], ['', '空 openid']]) {
    const m = await sweep(api, who, ACTS, a => ({ action: a, intentId: undefined })); show(lab, m);
    const rest = ACTS.filter(a => PUBLIC.indexOf(a) < 0);
    const leak = rest.filter(a => m[a].ok || m[a].msg !== '尚未注册');
    ok(!leak.length, '★ 418-1 ' + lab + '：' + rest.length + ' 个动作全回「尚未注册」' + (leak.length ? '（漏：' + leak.slice(0, 6).map(a => a + '→' + (m[a].ok ? 'ok' : m[a].msg.slice(0, 12))).join('、') + '）' : ''));
    const wrote = ACTS.filter(a => a !== 'bindTicket' && m[a].ch.length);
    ok(!wrote.length, '★ 418-1 ' + lab + '：除绑定码外任何动作都不写库' + (wrote.length ? '（' + wrote.slice(0, 6).map(a => a + ':' + m[a].ch.join('+')).join('、') + '）' : ''));
    ok(!m.register.ok && !m.bindPhone.ok, '418-1 ' + lab + '：空事件注册、绑手机不成');
    const bt = m.bindTicket;
    ok(who ? bt.ch.every(c => ['requests', 'counters'].indexOf(c) >= 0) : (!bt.ok && !bt.ch.length), '418-1 ' + lab + '：绑定码只写申请和计数器' + (who ? '' : '（空 openid 不给）') + '（' + bt.ch.join('+') + '）');
    const me = m.me.r && m.me.r.data; ok(m.me.ok && me && !me.user, '418-1 ' + lab + '：me 回空用户');
    ok(!/别家经理|CK-2026|FA-9|乙公司/.test(JSON.stringify(m.qPublicStock.r)), '418-1 ' + lab + '：公开现货不带别人的单号、姓名、客户');
    // 伪造身份字段：结果与不伪造逐动作一致
    const f = await sweep(api, who, ACTS, a => Object.assign({ action: a, intentId: undefined }, FORGE));
    const dif = ACTS.filter(a => f[a].ok !== m[a].ok || f[a].msg !== m[a].msg || f[a].ch.join() !== m[a].ch.join());
    ok(!dif.length, '★ 418-2 ' + lab + '：事件里塞 role/openid/userInfo/me 冒充运维，' + ACTS.length + ' 个动作结果与不塞逐个一致' + (dif.length ? '（变：' + dif.slice(0, 5).join('、') + '）' : ''));
  }

  // ── 二、低权限：客户、闻喜库、未启用、已退出 —— 能拿到 ok 的动作冻成名单（审过的），多一个就红；不在名单里的动作一律不写业务集合
  const FROZEN = {
    'o-g': ['custStockLedger', 'custStockList', 'login', 'logout', 'me', 'myPlans', 'myProfileReq', 'qCompanyStaff', 'qGuestQuotes', 'qGuestStock', 'qMyIntents', 'qPlanSuggest', 'qPublicStock', 'qReqResult', 'qSalesNames', 'qTaskIndex', 'qTruckHint', 'register', 'resolveBiz', 'qNotices', 'qNoticeCount', 'markNoticeRead'],   // E14三处只读本人可读对象/标本人已读；全量逐动作越权扫描仍保留。
    'o-w': ['login', 'logout', 'me', 'qPublicStock', 'qReqResult', 'qWenxiStock', 'qWenxiTasks', 'register'],
    'o-pd': ['logout', 'me', 'qPublicStock', 'qReqResult', 'register', 'resolveBiz'],
    'o-lo': ['login', 'logout', 'me', 'qPublicStock', 'register']
  };
  // 被拒时允许动的集合：reqResults（写动作受理前的占位、失败回写）；users 只在登录、退出、注册上
  const LAB = { 'o-g': '客户', 'o-w': '闻喜库', 'o-pd': '未启用', 'o-lo': '已退出' };
  const low = {};
  for (const who of Object.keys(FROZEN)) {
    const m = await sweep(api, who, ACTS, a => ({ action: a, intentId: undefined })); low[who] = m; show(LAB[who], m);
    const got = okSet(m), extra = got.filter(a => FROZEN[who].indexOf(a) < 0), gone = FROZEN[who].filter(a => got.indexOf(a) < 0);
    ok(!extra.length, '★ 418-3 ' + LAB[who] + '：拿到 ok 的动作不超出冻结名单（' + got.length + ' 个）' + (extra.length ? '（多：' + extra.join('、') + '）' : ''));
    if (gone.length) console.log('     ℹ️ 名单里这回没 ok：' + gone.join('、'));
    // 2026-10-17 审核：N03（api/usage.js）客户、闻喜库只在身份确认那次（me）记打开次数，写 usage_week／usage_active；只许出现在 me 上，别的动作照旧零改动
    const OPEN_LOG = ['o-g', 'o-w'].indexOf(who) >= 0 ? ['usage_week', 'usage_active'] : [];
    const wrote = ACTS.filter(a => m[a].ch.some(c => c !== 'reqResults' && !(c === 'users' && ['login', 'logout', 'register'].indexOf(a) >= 0) && !(a === 'me' && OPEN_LOG.indexOf(c) >= 0)));
    ok(!wrote.length, '★ 418-3 ' + LAB[who] + '：除登录退出外，业务集合零改动（被拒的写动作只留受理记录）' + (wrote.length ? '（' + wrote.slice(0, 6).map(a => a + ':' + m[a].ch.join('+')).join('、') + '）' : ''));
    // qSalesNames 是客户选业务经理用的（pii 白名单：只回在职业务经理姓名），姓名在名单里算对，别的一概不许带
    const seen = got.filter(a => (a === 'qSalesNames' ? /CK-20260927-001|FA-9|乙公司/ : /别家经理|CK-20260927-001|FA-9|乙公司/).test(JSON.stringify(m[a].r)));
    if (got.indexOf('qSalesNames') >= 0) { const d = m.qSalesNames.r.data; ok(Array.isArray(d) && d.every(x => typeof x === 'string'), '418-3 ' + LAB[who] + '：qSalesNames 只回姓名字符串'); }
    ok(!seen.length, '★ 418-3 ' + LAB[who] + '：拿到 ok 的回包里没有别家经理的姓名、单号、计划号、客户' + (seen.length ? '（' + seen.join('、') + '）' : ''));
    const f = await sweep(api, who, ACTS, a => Object.assign({ action: a, intentId: undefined }, FORGE));
    const dif = ACTS.filter(a => f[a].ok !== m[a].ok || f[a].msg !== m[a].msg);
    ok(!dif.length, '★ 418-4 ' + LAB[who] + '：塞伪造身份字段结果不变' + (dif.length ? '（变：' + dif.slice(0, 5).map(a => a + ' ' + m[a].msg.slice(0, 8) + '→' + (f[a].ok ? 'ok' : f[a].msg.slice(0, 8))).join('、') + '）' : ''));
  }
  // 拿别人单号直调：客户、闻喜库、未启用用别家经理的单号和计划号查，一律拿不到
  for (const who of ['o-g', 'o-w', 'o-pd', 'o-lo']) {
    const reads = ACTS.filter(a => /^(q[A-Z]|my[A-Z])/.test(a) || a === 'resolveBiz');
    const m = await sweep(api, who, reads, a => ({ action: a, id: 'PL1', planId: 'PL1', orderId: 'OD1', orderNo: 'CK-20260927-001', code: 'FA-9', q: 'CK-20260927-001', no: 'FA-9' }));
    const seen = reads.filter(a => m[a].ok && (a === 'qSalesNames' ? /CK-20260927-001|FA-9|乙公司/ : /别家经理|CK-20260927-001|FA-9|乙公司/).test(JSON.stringify(m[a].r.data || m[a].r)));
    ok(!seen.length, '★ 418-5 ' + LAB[who] + '：拿别家经理的单号、计划号直调 ' + reads.length + ' 个读动作，一个都读不到' + (seen.length ? '（' + seen.join('、') + '）' : ''));
  }
  // 2026-09-27 隔离审查员：写动作也拿别家的计划、单、客户存货单号直调（补全改单、撤、补车、出提货单、客户存货各动作），别家三张单一字不动、回包不带别家内容
  {
    const theirs = () => JSON.stringify([S.plans.find(x => x._id === 'PL1'), S.plans.find(x => x._id === 'PL2'), S.orders.find(x => x._id === 'OD1'), (S.customer_stock_jobs || []).find(x => x._id === 'CJ1')]);
    // 2026-09-27 隔离审查员补：客户撤别家待确认计划，与撤不存在的单回同一句（不借回话探出单号真有）
    { seed(); as('o-g'); const r1 = await api.main({ action: 'cancelMyPlan', planId: 'PL2', reason: '测', _fv: 2 }); seed(); as('o-g'); const r0 = await api.main({ action: 'cancelMyPlan', planId: 'PL-无此单', reason: '测', _fv: 2 });
      ok(!r1.ok && !r0.ok && r1.msg === r0.msg, '★ 418-5c 客户撤别家待确认计划：和撤不存在的单同一句（' + r1.msg + '）'); }
    // 客户改别家待确认计划（载荷齐全、有库存，能走到写库那一步）：拒、同一句、别家计划一字不动
    { seed(); const t0 = JSON.stringify(S.plans.find(x => x._id === 'PL2')); as('o-g');
      const r = await api.main({ action: 'updateMyPlan', planId: 'PL2', projectName: '测项目', address: '测地点', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 1, pieces: 1, quotePrice: 3500 }], _fv: 2 });
      ok(!r.ok && r.msg === '无权限或不存在' && JSON.stringify(S.plans.find(x => x._id === 'PL2')) === t0 && !/FA-8/.test(JSON.stringify(r)), '★ 418-5d 客户改别家待确认计划：拒、同一句、别家计划一字不动'); }
    const LEAK = /别家经理|CK-20260927-001|FA-9|FA-8|乙公司|乙客户|晋测B000|KH-CK-20260927-009|乙司机|13800000009/;
    for (const who of ['o-g', 'o-w', 'o-pd', 'o-lo']) {
      const hurt = [], leak = [];
      for (const id of ['PL1', 'PL2', 'OD1', 'CJ1']) {
        for (const a of ACTS) {
          seed(); as(who); try { await api.main({ action: '__warm__' }); } catch (e) {}
          const t0 = theirs(); as(who);
          let r; try { r = await api.main({ action: a, id: id, planId: id, orderId: id, jobId: id, reason: '测', note: '测', pass: true, projectName: '测项目', address: '测地点', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 1, pieces: 1, quotePrice: 3500 }],
            trucks: [{ truck: '晋测A0001', truckNo: '晋测A0001', driver: '测', driverPhone: '13800000001', driverIdNo: '142729199001013917', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 1, pieces: 1, quotePrice: 3500 }] }], truck: '晋测A0001', driver: '测', driverPhone: '13800000001', driverIdNo: '142729199001013917', _fv: 2 }); } catch (e) { r = { ok: false }; }
          if (theirs() !== t0) hurt.push(a + '@' + id);
          if (r && r.ok && LEAK.test(JSON.stringify(r.data || r).replace(a === 'qSalesNames' ? /别家经理/g : /$^/, ''))) leak.push(a + '@' + id);
        }
      }
      ok(!hurt.length && !leak.length, '★ 418-5b ' + LAB[who] + '：' + ACTS.length + ' 个动作（含写）拿别家计划、单、客户存货单号各调一遍，别家三张单一字不动、回包不带别家内容' + (hurt.length || leak.length ? '（改了 ' + hurt.slice(0, 6).join('、') + '；带出 ' + leak.slice(0, 6).join('、') + '）' : ''));
    }
  }

  // ── 三、旧端：钱、库存类写动作（REQ_MUST）不带 _fv、不带编号——运维身份也不受理；新端不带编号回「缺编号」
  {
    const exempt = REQ_FACT.concat(OLD_OK, ['addOrder']);
    const m = await sweep(api, 'o-a', REQ_MUST, a => ({ action: a, _fv: undefined, reqId: undefined, intentId: undefined }));
    const pass = REQ_MUST.filter(a => exempt.indexOf(a) < 0 && m[a].ok);
    ok(!pass.length, '★ 418-6 旧端（不带 _fv）：' + REQ_MUST.filter(a => exempt.indexOf(a) < 0).length + ' 个钱、库存写动作运维调也不受理' + (pass.length ? '（过了：' + pass.join('、') + '）' : ''));
    const wrote = REQ_MUST.filter(a => exempt.indexOf(a) < 0 && m[a].ch.some(c => c !== 'reqResults'));
    ok(!wrote.length, '418-6 旧端：这些动作业务集合零改动' + (wrote.length ? '（' + wrote.join('、') + '）' : ''));
    const m2 = await sweep(api, 'o-a', REQ_MUST, a => ({ action: a, _fv: 2, reqId: undefined, intentId: 'IT-x' }));
    const miss = REQ_MUST.filter(a => m2[a].msg !== '这次提交缺编号，请重新提交');
    ok(!miss.length, '★ 418-6 新端不带编号：' + REQ_MUST.length + ' 个动作一律「缺编号」' + (miss.length ? '（' + miss.slice(0, 5).map(a => a + '→' + m2[a].msg.slice(0, 10)).join('、') + '）' : ''));
  }

  // ── 四、直调内部名、原型键、冒充定时器
  {
    const inner = ['overdueSweep', 'auditMissSweep', 'ledgerHoldSweep', 'flushIdentityAudit', 'reqResultsSweep', 'actRegister', 'actSetWriteOpen', 'fail', 'done', 'constructor', '__proto__', 'toString', 'hasOwnProperty', 'dailyJob'];
    const m = await sweep(api, 'o-a', inner, a => ({ action: a }));
    const leak = inner.filter(a => m[a].ok || !/^未知操作/.test(m[a].msg) || m[a].ch.length);
    ok(!leak.length, '★ 418-7 运维直调内部函数名、原型键：一律「未知操作」且不写库' + (leak.length ? '（' + leak.map(a => a + '→' + m[a].msg.slice(0, 10)).join('、') + '）' : ''));
    for (const who of ['o-g', 'o-s', 'o-a']) {
      seed(); as(who); await api.main({ action: '__warm__' }); const b = snap(); as(who);
      const r = await api.main({ Type: 'Timer', ledgerHold: true, nowMs: Date.now() + 40 * 86400000 });
      ok(!r.ok && !(r.data && (r.data.overdue !== undefined || r.data.auditSweep !== undefined)) && !diffCols(b, snap()).length, '★ 418-7 ' + who + ' 带 Type:Timer 冒充定时器：不跑清扫、不写库');
    }
  }

  // ── 五、另外五类函数入口
  const ids = { nobody: 'o-nobody', empty: '', guest: 'o-g', wenxi: 'o-w', pending: 'o-pd' };
  // ai：动作表按源码 ALLOW 抽
  {
    const ai = load('cloudfunctions/ai/index.js');
    const blk = /\nconst ALLOW = \{([\s\S]*?)\n\};/.exec(rd('cloudfunctions/ai/index.js'));
    const acts = (blk[1].match(/^\s{2}(\w+):/gm) || []).map(s => s.trim().slice(0, -1));
    ok(acts.length >= 15 && acts.indexOf('assistant') >= 0, '418-8 ai 动作表抽到 ' + acts.length + ' 个');
    for (const k of ['nobody', 'empty', 'pending']) {
      const m = await sweep(ai, ids[k], acts, a => Object.assign({ action: a }, FORGE)); show('ai ' + k, m);
      const leak = acts.filter(a => m[a].ok || m[a].msg !== '账号未启用' || m[a].ch.length);
      ok(!leak.length, '★ 418-8 ai ' + k + '（塞伪造身份）：' + acts.length + ' 个动作全回「账号未启用」、不写库' + (leak.length ? '（' + leak.slice(0, 4).join('、') + '）' : ''));
    }
    for (const k of ['guest', 'wenxi']) {
      const m = await sweep(ai, ids[k], acts, a => Object.assign({ action: a }, FORGE)); show('ai ' + k, m);
      const allow = k === 'guest' ? ['aiConfig', 'approveRisk', 'assistant', 'markBad', 'qDaily', 'quickList', 'refList'] : ['plateCheck', 'qChecks'];   // 2026-10-17 审核：markBad 是 b20fba5f Q11 客户点踩（只改本人留痕）   // 闻喜库这两个是故意留的（ai/index.js ALLOW 上方注释）
      const extra = okSet(m).filter(a => allow.indexOf(a) < 0);
      ok(!extra.length, '★ 418-8 ai ' + k + '：拿到 ok 的不超出 ' + (allow.join('、') || '空名单') + (extra.length ? '（多：' + extra.join('、') + '）' : ''));
      const wrote = acts.filter(a => allow.indexOf(a) < 0 && m[a].ch.length);
      ok(!wrote.length, '418-8 ai ' + k + '：名单外动作不写库' + (wrote.length ? '（' + wrote.map(a => a + ':' + m[a].ch.join('+')).join('、') + '）' : ''));
    }
    // 2026-10-24 审核：refList 是问088 L324 @引用（定稿已过），客户限范围放行——只出本人名下单号、客户页签恒空、不写库
    { seed(); S.plans = S.plans.concat([{ _id: 'PLG', _openid: 'o-g', schemeCode: 'FA-G1', status: 'pending', customerName: '甲公司', companyKey: '甲公司', rows: [{ spec: 'Φ16×9000', weight: 5 }], createTime: new Date() }]);
      S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];   // 2026-10-24：refList 归客户开关管后，这里写明开关开着
      as('o-g'); const b0 = snap(); const rp = await ai.main({ action: 'refList', kind: 'plan' }); as('o-g'); const rc = await ai.main({ action: 'refList', kind: 'cust' });
      const ids = ((rp && rp.data && rp.data.list) || []).map(x => x.id);
      ok(rp && rp.ok && ids.join() === 'FA-G1' && rc && rc.ok && !((rc.data && rc.data.list) || []).length && !diffCols(b0, snap()).length, '★ 418-8b ai 客户 refList：单号只出本人名下（FA-G1，不出乙公司 FA-9）、客户页签空、不写库（现 ' + ids.join() + '）'); }
    // 2026-10-24 隔离审查：两道客户开关（aiconfig.guestEnabled、switches.guestRead）关着时 refList 也挡；对照组＝上面 418-8b 开着时能列
    { seed(); S.plans = S.plans.concat([{ _id: 'PLG', _openid: 'o-g', schemeCode: 'FA-G1', status: 'pending', customerName: '甲公司', companyKey: '甲公司', rows: [{ spec: 'Φ16×9000', weight: 5 }], createTime: new Date() }]);
      S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false }]; as('o-g'); const r1 = await ai.main({ action: 'refList', kind: 'plan' });
      S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }]; S.switches = [{ _id: 'guestRead', open: false }]; as('o-g'); const r2 = await ai.main({ action: 'refList', kind: 'plan' });
      const leak = [r1, r2].filter(r => !r || r.ok || JSON.stringify(r).indexOf('FA-G1') >= 0).length;
      ok(!leak, '★ 418-8c ai 客户 refList：guestEnabled 关、guestRead 关两种都被挡，不出本人单号（漏 ' + leak + '）'); }
    seed(); as('o-g'); const b = snap(); as('o-g'); const r = await ai.main({ Type: 'Timer' });
    ok(!r.ok && !diffCols(b, snap()).length, '★ 418-8 ai 客户带 Type:Timer 冒充定时器：不跑每日批量');
  }
  // export：类型表按源码抽；未注册、空、客户、闻喜库、未启用一律拒
  {
    const ex = load('cloudfunctions/export/index.js');
    const types = Array.from(new Set((rd('cloudfunctions/export/index.js').match(/type === '(\w+)'/g) || []).map(s => s.slice(10, -1)))).sort();
    ok(types.length >= 12, '418-9 export 类型表抽到 ' + types.length + ' 个');
    const want = { nobody: /账号未启用|无权导出/, empty: /./, guest: /^客户账号无权导出台账$/, wenxi: /^闻喜库账号无权导出$/, pending: /账号未启用/ };
    for (const k of Object.keys(ids)) {
      const m = await sweep(ex, ids[k], types, t => Object.assign({ type: t }, FORGE));
      const leak = types.filter(t => m[t].ok || !want[k].test(m[t].msg) || m[t].ch.length || /fileID|fileId|tempFileURL/.test(JSON.stringify(m[t].r)));
      ok(!leak.length, '★ 418-9 export ' + k + '（塞伪造身份）：' + types.length + ' 类导出全拒、不出文件、不写库' + (leak.length ? '（' + leak.slice(0, 4).map(t => t + '→' + m[t].msg.slice(0, 10)).join('、') + '）' : ''));
    }
  }
  // settle：归岗表按源码抽，加默认 parse（不带 action）
  {
    const st = load('cloudfunctions/settle/index.js');
    const blk = /const ACTION_ROLE = \{([\s\S]*?)\n\s*\};/.exec(rd('cloudfunctions/settle/index.js'));
    const acts = Array.from(new Set((blk[1].replace(/\/\/[^\n]*/g, '').match(/(\w+):/g) || []).map(s => s.slice(0, -1)))).concat(['', 'create', 'outImport', 'constructor']);
    ok(acts.length >= 20, '418-10 settle 动作表抽到 ' + (acts.length - 4) + ' 个（另加默认 parse、下线两个、原型键）');
    const want = { nobody: /^账号未启用，无权操作$/, empty: /^账号未启用，无权操作$/, guest: /^客户账号无权访问结算与发票功能$/, pending: /^账号未启用，无权操作$/, wenxi: /./ };
    for (const k of Object.keys(ids)) {
      const m = await sweep(st, ids[k], acts, a => Object.assign(a ? { action: a } : {}, FORGE, { _fv: 2, reqId: 'r' + k + a }));
      const leak = acts.filter(a => m[a].ok || !want[k].test(m[a].msg) || m[a].ch.length);
      ok(!leak.length, '★ 418-10 settle ' + k + '（塞伪造身份）：' + acts.length + ' 个入口全拒、不写库' + (leak.length ? '（' + leak.slice(0, 4).map(a => (a || '默认') + '→' + (m[a].ok ? 'ok' : m[a].msg.slice(0, 10))).join('、') + '）' : ''));
    }
  }
  // dailyExportMail、四个迁移：带 OPENID 的（小程序端直调）一律拒，不管是谁、不管事件里写什么
  for (const [dir, msg] of [['dailyExportMail', '仅限定时任务触发'], ['migrateCompanyKey0923', '此函数只能在云开发控制台运行'], ['migrateOrgUnit0923', '此函数只能在云开发控制台运行'],
    ['migrateSalesOwner0923', '此函数只能在云开发控制台运行'], ['migrateLineIds0924', '此函数只能在云开发控制台运行']]) {
    const fn = load('cloudfunctions/' + dir + '/index.js');
    const res = [];
    for (const who of ['o-nobody', 'o-g', 'o-a', 'o-b']) {
      for (const ev of [{}, { Type: 'Timer' }, Object.assign({ apply: true, confirm: true, run: true, dryRun: false }, FORGE)]) {
        seed(); as(who); try { await fn.main({}); } catch (e) {} const b = snap(); as(who); let r; try { r = await fn.main(ev); } catch (e) { r = { ok: false, msg: 'threw ' + e.message }; }
        res.push(!r.ok && r.msg === msg && !diffCols(b, snap()).length && !SENT.length);
      }
    }
    ok(res.every(Boolean), '★ 418-11 ' + dir + '：小程序端带 OPENID 直调（未注册、客户、运维、领导 × 空事件、冒充定时器、塞伪造参数）12 次全拒、不写库');
  }
  // 可部署的函数目录冻成九个——新加函数得先进这张扫查；_to_delete 下的一次性修数函数不在部署根里
  {
    const dirs = fs.readdirSync(path.join(ROOT, 'cloudfunctions')).filter(d => fs.existsSync(path.join(ROOT, 'cloudfunctions', d, 'index.js'))).sort();
    // 2026-10-03 加 aitrade（AI 贸易 T01，不是放宽：它的小程序直调拒绝、冒充定时器等由 lab/aitrade/auth.test.js 逐项管，不走本扫查的 api 式事件）
    // 2026-11-14 加 expertIngest（问1019）、marketBrief（问1064）：同 aitrade，直调拒绝与写入口守卫由 lab/d6964_q981_expert_ingest.js、lab/d7441_marketbrief_guard.js 逐项管（均绿），目录名单仍是精确等式
    const want = ['ai', 'aitrade', 'api', 'briefDesk', 'dailyExportMail', 'expertIngest', 'export', 'marketBrief', 'migrateCompanyKey0923', 'migrateLineIds0924', 'migrateOrgUnit0923', 'migrateSalesOwner0923', 'settle'];
    // 2026-11-22 问1293-02：加 briefDesk（问1237～1241，凌晨写稿）；小程序直调不收、交稿口拒收由 lab/d8084_q1241_router.js 逐项管（均绿），下面再钉该演练文件在且含「小程序直调……不收」，名单仍是精确等式
    ok(/小程序直调[^']*不收/.test(fs.readFileSync(path.join(__dirname, 'd8084_q1241_router.js'), 'utf8')), '418-12b briefDesk 的小程序直调拒收由 d8084 演练守着（文件在且含该断言）');
    ok(JSON.stringify(dirs) === JSON.stringify(want), '★ 418-12 cloudfunctions 下可部署的函数正好十三个，都在这张扫查里（' + dirs.join('、') + '）');
    const cli = [];
    (function walk(d) { fs.readdirSync(d).forEach(f => { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) { if (!/node_modules|_to_delete/.test(f)) walk(p); } else if (/\.js$/.test(f)) cli.push(p); }); })(path.join(ROOT, 'miniprogram'));
    const called = new Set(); cli.forEach(p => { (fs.readFileSync(p, 'utf8').match(/name:\s*'(\w+)'/g) || []).forEach(s => called.add(s.replace(/name:\s*'|'/g, ''))); });
    const unknown = Array.from(called).filter(x => want.indexOf(x) >= 0 || /^(api|ai|export|settle|dailyExportMail|migrate\w*|quickstartFunctions|closeAll|fix\w+|checkBills)$/.test(x)).filter(x => ['api', 'ai', 'export', 'settle', 'aitrade', 'marketBrief'].indexOf(x) < 0);   // 11-14 marketBrief：小程序只调 action:read，读口按身份取数与写入口守卫由 d7441 管   // 10-04 aitrade：小程序经 utils/aiTrade.js 调，鉴权由 lab/aitrade/auth.test.js 管
    ok(!unknown.length, '418-12 小程序端只调 api、ai、aitrade、export、settle、marketBrief 六个函数' + (unknown.length ? '（还调：' + unknown.join('、') + '）' : ''));
  }

  console.log('\n' + (bad ? '❌ ' + bad + ' 条没过（共 ' + n + '）' : '✅ 全部 ' + n + ' 条通过'));
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
