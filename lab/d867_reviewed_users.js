// d867 · 2026-10-04 审核派（缺陷 L-13；任务说见 lab/d813，本仓、原仓、桌面均未找到 d813 / L-13 原文，按任务描述自写）：
//   审批页「已处理」原来只有单据申请、需用计划，注册申请批完 / 驳完就看不到。补只读接口 qReviewedUsers：
//   权限照注册审批（已启用的领导或运维）；员工加入不列（主账号批）；按单位隔开（同 pendingUsers 的 inUnit）；出口走 userOut。
// 反证（临时副本，子进程重跑）：U1 撤掉按单位隔开 → s3 必须红。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const CHILD = process.env.D867_CHILD === '1';
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 0));

async function main() {
  const { load, S, as } = require('./load');
  if (!S.__newGate) S.__newGate = 'on';
  const api = load('cloudfunctions/api/index.js');
  const CO = '山西立昂钢铁有限公司';
  const H = (pass, by, at, note) => [{ at: new Date('2026-09-01T00:00:00Z'), by: '旧人', pass: false, note: '第一次驳回' }, { at: new Date(at), by: by, pass: pass, note: note || '' }];
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'bt', _openid: 'o-bt', name: '总领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'bb', _openid: 'o-bb', name: '分领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '集采分公司' },
    { _id: 'bx', _openid: 'o-bx', name: '停用领导', role: 'boss', status: 'retired', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
    { _id: 'r1', _openid: 'o-r1', name: '电商业务', role: 'sales', position: '业务经理', status: 'active', phoneVerified: true, phone: '13900001111', orgUnit: '集采分公司', reviewHistory: H(true, '分领导', '2026-10-03T02:00:00Z') },
    { _id: 'r2', _openid: 'o-r2', name: '总部库管', role: 'keeper', status: 'rejected', phoneVerified: true, orgUnit: '物资贸易总部', rejectNote: '单位选错', reviewHistory: H(false, '总领导', '2026-10-04T02:00:00Z', '单位选错') },
    { _id: 'r3', _openid: 'o-r3', name: '客户员工', role: 'guest', status: 'active', phoneVerified: true, company: CO, companyKey: CO, companyRole: 'staff', reviewHistory: H(true, '客户主', '2026-10-04T03:00:00Z') },
    { _id: 'r4', _openid: 'o-r4', name: '待审人', role: 'sales', status: 'pending', phoneVerified: true, orgUnit: '集采分公司', reviewHistory: H(false, '分领导', '2026-09-20T00:00:00Z', '重申') },
    { _id: 'r5', _openid: 'o-r5', name: '直接建的', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '集采分公司' },
    { _id: 'r6', _openid: 'o-r6', name: '客户主', role: 'guest', position: '经理', status: 'active', phoneVerified: true, company: CO, companyKey: CO, companyRole: 'owner', orgUnit: '贸易分公司', reviewHistory: H(true, '总领导', '2026-10-02T02:00:00Z') },
    { _id: 'p1', _openid: 'o-p1', name: '新申请', role: 'sales', position: '业务经理', status: 'pending', phoneVerified: true, orgUnit: '集采分公司', applyTime: new Date() }
  ];
  ['requests', 'counters', 'oplogs', 'plans', 'orders', 'reqResults'].forEach(c => { S[c] = []; });
  const call = async (who, ev) => { as(who); return api.main(ev); };
  const ids = r => ((r && r.data) || []).map(u => u._id).join(',');

  console.log('\n一 · 接口：权限、范围、出口');
  let r = await call('o-bt', { action: 'qReviewedUsers' });
  ok('s1', r.ok && ids(r) === 'r2,r1,r6', '★ 公司领导：列已批 / 已驳的注册申请，按审批时间倒序；员工加入、待审批、没走审批的不列（得 ' + ids(r) + '）');
  const x2 = (r.data || []).find(u => u._id === 'r2') || {};
  ok('s2', x2.reviewPass === false && x2.reviewNote === '单位选错' && /总领导/.test(x2.reviewBy) && x2.reviewAt === new Date('2026-10-04T02:00:00Z').getTime(), '取最后一次审批：已驳回、批注、审批人（' + x2.reviewBy + '）、时间');
  r = await call('o-bb', { action: 'qReviewedUsers' });
  ok('s3', r.ok && ids(r) === 'r1', '★ 分公司领导只看本单位（得 ' + ids(r) + '）');
  r = await call('o-k', { action: 'qReviewedUsers' });
  ok('s4', !r.ok, '★ 库管：拒（' + r.msg + '）');
  r = await call('o-bx', { action: 'qReviewedUsers' });
  ok('s5', !r.ok, '停用的领导：拒');
  r = await call('o-r3', { action: 'qReviewedUsers' });
  ok('s6', !r.ok, '客户：拒');
  r = await call('o-a', { action: 'qReviewedUsers' });
  const leak = (r.data || []).some(u => u.reviewHistory || u._openid || u.rejectNote !== undefined || u.companyKey);
  ok('s7', r.ok && ids(r) === 'r2,r1,r6' && !leak, '运维：同公司领导；出口不带 reviewHistory / _openid / companyKey（userOut 白名单）');

  console.log('\n二 · 批完就进已处理');
  r = await call('o-bb', { action: 'reviewUser', id: 'p1', pass: true });
  ok('t1', r.ok, '分公司领导批准本单位新申请');
  r = await call('o-bb', { action: 'qReviewedUsers' });
  ok('t2', r.ok && ids(r).split(',')[0] === 'p1' && r.data[0].reviewPass === true, '★ 刚批的排第一、已批准（得 ' + ids(r) + '）');

  console.log('\n三 · 审批页「已处理」');
  const { mkPage } = require('./mpload');
  const seen = [];
  const mk = (who, boss) => { seen.length = 0; const p = mkPage('pages/approve/index.js', { call: async (a, d) => { seen.push(a); as(who); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x || !x.ok) throw new Error((x && x.msg) || a); return x.data; } }); p.setData({ boss: boss }); return p; };
  let p = mk('o-bt', true);
  p.loadHistory(); for (let i = 0; i < 20; i++) await flush();
  const uh = p.data.userHistory || [];
  ok('u1', seen.indexOf('qReviewedUsers') >= 0 && uh.length === 4 && uh[0]._id === 'p1' && uh.find(u => u._id === 'r2').statusText === '已驳回' && uh.find(u => u._id === 'r6').company === CO && uh.find(u => u._id === 'r6').orgUnit === '贸易分公司', '★ 领导打开「已处理」：注册申请 4 条，最新在前，带已批准 / 已驳回、公司、所属单位');
  p = mk('o-k', false);
  p.loadHistory(); for (let i = 0; i < 20; i++) await flush();
  ok('u2', seen.indexOf('qReviewedUsers') < 0 && (p.data.userHistory || []).length === 0, '非领导：不调接口、不出这一组');
  const wx = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/approve/index.wxml'), 'utf8');
  ok('u3', /!history\.length && !planHistory\.length && !userHistory\.length/.test(wx) && /wx:if=\"\{\{userHistory\.length\}\}\"><text>注册申请<\/text><text class=\"secnum\">\{\{userHistory\.length\}\}<text class=\"secu\"> 条<\/text>/.test(wx), '已处理分支：「注册申请 n 条」分组（e17b538d 问085 改数格，不再用「·」串），空态把它算进去');
}

const MUTS = { U1: { want: ['s3'], files: { 'cloudfunctions/api/index.js': s => { const a = "u.reviewHistory.length > 0 && !isStaff(u) && inUnit(me, userUnitDoc(u));"; if (s.indexOf(a) < 0) throw new Error('U1 没找到'); return s.rg(a, "u.reviewHistory.length > 0 && !isStaff(u);"); } } } };

function mutate(key) {
  const M = MUTS[key], src = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd867-'));
  fs.mkdirSync(path.join(tmp, 'lab'));
  fs.readdirSync(__dirname).filter(f => /\.js$/.test(f)).forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(tmp, 'lab', f)));
  fs.symlinkSync(fs.realpathSync(path.join(__dirname, 'node_modules')), path.join(tmp, 'lab', 'node_modules'));
  // 2026-10-10 B路：load.js 引的是 ./stubs/wx-server-sdk.js（4f522f53 起），临时目录漏带 lab/stubs 会报 Cannot find module
  fs.cpSync(path.join(__dirname, 'stubs'), path.join(tmp, 'lab', 'stubs'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'lab', 'vendor'));
  fs.symlinkSync(fs.realpathSync(path.join(__dirname, 'vendor', 'node_modules')), path.join(tmp, 'lab', 'vendor', 'node_modules'));
  fs.cpSync(path.join(src, 'miniprogram'), path.join(tmp, 'miniprogram'), { recursive: true });
  fs.cpSync(path.join(src, 'cloudfunctions'), path.join(tmp, 'cloudfunctions'), { recursive: true });
  Object.keys(M.files).forEach(f => { const fp = path.join(tmp, f); fs.writeFileSync(fp, M.files[f](fs.readFileSync(fp, 'utf8'))); });
  const r = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename))], { env: Object.assign({}, process.env, { D867_CHILD: '1' }), encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(tmp, { recursive: true, force: true });
  return { red: M.want.filter(id => (r.stdout || '').indexOf('RESULT ' + id + '=0') >= 0), out: r.stdout || '', err: r.stderr || '' };
}

(async () => {
  console.log('\n【d867】审批页「已处理」补注册申请（L-13）');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：撤掉修复，目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.red.length === MUTS[k].want.length, k + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）' + (x.red.length ? '' : ' 子进程末行：' + (x.out + x.err).trim().split('\n').filter(l => /Error|❌/.test(l)).slice(0, 3).join(' | ')));
  });
  console.log(bad ? `\n❌ d867 有 ${bad} 处不对` : '\n✅ d867 全部通过');
  process.exit(bad ? 1 : 0);
})();
