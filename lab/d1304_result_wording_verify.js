// d1304 · 2026-10-10 Pa 路（Codex 0003 第二节 5，P067/P071）：按结果类型定措辞，不全局替换标题
// ① 明确拒绝：注册页叫「没能提交」，结果未明核实页叫「没办成」（规格 27-reqverify 帧 9；原代码「没有办成」）
// ② 规格 27-register：明确拒绝那一帧不再写「提交失败」（未知不叫提交失败）；过时的「_submitReg 不走 submitFlow」一句改掉
// ③ 核实中的状态不是没办成：服务端回 { ok:false, verify:true }、或查到 code verify——真 utils/api.js 把 verify 标记带出来，
//    submitFlow 也带；注册页、核实页见到 verify 弹共用「已转运维核实」，不弹「没能提交 / 没办成」
// ④ 结果未明仍走共用三条出路（不说失败）
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 30));
(async () => {
  console.log('\n【d1304】P067/P071 按结果类型定措辞；核实中不说没办成');
  const rv = rd('pages/reqverify/index.js'), rg = rd('pages/register/index.js');
  ok(!/没有办成/.test(rv) && (rv.match(/alert\('没办成', err\)/g) || []).length === 2, '核实页明确拒绝两处叫「没办成」（规格帧 9）');
  ok((rg.match(/alert\('提交失败', err, \{ form: true \}\)/g) || []).length === 3, '注册页明确拒绝叫「提交失败」（2026-10-19 P067 照预览 27 帧 6/8），表单类');
  const spec = fs.readFileSync(path.join(__dirname, '..', 'docs/设计/逐页规格-20261002/27-register.md'), 'utf8');
  ok(/弹窗「提交失败」/.test(spec) && !/弹窗「没能提交」/.test(spec), '规格 27-register：明确拒绝弹窗叫「提交失败」（照预览 27 帧 6/8）');

  // ③ 真 api.js
  const sent = [], modals = [], sheets = [];
  let mode = 'verify';
  global.getApp = () => ({ globalData: {} });
  global.getCurrentPages = () => [];
  global.wx = Object.assign(global.wx || {}, {
    getRandomValues: o => { const b = new Uint8Array(o.length); for (let i = 0; i < b.length; i++) b[i] = (i * 29 + 7) & 255; o.success({ randomValues: b.buffer }); },
    cloud: { callFunction: async o => {
      sent.push(o.data);
      if (o.data.action === 'qReqResult') return { result: { ok: true, data: { found: true, code: 'verify', status: 'verify', actName: '注册', msg: '' } } };
      if (mode === 'verify') return { result: { ok: false, verify: true, msg: '这一次在等运维核实' } };
      if (mode === 'net') throw { errMsg: 'cloud.callFunction:fail request:fail timeout' };
      return { result: { ok: false, msg: 'FAKE_明确拒' } };
    } },
    showModal: o => modals.push(o), showActionSheet: o => sheets.push(o), reLaunch() {}, getAccountInfoSync: () => ({ miniProgram: {} }),
    getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, getStorageInfoSync: () => ({ keys: [] })
  });
  delete require.cache[require.resolve('../miniprogram/utils/api.js')];
  delete require.cache[require.resolve('../miniprogram/utils/submitFlow.js')];
  const AP = require('../miniprogram/utils/api.js');
  let e1 = null;
  await AP.call('register', { a: 1 }).catch(e => { e1 = e; });
  ok(e1 && e1.verify === true && !e1.unknown, '服务端回在等核实：call 的错带 verify 标记（' + JSON.stringify(e1 && { verify: e1.verify, msg: e1.message }) + '）');
  mode = 'net';
  const s1 = await AP.submit('register', { a: 2 });
  ok(s1 && s1.ok === false && s1.verify === true, '结果未明后查到 code verify：submit 结果带 verify 标记（' + JSON.stringify(s1) + '）');
  const SF = require('../miniprogram/utils/submitFlow.js');
  mode = 'verify';
  let e2 = null;
  await SF.submitFlow('register', { a: 3 }).catch(e => { e2 = e; });
  ok(e2 && e2.verify === true, 'submitFlow 抛出的错带 verify 标记');
  ok(typeof AP.verifyModal === 'function', '共用「已转运维核实」弹窗对页面开放');

  // 页面：注册页、核实页见 verify 弹「已转运维核实」，不弹失败标题
  const run = async (rel, prep, go, err) => {
    modals.length = 0; sheets.length = 0;
    delete require.cache[require.resolve('../miniprogram/utils/api.js')];
    const { mkPage } = require('./mpload');
    const alerts = [], vms = [];
    const pg = mkPage(rel, { call: async a => { if (a === 'qReqResult') return { found: false }; throw err(); }, alert: (t, s) => alerts.push([t, s]),
      modal: o => { if (o && o.success) o.success({ confirm: true, content: '依据FAKE' }); }, verifyModal: n => vms.push(n || '') });
    prep(pg); go(pg);
    for (let i = 0; i < 6; i++) await flush();
    return { alerts, vms };
  };
  const vErr = () => Object.assign(new Error('这一次在等运维核实'), { verify: true });
  const rjErr = () => new Error('FAKE_明确拒');
  const regPrep = pg => { pg.setData({ loading: false, netErr: '', orgMode: false, me: { name: '老名', status: 'active' }, name: '新名字', reason: '', profReq: null, saving: false }); pg._draftDone = () => {}; };
  const regGo = pg => pg.saveProfile ? pg.saveProfile() : null;
  let r = await run('pages/register/index.js', regPrep, regGo, vErr);
  ok(r.vms.length === 1 && r.alerts.length === 0, '注册页改名在等核实 → 弹「已转运维核实」，不弹「没能提交」（' + JSON.stringify(r) + '）');
  r = await run('pages/register/index.js', regPrep, regGo, rjErr);
  ok(r.vms.length === 0 && r.alerts.length === 1 && r.alerts[0][0] === '提交失败' && r.alerts[0][1].message === 'FAKE_明确拒', '注册页明确拒绝 →「提交失败」+ 服务端原话');
  const rvPrep = pg => { pg.load = () => {}; pg.loadAm = () => {}; pg.setData({ busy: '' }); };
  const rvGo = pg => pg.decide({ currentTarget: { dataset: { id: 'FAKE_c1', v: 'done' } } });
  r = await run('pages/reqverify/index.js', rvPrep, rvGo, vErr);
  ok(r.vms.length === 1 && r.alerts.length === 0, '核实页判定在等核实 → 弹「已转运维核实」，不弹「没办成」（' + JSON.stringify(r) + '）');
  r = await run('pages/reqverify/index.js', rvPrep, rvGo, rjErr);
  ok(r.alerts.length === 1 && r.alerts[0][0] === '没办成', '核实页明确拒绝 →「没办成」（' + JSON.stringify(r.alerts.map(x => x[0])) + '）');
  r = await run('pages/reqverify/index.js', rvPrep, pg => pg.backfill({ currentTarget: { dataset: { id: 'FAKE_a1' } } }), rjErr);
  ok(r.alerts.length === 1 && r.alerts[0][0] === '没办成', '核实页补记明确拒绝 →「没办成」');
  r = await run('pages/reqverify/index.js', rvPrep, rvGo, () => Object.assign(new Error('还没确认是否提交上'), { unknown: true, reqId: 'rX' }));
  ok(r.alerts.length === 1 && r.alerts[0][0] === '还没确认是否提交上' && r.vms.length === 0, '结果未明仍走共用三条出路（不说失败）');
  console.log(bad === 0 ? '\n✅ d1304 全过' : ('\n❌ d1304 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
