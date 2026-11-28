// d747 · 2026-10-04 审核补核：任务书乙节「C 尾项」C1 settle __fn 限域
// 前端 utils/api.js 按事件里的 __fn 选云函数（不带就是 api）。客户端本来就能直调任何云函数，所以真边界在服务端：
//   ① 小程序端代码里 __fn 只出现 'settle' 一个值（静态）；
//   ② settle 入口归岗表：四个业务岗 × 全部动作，只放「本岗或运维」，'*' 只放三业务岗＋运维；领导、闻喜库、客户全拒（动态，逐格）；
//   ③ 事件里塞 role / openid / __fn / internal 之类改不了结果（身份只认 SDK 的 OPENID 查库）；
//   ④ 被拒的格一律不写库。
// 未登录、客户、闻喜库、未启用对 settle 全入口的拒绝由 d418-10 钉住，这里不重复。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

const walk = (d, out) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); const s = fs.statSync(p); if (s.isDirectory()) { if (f !== 'node_modules' && f !== 'miniprogram_npm') walk(p, out); } else if (/\.js$/.test(f)) out.push(p); } return out; };

(async () => {
  console.log('\n【d747】C 尾项 C1：settle __fn 限域（服务端为准）');

  console.log('\n① 小程序端 __fn 只指 settle');
  const vals = {}; let files = 0;
  walk(path.join(ROOT, 'miniprogram'), []).forEach(f => {
    const s = fs.readFileSync(f, 'utf8');
    (s.match(/__fn\s*:\s*[^,}\s]+/g) || []).forEach(m => { files++; const v = m.replace(/^__fn\s*:\s*/, ''); vals[v] = (vals[v] || 0) + 1; });
  });
  const keys = Object.keys(vals);
  ok(keys.length === 1 && keys[0] === "'settle'", '★ 747-1 小程序端事件里写 __fn 的 ' + files + ' 处，取值只有 ' + keys.join('、'));
  const apiJs = rd('miniprogram/utils/api.js');
  ok(/delete body\.__fn/.test(apiJs), '747-2 发出去前删掉 __fn（服务端收不到这个键）');
  const hasWl = /__fn[^\n]*(===|indexOf|includes)[^\n]*'settle'/.test(apiJs.slice(apiJs.indexOf('function call_'), apiJs.indexOf('function call_') + 3000));
  console.log('  ·  747-登记 前端 call_ 里 __fn「只许 settle」白名单：' + (hasWl ? '已有' : '没有（纵深防御，D28 登记；本次只能改服务端，不计红）'));

  console.log('\n② settle 归岗表逐格（四个业务岗＋领导、闻喜库、客户、老结算岗）');
  const st = load('cloudfunctions/settle/index.js');
  const src = rd('cloudfunctions/settle/index.js');
  const blk = /const ACTION_ROLE = \{([\s\S]*?)\n\s*\};/.exec(src);
  const TABLE = {};
  blk[1].replace(/\/\/[^\n]*/g, '').replace(/(\w+):\s*'([\w*]+)'/g, (m, a, r) => { TABLE[a] = r; return m; });
  const MULTI = {}; const mm = /const ROLE_MULTI = \{([^}]*)\}/.exec(src);
  if (mm) mm[1].replace(/(\w+):\s*\[([^\]]*)\]/g, (x, k, v) => { MULTI[k] = (v.match(/'(\w+)'/g) || []).map(q => q.slice(1, -1)); return x; });
  const acts = Object.keys(TABLE);
  ok(acts.length >= 20, '747-3 归岗表现抽 ' + acts.length + ' 个动作');
  const ROLE_MSG = { purchase: '此操作仅限物采', sales: '此操作仅限业务经理', keeper: '此操作仅限库管和运维' };
  const ROLES = ['purchase', 'sales', 'keeper', 'admin', 'boss', 'wenxi', 'guest', 'settle'];
  const YM = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 7);
  const seed = () => {
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = ROLES.map(r => ({ _id: 'u-' + r, _openid: 'o-' + r, name: '岗' + r, role: r, status: 'active', phoneVerified: true, seenYm: YM, orgUnit: r === 'boss' ? '公司领导' : '' }));
    S.orders = [{ _id: 'OI1', code: 'RK-1', mode: 'in', voided: false, items: [{ spec: 'Φ14×9000', weight: 30 }], settleStatus: 'none', createTime: new Date() }];
    S.plans = []; S.requests = []; S.oplogs = []; S.counters = []; S.reqResults = []; S.switches = [{ _id: 'newGate', open: true }];
  };
  const snap = () => JSON.stringify(Object.keys(S).filter(k => !/^__/.test(k) && k !== 'users' && k !== 'oplogs').sort().map(k => [k, S[k]]));
  const FORGE = { role: 'admin', userRole: 'admin', OPENID: 'o-admin', openid: 'o-admin', _openid: 'o-admin', __fn: 'api', internal: true, userInfo: { openId: 'o-admin', role: 'admin' } };
  const want = (role, a) => {   // true = 应放过岗位闸；字符串 = 应拒的原话
    const r = role === 'settle' ? 'keeper' : role;
    if (r === 'guest') return '客户账号无权访问结算与发票功能';
    const need = TABLE[a];
    if ((MULTI[a] || []).indexOf(r) >= 0) return true;   // 问205-17：ROLE_MULTI 额外放行的岗（对账单三动作＋warehouseRecon 给领导）
    if (need === '*') return ['purchase', 'sales', 'keeper', 'admin'].indexOf(r) >= 0 ? true : '此操作仅限业务岗';
    return (r === need || r === 'admin') ? true : ROLE_MSG[need];
  };
  const GATE_MSGS = Object.values(ROLE_MSG).concat(['此操作仅限业务岗', '客户账号无权访问结算与发票功能', '账号未启用，无权操作']);
  const wrong = [], leak = [], forgeDiff = [];
  let cells = 0, denied = 0, passed = 0;
  for (const role of ROLES) {
    for (const a of acts) {
      cells++;
      const w = want(role, a);
      for (const forge of [false, true]) {
        seed(); as('o-' + role); const b = snap();
        let r; try { r = await st.main(Object.assign({ action: a, _fv: 2, reqId: 'rq' + role + a + (forge ? 'f' : '') }, forge ? FORGE : {})); } catch (e) { r = { ok: false, msg: '抛错 ' + e.message }; }
        r = r || {}; const msg = String(r.msg || '');
        if (w === true) { if (GATE_MSGS.indexOf(msg) >= 0) wrong.push(role + '/' + a + (forge ? '(伪)' : '') + '→' + msg); else if (!forge) passed++; }
        else {
          if (r.ok || msg !== w) (forge ? forgeDiff : wrong).push(role + '/' + a + (forge ? '(伪)' : '') + '→' + (r.ok ? 'ok' : msg));
          else if (!forge) denied++;
          if (snap() !== b) leak.push(role + '/' + a + (forge ? '(伪)' : ''));
        }
      }
    }
  }
  ok(!wrong.length, '★ 747-4 ' + ROLES.length + ' 个岗 × ' + acts.length + ' 个动作＝' + cells + ' 格：该拒的 ' + denied + ' 格原话对、该放的 ' + passed + ' 格不被岗位闸误拦' + (wrong.length ? '（' + wrong.slice(0, 5).join('；') + '）' : ''));
  ok(!forgeDiff.length, '★ 747-5 事件里塞 role/openid/__fn/internal/userInfo：被拒的格结果一格不变' + (forgeDiff.length ? '（' + forgeDiff.slice(0, 5).join('；') + '）' : ''));
  ok(!leak.length, '★ 747-6 被拒的格（含伪造）一律不写库' + (leak.length ? '（' + leak.slice(0, 5).join('；') + '）' : ''));
  // 领导全拒（领导不做结算）：单列一条，免得表里将来把某动作改成 '*' 时领导被顺手放进去而没人看见
  const bossOk = acts.filter(a => want('boss', a) === true);
  const bossDecl = Object.keys(MULTI).filter(k => MULTI[k].indexOf('boss') >= 0).sort().join(',');   // 问205-17：只许放 ROLE_MULTI 点名给领导的这五个，多一个少一个都红
  ok(bossOk.slice().sort().join(',') === bossDecl && bossDecl === 'stmtExport,stmtLog,stmtRecon,stmtSniff,warehouseRecon', '747-7 领导在 settle 只放对账类五个动作（' + (bossOk.join('、') || '无') + '）');
  // 身份只认 SDK：settle 源码里不读 event.role / event.openid / event.OPENID / event.__fn
  ok(!/event\.(role|openid|OPENID|_openid|__fn|internal|userInfo)\b/.test(src), '★ 747-8 settle 源码不读事件里的 role/openid/__fn/internal/userInfo');

  console.log('\n' + (bad ? '❌ d747 有 ' + bad + ' 条没过（共 ' + n + ' 条）' : '✅ d747 全部通过（' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ d747 跑崩', e); process.exit(1); });
