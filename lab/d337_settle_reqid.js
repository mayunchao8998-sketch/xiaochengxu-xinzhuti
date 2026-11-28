// d337 · 2026-09-26 代码 74 · F10：settle 写动作走编号（设计草稿，审核 5bf 记 D28、5do 派代码 74、5dv 定）
// 原编号 d336，和 57d 的 d336 撞号，审核 5dv 改 d337。
// 2026-09-27 代码落地时从 docs/演练草稿-74settle编号 抄进 lab；审核定「草稿跟 82 对齐」（82 · 5ev ③ 甲：settle 四个写动作旧前端开关关回「系统维护中」）：
//   ① base() 造底数改用新前端 + 编号（原来旧前端 + 开关关，82 以后回维护中、底数是空的）；② D1 改成「旧前端 + 开关关 → 系统维护中、库一条没动」；
//   ③ I3 先导一次、④ K 两次导入，原用旧前端，改新前端 + 编号（测的是单号占位、取号，不是新旧前端）。断言条数不变
// 规格：docs/规格-74-F10-settle五动作编号-20260926.md
// 只看行为：造数 → 调 settle / api 云函数 → 数库里几笔、回话是什么。桩照 lab/d54、d310。只用假数据和仓库外厂边库的样本文件，不连线上。
// 审核 5dv：
//   ① create、outImport 下线：调用回「这个功能已停用」、不写任何库、不取号；新前端 / 旧前端 / 开关各态都一样（OFF 组）
//   ② reqcore.js api 正本、settle 逐字镜像，preflight 有闸（H 组）
//   ③ settle 停止写库 90 秒、处理中窗口 120 秒，记录写 pendMs，api 认 pendMs（G4、H 组）
//   ④ 回放只存数字（R 组）
//   ⑤ 中文名进 REQ_ACT_CN（H 组）
//   附带：shipImport 单号查重原子、中途出错回结果未明（I 组）；invoiceUnapply 加编号（走编号的四个动作之一）；
//         settle 的 counters 热实例 60 秒后重查（K 组）；api reqBegin 自己抛错回结果未明（J 组，58h 同口径）
// 走编号的四个动作：shipImport（导入建龙发货表）、apply（回填建龙结算单）、invoiceApply（核销进项发票）、invoiceUnapply（撤销进项发票核销）
// 每个动作七组：
//   A1 同编号先后两次只办一次（第二次回原结果 again）   A2 同编号并发两次只办一次
//   B1 超时后同编号再来：完成点已落 → 回原结果、不再办   B2 超时后同编号再来：写了一半没完成点 → 结果未明、不再办
//   C  新前端（_fv 2）缺编号 → 「这次提交缺编号，请重新提交」、库不动
//   D1 旧前端 + 新门槛开关关 → 照旧办                   D2 旧前端 + 开关开 → 「请更新小程序后再试」、库不动
//   E1 reqResults 集合不存在 → 「暂时办不了，请稍后再试」、库不动（5w / 50）
//   E2 reqResults 读出错 → 「还没确认是否提交上」、库不动（55 口径；注入先有前提断言）
//   F  再交一次（renewOf）旧编号写了一半 → 结果未明、不自动重办（5v-50）
// 现在的代码跑：settle 不认编号——先红后绿，红的照实报。字段名（reqId / _fv / renewOf）与 api 同名。
const path = require('path'), fs = require('fs');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const ROOT = path.join(__dirname, '..');
const { KU, need } = require('./extdata');   // 厂边库位置可用 KU 改

let bad = 0, good = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; else good++; };
const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');
const clone = x => (typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)));

// ── 回话（与 api 同句）──
const MISS_MSG = '这次提交缺编号，请重新提交', UPDATE_MSG = '请更新小程序后再试';
const DOWN_MSG = '暂时办不了，请稍后再试', UNKNOWN_MSG = '还没确认是否提交上';
const OFF_MSG = '这个功能已停用';   // 审核 5dv ①
const again = r => !!(r && (r.again === true || (r.data && r.data.again === true)));
const isUnknown = r => !!(r && r.ok === false && r.unknown === true && r.msg === UNKNOWN_MSG);
const say = r => r ? (r.ok ? '回成功' + (again(r) ? '（回放）' : '') : (r.unknown ? '回结果未明' : r.pending ? '回处理中' : '回拒') + '「' + (r.msg || '') + '」') : '无返回';

// ── 新门槛开关（照 d310）──
const gate = on => { if (on) { S.switches = [{ _id: 'newGate', open: true }]; S.__newGate = undefined; } else { S.switches = [{ _id: 'newGate', open: false }]; S.__newGate = 'off'; } };

// ── 云存储：fileID → 本地文件（照 d54）──
const FILES = {};
const put = p => { const id = 'cloud://lab/' + path.basename(p); FILES[id] = fs.readFileSync(p); return id; };
stub.downloadFile = async ({ fileID }) => { if (!FILES[fileID]) throw new Error('lab 云存储里没有 ' + fileID); return { fileContent: FILES[fileID] }; };

// ── 故障注入（不动 lab/stubs，照 d323：在自己文件里包一层 db.collection；每种注入都先有「打中了」的前提断言）──
//   INJ.ordersAddNth = n：本次起第 n 次 orders.add 报超时（I2：第二车建单时出错）
//   INJ.countersGone = true：counters 的取号文档读 / 建报 -502005（K：热实例误判「没有 counters」）；单号占位（_id 以 shiptk_ 开头，规格 §3.7）不受影响
const INJ = { ordersAddNth: 0, ordersAddSeen: 0, ordersHit: 0, countersGone: false, countersHit: 0 };
{
  const DB = stub.database(), rawCol = DB.collection.bind(DB);
  const gone = () => { const e = new Error('database collection not exists'); e.errCode = -502005; return e; };
  DB.collection = function (name) {
    const c = rawCol(name);
    if (name === 'orders') {
      const add0 = c.add.bind(c);
      c.add = async function (o) {
        if (INJ.ordersAddNth) { INJ.ordersAddSeen++; if (INJ.ordersAddSeen === INJ.ordersAddNth) { INJ.ordersHit++; const e = new Error('database request timeout (d337)'); e.errCode = -501001; throw e; } }
        return add0(o);
      };
    }
    if (name === 'counters') {
      const doc0 = c.doc.bind(c), add0 = c.add.bind(c);
      c.doc = function (id) { const d = doc0(id); if (INJ.countersGone && !/^shiptk_/.test(String(id))) { const g0 = d.get; d.get = async function () { INJ.countersHit++; throw gone(); }; } return d; };
      c.add = async function (o) { if (INJ.countersGone && !/^shiptk_/.test(String(o && o.data && o.data._id))) { INJ.countersHit++; throw gone(); } return add0(o); };
    }
    return c;
  };
}

const settle = load('cloudfunctions/settle/index.js');
const api = load('cloudfunctions/api/index.js');
const st = async (who, ev) => { as(who); return settle.main(ev); };
const ap = async (who, ev) => { as(who); return api.main(ev); };
const REC = k => (S.reqResults || []).find(x => x._id === k) || null;

// ── 人 ──
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
function people() {
  S.users = [U('a', 'admin', { name: '运维甲' }), U('a2', 'admin', { name: '运维乙' }), U('bt', 'boss', { orgUnit: '公司领导' }),
    U('p', 'purchase', { name: '物采员' }), U('s', 'sales', { orgUnit: '华东分公司', name: '张业务' }), U('k', 'keeper')];
}

// ── 走编号的四个动作：各自的事件（每次内容不同，免得撞上业务层自己的查重把问题盖住）和「写了几笔」──
let seq = 0;
const logN = act => (S.oplogs || []).filter(x => x && x.act === act).length;
const ordLogN = act => (S.orders || []).reduce((s, o) => s + (o.logs || []).filter(l => l && l.act === act).length, 0);
const shipRow = (tk, truck) => ({ ticketNo: tk, date: '2026-08-13', grade: 'HRB400E', spec: 'Φ16×12000', pieces: 10, weight: 2.5, truck: truck, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
const shipN = () => (S.orders || []).filter(o => o.mode === 'in' && /^FH-D337-/.test(String(o.ticketNo || ''))).length;
const ACTS = [
  { act: 'shipImport', who: 'o-p', ev: () => { const n = ++seq; return { action: 'shipImport', warehouse: '闻喜承岳库', rows: [shipRow('FH-D337-' + n, '晋A' + n)] }; },
    n: shipN, unit: '张入库单' },
  // 回填 / 核销 / 撤销核销按行盖值，重跑不会多出单子——「多办一次」看操作日志和单上的日志条数
  { act: 'apply', who: 'o-p', ev: () => ({ action: 'apply', fileID: SETTLE_ID }),
    n: () => logN('回填建龙结算单') + ordLogN('结算回填'), unit: '条回填日志' },
  { act: 'invoiceApply', who: 'o-p', ev: () => ({ action: 'invoiceApply', fileID: INV_ID }),
    n: () => logN('认领进项发票') + ordLogN('发票核销'), unit: '条核销日志' },
  { act: 'invoiceUnapply', who: 'o-p', ev: () => ({ action: 'invoiceUnapply', fileID: INV_ID }),
    n: () => logN('撤销进项发票认领') + ordLogN('撤销发票核销'), unit: '条撤销日志' }
];
// 下线的两个（审核 5dv ①）
const OFFS = [
  { act: 'create', who: 'o-p', ev: () => { const n = ++seq; return { action: 'create', groups: [{ mode: 'in', date: '2026-08-13', truck: '晋C' + n, line: n,
      rows: [{ qty: 2 + n / 1000, spec: 'Φ16×12000', product: '螺纹钢', priceTax: 3500, amountTax: 7000 }] }] }; } },
  { act: 'outImport', who: 'o-s', ev: () => { const n = ++seq; return { action: 'outImport', mode: 'out', channel: 'external', payMode: 'prepay',
      head: { date: '2026-08-20', ticket: 'CK-D337-' + n, party: '测试客户', truck: '晋B' + n },
      rows: [{ spec: 'Φ16×12000', weight: 3, pieces: 5, salePrice: 3500, heat: '', truck: '晋B' + n }] }; } }
];
let SETTLE_ID = '', INV_ID = '', BASE = null, BASE_INV = null, BASE_UNAP = null, CUR = 'x';
// 发票包：演练现造（开票数据 + 移交单两张表，号码抬头金额全是编的），两张票对平下面两张入库单。lab 的 adm-zip 是只读替身，打包用系统 zip
function invZip() {
  const X = require('xlsx'), os = require('os'), cp = require('child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd337-'));
  const book = (aoa, f) => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa), 'S1'); X.writeFile(wb, path.join(dir, f)); };
  book([['发票号码', '开票日期', '价税合计', '金额合计', '税额合计', '开票项目名称', '规格型号', '数量', '金额', '税额', '税率'],
    ['80000000001', '2026-08-15', 113000, 100000, 13000, '*钢材*螺纹钢', 'Φ16×9000', 33.333, 100000, 13000, 0.13],
    ['80000000002', '2026-08-16', 226000, 200000, 26000, '*钢材*螺纹钢', 'Φ12×9000', 64.516, 200000, 26000, 0.13]], 'a-kp.xlsx');
  book([['交接发票登记表'], ['发票号码', '开票日期', '开票方名称', '不含税金额', '税额', '含税金额', '税率', '备注', '结算日期'],
    ['80000000001', '2026-08-15', '演练开票方', 100000, 13000, 113000, 0.13, '演练', '8.10-8.16'],
    ['80000000002', '2026-08-16', '演练开票方', 200000, 26000, 226000, 0.13, '演练', '8.10-8.16'],
    ['合计', '', '', 300000, 39000, 339000, '', '', '']], 'b-yj.xlsx');
  cp.execFileSync('zip', ['-qj', path.join(dir, 'inv.zip'), path.join(dir, 'a-kp.xlsx'), path.join(dir, 'b-yj.xlsx')]);
  const id = 'cloud://lab/d337-inv.zip'; FILES[id] = fs.readFileSync(path.join(dir, 'inv.zip')); return id;
}
const snap = () => clone(Object.keys(S).filter(k => !/^__/.test(k)).reduce((o, k) => { o[k] = S[k]; return o; }, {}));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 底数：物采把 8 月第二周的建龙发货表导进来（旧前端 + 开关关，现码和改后都照办），留一份快照，每组从快照起
async function base() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  people();
  S.orders = []; S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = [];
  gate(false);
  const dir = need(KU + '/07-建龙发货表/2026-08');
  const ships = fs.readdirSync(dir).filter(f => /2026081[3-6]\.xlsx$/.test(f)).sort();
  for (const f of ships) {
    const id = put(dir + '/' + f);
    const p = await st('o-p', { action: 'shipParse', fileID: id, _fv: undefined });
    const rows = (p && (p.rows || p.fresh)) || [];
    if (rows.length) await st('o-p', { action: 'shipImport', rows: rows, _fv: 2, reqId: rid() });   // 82 对齐：新前端 + 编号
  }
  const sf = KU + '/02-钢厂结算单/2026-08/建龙结算单-20260810至20260816.xlsx';
  SETTLE_ID = put(need(sf));
  INV_ID = invZip();
  BASE = snap();
  // 核销要先有对得平的已结算采购：另存一份底数给 invoiceApply 用——两张已结算入库单，和 invZip 造的两张票逐规格对平
  const inv = (id, spec, w, inc, tax) => ({ _id: id, code: 'RK-' + id, mode: 'in', voided: false, date: '2026-08-12', source: 'import', truck: '晋D' + id.slice(-1),
    items: [{ spec: spec, grade: 'HRB400E', weight: w, settleQty: w, pieces: 0, settled: true, costAmount: inc, costPrice: Math.round(inc / w * 100) / 100, tax: tax }],
    totalWeight: w, settleStatus: 'settled', invoiceStatus: 'none', logs: [] });
  S.orders.push(inv('inv-1', 'Φ16×9000', 33.333, 113000, 13000), inv('inv-2', 'Φ12×9000', 64.516, 226000, 26000));
  BASE_INV = snap();
  // 撤销核销要先核销过：在 BASE_INV 上用旧前端（开关关）核销一次，另存一份
  await st('o-p', { action: 'invoiceApply', fileID: INV_ID, _fv: 2, reqId: rid() });   // 82 对齐：新前端 + 编号
  BASE_UNAP = snap();
}
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  Object.assign(S, clone(CUR === 'invoiceApply' ? BASE_INV : CUR === 'invoiceUnapply' ? BASE_UNAP : BASE));
  S.__missing = []; S.__throwNth = null; S.__failAdd = null;
  S.__writeOpenManual = true;   // 2026-09-27：83 的 lab/load.js 造数默认会往 switches 补 writeOpen——d337 不测 83，自己管，免得快照比对把它算成「库动了」
  INJ.ordersAddNth = 0; INJ.ordersAddSeen = 0; INJ.ordersHit = 0; INJ.countersGone = false; INJ.countersHit = 0;
  gate(false);
}
// 新前端事件：带 _fv 2 和编号
const NEW = (ev, id, x) => Object.assign({}, ev, { _fv: 2, reqId: id }, x || {});
// 旧前端事件：显式不带 _fv、不带编号（load 只给没写这两个键的事件补）
const OLDV = ev => Object.assign({}, ev, { _fv: undefined, reqId: undefined });
// 把占位记录「老化」10 分钟（模拟回话丢了、人过了很久才再点）
const age = (id, patch) => { const x = REC(id); if (x) Object.assign(x, { atMs: Date.now() - 600000, at: new Date(Date.now() - 600000) }, patch || {}); return x; };
// 回放只存数字（审核 5dv ④）：留存字段的叶子只能是数字；again / recovered 两个布尔标记除外
const numOnly = (v, k) => v === null || v === undefined ? true : typeof v === 'number' ? true
  : typeof v === 'boolean' ? (k === 'again' || k === 'recovered') : typeof v === 'object' ? Object.keys(v).every(kk => numOnly(v[kk], kk)) : false;

(async function () {
  await base();
  console.log('\n══ 底数 ══');
  const baseIn = (BASE.orders || []).filter(o => o.mode === 'in').length;
  const setN = (BASE_INV.orders || []).filter(o => o.settleStatus === 'settled').length;
  const invN = (BASE_UNAP.orders || []).filter(o => (o.logs || []).some(l => l && l.act === '发票核销')).length;
  ok(setN === 2, '防空过：核销用的底数里有和发票对平的已结算入库单 ' + setN + ' 张（应 2）');
  ok(baseIn > 0, '防空过：底数里有建龙发货表导进来的入库单 ' + baseIn + ' 张（apply 要对着它们回填）');
  ok(!!SETTLE_ID, '防空过：结算单样本在（' + (SETTLE_ID || KU + ' 下没找到') + '）');
  ok(!!INV_ID, '防空过：演练发票包造好了（' + (INV_ID || '没造出来') + '）');
  ok(invN > 0, '防空过：撤销核销用的底数里有已核销的单 ' + invN + ' 张');

  for (const A of ACTS) {
    console.log('\n══ ' + A.act + ' ══'); CUR = A.act;
    // 对照：新前端带编号先办一次，确认这个动作在底数上真会写（不然后面「只一笔」「库不动」都是空过）
    reset();
    const n0 = A.n(); const id0 = rid(); const c0 = await st(A.who, NEW(A.ev(), id0));
    const d0 = A.n() - n0;
    ok(d0 > 0 && c0 && c0.ok, '对照：带编号办一次真写了 ' + d0 + ' ' + A.unit + '（' + say(c0) + '）');
    const W = d0;   // 办一次该写几笔
    // R 回放只存数字
    { const x = REC(id0);
      ok(!!x && x.code === 'ok' && x.data !== undefined && numOnly(x.data), 'R 回放留存只有数字（' + (x ? JSON.stringify(x.data).slice(0, 120) : '没有结果记录') + '）'); }

    // A1 同编号先后两次
    reset();
    { const id = rid(), ev = A.ev(); const n1 = A.n();
      const r1 = await st(A.who, NEW(ev, id)); const r2 = await st(A.who, NEW(ev, id));
      ok(A.n() - n1 === W, 'A1 同编号先后两次只办一次：写了 ' + (A.n() - n1) + '（应 ' + W + '）');
      ok(again(r2) && !!r2.ok === !!r1.ok, 'A1 第二次回原结果（回放）：第一次' + say(r1) + '，第二次' + say(r2)); }

    // A2 同编号并发两次
    reset();
    { const id = rid(), ev = A.ev(); const n1 = A.n();
      const rs = await Promise.all([st(A.who, NEW(ev, id)), st(A.who, NEW(ev, id))]);
      ok(A.n() - n1 === W, 'A2 同编号并发两次只办一次：写了 ' + (A.n() - n1) + '（应 ' + W + '）');
      ok(rs.filter(r => r && (again(r) || r.pending)).length >= 1, 'A2 其中一次回「正在处理」或回放：' + rs.map(say).join(' / ')); }

    // B1 超时后同编号再来：完成点已落
    reset();
    { const id = rid(), ev = A.ev();
      const r1 = await st(A.who, NEW(ev, id)); const x = REC(id);
      ok(!!x && (x.code === 'ok' || x.code === 'rejected'), 'B1 前提：第一次在 reqResults 落了结果（' + (x ? x.code : '没有这条') + '）');
      if (x) age(id);
      const n1 = A.n(); const r2 = await st(A.who, NEW(ev, id));
      ok(A.n() === n1 && again(r2) && !!r2.ok === !!r1.ok, 'B1 过了 10 分钟同编号再来：回原结果、不再办（' + say(r2) + '，多写 ' + (A.n() - n1) + '）'); }

    // B2 超时后同编号再来：写了一半、没完成点（占位还是 pending，业务单上留了本次编号）
    reset();
    { const id = rid(), ev = A.ev();
      await st(A.who, NEW(ev, id)); const x = REC(id);
      const trail = (S.orders || []).some(o => Array.isArray(o.reqTrail) && o.reqTrail.indexOf(id) >= 0);
      ok(!!x && (trail || W === 0), 'B2 前提：有占位' + (W ? '、单上留了本次编号 reqTrail' : '（这一次没写单）') + '（占位 ' + (x ? x.code : '没有') + '，reqTrail ' + (trail ? '有' : '没有') + '）');
      if (x) { age(id, { code: 'pending', done: undefined, doneCols: undefined }); delete x.done; delete x.doneCols; }
      (S.orders || []).forEach(o => { if (Array.isArray(o.doneReqs)) o.doneReqs = o.doneReqs.filter(v => v !== id); });
      const n1 = A.n(); const r2 = await st(A.who, NEW(ev, id));
      ok(A.n() === n1 && isUnknown(r2), 'B2 写了一半同编号再来：结果未明、不再办（' + say(r2) + '，多写 ' + (A.n() - n1) + '）'); }

    // C 新前端缺编号
    reset();
    { const n1 = A.n(); const r = await st(A.who, Object.assign({}, A.ev(), { _fv: 2, reqId: undefined }));
      ok(r && r.ok === false && r.msg === MISS_MSG && A.n() === n1, 'C 新前端缺编号：' + say(r) + '，多写 ' + (A.n() - n1)); }

    // D1 旧前端 + 开关关：82（5ev ③ 甲）窗口期停——回「系统维护中」，库一条没动（入库单、日志、编号计数、reqResults 都比前后快照）
    reset();
    { gate(false); const s0 = snap(); const n1 = A.n(); const r = await st(A.who, OLDV(A.ev()));
      ok(r && r.ok === false && r.msg === '系统维护中，稍后再试' && A.n() === n1 && same(s0, snap()), 'D1 旧前端 + 开关关（82）：' + say(r) + '，库' + (same(s0, snap()) ? '一条没动' : '动了')); }

    // D2 旧前端 + 开关开：请更新
    reset();
    { gate(true); const n1 = A.n(); const r = await st(A.who, OLDV(A.ev()));
      ok(r && r.ok === false && r.msg === UPDATE_MSG && A.n() === n1, 'D2 旧前端 + 开关开：' + say(r) + '，多写 ' + (A.n() - n1)); }

    // E1 reqResults 集合不存在
    reset();
    { S.__missing = ['reqResults'];
      let hit = false; try { await stub.database().collection('reqResults').where({ _id: 'x' }).get(); } catch (e) { hit = Number(e.errCode) === -502005; }
      ok(hit, 'E1 前提：注入生效（reqResults 读报 -502005 集合不存在）');
      const n1 = A.n(); const r = await st(A.who, NEW(A.ev(), rid()));
      ok(r && r.ok === false && r.msg === DOWN_MSG && A.n() === n1, 'E1 集合不存在失败关闭：' + say(r) + '，多写 ' + (A.n() - n1));
      S.__missing = []; }

    // E2 reqResults 读出错：同编号已有占位（上一次超时），这次读它时出错
    reset();
    { const id = rid(), ev = A.ev();
      S.reqResults.push({ _id: id, openid: A.who, action: A.act, obj: '', digest: 'd337', code: 'pending', at: new Date(Date.now() - 600000), atMs: Date.now() - 600000, pendMs: 120000, dv: 2 });
      S.__throwNth = { col: 'reqResults' };
      const n1 = A.n(); const r = await st(A.who, NEW(ev, id));
      ok(S.__throwNth === null, 'E2 前提：注入打中了（reqResults 那次读真的报错了）');
      ok(isUnknown(r) && A.n() === n1, 'E2 读出错失败关闭：' + say(r) + '，多写 ' + (A.n() - n1));
      S.__throwNth = null; }

    // F 再交一次：旧编号写了一半 → 结果未明，不自动重办
    reset();
    { const old = rid(), ev = A.ev();
      await st(A.who, NEW(ev, old)); const x = REC(old);
      ok(!!x, 'F 前提：旧编号有占位');
      if (x) { age(old, { code: 'error' }); delete x.done; delete x.doneCols; }
      (S.orders || []).forEach(o => { if (Array.isArray(o.doneReqs)) o.doneReqs = o.doneReqs.filter(v => v !== old); });
      const n1 = A.n(); const nid = rid(); const r = await st(A.who, NEW(ev, nid, { renewOf: old }));
      const al = REC(nid);
      ok(A.n() === n1 && isUnknown(r), 'F 再交一次不自动重办：' + say(r) + '，多写 ' + (A.n() - n1));
      ok(!!al && al.code === 'alias' && String(al.aliasOf) === old, 'F 新编号落了别名指回旧的（' + (al ? al.code + '→' + al.aliasOf : '没落') + '）'); }
  }

  // OFF 下线的两个动作（审核 5dv ①）：新前端带 / 缺编号、旧前端开关关 / 开，一律回「这个功能已停用」，任何库一笔不动（含 counters 取号、reqResults 占位、oplogs）
  console.log('\n══ OFF create、outImport 下线 ══'); CUR = 'OFF';
  reset();
  { const s0 = snap(); S.counters.push({ _id: 'd337-probe', seq: 1 }); const s1 = snap(); S.counters.pop();
    ok(!same(s0, s1) && same(s0, snap()), '防空过：库快照比对认得出多了一条 counters'); }
  for (const O of OFFS) {
    const states = [
      ['新前端带编号', () => NEW(O.ev(), rid()), false],
      ['新前端缺编号', () => Object.assign({}, O.ev(), { _fv: 2, reqId: undefined }), false],
      ['旧前端 + 开关关', () => OLDV(O.ev()), false],
      ['旧前端 + 开关开', () => OLDV(O.ev()), true]];
    for (const [nm, mk, on] of states) {
      reset(); gate(on); const s0 = snap();
      const r = await st(O.who, mk());
      ok(!!r && r.ok === false && r.msg === OFF_MSG, 'OFF ' + O.act + ' ' + nm + '：回「' + OFF_MSG + '」（' + say(r) + '）');
      const s1 = snap(); const diff = Object.keys(Object.assign({}, s0, s1)).filter(k => !same(s0[k], s1[k]));
      ok(!diff.length, 'OFF ' + O.act + ' ' + nm + '：不写任何库、不取号（' + (diff.length ? '动了 ' + diff.join('、') : '一笔没动') + '）');
    }
  }

  // G 转运维核实（50b）：settle 来的结果未明编号，api 的转核实能接，核实件上动作名是中文
  console.log('\n══ G 转运维核实接 settle 的编号 ══'); CUR = 'G';
  const SHIP = ACTS.find(a => a.act === 'shipImport');
  reset();
  { const id = rid(), ev = SHIP.ev();
    await st('o-p', NEW(ev, id)); const x = REC(id);
    ok(!!x, 'G 前提：shipImport 在 reqResults 有占位');
    if (x) { age(id, { code: 'error' }); delete x.done; delete x.doneCols; }
    const r = await ap('o-p', { action: 'reqVerifyOpen', id: id, body: Object.assign({}, ev) });
    const cs = (S.reqVerify || []).find(c => c && c.reqId === id || (c && c._id === 'rv_' + id));
    ok(!!cs && cs.action === 'shipImport', 'G 物采把 settle 的结果未明转运维核实：开了件（' + say(r) + '）');
    ok(!!cs && cs.actName === '导入建龙发货表', 'G 核实件动作名是中文「导入建龙发货表」（' + (cs && cs.actName) + '）'); }
  // G4（审核 5dv ③）：settle 超时 60 秒，「处理中」窗口按记录自带的 pendMs（120 秒）算——api 这边转核实不许拿自己的 60 秒把还在窗口里的 settle 编号当超时
  reset();
  { const id = rid(), t = Date.now() - 90000;
    S.reqResults.push({ _id: id, openid: 'o-p', action: 'shipImport', obj: '', digest: 'd337', code: 'pending', at: new Date(t), atMs: t, pendMs: 120000, dv: 2 });
    const r = await ap('o-p', { action: 'reqVerifyOpen', id: id });
    ok(!!(r && r.pending), 'G4 settle 编号 90 秒前开始、窗口 120 秒：转核实回「正在处理」（' + say(r) + '）');
    ok(!(S.reqVerify || []).some(c => c && (c._id === 'rv_' + id || c.reqId === id)), 'G4 没开核实件'); }

  // I shipImport 业务层（审核 5dv 附带）：单号查重原子、中途出错回结果未明
  console.log('\n══ I shipImport 单号占位与中途出错 ══'); CUR = 'I';
  // I1 两个编号（两个人 / 两台手机）并发导同一张表：只建一套
  reset();
  { const ev = SHIP.ev(); const tk = ev.rows[0].ticketNo;
    const rs = await Promise.all([st('o-p', NEW(ev, rid())), st('o-p', NEW(ev, rid()))]);
    const n = (S.orders || []).filter(o => o.ticketNo === tk && o.voided !== true).length;
    ok(n === 1, 'I1 两个编号并发导同一单号：只建 ' + n + ' 张（应 1；' + rs.map(say).join(' / ') + '）'); }
  // I2 两车一批，第二车建单时出错：前一车已建 → 回结果未明，不回「请重试」
  reset();
  { const n = ++seq; const ev = { action: 'shipImport', warehouse: '闻喜承岳库', rows: [shipRow('FH-D337-' + n + 'a', '晋E' + n), shipRow('FH-D337-' + n + 'b', '晋F' + n)] };
    INJ.ordersAddNth = 2; const n1 = shipN();
    const r = await st('o-p', NEW(ev, rid()));
    ok(INJ.ordersHit === 1 && shipN() - n1 === 1, 'I2 前提：注入打中第二车（第一车已建 ' + (shipN() - n1) + ' 张）');
    ok(isUnknown(r) && !/重试/.test(String(r.msg || '')), 'I2 中途出错回结果未明、不叫人重试（' + say(r) + '）');
    INJ.ordersAddNth = 0; }
  // I3 作废后同单号重导照旧能导（保留现口径：findDup 不认已作废的）
  reset();
  { const ev = SHIP.ev(); const tk = ev.rows[0].ticketNo;
    await st('o-p', NEW(ev, rid()));   // 82 对齐：新前端 + 编号
    (S.orders || []).forEach(o => { if (o.ticketNo === tk) o.voided = true; });
    const r = await st('o-p', NEW(ev, rid()));
    const live = (S.orders || []).filter(o => o.ticketNo === tk && o.voided !== true).length;
    ok(live === 1 && r && r.ok, 'I3 作废后同单号重导：新建 ' + live + ' 张（应 1；' + say(r) + '）'); }
  // J api reqBegin 自己抛错（占位撞号后读它出错）：回话和 58h 对齐——带合法编号的写动作回「还没确认是否提交上」，不回「操作没完成」
  console.log('\n══ J api reqBegin 抛错的回话 ══'); CUR = 'J';
  reset();
  { const id = rid();
    S.reqResults.push({ _id: id, openid: 'o-k', action: 'addOrder', obj: '', digest: 'd337', code: 'pending', at: new Date(Date.now() - 600000), atMs: Date.now() - 600000, dv: 2 });
    S.__throwNth = { col: 'reqResults' };
    const r = await ap('o-k', { action: 'addOrder', _fv: 2, reqId: id, mode: 'in', date: '2026-08-20', truck: '晋J1', items: [{ spec: 'Φ16×12000', weight: 2, pieces: 5 }] });
    ok(S.__throwNth === null, 'J 前提：注入打中了（reqBegin 读占位那次真报错）');
    ok(isUnknown(r), 'J reqBegin 抛错：回「' + UNKNOWN_MSG + '」（' + say(r) + '）');
    S.__throwNth = null; }

  // H 静态 + 记录字段
  console.log('\n══ H ══'); CUR = 'H';
  const rd = p => { const f = path.join(ROOT, p); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; };
  const apiSrc = rd('cloudfunctions/api/index.js') || '';
  const stSrc = rd('cloudfunctions/settle/index.js') || '';
  const CN = { shipImport: '导入建龙发货表', apply: '回填建龙结算单', invoiceApply: '核销进项发票', invoiceUnapply: '撤销进项发票核销' };
  const m = /const REQ_ACT_CN = \{([\s\S]*?)\};/.exec(apiSrc);
  const miss = Object.keys(CN).filter(a => !(m && new RegExp('\\b' + a + ":\\s*'" + CN[a] + "'").test(m[1])));
  ok(!miss.length, 'H1 api 的 REQ_ACT_CN 有四个动作的中文名' + (miss.length ? '（缺 / 不对：' + miss.join('、') + '）' : ''));
  const cfg = JSON.parse(rd('cloudfunctions/settle/config.json') || '{}');
  const pm = /\b(?:PENDING_MS|pendingMs)\s*[:=]\s*(\d+)/.exec(stSrc);
  ok(!!pm && Number(pm[1]) === 120000 && Number(pm[1]) >= 2 * 1000 * Number(cfg.timeout || 0), 'H2 settle 的「处理中」窗口 120000 毫秒、≥ 云函数超时 2 倍（超时 ' + cfg.timeout + ' 秒，窗口 ' + (pm ? pm[1] : '没找到') + '）');
  const lm = /\b(?:LATE_MS|lateMs)\s*[:=]\s*(\d+)/.exec(stSrc);
  ok(!!lm && Number(lm[1]) === 90000, 'H3 settle 停止写库 90000 毫秒（' + (lm ? lm[1] : '没找到') + '）');
  reset();
  { const id = rid(); await st('o-p', NEW(SHIP.ev(), id)); const x = REC(id);
    ok(!!x && Number(x.pendMs) === 120000, 'H4 settle 的 reqResults 记录带 pendMs 120000（' + (x ? x.pendMs : '没有记录') + '）'); }
  const mu = /SETTLE_REQ_MUST\s*=\s*\[([^\]]*)\]/.exec(stSrc);
  const muL = mu ? (mu[1].match(/'([A-Za-z]+)'/g) || []).map(s => s.slice(1, -1)).sort() : [];
  ok(same(muL, ['apply', 'invoiceApply', 'invoiceUnapply', 'shipImport']), 'H5 SETTLE_REQ_MUST 恰好四个（' + (mu ? muL.join('、') : '没找到') + '；warehouseRecon、create、outImport 不在）');
  const rcA = rd('cloudfunctions/api/reqcore.js'), rcS = rd('cloudfunctions/settle/reqcore.js');
  ok(rcA !== null && rcS !== null && rcA === rcS && /require\(['"]\.\/reqcore\.js['"]\)/.test(apiSrc) && /require\(['"]\.\/reqcore\.js['"]\)/.test(stSrc),
    'H6 reqcore.js 两份都在、逐字一致、api 和 settle 都 require 它（api ' + (rcA === null ? '没有' : '有') + '，settle ' + (rcS === null ? '没有' : '有') + '）');
  const pf = rd('lab/preflight.py') || '';
  ok(/cloudfunctions\/api\/reqcore\.js/.test(pf) && /cloudfunctions\/settle\/reqcore\.js/.test(pf), 'H7 preflight 有 reqcore 两份逐字一致的闸');
  const direct = (apiSrc.match(/<\s*REQ_PENDING_MS\b/g) || []).length;
  ok(direct === 0, 'H8 api 判「处理中」不再直接比 REQ_PENDING_MS（直接比较 ' + direct + ' 处，应 0；一律认记录上的 pendMs）');

  // K settle 的 counters 热实例（审核 5dv「跟上 55」）：一时判成「没有 counters」只记 60 秒，之后重查、回到原子取号。放在倒数第二（I4 之前）：现码会把这个实例永久带偏
  console.log('\n══ K settle counters 热实例 ══'); CUR = 'K';
  reset();
  { INJ.countersGone = true; const n1 = shipN();
    await st('o-p', NEW(SHIP.ev(), rid()));   // 82 对齐：新前端 + 编号
    ok(INJ.countersHit > 0 && shipN() - n1 === 1, 'K 前提：取号那次真读到「没有 counters」（打中 ' + INJ.countersHit + ' 次），这车照样建了（' + (shipN() - n1) + ' 张）');
    INJ.countersGone = false;
    const key = (S.counters || []).filter(c => /-20260813$/.test(String(c._id)) && !/^shiptk_|^DH/.test(String(c._id)))[0];
    const s0 = key ? Number(key.seq) : NaN;
    const now0 = Date.now; Date.now = () => now0() + 61000;
    try { await st('o-p', NEW(SHIP.ev(), rid())); } finally { Date.now = now0; }   // 82 对齐：新前端 + 编号
    const k1 = key && (S.counters || []).find(c => c._id === key._id);
    ok(!!k1 && Number(k1.seq) === s0 + 1, 'K 61 秒后重查 counters、回到原子取号（' + (key ? key._id + ' ' + s0 + ' → ' + (k1 && k1.seq) : '没找到当天的取号文档') + '）'); }

  console.log('\n══ I4 counters 不在时单号占位失败关闭 ══'); CUR = 'I';
  // I4（放在 K 之后：现码会把这个实例永久带偏成「没有 counters」）counters 集合不在：单号占位做不了 → 失败关闭，不建单（审核 5dv「counters 跟上 55，失败关闭」）
  reset();
  { S.__missing = ['counters']; const n1 = shipN();
    const r = await st('o-p', NEW(SHIP.ev(), rid()));
    ok(r && r.ok === false && r.msg === DOWN_MSG && shipN() === n1, 'I4 counters 不在：' + say(r) + '，建了 ' + (shipN() - n1) + ' 张（应 0）');
    S.__missing = []; }


  // 防空过：断言条数
  const want = 5 + ACTS.length * 20 + 1 + OFFS.length * 8 + 5 + 5 + 2 + 8 + 2;   // 底数 5、每个动作 19 + R 1、OFF 防空过 1 + 2×8、G 5、I 5、J 2、H 8、K 2
  ok(good + bad === want, '防空过：断言条数 ' + (good + bad) + '（应 ' + want + '）');
  console.log('\n' + (bad ? '❌ d337 ' + good + ' 过 ' + bad + ' 红' : '✅ d337 全过 ' + good + ' 条'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ 演练崩了：', e); process.exit(2); });
