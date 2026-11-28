'use strict';
// d1383 · api action 全量矩阵（E2 路）：任务书写的「约 161 个」是估数，真值取 docs/清单/api-action.md 的 api 段（由 tools/gen_lists.py 机械生成）。
// 逐个 action 用 7 岗位＋无身份＋停用／已退出／没验号 各调一次（stub 库，每次重置账号状态），出矩阵 docs/上线-20261010/action矩阵-api.md。
// 断言：①矩阵行数＝清单行数 ②无身份只放 register/bindPhone/me/qPublicStock ③停用、已退出、没验号放行的集合逐个登记 ④客户／闻喜库放行 ⊆ 清单第六列的 GUEST_ALLOW／WENXI_ALLOW＋入口例外。
// 反证（load 的 drop 去掉对应闸那一行）：无身份闸、客户闸、闻喜库闸、没验号闸各去掉一次，对应断言必须红。
// 跑法：node lab/d1383_action_matrix.js            D1383_OUT=路径 改输出位置；D1383_NOOUT=1 不写文件
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const { load, S, as } = require('./load');
const DROP = process.env.D1383_DROP ? JSON.parse(process.env.D1383_DROP) : [];
const api = load('cloudfunctions/api/index.js', { drop: DROP });
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const md = fs.readFileSync(path.join(ROOT, 'docs/清单/api-action.md'), 'utf8');
const sec = md.split('## api（')[1].split('\n## ')[0];
const total = md.match(/合计 (\d+) 个 = 表内 (\d+) \+ 前置\/默认 (\d+)/);
const rows = sec.split('\n').filter(l => l.startsWith('| ') && !l.startsWith('| action') && !l.startsWith('|---')).map(l => l.split('|').map(x => x.trim()));
const acts = rows.filter(r => !r[1].startsWith('（')).map(r => ({ a: r[1], seg: r[3], tabs: r[6] || '', note: r[7] || '' }));
const hdr = /^(\d+) 个/.exec(sec); const parenRows = rows.length - acts.length;
const ROLES = ['boss', 'admin', 'keeper', 'purchase', 'sales', 'guest', 'wenxi'];
const CN = { boss: '领导', admin: '运维', keeper: '库管', purchase: '物采', sales: '业务经理', guest: '客户', wenxi: '闻喜库' };
const DENY = /无权|不能|由|只有|仅|不给|未开放|归|账号未启用|不是你的|看不了|尚未注册|请先|维护中|联系管理员/;
const OPEN = ['qBoot', 'getConfig', 'qPageBoot'];   // 人人可调：认身份、落地页、首屏（d84 同口径）
const PRE_FREE = ['register', 'bindPhone', 'bindTicket', 'me', 'qPublicStock'];   // 清单备注「无身份闸」
const call = async (a, who, users) => { S.users = JSON.parse(JSON.stringify(users)); S.orders = []; S.plans = []; S.prices = []; S.requests = []; S.oplogs = []; as(who);
  try { return await api.main({ action: a }); } catch (e) { return { ok: false, msg: '抛错：' + e.message }; } };
const quiet = fn => { const e = console.error; console.error = () => {}; return fn().finally(() => { console.error = e; }); };
(async () => {
  console.log('【d1383】api action 全量矩阵');
  ok(acts.length === Number(hdr[1]) && acts.length > 200, '清单 api 段 ' + acts.length + ' 个 action（段标题写 ' + hdr[1] + '；全部云函数合计 ' + total[1] + '）；「约 161」是 10-02 估数，不当真值');
  const users = ROLES.map(r => ({ _id: r, _openid: 'o-' + r, name: CN[r], role: r, status: 'active', phoneVerified: true, company: r === 'guest' ? '山西立昂钢铁有限公司' : '' }))
    .concat([{ _id: 'off', _openid: 'o-off', name: 'off', role: 'keeper', status: 'disabled', phoneVerified: true },
      { _id: 'out', _openid: 'o-out', name: 'out', role: 'keeper', status: 'active', phoneVerified: true, loggedOut: true },
      { _id: 'np', _openid: 'o-np', name: 'np', role: 'keeper', status: 'active', phoneVerified: false }]);
  const grid = {}, extra = { anon: [], off: [], out: [], np: [] };
  await quiet(async () => {
    for (const x of acts) {
      grid[x.a] = {};
      for (const r of ROLES) { const res = await call(x.a, 'o-' + r, users); const msg = String(res && res.msg || '');
        grid[x.a][r] = res && res.ok ? '过' : (DENY.test(msg) ? '拒' : '过(参数)'); grid[x.a]['_' + r] = msg; }
      const an = await call(x.a, '', users); if (!(an && !an.ok && /尚未注册/.test(String(an.msg)))) extra.anon.push(x.a);
      for (const [k, who] of [['off', 'o-off'], ['out', 'o-out'], ['np', 'o-np']]) { const res = await call(x.a, who, users); if (res && res.ok) extra[k].push(x.a); }
    }
  });
  ok(Object.keys(grid).length === acts.length, '矩阵行数 ' + Object.keys(grid).length + ' ＝ 清单 api 段 ' + acts.length);
  ok(JSON.stringify(extra.anon.sort()) === JSON.stringify(['bindPhone', 'me', 'qPublicStock', 'register']), '无身份（没有 openid）：只有 register、bindPhone、me、qPublicStock 没被「尚未注册」拦（实得 ' + extra.anon.join('、') + '）');
  const OFF = ['bindTicket', 'logout', 'me', 'qPublicStock', 'qReqResult', 'register', 'resolveBiz'];
  ok(JSON.stringify(extra.off.sort()) === JSON.stringify(OFF), '已停用账号：只有 ' + OFF.join('、') + ' 回 ok（qReqResult 只回本人、无参回 found:false；resolveBiz 无参回无权限；其余回「账号未启用」）。实得 ' + extra.off.join('、'));
  const LO = ['login', 'logout', 'me', 'qPublicStock', 'register'];
  ok(JSON.stringify(extra.out.sort()) === JSON.stringify(LO), '已退出登录的账号：只有 ' + LO.join('、') + ' 回 ok。实得 ' + extra.out.join('、'));
  ok(JSON.stringify(extra.np.sort()) === JSON.stringify(LO), '没验手机号的账号：同上 ' + LO.join('、') + '。实得 ' + extra.np.join('、'));
  const tab = a => acts.find(x => x.a === a).tabs;
  const gset = acts.filter(x => /GUEST_ALLOW/.test(x.tabs)).map(x => x.a), wset = acts.filter(x => /WENXI_ALLOW/.test(x.tabs)).map(x => x.a);
  const free = OPEN.concat(PRE_FREE, ['login', 'logout']);
  const gx = acts.map(x => x.a).filter(a => grid[a].guest !== '拒' && gset.indexOf(a) < 0 && free.indexOf(a) < 0);
  const wx = acts.map(x => x.a).filter(a => grid[a].wenxi !== '拒' && wset.indexOf(a) < 0 && free.indexOf(a) < 0 && a !== 'cancelJoin');   // cancelJoin 在闻喜库闸前直判（申请人撤自己的加入申请），已核对不涉库存
  ok(!gx.length, '客户放行 ⊆ GUEST_ALLOW（' + gset.length + ' 个）＋入口例外；多出：' + (gx.join('、') || '无'));
  ok(!wx.length, '闻喜库放行 ⊆ WENXI_ALLOW（' + wset.length + ' 个）＋入口例外；多出：' + (wx.join('、') || '无'));
  const cnt = r => acts.filter(x => grid[x.a][r] !== '拒').length;
  ok(cnt('admin') >= cnt('boss') && cnt('boss') > cnt('guest') && cnt('guest') >= cnt('wenxi') - 3, '放行面：运维 ' + cnt('admin') + '、领导 ' + cnt('boss') + '、库管 ' + cnt('keeper') + '、物采 ' + cnt('purchase') + '、业务经理 ' + cnt('sales') + '、客户 ' + cnt('guest') + '、闻喜库 ' + cnt('wenxi'));
  if (!process.env.D1383_NOOUT && !DROP.length) {
    // 前端调用点：miniprogram 下 js 里以引号包住的 action 名出现在哪几个文件（字面量出现，不等于一定是 call）
    const files = []; (function w(d) { fs.readdirSync(d).forEach(f => { const p = path.join(d, f), s = fs.statSync(p); if (s.isDirectory()) { if (f !== 'node_modules' && f !== 'miniprogram_npm') w(p); } else if (f.endsWith('.js')) files.push(p); }); })(path.join(ROOT, 'miniprogram'));
    const txt = files.map(f => [path.relative(ROOT, f), fs.readFileSync(f, 'utf8')]);
    const callers = a => txt.filter(([, s]) => s.indexOf("'" + a + "'") >= 0 || s.indexOf('"' + a + '"') >= 0).map(([f]) => f.replace(/^miniprogram\//, '').replace(/\.js$/, ''));
    const L = ['# api action 全量矩阵（lab/d1383_action_matrix.js 生成）', '',
      '来源：docs/清单/api-action.md 的 api 段（' + acts.length + ' 个，其中前置直判 ' + acts.filter(x => x.seg === '前置/默认').length + '）；全部云函数合计 ' + total[1] + ' 个。stub 库逐岗位调用，不连云。',
      '岗位列：拒＝被权限话术拦；过(参数)＝闸门过了、没给参数；过＝直接成功。表列：清单「在哪些表里」。前端文件：miniprogram 下 js 以引号包住该 action 名的文件（字面量命中，不保证是调用）。', '',
      '| action | 分发 | ' + ROLES.map(r => CN[r]).join(' | ') + ' | 表 | 前端文件 |', '|---|---|' + ROLES.map(() => '---').join('|') + '|---|---|'];
    acts.forEach(x => { const c = callers(x.a); L.push('| ' + x.a + ' | ' + x.seg + ' | ' + ROLES.map(r => grid[x.a][r]).join(' | ') + ' | ' + (x.tabs || '') + ' | ' + (c.length ? c.length + '：' + c.slice(0, 3).join('、') + (c.length > 3 ? '…' : '') : '0') + ' |'); });
    const noCall = acts.filter(x => !callers(x.a).length).map(x => x.a);
    L.push('', '前端没有字面量命中的 action（' + noCall.length + ' 个，可能由云端定时、AI 工具、别的云函数调，或已无调用方）：' + noCall.join('、'));
    L.push('', '没做的列：幂等、失败语义、审计、写集合（需逐 action 读源码人工判，本矩阵不含）。');
    const out = process.env.D1383_OUT || path.join(ROOT, 'docs/上线-20261010/action矩阵-api.md');
    fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, L.join('\n') + '\n');
    console.log('  ·  矩阵写到 ' + path.relative(ROOT, out) + '（' + acts.length + ' 行）；前端无字面量命中 ' + noCall.length + ' 个');
  }
  if (!DROP.length && !process.env.D1383_CHILD) {
    const MUTS = [
      ['M1 去掉无身份闸', "    if (!me) return fail('尚未注册');\n", '无身份'],
      ['M2 去掉客户闸', "    if (me.role === 'guest' && GUEST_ALLOW.indexOf(action) < 0) {\n      return fail('客户账号无权进行此操作');\n    }\n", '客户放行'],
      ['M3 去掉闻喜库闸', "    if (me.role === 'wenxi' && WENXI_ALLOW.indexOf(action) < 0) {\n      return fail('闻喜库账号仅可查看提货任务并上传凭证');\n    }\n", '闻喜库放行'],
      ['M4 去掉没验号闸', "    if (needPhone(me)) return fail(NEED_PHONE_MSG);\n", '没验手机号'],
      ['M5 去掉已退出闸', "    if (loggedOutNow(me)) return fail('已退出登录，请重新登录');", '已退出登录'],
    ];
    for (const [name, line, key] of MUTS) {
      const r = cp.spawnSync(process.execPath, [__filename], { encoding: 'utf8', env: Object.assign({}, process.env, { D1383_DROP: JSON.stringify([line]), D1383_NOOUT: '1' }), maxBuffer: 1 << 26 });
      const o = r.stdout || '';
      ok(r.status !== 0 && o.split('\n').some(l => l.includes('❌') && l.includes(key)), name + ' → 红在「' + key + '」' + (r.status === 0 || !o.includes(key) ? '（子进程：' + (r.stderr || o).slice(-120).replace(/\n/g, ' ') + '）' : ''));
    }
  }
  console.log('\n' + (bad ? '❌ d1383 有 ' + bad + ' 处不对（共 ' + n + ' 条）' : '✅ d1383 全过（' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
