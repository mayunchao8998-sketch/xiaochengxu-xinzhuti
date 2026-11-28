// d491 · 2026-10-02 用户令（审核转）：「调加价功能，只能领导和运维有这个功能，其余人全部关闭」
// 看板「每日指导价」报价块：领导（含分公司、科室领导）、运维能调加价；业务经理看得到报价块和加价列（只读 +15），没有按钮，
// 直接调 openDpAdd / applyDpAdd / onDpAct 也不生效（_dpAdd 仍 null、dpAddOpen 仍 false）；库管、物采没有这块。
// 脏岗位同样没有。本机测算，无后端写（页面内存，不存、不上服务端），所以没有后端闸。
// 反证：去掉三个函数里的 dpCanAdd 判断 → 业务经理、库管、物采、脏岗位直调能开 → 必须红。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D491_MUT ? JSON.parse(process.env.D491_MUT) : null;
if (MUT) {   // 反证：读到点名的源文件时现场替换（只改内存里读到的那份，盘上不动）
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f === 'string' && f.replace(/\\/g, '/').endsWith(MUT.file)) {
      let t = String(s);
      for (const p of MUT.pairs) {
        if (t.indexOf(p[0]) < 0) { console.log('反证锚点没找到：' + MUT.file + ' ' + p[0].slice(0, 60)); process.exit(3); }
        t = t.split(p[0]).join(p[1]);
      }
      return enc ? t : Buffer.from(t);
    }
    return s;
  };
}
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const ROOTP = path.join(__dirname, '..');
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const U = {
  bT: { _id: 'bT', _openid: 'o-bT', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  bE: { _id: 'bE', _openid: 'o-bE', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '集采分公司' },
  ad: { _id: 'ad', _openid: 'o-ad', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
  sE: { _id: 'sE', _openid: 'o-sE', name: '集采业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '集采分公司' },
  k: { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
  pu: { _id: 'pu', _openid: 'o-pu', name: '物采', role: 'purchase', status: 'active', phoneVerified: true }
};
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  S.orders = [];
  // 指导价放固定工作日：两期，报价块取最近一期
  S.prices = [
    { _id: 'p0', date: '2026-08-31', spread: 0, items: [{ diameter: 16, category: '螺纹钢', mill: 4050, price: 4050 }, { diameter: 18, category: '螺纹钢', mill: 4020, price: 4020 }], createTime: new Date() },
    { _id: 'p1', date: '2026-09-01', spread: 0, items: [{ diameter: 16, category: '螺纹钢', mill: 4100, price: 4100 }, { diameter: 18, category: '螺纹钢', mill: 4060, price: 4060 }], createTime: new Date() }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000, fundBatches: [] }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'aidaily', 'aichecks', 'ailogs'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}

const api = load(path.relative(ROOTP, path.join(ROOTP, 'cloudfunctions/api/index.js')));
const callAs = who => async (a, d) => { as(U[who]._openid); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); return x.data; };
const W = globalThis.wx;
W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => cb && cb([null]) }), fields: () => ({ exec: cb => cb && cb([null]) }) }), in: function () { return this; } });   // 走势图 fields(…).exec() 不带回调
W.pageScrollTo = () => {};
async function page(who) {
  seed();
  W._store = { user_role: U[who].role };
  const pg = mkPage('pages/stock/index.js', { call: callAs(who), alert: () => {}, askNotice: async () => true, me: Object.assign({}, U[who]) });
  pg.onLoad && pg.onLoad({});
  pg.onShow && pg.onShow();
  await sleep(200);
  return pg;
}
const addOf = pg => ((pg.data.dp && pg.data.dp.rows) || []).map(r => r.add).join(',');

async function main() {
  console.log('\n【d491】调加价只给领导、运维' + (MUT ? '（反证：' + MUT.id + '）' : ''));

  console.log('\n① 业务经理：报价块在、加价只读 +15、按钮不在、直调不生效');
  const s = await page('sE');
  ok('s1', s.data.dpRole === true && s.data.dp && s.data.dp.rows.length > 0 && /^\+15(,\+15)*$/.test(addOf(s)), '报价块在、加价列 +15（加价：' + addOf(s) + '）');
  ok('s2', s.data.dpCanAdd === false, 'dpCanAdd 为 false（wxml 按 dpCanAdd 不出按钮）');
  s.openDpAdd();
  ok('s3', s.data.dpAddOpen === false, '直调 openDpAdd：半屏不开（dpAddOpen=' + s.data.dpAddOpen + '）');
  s.onDpAct();
  ok('s4', s.data.dpAddOpen === false && s._dpAdd == null, '直调 onDpAct：不开、_dpAdd 仍空');
  s.setData({ dpDraft: { cats: [{ k: '螺纹钢', v: '50' }], specs: [] } });
  s.applyDpAdd();
  await sleep(20);
  ok('s5', s._dpAdd == null && /^\+15(,\+15)*$/.test(addOf(s)), '塞好草稿再直调 applyDpAdd：_dpAdd 仍空、加价仍 +15（' + addOf(s) + '）');
  s._dpAdd = { cat: { '螺纹钢': 50 }, spec: {} }; s._renderDp();
  ok('s6', /^\+15(,\+15)*$/.test(addOf(s)), '硬塞 _dpAdd 再渲染：报价仍按 +15（' + addOf(s) + '）');

  console.log('\n② 公司领导、分公司领导、运维：照旧能调');
  for (const w of ['bT', 'bE', 'ad']) {
    const p = await page(w);
    const can = p.data.dpCanAdd === true && !!p.data.dp;
    p.onDpAct();
    const opened = p.data.dpAddOpen === true;
    const d = JSON.parse(JSON.stringify(p.data.dpDraft || {}));
    (d.cats || []).forEach(c => { if (c.k === '螺纹钢') c.v = '30'; });
    p.setData({ dpDraft: d });
    p.applyDpAdd();
    await sleep(20);
    ok('a_' + w, can && opened && p._dpAdd && p._dpAdd.cat['螺纹钢'] === 30 && /^\+30(,\+30)*$/.test(addOf(p)) && p.data.dp.act === '恢复默认 +15',
      U[w].name + '：按钮在、能开、按 +30 测算（' + addOf(p) + '）');
    p.onDpAct();
    await sleep(20);
    ok('r_' + w, p._dpAdd == null && /^\+15(,\+15)*$/.test(addOf(p)), U[w].name + '：恢复默认 +15');
  }

  console.log('\n③ 库管、物采：没有报价块（直调三函数也不生效）');
  for (const w of ['k', 'pu']) {
    const p = await page(w);
    p.openDpAdd(); p.onDpAct(); p.setData({ dpDraft: { cats: [{ k: '螺纹钢', v: '50' }], specs: [] } }); p.applyDpAdd();
    await sleep(20);
    ok('n_' + w, p.data.dpRole === false && !p.data.dp && p.data.dpCanAdd === false && p.data.dpAddOpen === false && p._dpAdd == null, U[w].name + '：无报价块、无调加价、直调不生效');
  }

  console.log('\n③b 脏岗位（\'boss \'、\'BOSS\'、[\'boss\']、[\'admin\']）：没有调加价');
  {
    const bad = [];
    for (const role of ['boss ', 'BOSS', ['boss'], ['admin']]) {
      U.dz = { _id: 'dz', _openid: 'o-dz', name: '脏', role: role, status: 'active', phoneVerified: true, orgUnit: '集采分公司' };
      const W1 = console.warn; console.warn = () => {};
      let p; try { p = await page('dz'); } finally { console.warn = W1; }
      p.openDpAdd(); p.onDpAct(); p.setData({ dpDraft: { cats: [{ k: '螺纹钢', v: '50' }], specs: [] } }); p.applyDpAdd();
      await sleep(20);
      if (p.data.dpCanAdd !== false || p.data.dpAddOpen !== false || p._dpAdd != null) bad.push(JSON.stringify(role));
    }
    delete U.dz;
    ok('z1', !bad.length, '脏岗位 dpCanAdd 假、直调三函数不生效（漏：' + (bad.join('、') || '无') + '）');
  }

  console.log('\n④ wxml：按钮按 dpCanAdd 出');
  const wx = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/stock/index.wxml'), 'utf8');
  ok('w1', /class="dp-ft" wx:if="\{\{dpCanAdd\}\}"><text class="dp-act" bindtap="onDpAct">/.test(wx), 'dp-ft 行 wx:if="{{dpCanAdd}}"');

  if (MUT) { console.log('RESULT ' + JSON.stringify(R)); process.exit(0); }

  console.log('\n⑤ 反证（子进程里只改内存里的源码）');
  const SRC = 'miniprogram/pages/stock/index.js';
  const CASES = [
    { id: 'G1', note: '去掉三个函数里的 dpCanAdd 判断', pairs: [
      ['    if (!this.data.dpCanAdd) return;   // 2026-10-02 用户令：调加价只给领导、运维——不能只靠 wx:if 藏按钮\n', ''],
      ['onDpAct() { if (!this.data.dpCanAdd) return; ', 'onDpAct() { '],
      ['    if (!this.data.dpCanAdd) return;   // 2026-10-02 用户令：同 openDpAdd\n', '']], want: ['s3', 's4', 's5', 'n_k', 'n_pu', 'z1'] },
    { id: 'G2', note: '_dpAdds 不认 dpCanAdd', pairs: [['return (this.data.dpCanAdd && this._dpAdd) || ', 'return this._dpAdd || ']], want: ['s6'] },
    { id: 'G3', note: 'dpCanAdd 放给业务经理', pairs: [["dpCanAdd: r === 'boss' || r === 'admin',", "dpCanAdd: r === 'boss' || r === 'sales' || r === 'admin',"]], want: ['s2', 's3', 's5'] }
  ];
  for (const c of CASES) {
    const env = Object.assign({}, process.env, { D491_MUT: JSON.stringify({ id: c.id, file: SRC, pairs: c.pairs }) });
    const out = cp.spawnSync(process.execPath, [__filename], { env: env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const m = /RESULT (\{.*\})/.exec(out.stdout || '');
    const got = m ? JSON.parse(m[1]) : null;
    const red = got ? Object.keys(got).filter(k => !got[k]) : [];
    ok(c.id, got && c.want.every(k => red.indexOf(k) >= 0), c.id + '（' + c.note + '）应红 ' + c.want.join('、') + '，实红 ' + (red.join('、') || (got ? '无' : '子进程没跑完：' + String(out.stderr || out.stdout).slice(-300))));
  }

  console.log(bad ? '\n❌ d491 有 ' + bad + ' 项不过' : '\n✅ d491 全部通过');
  process.exit(bad ? 1 : 0);   // 页面真本里有定时器，不显式退出进程挂着不走
}
main().catch(e => { console.error(e); process.exit(1); });
