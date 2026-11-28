// d865 · 2026-10-04 审核派：审批页「改为客户」加「所属单位」（预览 docs/设计/五页预览-20261005/审批-改为客户-所属单位.png）
//   【2026-10-16 改】客户不再归内部单位：改为客户只要公司全称，单位不校验不写入；内部岗位照旧必选。以下为 10-04 旧口径说明——orgUnit 必须在 ORG_UNITS 内（不带 / 列表外 → ORG_MSG），通过的写进记录；
//   前端：改为客户走同一张半屏（公司全称 + 所属单位，不预选、无副标题），没选点「确定改」报 ORG_MSG、不提交；选了带 company + orgUnit。
// 反证（临时副本，子进程重跑）：S1 撤掉服务端单位校验 → e1、e2、e3 必须红。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const CHILD = process.env.D865_CHILD === '1';
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

async function main() {
  const { load, S, as } = require('./load');
  if (!S.__newGate) S.__newGate = 'on';
  const api = load('cloudfunctions/api/index.js');
  const OU = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'orgunits.js'));
  const U = id => S.users.find(u => u._id === id);
  const seed = () => {
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = [
      { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
      { _id: 'k', _openid: 'o-k', name: '库管甲', role: 'keeper', status: 'active', phoneVerified: true, company: OU.INTERNAL_COMPANY, orgUnit: '物资贸易总部' }
    ];
    ['requests', 'counters', 'oplogs', 'plans', 'orders', 'reqResults'].forEach(c => { S[c] = []; });
  };
  const call = async (who, ev) => { as(who); return api.main(ev); };
  const CO = '山西新恒钢材有限公司';

  console.log('\n一 · 服务端');
  seed();
  let r = await call('o-a', { action: 'setUserRole', id: 'k', role: 'guest', company: CO });
  ok('e1', r.ok && U('k').role === 'guest' && U('k').orgUnit === '' && U('k').company === CO, '★ 改为客户不带单位：通过，单位为空（得「' + U('k').orgUnit + '」）');
  seed();
  r = await call('o-a', { action: 'setUserRole', id: 'k', role: 'guest', company: CO, orgUnit: '火星分公司' });
  ok('e2', r.ok && U('k').role === 'guest' && U('k').orgUnit === '', '★ 带了列表外单位：不校验、不写入（得「' + U('k').orgUnit + '」）');
  seed();
  r = await call('o-a', { action: 'setUserRole', id: 'k', role: 'guest', company: CO, orgUnit: '   ' });
  ok('e3', r.ok && U('k').role === 'guest' && U('k').orgUnit === '', '★ 单位只有空格：不拒、也不写入');
  seed();
  r = await call('o-a', { action: 'setUserRole', id: 'k', role: 'guest', orgUnit: '贸易分公司' });
  // 2026-10-05 终版合并期望值改：新门槛开关关着（offrun，GATE=off）时，改成客户却不带公司按「存疑定夺：旧前端被拒一律同一句」回「请更新小程序后再试」（api setUserRole gm3 === 'off' 分支，早于本批）；开着照旧回「公司全称」。两种都必须拒、人不动
  ok('e4', !r.ok && (process.env.GATE === 'off' ? /请更新小程序后再试/.test(r.msg) : /公司全称/.test(r.msg)) && U('k').role === 'keeper', '选了单位不填公司：照旧拒「' + r.msg + '」');
  r = await call('o-a', { action: 'setUserRole', id: 'k', role: 'guest', company: CO, orgUnit: '贸易分公司' });
  const k = U('k');
  ok('e5', r.ok && k.role === 'guest' && k.company === CO && k.orgUnit === '' && k.companyRole === 'owner', '公司 + 合法单位：改成客户主账号，单位不写进记录（得「' + k.orgUnit + '」）');
  seed();
  r = await call('o-a', { action: 'setUserRole', id: 'k', role: 'sales' });
  // 2026-10-17 审核：e6 是 10-16 d70eaecc 新加的，没区分新门槛开关。关着（offrun，GATE=off）时服务端按 09-24 起的 E8 §十五「旧前端改岗不带单位只改岗位」分支走（api setUserRole gm3 === 'off'，早于本批），同 e4 的处理；
  //   关着也要逐字核：岗位改成业务经理、原单位不动、公司不动。开着照旧拒「请选择所属部门…」、人不动
  ok('e6', process.env.GATE === 'off' ? (r.ok && U('k').role === 'sales' && U('k').orgUnit === '物资贸易总部' && U('k').company === OU.INTERNAL_COMPANY) : (!r.ok && r.msg === OU.ORG_MSG && U('k').role === 'keeper'), '内部岗位（业务经理）不带单位：' + (process.env.GATE === 'off' ? '关闸只改岗位' : '照旧拒，人不动') + '（' + (r.msg || 'ok') + '）');

  console.log('\n二 · 审批页半屏');
  const { mkPage } = require('./mpload');
  const flush = () => new Promise(res => setTimeout(res, 0));
  const calls = [];
  wx.setStorageSync('user_role', 'admin');
  const p = mkPage('pages/approve/index.js', { call: async (a, d) => { calls.push({ a: a, d: d }); return a === 'setUserRole' ? {} : []; } });
  p.setData({ admin: true, actives: [{ _id: 'k', name: '张某某', role: 'keeper', roleName: '库管', orgUnit: '物资贸易总部', editable: true }] });
  wx.showActionSheet = o => { const i = o.itemList.indexOf('改为 客户'); o.success({ tapIndex: i }); };
  let modalHit = false; const sm = wx.showModal; wx.showModal = o => { modalHit = true; if (o && o.success) o.success({ confirm: false }); };
  p.changeRole({ currentTarget: { dataset: { i: 0 } } });
  wx.showModal = sm;
  const d = p.data;
  ok('p1', d.rsOpen && d.rsTarget && d.rsTarget.key === 'guest' && d.rsUnit === '' && !modalHit, '改为客户：打开半屏（不走系统弹窗），无单位（得「' + d.rsUnit + '」）');
  calls.length = 0;
  p.onRsCo({ detail: { value: '  ' + CO + ' ' } });
  p.confirmRs(); await flush();
  p.confirmRs(); await flush(); await flush();
  const sc = calls.find(c => c.a === 'setUserRole');
  ok('p2', !!sc && sc.d.role === 'guest' && sc.d.company === CO && !('orgUnit' in sc.d) && sc.d.id === 'k', '★ 不选单位直接「确定改」：提交 role=guest、公司全称（去空格），不带 orgUnit（得 ' + JSON.stringify(sc && sc.d) + '）');
  const wx2 = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/approve/index.wxml'), 'utf8');
  ok('p5', /rsTarget\.key !== 'guest'/.test(wx2) && !/<sheet [^>]*show="\{\{rsOpen\}\}"[^>]*\bsub=/.test(wx2) &&   /* 问054-11～17 删了「所属单位」那条说明性副标题，半屏现在对谁都没有副标题（比原来只对客户无副标题更严） */ /placeholder="公司全称"[^>]*bindinput="onRsCo"/.test(wx2), '半屏：改为客户无副标题、有「公司全称」输入（照预览第 1 帧）');
}

const MUTS = { S1: { want: ['e5'], files: { 'cloudfunctions/api/index.js': s => { const a = "data.orgUnit = ''; data.companyRole = 'owner';"; if (s.indexOf(a) < 0) throw new Error('S1 没找到'); return s.rg(a, "data.orgUnit = String(e.orgUnit || ''); data.companyRole = 'owner';"); } } },
  S2: { want: ['p2'], files: { 'miniprogram/pages/approve/index.js': s => { const a = "d.rsTarget.key !== 'guest' && RS_UNITS.indexOf(d.rsUnit) < 0"; if (s.indexOf(a) < 0) throw new Error('S2 没找到'); return s.replace(a, "RS_UNITS.indexOf(d.rsUnit) < 0");   /* 问091-1 起页内单位表改名 RS_UNITS，行为同（客户不校验单位）*/ } } } };
function mutate(key) {
  const M = MUTS[key], src = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd865-'));
  fs.mkdirSync(path.join(tmp, 'lab'));
  fs.readdirSync(__dirname).filter(f => /\.js$/.test(f)).forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(tmp, 'lab', f)));
  fs.symlinkSync(fs.realpathSync(path.join(__dirname, 'node_modules')), path.join(tmp, 'lab', 'node_modules'));
  // 2026-10-10 B路：load.js 引的是 ./stubs/wx-server-sdk.js（4f522f53 起），临时目录漏带 lab/stubs 会报 Cannot find module
  fs.cpSync(path.join(__dirname, 'stubs'), path.join(tmp, 'lab', 'stubs'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'lab', 'vendor'));
  if (fs.existsSync(path.join(__dirname, 'vendor', 'node_modules'))) fs.symlinkSync(fs.realpathSync(path.join(__dirname, 'vendor', 'node_modules')), path.join(tmp, 'lab', 'vendor', 'node_modules'));   // 本机没装 vendor 时基线就 ENOENT，先判存在
  fs.cpSync(path.join(src, 'miniprogram'), path.join(tmp, 'miniprogram'), { recursive: true });
  fs.cpSync(path.join(src, 'cloudfunctions'), path.join(tmp, 'cloudfunctions'), { recursive: true });
  Object.keys(M.files).forEach(f => { const fp = path.join(tmp, f); fs.writeFileSync(fp, M.files[f](fs.readFileSync(fp, 'utf8'))); });
  const r = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename))], { env: Object.assign({}, process.env, { D865_CHILD: '1' }), encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(tmp, { recursive: true, force: true });
  return { red: M.want.filter(id => (r.stdout || '').indexOf('RESULT ' + id + '=0') >= 0), out: r.stdout || '', err: r.stderr || '' };
}

(async () => {
  console.log('\n【d865】改为客户必选所属单位');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：撤掉修复，目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.red.length === MUTS[k].want.length, k + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）' + (x.red.length ? '' : ' 子进程末行：' + (x.out + x.err).trim().split('\n').slice(-2).join(' | ')));
  });
  console.log(bad ? `\n❌ d865 有 ${bad} 处不对` : '\n✅ d865 全部通过');
  process.exit(bad ? 1 : 0);
})();
