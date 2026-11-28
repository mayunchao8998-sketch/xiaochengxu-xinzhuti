// 2026-11-01 问365 做法：对 1cec40b7 的 aiask index.wxml＋wxss 差异哈希 406bff5e → 08b717ae，合并 m1101-q336fe／m1031-ai 后前移（其后 wxml／wxss 未再变），只换哈希，判据不变。
// 2026-10-24 第五轮（m1024-pv）：aiask 起点由 5937913e 改钉 024e8e96。5937913e..024e8e96 对 pages/aiask 的差异只有 index.js 一处：删 jobFoldTap 方法与 jobFold 数据（J09 去表头后无人引用的死代码），wxml、wxss 零差异。
// d2292 · 2026-10-17 Q11：点踩记进服务端留痕（ailogs.bad = {at, why}）
// 正例：回答带 logId；点踩 → markBad；只收固定原因；别人的留痕标不上（也不泄露存不存在）；无痕不上传；客户照常；失败静默；本机 BAD_KEY 照写；导出过打码
// 反证：用 D2292_MUT=<k> 重跑本文件（child），撤掉对应修复，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2292_MUT || '';
const root = path.join(__dirname, '..');
const SRV = 'cloudfunctions/ai/index.js', CLI = 'miniprogram/pages/aiask/index.js', WXML = 'miniprogram/pages/aiask/index.wxml', EXP = 'lab/aieval/tools/export_bad.js';
const MUTS = {
  other_owner: [SRV, "{ _id: id, openid: me._openid, action: 'assistant' }", "{ _id: id, action: 'assistant' }"],
  incog_upload: [CLI, "this.redoFix(m, fix, false); return; }   // J07 无痕", "this.redoFix(m, fix, false); }   // J07 无痕撤"],
  free_text: [SRV, "BAD_REASONS.filter(r => Array.isArray(e.why) && e.why.indexOf(r) >= 0)", "(Array.isArray(e.why) ? e.why.map(String) : [])"],
  no_mask: [EXP, "问句: maskText(String(q || '')), 回答: maskText(String(a || ''))", "问句: String(q || ''), 回答: String(a || '')"],
  ui_text: [CLI, "wx.showToast({ title: '已记下', icon: 'none' });\n    this.redoFix(m, fix, evalIn);", "wx.showToast({ title: '已提交', icon: 'none' });\n    this.redoFix(m, fix, evalIn);"],
  badkey: [CLI, "wx.setStorageSync(BAD_KEY, (Array.isArray(had) ? had : []).concat([{ at: Date.now(), why, text:", "wx.setStorageSync(BAD_KEY, (Array.isArray(had) ? had : []).concat([{ at: Date.now(), why, txt:"],
  no_logid: [SRV, "r.data.logId = lid;", "void lid;"],
  leak_exist: [SRV, "if (row && row.incog !== true) {", "if (!row) return fail('没有这条'); if (row.incog !== true) {"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[1]).join(m[2]);
  };
}
const { ai, llm, S, as, seed, fake } = require('./d2050_common');
const { loadPage } = require('./_n15_fake.js');
const { exportBad } = (() => {   // 经（可能被反证改过的）readFileSync 取源码再编译，反证才改得到导出脚本
  const Module = require('module'), f = path.join(root, EXP), m = new Module(f, null); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f));
  m._compile(fs.readFileSync(f, 'utf8'), f); return m.exports;
})();
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  seed(s => {
    s.users.push({ _id: 'g', _openid: 'o-g', name: '高超', role: 'guest', status: 'active', company: '立昂', phoneVerified: true });
    s.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, roleLimits: { boss: { calls: 500, tokens: 1500000 }, sales: { calls: 500, tokens: 1500000 }, guest: { calls: 50, tokens: 100000 } } }];
  });
  fake([{ say: '好的。' }, { say: '好的。' }, { say: '好的。' }, { say: '好的。' }], {});
  // ① 回答带留痕 id
  as('o-bT'); const r1 = await ai.main({ action: 'assistant', question: '我的电话 13912345678 库存多少' });
  as('o-sA'); const r2 = await ai.main({ action: 'assistant', question: '业务甲问一句' });
  as('o-bT'); const r3 = await ai.main({ action: 'assistant', question: '领导无痕问', incognito: true });
  as('o-g'); const r4 = await ai.main({ action: 'assistant', question: '客户问一句', incognito: true });
  const id1 = r1.data && r1.data.logId, id2 = r2.data && r2.data.logId;
  ok(typeof id1 === 'string' && id1 && S.ailogs.some(l => l._id === id1 && l.openid === 'o-bT'), '1 回答随带本人那条留痕 id');
  ok(!(r3.data && r3.data.logId), '2 无痕回答不给留痕 id');
  ok(r4.data && (r4.data || {}).logId, '3 客户（无痕被忽略）照常给 id');
  // ② markBad
  as('o-bT'); const m1 = await ai.main({ action: 'markBad', logId: id1, why: ['数不对', '随便写的自由文本', '其他', { x: 1 }] });
  const L1 = S.ailogs.find(l => l._id === id1);
  ok(m1.ok && L1.bad && typeof L1.bad.at === 'number' && L1.bad.why.join() === '数不对,其他', '4 本人点踩：bad.at 有、why 只收固定项（自由文本丢掉）');
  as('o-bT'); const m2 = await ai.main({ action: 'markBad', logId: id2, why: ['太啰嗦'] });
  const L2 = S.ailogs.find(l => l._id === id2);
  ok(m2.ok && !L2.bad, '5 别人的留痕：标不上');
  as('o-bT'); const m3 = await ai.main({ action: 'markBad', logId: 'nope-not-exist', why: ['其他'] });
  ok(JSON.stringify(m3) === JSON.stringify(m2), '6 别人的和不存在的回包一字不差（不泄露存不存在）');
  as('o-g'); const m4 = await ai.main({ action: 'markBad', logId: (r4.data || {}).logId, why: ['没答到点上'] });
  ok(m4.ok && S.ailogs.find(l => l._id === (r4.data || {}).logId).bad.why.join() === '没答到点上', '7 客户也能标自己的');
  const inc = S.ailogs.find(l => l.incog === true); as('o-bT');
  await ai.main({ action: 'markBad', logId: inc && inc._id, why: ['其他'] });
  ok(inc && !inc.bad, '8 无痕那条（强指 id）也不记');
  // ③ 前端
  const F = (stubs, wxo) => loadPage(CLI, stubs, wxo);
  const mkp = (incog, logId) => {
    const store = {}; const t = F({ ask: () => ({ ok: true }) }, { getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; } });
    t.pg._idk = 'k1'; t.pg.data.drawerOk = true; t.pg.data.incog = incog; t.pg.data.msgs = [{ id: 'm1', who: 'ai', text: '答案', logId }]; t.pg.data.drawer = 'm1'; t.pg.data.drawerPicked = true; t.pg.data.drawerOn = { 0: true, 3: true };   // P85 点踩原因换新四项：下标 3 由「其他」变「太慢」
    return Object.assign(t, { store });
  };
  const p1 = mkp(false, 'LID1'); p1.pg.submitBad();
  const up = p1.calls.ask.filter(c => c[0] === 'markBad');
  ok(up.length === 1 && up[0][1].logId === 'LID1' && up[0][1].why.join() === '数不对,太慢', '9 点踩：上传 logId＋固定原因');
  ok(p1.calls.toast.join() === '已记下', '10 toast 照旧「已记下」');
  ok(Array.isArray(p1.store.aiBadMsgs) && p1.store.aiBadMsgs.length === 1 && Object.keys(p1.store.aiBadMsgs[0]).sort().join() === 'at,text,why', '11 本机 BAD_KEY 写法不变（at/why/text）');
  const p2 = mkp(true, 'LID2'); p2.pg.submitBad();
  ok(p2.calls.ask.filter(c => c[0] === 'markBad').length === 0 && p2.calls.toast.join() === '已记下' && !p2.store.aiBadMsgs, '12 无痕：不上传、不写本机、toast 照旧');
  const p3 = mkp(false, 'LID3'); p3.calls.ask.length = 0;
  const p4 = F({ ask: () => Promise.reject(new Error('net')) }); p4.pg.data.msgs = [{ id: 'm1', who: 'ai', text: 'x', logId: 'L' }]; p4.pg._idk = 'k1'; p4.pg.data.drawerOk = true; p4.pg.data.drawer = 'm1'; p4.pg.data.drawerPicked = true; p4.pg.data.drawerOn = { 1: true };
  let threw = false; try { p4.pg.submitBad(); await new Promise(r => setTimeout(r, 10)); } catch (e) { threw = true; }
  ok(!threw && p4.calls.toast.join() === '已记下', '13 上传失败静默，不弹错');
  const p5 = mkp(false, ''); p5.pg.submitBad();
  ok(p5.calls.ask.filter(c => c[0] === 'markBad').length === 0, '14 旧回答没有 logId：不上传');
  // ④ 界面零改动（2026-10-19 fixC：钉点由 052aa978 前移到 d135ae71，差异为首载骨架条与 .pbn.pri 青瓷玻璃，见 d2980；2026-10-23 问092-22 fb：再前移到 d8bec27e，d135ae71 之后 aiask 页面的差异全是问088 其余路已派发落地的改动（33 个提交，合并后修红见 d8bec27e），本批 L005／L021 的抽屉与提交后状态没被动过：下一行仍要求 已记下 在 CLI 里）
  // 2026-10-24 m1024-ff：钉点由 d8bec27e 前移到 974b605d。该钉点在 m1024-ff 开工时已红（d8bec27e 之后 m1024-fe 的 2ea6471e 改了 index.wxml／index.wxss）。两处差异逐行核过：fe 一件为等待条重试态、输入栏数据补齐、lite 档描边由 box-shadow 改 outline；ff 一件为 .pri 改名 .prow 避开全局按钮类、.cdt／.cpb／.wait.rt 热区与换行，均与 L005／L021 的抽屉和提交后状态无关，判据不变
  // 2026-10-24 审核：钉点再由 974b605d 前移到 945e82ea。差异只有两件：bcb21a9b（只改 index.js／x088_tier.js，不涉 wxml／wxss）与 945e82ea（index.wxss 的 .wait.rt min-height 52rpx 改 56rpx）；判据未动
// 2026-10-24 审核：aiask 起点由 7b31760e 改钉 f1917758。差异只有问070-E 清死代码（index.wxss 删 .sp.spin 与 @keyframes spspin 两行、index.js 删 data.spin 两处，无元素引用），判据一字未放宽
// 2026-10-24 晚审核：aiask 起点由 f1917758 改钉 4fb4bb39。差异只有问092 审查修复五处（index.wxml 删重复旧输入框、x1024_l6 无拍照能力不出拍照相册、hist 分区空态 segNone、hist/sess 重点输入不在打字时清洗），d3482 逐项钉住并配反证，判据一字未放宽
// 2026-10-24 深夜审核：aiask 起点由 4fb4bb39 改钉 d4506e05。另 d4506e05 只给 index.js 的 procFold、rmSave 加空数据前置返回（tapfuzz ✗），差异只有 index.wxss 删 9 条死样式（snapb、snapi、cdvm、deepi、fuli、modep，L327 输入条改版后无人引用，d720 死样式闸要求清掉），无一行模板与脚本改动；判据一字未放宽
// 2026-10-24 审核合入 l6：aiask 起点由 7f526f69 改钉集成合入提交 7b31760e。逐行核过 7f526f69..7b31760e 对 pages/aiask 的差异只有集成上早先已合入的 m1024-ra／rb 四个 wxss（d2410 间距取 8 的倍数、d2510／d2586 青瓷玻璃），都是审核核过的改动，判据一字未放宽
// 2026-10-24 m1024-l6 换基线原因＋差异只有 m1024-l6 这 6 张：aiask 起点由 945e82ea 改钉 7f526f69。逐行核过 945e82ea..7f526f69 对 pages/aiask 的差异只有问088 补定稿六张（L175 历史搜索按分区、L314 先归档再删除、L327-2／L327 输入栏收成＋／上一问／麦克风／发送、L341 上一问、L343 压缩前补重点、L386 回退到这一轮），共 12 个文件（hist、hist/sess、index 的 js／wxml／wxss 与三个 x1024_l6.js 纯函数），判据一字未放宽
  let uiDiff = 'x';
// 2026-10-24 下午代码（补预览落地）：aiask 起点由 d4506e05 改钉 acda2acf。差异只有本批四号落地的改动（L363 核图补：我的数叠卡改间距，另有 L342 换成研判／导出入口、L320 小时上限提示、L363 锁形占位，涉 index.js／wxml／wxss、aimine.js），均为已通过预览的落地；判据一字未放宽
// 2026-10-24 第四轮（m1024-pv）：aiask 起点由 24f7ac21 改钉 5937913e。24f7ac21..5937913e 对 pages/aiask 的差异：index.wxml 两处（.mk 补 ai-arm 层、删 J09 提醒后帧「清单／已完成／总数」表头数格与折叠条件）；index.wxss 两处（.mk .arm 原点与动画，.arm 并入 lite／减弱动态的 animation:none）；均为用户真机截图与 J09 定稿要求，判据一字未放宽。
// 2026-10-24 预览落地核对（m1024-pv）：aiask 起点由 d4506e05 改钉 24f7ac21。逐行核过 d4506e05..24f7ac21 对 pages/aiask 的差异只有 index.wxss 一个文件三处：J07 悬空注释补闭合（原把 .page.incog 一整段吞成注释）、J07 无痕下快捷钮去方框（.qp 一行）、J10 待核胶囊改琥珀（.wkh 配色与 .lite 一行）；index.wxml／index.js 零差异，判据一字未放宽。
// 2026-10-24 审核合并 m1024-imp 与 m1024-pv：两路都改了 aiask，起点统一改钉到集成合并提交 91015d6b；acda2acf／024e8e96 之后的差异只有对方那一路上面注释所列的已核改动，判据一字未放宽
// 2026-10-24 审核合并续：起点 91015d6b→eddd43c5，差异只有 aiask/index.wxss 两处图标几何（x342 换向、x88li 锁形收 4pt 网格，无 transition／animation／:active／按压变量）与 lab/d529 切片定位；判据一字未放宽
// 2026-10-24 问AI页演练修红（丁路）：起点 eddd43c5→de18ca25，差异只有 aiask/index.wxss 一个文件：锁形 .x88li::before／::after 两条挪到 K 块之前（内容不变，d2586）、删 .snapb 死选择器（d2620）、删 .jfh／.jft／.jfg 三条无人引用的死样式；无 transition／animation／:active／按压变量，index.wxml／index.js 零差异；判据一字未放宽
// 2026-10-25 夜基线红：aiask 起点由 de18ca25 改钉 b5cecc97。中间 11 个提交均有编号：e246bf0f（问110-03 半屏中性玻璃）、09398767（问113-C 字号地板）、752f7d81（问113-D 圆角六档）、e1d1b1d3（问113-I 文案统一）、2cb39c64／9c7c4b5d／4e449e34／9ceb44c1／2b03e0ab／65da0bf0（问088补 B／C／A／wB／wC 及合并整理）、1cd30bd5（合入问112/问113 落地）、b5cecc97（问113-C/D 补到 aiask 历史等新页）；判据一字未放宽，仍须零差异并要求 已记下 在 CLI 里
// 10-25 问085-y5 再改钉 1f104f46→1462643d：之后 aiask 只有 y5 修复（去导入青瓷胶囊、.qp 72rpx、降级帧白底细线），判据不变
// 10-25 夜再改钉 b5cecc97→1f104f46：之后 aiask 的 wxss 只有 1f104f46 把 .panel／.sheet 顶内距 20→24rpx 取 8 倍数（间距修正，不涉界面结构），wxml 零改动，判据不变
// 2026-10-26 钉点前移 ef0882f5→dcc34c0a：之后 aiask 的 wxml／wxss 只有 937319ef（问135：输入条抬高、快捷钮定高与首尾页边、欢迎区胶囊统一 88rpx、去剩余次数徽标）与 dcc34c0a（问139 盘螺不出件数栏、问142 遮罩改透明、居中删除框保留压暗、fade-blur 半屏开着不出），均为已登记改动；判据不变
// 2026-10-28 问150 钉点前移 dcc34c0a→7961249a：之后 aiask 的 wxml／wxss 只有 16b9bf8a（问147-1 输入条等距、加号发送同 88）、fd74e5c6（问149 AI 系三页落地）、f18900a2（删死样式 .scu）、7961249a（.scl 框改 8 倍数，画面不变），均为已登记改动；判据不变
// 2026-10-29 问147-1 补 钉点前移 7961249a→ac3e45c3：其间 aiask wxml／wxss 只有该提交（.bar 单行居中、.multi 多行贴底），判据不变
// 2026-10-29 问160-续 钉点前移 ac3e45c3→1cec40b7：其间 aiask wxml／wxss 只有明细行改数格（.lvs／.lvc）与 .qcn 不折行，均为用户定的数格规矩，判据不变
  // 2026-10-29 问164／问168／问183 AI 系改版（用户「通过」定稿，台账见问164、问168、问183）：aiask 的 wxml／wxss 改动尚在工作区未提交，无提交号可前移；
  // 钉点改为对 1cec40b7 的 index.wxml＋index.wxss 全部差异整体钉内容哈希（再动任何一行即红，比零差异只多认这一份已定稿改动），提交后应改回提交号。点踩提交后的「已记下」仍由下一行要求在 CLI 里。
  try { uiDiff = require('crypto').createHash('sha1').update(cp.execSync('git diff 1cec40b7 -- miniprogram/pages/aiask/index.wxml miniprogram/pages/aiask/index.wxss', { cwd: root })).digest('hex'); } catch (e) { uiDiff = 'git 失败'; }
  uiDiff = uiDiff === 'f6570af2eec32bf6fbacdcac7884061a1ae5eeb1' ? '' : uiDiff;   // 问1166 重钉哈希：相对旧哈希 08b717ae… 唯一多出的差异是 index.wxml 周报格 wx:else 文案「待核」→「—」一行（wxss 零差异，已逐行核过 git diff HEAD），判据仍是整体哈希。问1166 旧：uiDiff === '08b717aec99e2d127572dfd40f83f5d8bc332270'
  //   // 11-22 问1305-40 重钉：旧哈希 89fb8502…（问1166 钉）→ f6570af2…。其后 aiask wxml／wxss 只多 4 行，逐行对号——wxml 455 .acts 提问卡未出文字时不显（问1191）、wxml 478 pick-list 传 selt（问1191，台账问1191：11-20 用户原话放开问AI 提问卡）、wxss 635／1940 .pkc.on 文字与对勾色 #4A4F4E（问1255-02，用户 11-21 原话「解冻」＋问1028 青底青字）；其余零差异
  //   // 2026-10-31 钉点前移：问164／168／183 定稿已随 fb2a2a75 进提交，哈希重录为现行 HEAD 对 1cec40b7 的 index.wxml＋index.wxss 全部差异，判据仍是整体哈希
  ok(uiDiff === '' && /已记下/.test(fs.readFileSync(path.join(root, CLI), 'utf8')), '15 wxml／wxss 相对 L005／L021 落地提交 dbd45c99（原钉集成新起点 c4222af4；L005-2／L021-1 有意改了抽屉与提交后状态，钉点前移；10-23 问092-22 再前移到 d8bec27e（d135ae71 之后差异均为问088 其余路已落地改动）；10-18 再改钉：与老起点 93986049／419206aa 之间的差异为问001 K、问087、问085 乙路，均审核核过合入；10-19 问089-6-05 再前移到 ce0cb3b3：候选指标胶囊和口径格，预览 05a／05b 用户已通过；10-19 修红再前移到 052aa978：只删死样式，界面不变） 零差异（界面零改动）' + (uiDiff ? '：' + uiDiff : ''));
  let oldDiff = ''; try { oldDiff = cp.execSync('git diff --name-only 93986049 -- miniprogram/pages/aiask/index.wxml', { cwd: root }).toString().trim(); } catch (e) { oldDiff = ''; }
  ok(oldDiff !== '', '15 反证：对旧起点 93986049（审核 10-19：原写分支名 local-20260925，克隆里没有这个本地分支、合进主线后又与现状相同，两头都会假红，改钉提交号） aiask/index.wxml 确有差异（零差异检查能识别差异）');
  // ⑤ 导出
  // 导出再打码一道：库里本应已是打码版，这里手造一条没打码的老留痕，导出不许把原号带出去
  const raw = { _id: 'raw1', action: 'assistant', role: 'sales', openid: 'o-sA', calls: [{ prompt: '联系 13800001111 的货', output: '司机电话 13900002222' }], bad: { at: 1, why: ['其他', '乱写'] } };
  const rr = exportBad([raw])[0] || {};
  ok(rr.岗位 === 'sales' && rr.why.join() === '其他' && !/13800001111|13900002222/.test(rr.问句 + rr.回答), '16b 导出：没打码的老留痕问句、回答再过一遍 maskText，why 再收一次');
  const out = exportBad(S.ailogs);
  const hit = out.find(o => /库存多少/.test(o.问句));
  ok(out.length === 2 && hit && hit.岗位 === 'boss' && hit.why.join() === '数不对,其他' && hit.问句.indexOf('13912345678') < 0 && /139\*{4}5678/.test(hit.问句), '16 导出：只含点踩、无无痕、问句过打码、带岗位和 why');
  ok(!exportBad([{ action: 'assistant', incog: true, bad: { at: 1, why: [] } }]).length, '17 导出跳过无痕');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证（撤掉各自的修复，必须有断言变红）---');
  const names = Object.keys(MUTS); let red = 0;
  for (const k of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2292_MUT: k }), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++; console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + k + (isRed ? ' → 变红：' + (r.stdout.split('\n').filter(l => /❌/.test(l)).map(l => l.replace(/^\s*❌\s*/, '')).join('；')) : ' → 没变红（status ' + r.status + '）'));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2292 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
