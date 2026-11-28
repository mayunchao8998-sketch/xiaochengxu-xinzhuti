// d60 · 到货通知单不许出空表（马超 2026-09-13：「到货通知单没有内容」）
// 真实场景：建龙出货明细的出货日期是 9-12，物采 9-13 导入。入库单的业务日期＝出货日 9-12，
// 而流水页「按日导单」默认取今天 9-13 → 一张单都筛不到，却照样出一张只有表头和「合计 0」的纸。
const path = require('path'), fs = require('fs');
console.log('读的根路径：' + path.join(__dirname, '..'));
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load } = require('./load');
const exFn = load('cloudfunctions/export/index.js');

['users', 'orders', 'plans', 'prices', 'requests', 'counters'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });
let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };

['keeper', 'purchase', 'admin'].forEach(r =>
  S.users.push({ _id: 'u-' + r, _openid: 'o-' + r, name: r, role: r, status: 'active' }));
// 9-13 导入、出货日 9-12 的那一车（照你发来的《山晋国际出货明细》）
S.orders.push({ _id: 'I1', mode: 'in', voided: false, date: '2026-09-12', code: 'RK-202609-021',
  party: '山西建龙实业', truck: '晋M02327D', totalWeight: 36.358, noticeNo: 'DH-202609-007',
  arrivalExported: false, verified: false,
  items: [{ spec: 'Φ12×9000', grade: 'HRB400E', weight: 36.358, pieces: 14 }] });

const as = r => sdk.__setOpenid('o-' + r);
const run = (start, end, extra) => exFn.main(Object.assign({ type: 'arrival', start: start, end: end }, extra || {}));

(async () => {
  console.log('\n【d60】到货通知单：筛不到单就别出纸');
  as('purchase');

  console.log('\n══ ① 按 9-13 导（马超当时那一下）══');
  let r = await run('2026-09-13', '2026-09-13');
  ok(!r.ok, '不出表　' + (r.ok ? '（居然出了）' : ''));
  ok(!r.ok && /没有入库单/.test(r.msg || ''), '说清楚这个区间没有入库单：' + (r.msg || ''));
  ok(!r.ok && /2026-09-12/.test(r.msg || ''), '告诉他还没导的那张在 9-12');
  ok(!r.ok && /发货日/.test(r.msg || ''), '点明入库单日期＝建龙发货日，不是导入那天');

  console.log('\n══ ② 按 9-12 导：正常出表 ══');
  r = await run('2026-09-12', '2026-09-12');
  ok(r.ok, '出表了' + (r.ok ? '' : '：' + r.msg));
  ok(r.ok && /到货通知单/.test(String(r.name || r.fileName || r.msg || '') + JSON.stringify(r.data || {})),
     '文件名是到货通知单');

  console.log('\n══ ③ 按到货通知单号导（导入完成页那条路）不受影响 ══');
  S.orders[0].arrivalExported = false;
  r = await run('2026-09-13', '2026-09-13', { noticeNo: 'DH-202609-007' });
  ok(r.ok, '按 DH 号照样出表' + (r.ok ? '' : '：' + r.msg));

  console.log('\n══ ④ 提货申请单同一类毛病也堵上 ══');
  as('keeper');
  r = await exFn.main({ type: 'pickup', start: '2026-09-13', end: '2026-09-13' });
  ok(!r.ok && /没有/.test(r.msg || ''), '没单可发就不出提货申请单：' + (r.msg || ''));

  console.log('\n══ ⑤ 待办带上日期跨度，前端据此对准「按日导单」══');
  const api = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
  ok(/dateFrom:/.test(api) && /dateTo:/.test(api), 'api 的待办项带 dateFrom / dateTo');
  const MP = path.join(__dirname, '..', 'miniprogram');
  // 2026-09-13：三个页面的跳转收进 utils/todonav.js（马超「每一个点击都要跳到对应位置」），
  // 日期跨度改由它统一带过去，别再在各页面各写一遍。
  const io0 = fs;
  const navSrc = fs.readFileSync(path.join(MP, 'utils', 'todonav.js'), 'utf8');
  // 2026-09-20 改口径：arrival 不再跳流水页（那条路要靠 openDocRange 钥匙帮他展开面板＝界面没落完），
  // 改成宿主页就地开 pages/add-tool/sheets/arrival-sheet，日期跨度由宿主从待办卡 dataset 直接喂给组件。
  // 所以这里改成断言"跨度没丢"，而不是断言它还走 openDocRange。
  // 2026-09-20 最终口径：**正路**是宿主页当场开弹层（下面两条断言钉住）；
  // 走到 todonav 说明宿主没接住 → **兜底退回老行为**（落钥匙 + 去流水页），能办事。
  // 不许在兜底里写「请到 XX 页点开」——指路比老行为更糟（§0.4）。防线是 preflight 第二十五条。
  const arrBlk = (navSrc.match(/if \(g === 'arrival'\)[\s\S]*?\n  \}/) || [''])[0];
  // 问837 改落点：用户令「凡页内下钻一律二级页（navigateTo，带返回键）」，兜底改成 navigateTo 流水二级页 list-tool，
  // 钥匙 openDocRange 照落（二级页 pages/list-tool/logic.js 照接）；不许再 switchTab 到 /pages/list/index。
  ok(/openDocRange/.test(arrBlk) && /navigateTo['"]\s*,\s*(LIST_TWIN|'\/pages\/list-tool\/index')/.test(arrBlk), 'todonav：arrival 兜底落 openDocRange 并 navigateTo 流水二级页（问837，宿主接不住时照样能办事）');
  ok(!/switchTab/.test(arrBlk) && !/pages\/list\/index/.test(arrBlk), 'todonav：arrival 兜底不再 switchTab 到流水页签页（问837）');
  ok(!/showToast/.test(arrBlk), 'todonav：兜底里没有「请到 XX 页点开」这类指路');
  ok(/openDocRange/.test(io0.readFileSync(path.join(MP, 'pages/list/index.js'), 'utf8')),
     'openDocRange 只摘掉 arrival 这一处：流水页自己的「按日导单」还在用，没被整个删掉');
  ['pages/add/index.js', 'pages/mine/index.js'].forEach(function (f) {
    const s2 = fs.readFileSync(path.join(MP, f), 'utf8');
    ok(/ds\.go === 'arrival'/.test(s2) && /arrFrom: ds\.from \|\| ''/.test(s2),
       f + '：待办 arrival 就地开弹层，且把这批单的日期跨度喂进去（马超 2026-09-13 口径）');
  });
  ['pages/mine/index.js', 'pages/settle/index.js', 'pages/add/index.js'].forEach(function (f) {
    const s = fs.readFileSync(path.join(MP, f), 'utf8');
    ok(/goTodoNav\(/.test(s), f + '：待办跳转走 todonav 那一份');
  });
  ['pages/mine/index.wxml', 'pages/add/index.wxml'].forEach(function (f) {
    const s = fs.readFileSync(path.join(MP, f), 'utf8');
    // 2026-10-05 甲-2 D09：settle「等我办的」列表换成「今天要处理」卡，日期跨度由 utils/todaycard.js dsOf 带（from / to），见 d966
    if (f === 'pages/settle/index.wxml') { ok(/from: t\.dateFrom \|\| '', to: t\.dateTo \|\| ''/.test(fs.readFileSync(path.join(MP, 'utils/todaycard.js'), 'utf8')), f + '：待办项带 data-from/data-to（今天要处理卡经 todaycard.dsOf）'); return; }
    ok(/data-from="\{\{item\.dateFrom\}\}"/.test(s), f + '：待办项带 data-from/data-to');
  });
  const settleJs = fs.readFileSync(path.join(MP, 'pages/settle/index.js'), 'utf8');
  ok(/SETTLE_GO\s*=\s*\{\s*settle:\s*1,\s*planexport:\s*1,\s*saleinvoice:\s*1\s*\}/.test(settleJs), '结算页仅保留结算相关待办，到货由入库页和我的页承接');
  const li = fs.readFileSync(path.join(MP, 'pages/list/index.js'), 'utf8');
  ok(/docStart: f, docEnd: t2/.test(li), '流水页收到跨度后预填起止日期');

  console.log(FAIL ? `\nd60 不通过：${FAIL} 项` : '\nd60 通过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
