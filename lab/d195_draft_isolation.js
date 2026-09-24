// d195 · 2026-09-23 F4 先修（隐私，设计 F4 规格查出 / Codex §4.1）：同一台手机换账号，看不到上一个人的草稿
// ① key 带身份（openid + 公司键）：A 存的草稿，B 身份下取不到
// ② 身份变了（启动取到身份 / 登录）→ 清掉不属于当前身份的全部草稿，包括改版前不带身份的老草稿（draft_plan）
// ③ 退出登录 → 本机草稿全清；身份认不出时不存不取
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./mpload');   // 装好 wx 桩（真存储 + getStorageInfoSync）
const fs = require('fs');
const D = require('../miniprogram/utils/draft.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = { _openid: 'o-a', companyKey: '山西立昂钢铁有限公司', status: 'active' }, B = { _openid: 'o-b', companyKey: '运城别家建材有限公司', status: 'active' };

console.log('\n【d195】草稿按账号隔离');
const U0 = require('../miniprogram/utils/user.js');
let WHO = A;
wx.cloud.callFunction = async o => ({ result: o.data.action === 'me' ? { ok: true, data: { user: WHO } } : { ok: true, data: {} } });
(async () => {
wx._store = { draft_plan: { t: Date.now(), d: { customerName: '老草稿（改版前，不带身份）' } } };
D.save('plan', { customerName: '冷启动、身份还没取到时存的' });
ok(Object.keys(wx._store).length === 1 && D.load('plan') === null, '★ 返修 4：身份还没取到（冷启动）：存不进、取不出——不拿「上次存草稿的人」兜底');
WHO = A; await U0.fetchMe(true);
ok(!wx._store.draft_plan, '② 取到身份 A（fetchMe）：改版前不带身份的老草稿清掉（认不出是谁的）');
D.save('plan', { customerName: 'A 公司填了一半' });
ok(Object.keys(wx._store).some(k => /^draft_plan_/.test(k)) && D.load('plan').customerName === 'A 公司填了一半', '① A 的草稿按 A 的身份存、A 取得回来');
U0.clearCache();   // 冷启动：本机记着「上次存草稿的是 A」，但这次登录的是谁还没取到
ok(wx.getStorageSync('draft_owner') && D.load('plan') === null, '★ 返修 4：冷启动身份还没取到，本机记着上次是 A——也不取 A 的草稿（不拿上次的人兜底）');
WHO = A; await U0.fetchMe(true);
WHO = B; await U0.fetchMe(true);
ok(D.load('plan') === null, '★ 换成 B：取不到 A 的草稿');
ok(!Object.keys(wx._store).some(k => k === D.keyFor(A, 'plan')), '★ 而且 A 的草稿已从本机清掉（不只是看不见）');
D.save('add', { truck: 'B 的车' });
ok(D.load('add').truck === 'B 的车', 'B 自己的草稿照常存取');
D.purgeOthers(null);
ok(!Object.keys(wx._store).some(k => /^draft_(plan|add)_/.test(k)), '③ 退出登录：本机草稿全清');

console.log('\n返修 9：客户页快照（我的计划 / 现货）同一套');
wx._store = { guestPlanSnap: { t: Date.now(), d: { plans: ['老快照'] } }, guestSpotSnap: { t: Date.now(), d: {} } };
WHO = A; await U0.fetchMe(true);
ok(!wx._store.guestPlanSnap && !wx._store.guestSpotSnap, '改版前不带身份的老快照：身份一确定就清');
const skA = D.snapKey('guestPlanSnap');
wx._store[skA] = { t: Date.now(), d: { plans: ['A 的计划'] } };
ok(/^snap_guestPlanSnap_/.test(skA), '快照 key 带身份');
WHO = B; await U0.fetchMe(true);
ok(!wx._store[skA] && D.snapKey('guestPlanSnap') !== skA, '★ 换成 B：A 的快照清掉，B 的 key 不同');
wx._store[D.snapKey('guestSpotSnap')] = { t: Date.now(), d: {} };
WHO = Object.assign({}, B, { status: 'removed' }); await U0.fetchMe(true);
ok(!Object.keys(wx._store).some(k => /^(snap_|draft_(plan|add)_)/.test(k)), '★ 员工被主账号移除（身份不在职）：本机快照、草稿全清');
const CJ = require('./pagesrc').readPageSrc('pages/customer/index.js');
const MJ = fs.readFileSync(require('path').join(__dirname, '..', 'miniprogram/pages/myplan/index.js'), 'utf8');
ok(/snapKey\('guestSpotSnap'\)/.test(CJ) && /snapKey\('guestPlanSnap'\)/.test(MJ) && !/getStorageSync\('guest(Plan|Spot)Snap'\)/.test(CJ + MJ), '现货页、我的计划页按身份 key 存取快照');
const U = fs.readFileSync(require('path').join(__dirname, '..', 'miniprogram/utils/user.js'), 'utf8');
ok(/draft_owner'\) !== D\.ownerOf\(cache\)\) D\.purgeOthers\(cache\)/.test(U) && /require\('\.\/draft\.js'\)\.purgeOthers\(null\)/.test(U) && /require\('\.\/draft\.js'\)\.purgeOthers\(cache\)/.test(U),
   '接线：取到身份（fetchMe）身份变了就清、登录清别人的、退出全清');

console.log(bad ? ('\n❌ d195 有 ' + bad + ' 处不对') : '\n✅ d195 全部通过');
process.exit(bad ? 1 : 0);
})();
