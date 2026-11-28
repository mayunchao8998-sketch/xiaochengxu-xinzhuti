// ================== 实地演习 ==================
// 用他今天真实的《西安五创提货计划-20260827.xlsx》，从头走一遍：
// 解析计划表 → 库管提交 → 领导批准 → 库管粘贴司机信息 → 逐行归车 → 确认导出 → 生成提货申请单
// 前端 planexport 用真本 index.js 跑（Page/wx/utils 打桩），不另写一份逻辑。
const fs = require('fs'), vm = require('vm'), path = require('path');
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
// 只认设备真本：本地副本会停在拷贝那一刻，改了什么都测不出来。
// 2026-08-28 踩过——drill 加载的是 05:11 的副本，当天下午改的单号规则和售价口径它一个都没验到。
const { load: _load } = require('./load');
const apiFn = _load('cloudfunctions/api/index.js');
require('./seedstock').inject();
const settle = _load('cloudfunctions/settle/index.js');
const XLSX = require('xlsx-js-style');
const realWrite = XLSX.write; let CAP = null;
XLSX.write = function (wb, o) { CAP = wb; return realWrite.call(XLSX, wb, o); };
const exFn = _load('cloudfunctions/export/index.js');

const MP = require('path').resolve(__dirname, '..') + '/miniprogram';
const { KU, need } = require('./extdata');   // 厂边库位置可用 KU 改
const PLAN_XLSX = need(KU + '/09-我方销售结算单/2026-08/提货计划单-西安五创-20260827.xlsx');
const REF_XLSX  = need(KU + '/09-我方销售结算单/2026-08/提货申请单-西安五创-20260827-第二批.xlsx');

let WHO = 'keeper';                                   // 当前登录人，切角色用
function login(role) {
  WHO = role;
  if (!Array.isArray(S.users)) S.users = [];
  S.users.length = 0;
  S.users.push({ _id:'u'+role, _openid:'lab', name: role==='boss'?'马超':'张库管', role: role, status:'active' });
  // 云函数是靠 getWXContext().OPENID 认人的，光往 users 里塞一条不够——
  // 桩默认的 openid 是 'openid-boss'，跟这里的 'lab' 对不上，findMe 返回 null，
  // 所有动作都会被「尚未注册」挡掉（表现成"提交成功 false"，看不出真因）。
  sdk.__setOpenid('lab');
}

['users','orders','plans','prices','requests','counters','millstock'].forEach(k=>{ if(!Array.isArray(S[k])) S[k]=[]; });
const log = (...a) => console.log(...a);
let FAIL = 0;
function chk(name, got, want) {
  const ok = String(got) === String(want);
  if (!ok) FAIL++;
  log((ok ? '  ✔ ' : '  ❌ ') + name + '  ' + JSON.stringify(got) + (ok ? '' : '  期望 ' + JSON.stringify(want)));
}

// ---------- 前端 planexport 真本，装进沙箱 ----------
function loadPage(rel, stubs) {
  const file = path.join(MP, rel);
  let page = null;
  const sandbox = {
    console, JSON, Math, Date, Number, String, Object, Array, RegExp, Promise,
    setTimeout, clearTimeout,   // 2026-10-10 B路：planexport _markDirty（F4 草稿，2026-09-24）用 clearTimeout，沙箱原来只给了 setTimeout → ⑧ 中断
    isNaN, parseInt, parseFloat,
    Page: o => { page = o; },
    wx: stubs.wx,
    require: p => {
      if (stubs.mods[p]) return stubs.mods[p];
      return require(path.join(path.dirname(file), p));   // utils/specs.js 是纯函数，直接真本
    },
    module: { exports: {} }
  };
  sandbox.global = sandbox;
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
  page.setData = function (patch, cb) {
    Object.keys(patch).forEach(k => {
      // 支持 'list[0].cars[1].truck' 这种路径写法，跟小程序一致
      const seg = k.replace(/\[(\d+)\]/g, '.$1').split('.');
      let o = page.data;
      for (let i = 0; i < seg.length - 1; i++) o = o[seg[i]];
      o[seg[seg.length - 1]] = patch[k];
    });
    cb && cb();
  };
  // 真机组件桩：页面用 selectComponent 找动效/提示组件，找不到就退回 toast（与 mpload.js 同口径）
  page.selectComponent = function () { return null; };
  page.selectAllComponents = function () { return []; };
  return page;
}

const MODALS = [], TOASTS = [], EXPORTS = [];
const wxStub = {
  showModal: o => { MODALS.push(o); o.success && o.success({ confirm: true }); },
  showToast: o => TOASTS.push(o.title),
  showLoading(){}, hideLoading(){}, stopPullDownRefresh(){}, navigateTo(){}
};
const mods = {
  '../../utils/api.js': {
    call: (action, data) => apiFn.main(Object.assign({ action }, data || {}))
      .then(r => { if (!r.ok) throw new Error(r.msg); return r.data; }),
    dropCache(){}, alert: (t, e) => { log('  ⚠ ' + t + '：' + (e && e.message || e)); },
    askNotice: () => Promise.resolve(),
    // 2026-10-10 B路：planexport/index.js 的缺信息拦截走 utils/api.js 的 modal（:923，5da22638 起），桩里原来没有 → ⑥ 报 modal is not a function；
    // 与 wxStub.showModal 同口径：记进 MODALS 供断言，自动点「确认」
    modal: o => { MODALS.push(o); o && o.success && o.success({ confirm: true }); }
  },
  // 2026-10-10 B路：C2 F11（2026-09-24）起 planexport 的写动作走 utils/submitFlow.js（提交编号／结果未明三态）；真本在沙箱外 require 真 utils/api.js，
  // 里面直接用 wx（沙箱外没有）→「wx is not defined」，⑨ 导出没发出去。本演练测的是整条业务链不是三态，桩成直通 apiFn（与上面 call 同口径）。
  '../../utils/submitFlow.js': { submitFlow: (action, data) => mods['../../utils/api.js'].call(action, data) },
  '../../utils/xls.js': { exportXls: o => { EXPORTS.push(o); return exFn.main(o); }, exportDocx(){} }
};

(async () => {
log('══════ ① 解析他真实的 8.27 计划表 ══════');
const wb = XLSX.readFile(PLAN_XLSX, { cellDates: false });
const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
const prows = settle.parsePlanRaw(raw);
chk('识别行数', prows.length, 2);
prows.forEach(r => log('    ' + [r.cat, r.spec, r.weight, r.grade, r.projectName, r.address, r.schemeCode].join(' | ')));

log('\n══════ ② 业务经理提交计划 ══════');
login('sales');
const sub = await apiFn.main({ action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县',
  rows: prows.map(r => ({ cat:r.cat, spec:r.spec, grade:r.grade, weight:r.weight,
                          weightType:r.weightType, factory:r.factory, reachDate:r.reachDate,
                          note:r.note, quotePrice: 3100 })),
  delivery: 'self', schemeCode: prows[0].schemeCode, customerName: prows[0].customerName,
  projectName: prows[0].projectName, address: prows[0].address,
  contactor: prows[0].contactor, contactorPhone: prows[0].contactorPhone,
  periodCycle: prows[0].periodCycle });
chk('提交成功', sub.ok, true);
const planId = sub.data.id;

log('\n══════ ③ 客户能不能自己提交（应当挡住）══════');
login('guest');
const g = await apiFn.main({ action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', rows: [], schemeCode: 'X' });
chk('客户被拦', g.ok, false); log('    拦截话术：' + g.msg);

log('\n══════ ④ 领导批准 ══════');
login('boss');
const rv = await apiFn.main({ action: 'reviewPlan', id: planId, pass: true });
chk('批准成功', rv.ok, true);
const plan = S.plans[0];
chk('已建出库单', !!plan.orderId, true);
const ord = S.orders.find(o => o._id === plan.orderId);
log('    出库单 ' + ord.code + ' · ' + ord.date + ' · ' + ord.party);
chk('项目名称带过来了', ord.projectName, '安能抽水蓄能');
chk('项目地址带过来了', ord.projectAddress, '山西省运城市垣曲县');

log('\n══════ ⑤ 库管进待导出页（真本前端）══════');
login('keeper');
const page = loadPage('pages/planexport/index.js', { wx: wxStub, mods });
await new Promise(res => page.load(res));
chk('待导出 1 张', page.data.list.length, 1);
const P = page.data.list[0];
chk('明细 2 行', P.rows.length, 2);
chk('初始 1 辆车', P.cars.length, 1);
log('    ' + P.schemeCode + ' · ' + P.customerName + ' · 合计 ' + P.w + ' 吨');
P.rows.forEach(r => log('      ' + r.disp + '  ' + r.wText + ' 吨'));

log('\n══════ ⑥ 缺车牌就导（应当拦住）══════');
MODALS.length = 0;
page.confirmExport({ currentTarget: { dataset: { i: 0 } } });
chk('被拦住', MODALS.length, 1);
log('    ' + MODALS[0].title + '：' + MODALS[0].content);

log('\n══════ ⑦ 粘贴微信里发来的两车信息 ══════');
const PASTE = '晋M05377D 张仁贵 13850000005 142729199001013917\n晋M06865D 李平安 13850000013 142729199001013933';
log('    粘贴内容：\n      ' + PASTE.replace(/\n/g, '\n      '));
page.onPaste({ currentTarget: { dataset: { i: 0 } }, detail: { value: PASTE } });
const cars = page.data.list[0].cars;
chk('拆出车辆数', cars.length, 2);
cars.forEach((c, i) => log('    ' + c.name + '  ' + [c.truck, c.driver, c.driverPhone, c.driverIdNo].join(' / ')));
chk('第1行归车一', page.data.list[0].rows[0].car, 0);
chk('第2行归车二', page.data.list[0].rows[1].car, 1);

log('\n══════ ⑧ 改主意：两个规格都装车一（一车多规格）══════');
page.pickCar({ currentTarget: { dataset: { i: 0, r: 1, c: 0 } } });
chk('第2行改归车一', page.data.list[0].rows[1].car, 0);
page.pickCar({ currentTarget: { dataset: { i: 0, r: 1, c: 1 } } });   // 改回去继续演习
chk('再点回车二', page.data.list[0].rows[1].car, 1);

log('\n══════ ⑨ 确认无误 · 导出 ══════');
EXPORTS.length = 0;
await page.confirmExport({ currentTarget: { dataset: { i: 0 } } });
await new Promise(r => setTimeout(r, 60));
chk('调了导出', EXPORTS.length, 1);
chk('导的是 outbill', EXPORTS[0].type, 'outbill');
const o2 = S.orders.find(o => o._id === plan.orderId);
o2.items.forEach((it, i) => log('    行' + (i+1) + ' ' + it.spec + '  ' + [it.truck, it.driver, it.driverPhone, it.driverIdNo].join(' / ')));
chk('计划已标记导出', S.plans[0].exported, true);

log('\n══════ ⑩ 生成的提货申请单 vs 他手工做的第二批 ══════');
const ws = CAP.Sheets[CAP.SheetNames[0]];
// cellStyles 不开的话 readFile 根本不读 !cols/!rows，版式无从比对
const ref = XLSX.readFile(REF_XLSX, { cellStyles: true }).Sheets['提货申请单'];
const g2 = (w, a) => (w[a] ? String(w[a].f ? '=' + w[a].f : w[a].v) : '');
const bj = new Date(Date.now()+8*3600*1000).toISOString().slice(0, 10);   // 2026-10-16 X9：导出日期一律 YYYY-MM-DD
log('    ' + '格'.padEnd(4) + '本次生成'.padEnd(38) + '他的第二批');
[['A1','标题'],['A3','抬头'],['A5','表头1'],['G5','表头规格'],['J5','表头车号'],['M5','表头证件'],
 ['B6','项目名称'],['C6','项目地址'],['D6','提货单位'],['E6','品名'],['F6','材质'],['G6','规格'],
 ['J6','行1车号'],['K6','行1司机'],['L6','行1电话'],['M6','行1证件'],
 ['H6','行1件数'],['I6','行1吨数'],
 ['G7','行2规格'],['H7','行2件数'],['I7','行2吨数'],['J7','行2车号'],['K7','行2司机'],
 ['A14','合计'],['H14','合计件数公式'],['I14','合计吨数公式'],['B16','申请单位']
].forEach(([a, n]) => {
  // 2026-10-10 B路：L6 电话／M6 证件，他手工那份（8-27 第二批）是司机真实号码，⑦ 粘贴用的是演练假号（13850000005／身份证 …3917），
  // 两边本来就不可能相等（75cca788 入库时即如此，drill 因此长期不在 runall 里）；这两格改为比「粘进去的值有没有原样落到单上」，其余格仍逐格比他的原件。
  const PASTED = { L6: '13850000005', M6: '142729199001013917' };
  const mine = g2(ws, a), his = PASTED[a] !== undefined ? PASTED[a] : g2(ref, a);
  const ok = mine === his; if (!ok) FAIL++;
  log('    ' + (ok?'✔':'❌') + ' ' + a.padEnd(4) + String(mine).slice(0,36).padEnd(38) + String(his).slice(0,36));
});
log('    — 按要求应当不同的两处 —');
chk('正文日期＝导出当天', g2(ws,'A4').indexOf(bj) >= 0, true);
chk('落款日期＝导出当天', g2(ws,'J16'), '申请日期：' + bj);
log('      本次 ' + g2(ws,'A4').trim());
log('      他的 ' + g2(ref,'A4').trim());
log('    编号  本次 ' + g2(ws,'A2') + '  |  他的 ' + g2(ref,'A2'));
log('    重量  本次 ' + g2(ws,'I6') + ' / ' + g2(ws,'I7') + '  |  他的 ' + g2(ref,'I6') + ' / ' + g2(ref,'I7'));

log('\n══════ 版式：列宽 / 行高 / 合并 ══════');
// 归一化再比：xlsx 读回来的对象字段顺序、附带字段都跟现造的不一样，直接 JSON 比会假报错
const r2 = x => (x === null || x === undefined ? null : Math.round(x * 100) / 100);
const pick = (arr, f) => Array.from(arr || [], x => (x ? r2(x[f]) : null));
const cmpArr = (a, b, f, n) => {
  const A = pick(a, f), B = pick(b, f), L = Math.max(A.length, B.length), bad = [];
  for (let i = 0; i < L; i++) if (String(A[i]) !== String(B[i])) bad.push(i + ': ' + A[i] + ' vs ' + B[i]);
  chk(n, bad.length ? bad.join('; ') : '无差异', '无差异');
};
cmpArr(ws['!cols'], ref['!cols'], 'wch', '列宽');
cmpArr(ws['!rows'], ref['!rows'], 'hpt', '行高');
const mk = m => (m || []).map(x => x.s.r + ',' + x.s.c + '-' + x.e.r + ',' + x.e.c).sort().join(' | ');
chk('合并区域', mk(ws['!merges']), mk(ref['!merges']));

// 落一份演习产物，好用 Excel 亲眼看
// 2026-09-24（审核）：演练产物不许写进正式厂边库目录——落 lab/_产物/
const OUT = require('path').join(__dirname, '_产物', '演习产物-提货申请单.xlsx'); require('fs').mkdirSync(require('path').dirname(OUT), { recursive: true });
XLSX.writeFile(CAP, OUT);
log('\n演习产物已落盘：' + OUT);
log('\n' + (FAIL ? '❌ 演习不通过，' + FAIL + ' 项对不上' : '✅ 演习全部通过'));
process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error('❌ 演习中断', e); process.exit(1); });
