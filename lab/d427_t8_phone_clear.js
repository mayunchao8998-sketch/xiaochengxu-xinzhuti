// d427 · 2026-09-27 T8（66，Codex 第十轮「做不完就执行原定的禁用或提示替代，不许静默清空失败」）：客户存货改单 / 申请变更删空司机电话
// 规格 docs/规格-66-最小版-20260926.md §五：页面出错误行、提交置灰、点了不发；服务端直调空串 / 空白拒，单头、versions、changePending 都不动；
// 打码值、不带键按没改；原本就空的不拦；导出通知单印的是单头实际电话。页面用真本（mpload），数据走真服务端、真导出。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const XLSX = require('xlsx');
const { load, S, as } = require('./load');
const SDK = require('wx-server-sdk');
const api = load('cloudfunctions/api/index.js');
const ex = load('cloudfunctions/export/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(res => setTimeout(res, 40));
const A = '山西测试甲钢铁有限公司', SP = 'Φ20×12', FULL = '13900000000', NEW = '13922223333';
const MSG = '司机电话不能直接删空，请走库管核对 / 异常', ERR = '不能直接删空，请走库管核对 / 异常';
const R0 = [{ spec: SP, pieces: 30, weight: 12 }];
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const up = [], orig = SDK.uploadFile;
SDK.uploadFile = async o => { up.push(o); return orig(o); };
const job = (id, status, x) => Object.assign({ _id: id, code: 'KH-' + id, customerOpenid: 'o-g', _openid: 'o-g', companyKey: A, company: A, direction: 'in', status: status,
  truck: '晋测A0001', driver: '张三', driverPhone: FULL, rows: R0, wenxiBills: [], logs: [], rev: 1 }, x || {});
function seed(jobs) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper', { orgUnit: '仓储部' }), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = jobs; S.customer_stock_ledger = []; S.diff_cases = []; S.oplogs = []; S.reqResults = []; S.counters = []; S.orders = []; S.plans = [];
}
const J = id => S.customer_stock_jobs.find(j => j._id === id);
const snap = id => JSON.stringify(J(id));
const call = async (who, ev) => { as(who); return api.main(ev); };
async function open(who, role, id) {
  as(who); const me = (await api.main({ action: 'me' })).data.user;
  global.wx.setStorageSync('user_role', role);
  const calls = [];
  const pg = mkPage('pages/detail/index.js', { me: me, modal() {}, alert() {},
    call: async (a, d) => { calls.push(a); as(who); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
  pg._calls = calls;
  pg.onLoad({ cs: id }); pg.onShow(); await flush(); await flush();
  return pg;
}
const chg = pg => { pg.csMoreOpen(); const i = (pg.data.csMoreList || []).findIndex(x => x.key === 'chg'); pg.c8Pick({ currentTarget: { dataset: { i: i } } }); return i; };
const ph = (pg, v) => pg.onC8Head({ currentTarget: { dataset: { f: 'c8Phone' } }, detail: { value: v } });
const sheet = () => { const o = up[up.length - 1]; if (!o || !o.fileContent) return ''; const wb = XLSX.read(o.fileContent, { type: 'buffer' });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 }).map(r => r.join('|')).join('\n'); };
const notice = async id => { as('o-k'); const r = await ex.main({ type: 'custstocknotice', jobId: id, seenRev: J(id).rev }); return { r: r, t: r.ok ? sheet() : '' }; };

(async () => {
  console.log('\n【d427】T8（66）改单删空司机电话：页面禁用 + 服务端拒 + 导出核对');

  console.log('\n一 · 页面（客户存货详情 → 更多 → 改单）');
  seed([job('p1', 'keeper_export')]);
  let pg = await open('o-g', 'guest', 'p1');
  const i = chg(pg);
  ok(i >= 0 && pg.data.c8Key === 'chg' && /\*/.test(pg.data.c8Phone) && pg.data.c8PhDel === false, '66-1a 打开改单：电话带原值（打码），没有错误行（' + pg.data.c8Phone + '）');
  pg.onC8Why({ detail: { value: '换车' } });
  ph(pg, '');
  ok(pg.data.c8PhDel === true, '66-1b 原有电话改成空：出错误行、按钮置灰（c8PhDel）');
  const s0 = snap('p1');
  pg.c8Submit(); await flush(); await flush();
  ok(pg._calls.indexOf('applyCustChange') < 0 && snap('p1') === s0, '66-1c 删空后点提交：不发请求，单子一个字没动');
  ph(pg, '   ');
  pg.c8Submit(); await flush(); await flush();
  ok(pg.data.c8PhDel === true && pg._calls.indexOf('applyCustChange') < 0 && snap('p1') === s0, '66-1d 只填空白：同样错误行、不发');
  // 2026-09-27 隔离审查 6a4090f：零宽字符 trim 清不掉，也要算空
  ph(pg, '\u200B\uFEFF\u2060');
  pg.c8Submit(); await flush(); await flush();
  ok(pg.data.c8PhDel === true && pg._calls.indexOf('applyCustChange') < 0 && snap('p1') === s0, '66-1l 只填零宽字符：同样错误行、不发');
  for (const v of ['\u3164', '\u2800', '-']) {
    ph(pg, v); pg.c8Submit(); await flush(); await flush();
    ok(pg.data.c8PhDel === true && pg._calls.indexOf('applyCustChange') < 0 && snap('p1') === s0, '66-1m 只填没有数字的（' + escape(v) + '）：错误行、不发');
  }
  ph(pg, '***');
  ok(pg.data.c8PhDel === false, '66-1n 打码值「***」：不算删空，不出错误行');
  ph(pg, NEW);
  ok(pg.data.c8PhDel === false, '66-1e 重新填上：错误行消失、按钮恢复');
  pg.c8Submit(); await flush(); await flush(); await flush();
  ok(pg._calls.indexOf('applyCustChange') >= 0 && J('p1').changePending && J('p1').versions.slice(-1)[0].head.driverPhone === NEW, '66-1f 填上新号提交：照常发，新版单头是新号');
  seed([job('p2', 'keeper_export', { driverPhone: '' })]);
  pg = await open('o-g', 'guest', 'p2'); chg(pg);
  pg.onC8Why({ detail: { value: '换司机' } });
  pg.onC8Head({ currentTarget: { dataset: { f: 'c8Driver' } }, detail: { value: '李四' } });
  ph(pg, '1'); ph(pg, '');
  ok(pg.data.c8PhDel === false, '66-1g 原单本就没电话：填了又删不拦（不出错误行）');
  pg.c8Submit(); await flush(); await flush(); await flush();
  ok(pg._calls.indexOf('applyCustChange') >= 0 && J('p2').changePending && J('p2').driverPhone === '', '66-1h 原单没电话：照常提交，电话还是空');
  seed([job('p3', 'keeper_export')]);
  pg = await open('o-g', 'guest', 'p3'); chg(pg);
  ph(pg, ''); pg.csMoreOpen && pg.c8Pick({ currentTarget: { dataset: { i: (pg.data.csMoreList || []).findIndex(x => x.key === 'chg') } } });
  ok(pg.data.c8PhDel === false && /\*/.test(pg.data.c8Phone), '66-1i 关掉重开改单：错误行清掉、电话回原值');
  const W = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/detail/index.wxml'), 'utf8');
  ok(W.split('<view class="fixerr" wx:if="{{c8Key === \'chg\' && c8PhDel}}">' + ERR + '</view>').length === 2, '66-1j 错误行文字照规格（.fixerr，只在改单半屏）');
  ok(/\|\| \(c8Key === 'chg' && c8PhDel\) \? 'off' : ''/.test(W), '66-1k 提交按钮在 c8PhDel 时置灰');

  console.log('\n二 · 服务端直调（绕过页面）');
  seed([job('s1', 'keeper_export')]);
  let a = snap('s1');
  let r = await call('o-g', { action: 'applyCustChange', id: 's1', rows: R0, driver: '李四', driverPhone: '', reason: '只换司机' });
  ok(!r.ok && r.msg === MSG && snap('s1') === a, '★ 66-2a 改单回传空串：拒「' + (r.msg || 'ok') + '」，整单不动（单头、versions、changePending）');
  r = await call('o-g', { action: 'applyCustChange', id: 's1', rows: R0, driver: '李四', driverPhone: ' \t ', reason: '只换司机' });
  ok(!r.ok && r.msg === MSG && snap('s1') === a, '66-2b 改单回传空白：同样拒，整单不动');
  // 2026-09-27 审核：判据改白名单（没有数字就是删空），黑名单清不掉的填充符、没有数字的符号、全角空格都要拒
  for (const zw of ['\u200B', '\u200C\u200D', '\u2060', '\u00AD', ' \u200B\u3000', '\u3164', '\u180E', '\u115F', '\u2800', '\uFFA0', '\u034F', '-', '.', '\u3000\u3000']) {
    r = await call('o-g', { action: 'applyCustChange', id: 's1', rows: R0, driver: '李四', driverPhone: zw, reason: '只换司机' });
    ok(!r.ok && r.msg === MSG && snap('s1') === a, '66-2h 改单回传零宽 / 格式字符（' + escape(zw) + '）：同样拒，整单不动（' + (r.msg || 'ok') + '）');
  }
  r = await call('o-g', { action: 'applyCustChange', id: 's1', rows: R0, driver: '李四', driverPhone: '***', reason: '只换司机' });
  ok(r.ok && J('s1').versions.slice(-1)[0].head.driverPhone === FULL, '66-2j 回传「***」：先判打码，按没改，收（单头还是全号）（' + (r.msg || 'ok') + '）');
  seed([job('s7', 'keeper_export')]);
  r = await call('o-g', { action: 'applyCustChange', id: 's7', rows: R0, driverPhone: '\uFF11\uFF13\uFF19\uFF10\uFF10\uFF10\uFF10\uFF11\uFF11\uFF11\uFF11', reason: '换号' });
  // 2026-09-27 U10 批（审核 5ia）：放行的全角号写库前规范成半角——原断言「库里还是全角」随口径改为「存半角 11 位」
  ok(r.ok && J('s7').versions.slice(-1)[0].head.driverPhone === '13900001111', '66-2k 全角数字的号：有数字，不算删空，照常收、存半角（' + (r.msg || 'ok') + '）');
  seed([job('s2', 'wenxi_pending', { exported: true, noticeGenerated: true, notices: [{ ver: 1, status: 'active', fileID: 'cloud://n1' }] })]);
  a = snap('s2');
  r = await call('o-g', { action: 'requestCustChange', id: 's2', rows: R0, driver: '李四', driverPhone: '', reason: '只换司机' });
  ok(!r.ok && r.msg === MSG && snap('s2') === a, '★ 66-2c 申请变更回传空串：拒，整单不动（' + (r.msg || 'ok') + '）');
  r = await call('o-g', { action: 'requestCustChange', id: 's2', rows: R0, driver: '李四', driverPhone: '\u200B', reason: '只换司机' });
  ok(!r.ok && r.msg === MSG && snap('s2') === a, '66-2i 申请变更回传零宽空格：拒，整单不动（' + (r.msg || 'ok') + '）');
  seed([job('s3', 'keeper_export')]);
  const gj = (await call('o-g', { action: 'qCustStockDoc', id: 's3' })).data.job;
  r = await call('o-g', { action: 'applyCustChange', id: 's3', rows: R0, driver: '李四', driverPhone: gj.driverPhone, reason: '只换司机' });
  ok(/\*/.test(gj.driverPhone) && r.ok && J('s3').versions.slice(-1)[0].head.driverPhone === FULL, '66-2d 回传打码值：按没改，收（单头还是全号）');
  seed([job('s4', 'keeper_export')]);
  r = await call('o-g', { action: 'applyCustChange', id: 's4', rows: R0, driver: '李四', reason: '只换司机' });
  ok(r.ok && J('s4').versions.slice(-1)[0].head.driverPhone === FULL, '66-2e 不带 driverPhone：按没改，收');
  seed([job('s5', 'keeper_export', { driverPhone: '' })]);
  r = await call('o-g', { action: 'applyCustChange', id: 's5', rows: R0, driver: '李四', driverPhone: '', reason: '只换司机' });
  ok(r.ok && J('s5').versions.slice(-1)[0].head.driverPhone === '', '66-2f 原单本就没电话、回传空串：不拦，按没改（' + (r.msg || 'ok') + '）');
  for (const v of ['\u3164', '-']) {
    seed([job('s5', 'keeper_export', { driverPhone: '' })]);
    r = await call('o-g', { action: 'applyCustChange', id: 's5', rows: R0, driver: '李四', driverPhone: v, reason: '只换司机' });
    ok(r.ok && J('s5').versions.slice(-1)[0].head.driverPhone === '' && !J('s5').driverPhone, '66-2l 原单没电话、回传没有数字的（' + escape(v) + '）：按没改，单头不落这个字（' + (r.msg || 'ok') + '）');
  }
  seed([job('s6', 'keeper_export')]);
  a = snap('s6');
  r = await call('o-g', { action: 'applyCustChange', id: 's6', rows: R0, driverPhone: '', reason: '清电话' });
  ok(!r.ok && r.msg === MSG && snap('s6') === a, '66-2g 只删电话、别的不改：拒删空，不回「内容没有变化」');

  console.log('\n三 · 导出通知单印实际电话');
  seed([job('e1', 'keeper_export')]);
  await call('o-g', { action: 'applyCustChange', id: 'e1', rows: R0, driver: '李四', driverPhone: '', reason: '只换司机' });
  let n = await notice('e1');
  ok(n.r.ok && n.t.indexOf(FULL) >= 0, '66-3a 删空被拒后导出：印原号（' + (n.r.msg || 'ok') + '）');
  seed([job('e2', 'keeper_export')]);
  const g2 = (await call('o-g', { action: 'qCustStockDoc', id: 'e2' })).data.job;
  await call('o-g', { action: 'applyCustChange', id: 'e2', rows: R0, driver: '李四', driverPhone: g2.driverPhone, reason: '只换司机' });
  await call('o-k', { action: 'reviewCustChange', id: 'e2', pass: true, seenRev: J('e2').rev });
  n = await notice('e2');
  ok(J('e2').driver === '李四' && n.r.ok && n.t.indexOf(FULL) >= 0 && n.t.indexOf('*') < 0, '66-3b 打码回传、库管同意后导出：印原全号，不印打码值');
  seed([job('e3', 'keeper_export')]);
  await call('o-g', { action: 'applyCustChange', id: 'e3', rows: R0, driverPhone: NEW, reason: '换电话' });
  await call('o-k', { action: 'reviewCustChange', id: 'e3', pass: true, seenRev: J('e3').rev });
  n = await notice('e3');
  ok(J('e3').driverPhone === NEW && n.r.ok && n.t.indexOf(NEW) >= 0 && n.t.indexOf(FULL) < 0, '66-3c 真改了新号、同意后导出：印新号');
  seed([job('e4', 'keeper_export', { driverPhone: '' })]);
  n = await notice('e4');
  ok(n.r.ok && n.t.indexOf(FULL) < 0, '66-3d 原单没电话：导出正常，不串别的号（' + (n.r.msg || 'ok') + '）');

  console.log(bad ? '\n❌ d427 有 ' + bad + ' 条没过' : '\n✅ d427 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
