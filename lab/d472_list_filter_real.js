// d472 · 2026-09-29 代码：流水页「未结算」「未开票」筛选假空（审核 09-29 派 ⑦）
//   根因：fltHit 读 r.moneyText / r.invText，这两个字段只在详情浮层 sheetOf 里算，列表行 fmt 没有 → 两类永远筛成空；
//   另外筛选只对已加载的页生效，本月超过 20 条时后面几页的单筛不到。
//   修法：fmt 里算 fSettle / fInv，fltHit 改读它们；选了这两类就一页页把本月加载完。
//   数据：_上线备份/20260928/orders.json、users.json 原样（真形状），真云函数 api.qFlow 分页 + 真前端 list 页。
//   两种身份：业务经理本人；运维预览业务经理（本机岗位 sales + 预览标记，服务端按运维看全部）。
// 反证（临时副本上撤修复，子进程重跑，本仓文件不动）：G1 fltHit 退回读 moneyText/invText → 两种身份的筛选都红；G2 撤「加载完本月」→ 运维预览（跨页）红。
// 输出只打条数，不打单号、车牌、客户、openid。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const CHILD = process.env.D472_CHILD === '1';
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const { KU, need } = require('./extdata');   // 厂边库位置可用 KU 改
const BK = path.join(KU, '_上线备份', '20260928');
const YM = '2026-09';

const revive = v => {
  if (Array.isArray(v)) return v.map(revive);
  if (v && typeof v === 'object') {
    if (Object.keys(v).length === 1 && typeof v.$date === 'string') return new Date(v.$date);
    const o = {}; Object.keys(v).forEach(k => { o[k] = revive(v[k]); }); return o;
  }
  return v;
};
const jl = f => fs.readFileSync(path.join(BK, f), 'utf8').trim().split('\n').filter(Boolean).map(x => revive(JSON.parse(x)));
const tick = () => new Promise(r => setTimeout(r, 5));

async function main() {
  need(path.join(BK, 'orders.json')); need(path.join(BK, 'users.json'));
  const { load, S, as } = require('./load');
  const api = load('cloudfunctions/api/index.js');
  const ORD = jl('orders.json'), USERS = jl('users.json');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  // 备份里运维账号是退出登录状态（没绑微信），演练给它补一个桩 openid 当「运维本人在用」
  S.users = USERS.map(u => Object.assign({}, u, { phoneVerified: true }, u.role === 'sales' && !u.orgUnit ? { orgUnit: '电商分公司' } : {}, u.role === 'admin' && !u._openid ? { _openid: 'o-d472-admin', loggedOut: false } : {}));
  S.orders = ORD.map(o => Object.assign({}, o));
  ['plans', 'requests', 'counters', 'oplogs', 'prices', 'diffCases'].forEach(k => { S[k] = S[k] || []; });

  const sept = ORD.filter(o => String(o.date || '').slice(0, 7) === YM && o.todoSealed !== true);
  // 本月名下单最多的那个业务经理
  const cnt = {};
  sept.forEach(o => { if (o.salesOpenid) cnt[o.salesOpenid] = (cnt[o.salesOpenid] || 0) + 1; });
  const salesU = USERS.filter(u => u.role === 'sales' && cnt[u._openid]).sort((a, b) => cnt[b._openid] - cnt[a._openid])[0];
  const adminU = S.users.find(u => u.role === 'admin');
  ok('u', !!salesU && !!adminU, '备份里有业务经理（本月名下 ' + (salesU ? cnt[salesU._openid] : 0) + ' 单）和运维账号');
  if (!salesU || !adminU) return;

  // 独立口径（直接按备份原字段数，不经页面代码）
  const unSet = o => o.voided !== true && (o.mode === 'in' ? (o.settleStatus !== 'settled' && o.settleStatus !== 'part') : o.saleSettleStatus !== 'settled');
  const unInv = o => o.voided !== true && (o.mode === 'in' ? (o.settleStatus === 'settled' && o.invoiceStatus !== 'invoiced' && o.invoiceStatus !== 'part') : o.saleInvoiceStatus !== 'invoiced');

  const { mkPage } = require('./mpload');
  async function run(tag, who, local, preview, rows) {
    globalThis.wx._store = {}; globalThis.wx._store.user_role = local; if (preview) globalThis.wx._store.role_preview = 1;
    const pg = mkPage('pages/list/index.js', { call: async (a, d) => { as(who); const r = await api.main(Object.assign({ action: a }, d || {})); if (!r || !r.ok) throw new Error((r && r.msg) || a + ' 失败'); return r.data; } });
    pg.onLoad();
    pg.setData({ ym: YM, ymLabel: YM, ymTouched: true, view: 'flow' });
    const settle = async () => { for (let i = 0; i < 400; i++) { await tick(); if (!pg.data.loading) { await tick(); if (!pg.data.loading) return; } } };
    pg.reload(); await settle();
    const pages1 = pg.data.list.length;
    const want = { all: rows.length, settle: rows.filter(unSet).length, invoice: rows.filter(unInv).length };
    console.log('  ' + tag + '：本月应看到 ' + want.all + ' 单（未结算 ' + want.settle + '、未开票 ' + want.invoice + '），首屏加载 ' + pages1 + ' 单');
    const shown = () => (pg.data.days || []).reduce((s, d) => s + d.items.length, 0);
    pg.pickFlt({ currentTarget: { dataset: { f: 'invoice' } } }); await settle();
    const nInv = shown();
    ok(tag + 'i', want.invoice > 0 && nInv === want.invoice, '★ 选「未开票」出 ' + nInv + ' 单（应 ' + want.invoice + '）');
    pg.pickFlt({ currentTarget: { dataset: { f: 'settle' } } }); await settle();
    const nSet = shown();
    ok(tag + 's', nSet === want.settle, '★ 选「未结算」出 ' + nSet + ' 单（应 ' + want.settle + '）');
    ok(tag + 'd', pg.data.done === true && pg.data.list.length === want.all, '　本月已全部加载（' + pg.data.list.length + ' / ' + want.all + '）');
    pg.pickFlt({ currentTarget: { dataset: { f: 'all' } } });
    ok(tag + 'a', shown() === want.all, '　切回「全部」' + shown() + ' 单');
    return { pages1, want };
  }

  console.log('\n① 业务经理本人（服务端按名下过滤）');
  const own = sept.filter(o => o.salesOpenid === salesU._openid);
  await run('A', salesU._openid, 'sales', false, own);

  console.log('\n② 运维预览业务经理（本机岗位 sales + 预览标记，服务端看全部，本月超过一页）');
  const b = await run('B', adminU._openid, 'sales', true, sept);
  ok('Bp', b.pages1 < b.want.all, '　前提：首屏只加载了一页（' + b.pages1 + ' < ' + b.want.all + '），后面几页要自动加载才筛得全');

  console.log('\n③ 页面');
  const wxml = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/list/index.wxml'), 'utf8');
  ok('w1', !/本月已加载的记录里没有这一类/.test(wxml) && /本月没有\{\{flt === 'settle' \? '未结算' : '未开票'\}\}的单/.test(wxml), '空态改为「本月没有未结算/未开票的单」，只在本月加载完后出');
}

const MUTS = {
  G1: { want: ['Ai', 'Bi', 'Bs'], files: { 'miniprogram/pages/list/index.js': s => {
    const a = "  if (flt === 'settle') return r.fSettle === true;   // 未结算\n  if (flt === 'invoice') return r.fInv === true;     // 未开票";
    if (s.indexOf(a) < 0) throw new Error('G1 没找到');
    return s.replace(a, "  if (flt === 'settle') return /未结算/.test(String(r.moneyText || ''));\n  if (flt === 'invoice') return /未开票|未收票|未核销/.test(String(r.invText || ''));"); } } },
  G2: { want: ['Bi', 'Bd'], files: { 'miniprogram/pages/list/index.js': s => {
    const a = "if (!cut && fltNeedAll(this.data.flt) && !this.data.done) { this.loadMore(cb); return; }   // 审核⑦：筛着那两类就接着加载完本月";   // 2026-10-04 d868：判据收进 fltNeedAll（最近录入不用加载完）；2026-10-10 F 路 d1211：原地重取截断时不接着加载
    const b = "    if (this.data.view === 'flow' && (fltNeedAll(this.data.flt) || this.data.fCust || this.data.fSpec) && !this.data.done && !this.data.loading && !this.data.error) this.loadMore();";
    const a2 = "if (!short && (fltNeedAll(this.data.flt) || this.data.fCust || this.data.fSpec) && !this.data.done) { this.loadMore(cb); return; }   // 审核⑦：筛着那两类就接着加载完本月";   // 2026-10-10 F 路 d1150：游标翻页加了「没读全」分支；2026-10-16 E03：客户／规格收窄也要加载完本月，条件多了 || fCust || fSpec，锚点跟着改（变异内容不变：整条拿掉）
    if (s.split(a).length !== 2 || s.split(a2).length !== 2 || s.indexOf(b) < 0) throw new Error('G2 没找到');
    return s.split(a).join('').split(a2).join('').replace(b, ''); } } }
};
function mutate(key) {
  const M = MUTS[key], src = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd472-'));
  fs.mkdirSync(path.join(tmp, 'lab'));
  fs.readdirSync(__dirname).filter(f => /\.js$/.test(f)).forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(tmp, 'lab', f)));
  ['node_modules', 'vendor', 'stubs'].forEach(d => { if (fs.existsSync(path.join(__dirname, d))) fs.symlinkSync(fs.realpathSync(path.join(__dirname, d)), path.join(tmp, 'lab', d)); });
  fs.cpSync(path.join(src, 'miniprogram'), path.join(tmp, 'miniprogram'), { recursive: true });
  fs.cpSync(path.join(src, 'cloudfunctions', 'api'), path.join(tmp, 'cloudfunctions', 'api'), { recursive: true, filter: p => !/node_modules/.test(p) });
  Object.keys(M.files).forEach(f => { const fp = path.join(tmp, f); fs.writeFileSync(fp, M.files[f](fs.readFileSync(fp, 'utf8'))); });
  const r = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename))], { env: Object.assign({}, process.env, { D472_CHILD: '1', KU: KU }), encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(tmp, { recursive: true, force: true });
  const red = M.want.filter(id => (r.stdout || '').indexOf('RESULT ' + id + '=0') >= 0);
  return { red: red, out: r.stdout || '', err: r.stderr || '' };
}

(async () => {
  console.log('\n【d472】流水「未结算」「未开票」筛选（真形状备份数据）');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：撤掉修复，目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.red.length === MUTS[k].want.length, k + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）' + (x.red.length ? '' : ' 子进程末行：' + (x.out + x.err).trim().split('\n').slice(-2).join(' | ')));
  });
  console.log(bad ? `\n❌ d472 有 ${bad} 处不对` : '\n✅ d472 全部通过');
  process.exit(bad ? 1 : 0);
})();
