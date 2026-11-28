// d3258 · 问088 L346／L347／L364／L372／L371 云端部分：会话星标与归类、提醒暂停与个人静音、用量明细
// 正例＋反证：撤掉任一处改动，对应断言变红。末行「共 N 项，通过 M，失败 K」
const path = require('path'), fs = require('fs');
process.env.FIXED_NOW = '2026-10-19T02:00:00Z';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const Module = require('module');
function loadSrc(file, src) { const P = path.join(__dirname, '..', file); const m = new Module(P, module); m.filename = P; m.paths = Module._nodeModulePaths(path.dirname(P)); m._compile(src, P); return m.exports; }
function fake() {
  const rows = []; let id = 0;
  const match = (r, q) => Object.keys(q).every(k => r[k] === q[k]);
  return { rows,
    where: q => { let lim = 1e9; const api = { orderBy: () => api, limit: n => { lim = n; return api; }, get: async () => ({ data: rows.filter(r => match(r, q)).slice(0, lim).map(r => JSON.parse(JSON.stringify(r))) }) }; return api; },
    doc: _id => ({ update: async ({ data }) => { Object.assign(rows.find(x => x._id === _id), data); }, remove: async () => { const i = rows.findIndex(x => x._id === _id); if (i >= 0) rows.splice(i, 1); } }),
    add: async ({ data }) => { rows.push(Object.assign({ _id: 'r' + (++id) }, data)); } };
}
const HF = 'cloudfunctions/ai/history.js', XF = 'cloudfunctions/ai/x088_g4.js';
async function suiteMark(Hsrc, Xsrc, label) {
  const out = [], put = (c, m) => out.push([!!c, label + m]);
  const H = loadSrc(HF, Hsrc);
  const X = loadSrc(XF, Xsrc.replace("require('./history.js')", 'H_'));  // 占位，下面单独处理
  return { out, put, H, X };
}
// x088_g4.js 依赖 ./history.js，用真实路径加载；变异时只改被测文件文本，history 同理，二者各自编译后互相不引用
function loadPair(hText, xText) {
  const dir = path.join(__dirname, '..', 'cloudfunctions/ai');
  const Hm = new Module(path.join(dir, 'history.js'), module); Hm.filename = path.join(dir, 'history.js'); Hm.paths = Module._nodeModulePaths(dir); Hm._compile(hText, Hm.filename);
  const orig = Module._load;
  Module._load = function (req, parent, isMain) { if (req === './history.js' && parent && parent.filename === path.join(dir, 'x088_g4.js')) return Hm.exports; return orig.apply(this, arguments); };
  const Xm = new Module(path.join(dir, 'x088_g4.js'), module); Xm.filename = path.join(dir, 'x088_g4.js'); Xm.paths = Module._nodeModulePaths(dir);
  try { Xm._compile(xText, Xm.filename); } finally { Module._load = orig; }
  return { H: Hm.exports, X: Xm.exports };
}
async function suite(hText, xText) {
  const out = [], put = (c, m) => out.push([!!c, m]);
  const { H, X } = loadPair(hText, xText);
  const c = fake();
  const a = { _openid: 'oa', role: 'sales' }, b = { _openid: 'ob', role: 'sales' }, a2 = { _openid: 'oa', role: 'keeper' };
  await H.save(c, a, 'sidAaaa0001', '三级螺纹 25 库存', { text: '剩 58.400 吨' });
  await H.save(c, a, 'sidAaaa0002', '某某钢构 欠款', { text: '没有' });
  await H.save(c, b, 'sidBbbb0001', 'b 的会话', { text: '好' });
  let l = await H.list(c, a);
  put(l.length === 2 && l.every(x => x.star === false && x.tag === null), 'L347 列表带 star／tag，默认无星无标签');
  const r1 = await X.mark(c, a, { sid: 'sidAaaa0001', star: true });
  l = await H.list(c, a);
  put(r1.ok && l.filter(x => x.star).length === 1 && l.find(x => x.sid === 'sidAaaa0001').star === true, 'L347 打星标成功，列表里这条 star＝true');
  put((await X.mark(c, a, { sid: 'sidAaaa0001', star: false })).ok && (await H.list(c, a)).every(x => !x.star), 'L347 取消星标');
  const rb = await X.mark(c, b, { sid: 'sidAaaa0001', star: true });
  put(!rb.ok && !c.rows.find(r => r.sid === 'sidAaaa0001').star, 'L347 隔离：b 不能给 a 的会话打星标');
  put(!(await X.mark(c, a2, { sid: 'sidAaaa0001', star: true })).ok, 'L347 隔离：同 openid 换了岗位（身份指纹变）打不上');
  const t1 = await X.mark(c, a, { sid: 'sidAaaa0002', tag: { kind: 'cust', text: '某某钢构' } });
  put(t1.ok && (await H.list(c, a)).find(x => x.sid === 'sidAaaa0002').tag.text === '某某钢构', 'L346 归到客户成功，列表带标签');
  put((await X.mark(c, a, { sid: 'sidAaaa0002', tag: { kind: 'spec', text: '三级螺纹 25' } })).ok && (await H.list(c, a)).find(x => x.sid === 'sidAaaa0002').tag.kind === 'spec', 'L346 改归到规格');
  put(!(await X.mark(c, a, { sid: 'sidAaaa0002', tag: { kind: 'evil', text: 'x' } })).ok || (await H.list(c, a)).find(x => x.sid === 'sidAaaa0002').tag === null, 'L346 归类种类只认客户／规格，别的种类不存');
  const long = '很'.repeat(60);
  await X.mark(c, a, { sid: 'sidAaaa0002', tag: { kind: 'cust', text: long } });
  put((await H.list(c, a)).find(x => x.sid === 'sidAaaa0002').tag.text.length === 20, 'L346 标签最多 20 字');
  await X.mark(c, a, { sid: 'sidAaaa0002', tag: { kind: 'cust', text: '' } });
  put((await H.list(c, a)).find(x => x.sid === 'sidAaaa0002').tag === null, 'L346 空文本＝取消归类');
  put(!(await X.mark(c, a, { sid: '../x', star: true })).ok && !(await X.mark(c, a, { sid: 'sidAaaa0001' })).ok, 'L347 坏 sid、无改动一律拒');
  // L371 用量
  const logs = [{ openid: 'oa', action: 'assistant', ok: true, tokens: 12000 }, { openid: 'oa', action: 'assistant', ok: false, tokens: 3000 }, { openid: 'ob', action: 'qTodo', ok: true, tokens: 500 }, { openid: 'oa', action: 'readFile', ok: true, tokens: 8000 }, { openid: 'oz', action: 'weird', ok: true, tokens: 1 }];
  const u = X.usageOf(logs, { oa: 'boss', ob: 'keeper' }, { boss: '公司领导', keeper: '库管' }, ['boss', 'keeper']);
  put(u.byRole.rows.length === 3 && u.byRole.rows[0].name === '公司领导' && u.byRole.rows[0].calls === 3 && u.byRole.rows[0].ok === 2 && u.byRole.rows[0].tokens === 23000, 'L371 按岗位：公司领导 3 次、成功 2、用量 23000 token');
  put(u.byRole.total.calls === 5 && u.byRole.total.tokens === 23501, 'L371 合计＝各行之和');
  const pg = u.byPage.rows.map(r => r.name + ':' + r.calls).join();
  put(pg === '问 AI 页:2,今天先办:1,导入页:1,其他:1', 'L371 按页面：问 AI 页 2、今天先办 1、导入页 1、其他 1（实得 ' + pg + '）');
  put(!/text|content|question|q"/.test(JSON.stringify(u)), 'L371 明细里没有任何内容字段，只有次数与用量');
  return out;
}
(async () => {
  const hT = R(HF), xT = R(XF);
  (await suite(hT, xT)).forEach(([c, m]) => ok(c, m));
  const MUT = [
    ['列表不带星标', HF, "star: !!x.star, arch: x.arch === true, cons: x.cons === true, tag: x.tag || null, ", ''],
    ['标签不限种类', XF, "TAG_KINDS.indexOf(t.kind) >= 0 ? { kind: t.kind, text: txt } : null", '{ kind: t.kind, text: txt }'],
    ['标签不限长', XF, 'clip(t.text, 20)', 'clip(t.text, 200)'],
    ['星标不验身份', XF, ' || x.scope !== HIST.scopeOf(me)', ''],
    ['星标不验本人', XF, "where({ openid: me._openid, sid: e.sid }).limit(1).get();\n  const x = ((r && r.data) || [])[0];\n  if (!x || x.openid !== me._openid || ", "where({ sid: e.sid }).limit(1).get();\n  const x = ((r && r.data) || [])[0];\n  if (!x || "],
    ['合计不算', XF, "{ name: '合计', calls: s.calls + r.calls, ok: s.ok + r.ok, tokens: s.tokens + r.tokens }", "{ name: '合计', calls: s.calls, ok: s.ok, tokens: s.tokens }"],
    ['成功不计', XF, 'if (l.ok) row.ok++;', '']
  ];
  for (const [name, f, a, b] of MUT) {
    const t = f === HF ? hT : xT;
    if (t.indexOf(a) < 0) { ok(false, '反证 ' + name + '：找不到要撤的原文'); continue; }
    let red = 0; try { red = (await suite(f === HF ? t.split(a).join(b) : hT, f === XF ? t.split(a).join(b) : xT)).filter(x => !x[0]).length; } catch (e) { red = 1; }
    ok(red > 0, '反证 ' + name + '：撤掉后红 ' + red + ' 条');
  }
  // ===== 提醒：暂停与个人静音（api 写入口＋aitrade 读判据）=====
  const U = (id, role) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true });
  const call = (api, who, extra) => { as(who); return api.main(Object.assign({ action: 'setAiRemindPref' }, extra)); };
  const base = { on: true, dailyMax: 3, quietFrom: 22, quietTo: 7 };
  async function apiSuite(api) {
    const out = [], put = (c, m) => out.push([!!c, m]);
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = [U('b', 'sales')];
    const r1 = await call(api, 'o-b', { pref: Object.assign({}, base, { paused: true }) });
    put(r1.ok && r1.data.pref.paused === true && S.ai_remind_pref[0].paused === true, 'L364 暂停可存');
    const r2 = await call(api, 'o-b', { resume: true });
    put(r2.ok && r2.data.pref.paused === false && S.ai_remind_pref[0].paused === false && S.ai_remind_pref[0].dailyMax === 3, 'L364 恢复只把暂停改回 false，别的偏好原样');
    await call(api, 'o-b', { pref: Object.assign({}, base, { dailyMax: 2, paused: true }) });
    await call(api, 'o-b', { resume: true });
    put(S.ai_remind_pref[0].dailyMax === 2, 'L364 恢复不动每天最多');
    put(!(await call(api, 'o-b', { pref: Object.assign({}, base, { paused: 'yes' }) })).ok, 'L364 暂停非布尔拒');
    const r3 = await call(api, 'o-b', { pref: Object.assign({}, base, { quietMy: { from: 12, to: 14 } }) });
    put(r3.ok && r3.data.pref.quietMy && r3.data.pref.quietMy.from === 12 && r3.data.pref.quietMy.to === 14, 'L372 个人静音 12～14 点可存');
    const bad = [{ from: 14, to: 12 }, { from: 7, to: 12 }, { from: 12, to: 22 }, { from: 12.5, to: 14 }, { from: 12 }, 'x'];
    let allBad = true; for (const q of bad) { if ((await call(api, 'o-b', { pref: Object.assign({}, base, { quietMy: q }) })).ok) allBad = false; }
    put(allBad, 'L372 个人静音：起止颠倒、起点早于 8 点、止点晚于 21 点、小数、缺项、非对象一律拒');
    put((await call(api, 'o-b', { pref: Object.assign({}, base, { quietMy: null }) })).ok && S.ai_remind_pref[0].quietMy === null, 'L372 删除个人静音（置空）');
    put(!(await call(api, 'o-b', { pref: Object.assign({}, base, { quietFrom: 23 }) })).ok, '老规矩仍在：放宽不打扰起点被拒');
    return out;
  }
  const AF = 'cloudfunctions/api/index.js';
  (await apiSuite(load(AF))).forEach(([c, m]) => ok(c, m));
  const asrc = R(AF);
  const AM = [
    ['暂停不存', "paused: p.paused === true, quietMy: p.quietMy || null,", "quietMy: p.quietMy || null,"],
    ['恢复改坏', "const nx = Object.assign({}, cur, { paused: false, updatedAt: new Date() });", "const nx = Object.assign({}, { paused: false }, { updatedAt: new Date() });"],
    ['静音不验顺序', "p.quietMy.from < p.quietMy.to", "true"],
    ['静音放宽到凌晨', "p.quietMy.from >= 8 && p.quietMy.to <= 21", "p.quietMy.from >= 0 && p.quietMy.to <= 24"]
  ];
  for (const [name, from, to] of AM) {
    if (asrc.split(from).length < 2) { ok(false, '反证 ' + name + '：找不到要撤的原文'); continue; }
    let red = 0; try { red = (await apiSuite(load(AF, { replace: [{ from, to }] }))).filter(x => !x[0]).length; } catch (e) { red = 1; }
    ok(red > 0, '反证 ' + name + '：撤掉后红 ' + red + ' 条');
  }
  // aitrade 读判据
  const NF = 'cloudfunctions/aitrade/notify.js';
  const ntext = R(NF);
  function nsuite(Nm) {
    const out = [], put = (c, m) => out.push([!!c, m]);
    const bj = h => Date.UTC(2026, 9, 19, h - 8, 0, 0);   // 北京时间 10-19 当天 h 点
    const cfg = {};
    const rp0 = Nm.remindPrefOf(null), rpP = Nm.remindPrefOf({ paused: true }), rpQ = Nm.remindPrefOf({ quietMy: { from: 12, to: 14 } });
    put(rp0.on === true && rpP.on === false, 'L364 暂停等同关：不推');
    put(Nm.inQuietWith(cfg, rp0, bj(13)) === false && Nm.inQuietWith(cfg, rpQ, bj(13)) === true, 'L372 13 点：无个人静音可推，有 12～14 静音不推');
    put(Nm.inQuietWith(cfg, rpQ, bj(15)) === false && Nm.inQuietWith(cfg, rpQ, bj(23)) === true, 'L372 15 点可推、23 点仍在默认静音（只加不减）');
    put(Nm.quietEndWith(cfg, rpQ, bj(13)) === bj(14), 'L372 静音内的提醒顺延到 14 点');
    put(Nm.remindPrefOf({ quietMy: { from: 6, to: 9 } }).quiet2 === null && Nm.remindPrefOf({ quietMy: { from: 14, to: 12 } }).quiet2 === null, 'L372 不合规的个人静音窗口当没设');
    return out;
  }
  try {
    (nsuite(loadSrc(NF, ntext))).forEach(([c, m]) => ok(c, m));
    const NM = [['暂停不当关', "d.on === false || d.paused === true", "d.on === false"], ['个人静音不进判据', " || !!(rp && rp.quiet2 && inQuiet(rp.quiet2, ms))", ''], ['个人静音不顺延', ".concat(rp && rp.quiet2 ? [rp.quiet2] : [])", '']];
    for (const [name, a, b] of NM) {
      if (ntext.indexOf(a) < 0) { ok(false, '反证 ' + name + '：找不到要撤的原文'); continue; }
      let red = 0; try { red = nsuite(loadSrc(NF, ntext.split(a).join(b))).filter(x => !x[0]).length; } catch (e) { red = 1; }
      ok(red > 0, '反证 ' + name + '：撤掉后红 ' + red + ' 条');
    }
  } catch (e) { ok(false, 'aitrade/notify.js 加载失败：' + e.message); }
  // 接线
  const idx = R('cloudfunctions/ai/index.js');
  ok(/histMark:\s+INTERNAL\.concat\(\['guest'\]\)/.test(idx) && /histMark: async \(me, e\) =>/.test(idx) && (idx.match(/const NO_QUOTA = \[([^\]]*)\]/) || [])[1].indexOf("'histMark'") >= 0, 'ai 入口接线：histMark 岗位表、处理器、免额度三处齐');
  ok(/usage: await usageDetail\(me, logs, inWin\)/.test(idx) && /if \(me\.role !== 'admin' && me\.role !== 'boss'\) return null;/.test(idx), 'L371 usage 只给运维和公司领导，随 aiStats 返回');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K > 0 ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
