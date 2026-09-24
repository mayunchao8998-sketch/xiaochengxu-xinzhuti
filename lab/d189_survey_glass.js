// d189 · 2026-09-23 待办 1.13 普查定稿（规格-普查定稿-3到12；③ 车辆卡等设计改色，本批不含）
// 九处：④ 提货卡 ⑤ 入库入口 ⑥ 流水 ⑦ 审批 ⑧ 详情头部 ⑨ 结算 ⑩ 首次注册 ⑫ 空态 ⑫ 弹层壳。「不套卡 + 液态玻璃」。
// 钉住：① 新结构在；② 循环卡不开模糊、单块开且带 -webkit- 前缀；③ 要原样留的（印章、本单盈亏小票、作废标签、一键验证同一个 onPhone、D14 首屏）；
//       ④ 注册工牌上那颗「一键验证手机号」：职务已选、字段卡没展开前点，onPhone 照常存号（审核要求核）
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(MP, p), 'utf8');
const nc = t => t.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
// 某个类最终生效的 backdrop-filter（按出现顺序，!important 优先）
function finalBlur(css, cls) {
  let v = null, imp = false;
  // 也认「.a, .b{ … }」这种合写的选择器（只认整段就是 .cls 的那一项，不认 .x .cls 这类后代）
  const re = /(^|\n)\s*([^{}\n]*)\{([^}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    if (!m[2].split(',').some(x => x.trim() === '.' + cls)) continue;
    const d = /(?:^|;)\s*backdrop-filter\s*:\s*([^;]+)/.exec(m[3]);
    if (!d) continue;
    const isImp = /!important/.test(d[1]);
    if (!imp || isImp) { v = d[1].replace('!important', '').trim(); imp = imp || isImp; }
  }
  return v;
}

(async () => {
  console.log('\n【d189】普查定稿 9 处');
  console.log('\n① 新结构');
  const S = {
    planexport: nc(rd('pages/planexport/index.wxml')), add: nc(rd('pages/add/index.wxml')), list: nc(rd('pages/list/index.wxml')),
    planapprove: nc(rd('pages/planapprove/index.wxml')), detail: nc(rd('pages/detail/index.wxml')), settle: nc(rd('pages/settle/index.wxml')),
    register: nc(rd('pages/register/index.wxml')), sheet: nc(rd('components/sheet/index.wxml')), empty: nc(rd('components/emptydraw/index.wxml'))
  };
  ok(/class="bp-hd"/.test(S.planexport) && /class="bp-stub"/.test(S.planexport), '④ 提货卡：卡头 .bp-hd 贴满卡顶，撕线 + 票根原样');
  ok(/class="mcards/.test(S.add) && !/class="[^"]*\bmenucard\b/.test(S.add), '⑤ 入库入口：menucard 改 mcards（全局白卡样式不带回来）');
  ok(/class="bl-pn"/.test(S.list) && /已作废/.test(S.list), '⑥ 流水：对方名 .bl-pn 自己截断；作废标签还在');
  // 2026-09-23 待办 C1：本单盈亏小票（连「暂估」戳）从审批列表卡原样搬进计划详情「审批要看的」
  ok(/class="ap-band"/.test(S.planapprove) && /class="stamp" wx:if="\{\{p\.credit\}\}"/.test(S.planapprove) && /class="estamp"/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/pages/detail/index.wxml'), 'utf8')), '⑦ 审批：封面带；「先货后款」印章原样；小票「暂估」戳搬进详情（C1）');
  ok(/class="dh-band \{\{o\.mode\}\}"/.test(S.detail), '⑧ 详情头部：单据封面');
  ok(/\.rd\{ width:auto !important; white-space:nowrap; \}/.test(rd('pages/settle/index.wxss')), '⑨ 结算：「差 +0.160 吨」不折行');
  ok(/class="rb-badge" wx:if="\{\{!editMode && !loading && !me && !netErr\}\}"/.test(S.register) && /class="hero" wx:if="\{\{!editMode && me\}\}"/.test(S.register), '⑩ 注册：只首次注册出工牌；待审 / 驳回 / 已启用状态页照旧');
  ok((S.register.match(/bindgetphonenumber="onPhone"/g) || []).length >= 2, '⑩ 工牌上一颗、表单里一颗「一键验证」，是同一个 onPhone');
  ok(/class="sheet-band"/.test(S.sheet) && /catchtap|bindtap/.test(S.sheet), '⑫ 弹层壳：品牌头带（关闭照旧）');
  ok(/class="ed exb"/.test(S.empty) && /class="ex-art"/.test(S.empty) && /\{\{text\}\}/.test(S.empty), '⑫ 空态：品牌图标块，文案仍由各页传');

  console.log('\n② 玻璃：循环卡不开模糊，单块开且带 -webkit-');
  const css = {
    planexport: nc(rd('pages/planexport/index.wxss')), list: nc(rd('pages/list/index.wxss')), planapprove: nc(rd('pages/planapprove/index.wxss')),
    add: nc(rd('pages/add/index.wxss')), detail: nc(rd('pages/detail/index.wxss')), register: nc(rd('pages/register/index.wxss')),
    sheet: nc(rd('components/sheet/index.wxss')), empty: nc(rd('components/emptydraw/index.wxss'))
  };
  for (const [k, cls] of [['planexport', 'bp-hd'], ['list', 'bl-ic'], ['planapprove', 'ap-band']]) {
    ok(finalBlur(css[k], cls) === 'none', '循环里的 .' + cls + '：backdrop-filter 最终是 none（走查 X1，防掉帧）');
  }
  for (const [k, cls] of [['detail', 'dh-band'], ['register', 'rb-badge'], ['sheet', 'sheet-band']]) {
    const v = finalBlur(css[k], cls);
    ok(v && v !== 'none' && new RegExp('\\.' + cls + '[^{]*\\{[^}]*-webkit-backdrop-filter').test(css[k]), '单块 .' + cls + '：开模糊（' + v + '），带 -webkit- 前缀（iOS 必须）');
  }
  ok(/\.exb \.ex-art\{[^}]*-webkit-backdrop-filter/.test(css.empty), '空态图标块：开模糊，带 -webkit-');

  console.log('\n③ 首次注册：选了职务、字段卡没展开前点工牌上的「一键验证」');
  const W = globalThis.wx;
  W.getStorageSync = () => ''; W.setStorageSync = () => {}; W.removeStorageSync = () => {};
  W.cloud.callFunction = async (o) => (o.data && o.data.action === 'bindPhone') ? { result: { ok: true, data: { phone: '13800001234', phoneSig: 'sig' } } } : { result: { ok: false } };
  W.showLoading = () => {}; W.hideLoading = () => {}; W.showToast = () => {};
  const pg = mkPage('pages/register/index.js', { call: async () => null, alert: () => {}, me: null });
  pg.setData({ me: null, loading: false, netErr: false, editMode: false, role: 'sales', name: '' });
  pg.onPhone({ detail: { code: 'CODE' } });
  await new Promise(r => setTimeout(r, 50));
  ok(pg.data.phoneVerified === true && pg.data.phone === '13800001234', 'onPhone 照常存号、标已验证（和字段卡里那颗同一条路）');

  console.log('\n③b 车辆卡（③，用户改色后解锁）');
  const pw = nc(rd('pages/plan/index.wxml')), pc = nc(rd('pages/plan/index.wxss'));
  ok(/class="vc-card"/.test(pw) && /class="card pf-rest"/.test(pw), '表单大卡拆三段：车卡 .vc-card、客户 / 项目 / 地址另起白卡 .pf-rest');
  ok(finalBlur(pc, 'vc-card') === null || finalBlur(pc, 'vc-card') === 'none', '车卡在 cars 循环里：不开模糊');
  ok(/bindfocus="onFieldFocus"[^>]*|data-f="driverPhone"[^>]*bindfocus="onFieldFocus"/.test(pw) && (pw.match(/bindfocus="onFieldFocus"/g) || []).length === 2 && !/data-f="driver(Phone|IdNo)"[^>]*bindfocus="onDrvFocus"/.test(pw),
     '电话、证件号聚焦走只管界面的 onFieldFocus（不挂 onDrvFocus）');
  W.getStorageSync = k => (k === 'user_role' ? 'sales' : '');
  const pp = mkPage('pages/plan/index.js', { call: async () => [], alert: () => {}, askNotice: async () => true });
  pp.onLoad && pp.onLoad({});
  pp.setData({ cars: [{ prov: '晋', plateBody: '', driver: '', driverPhone: '', driverIdNo: '', rows: [] }], drvList: [], drvFocus: -1, drvField: '' });
  pp.onFieldFocus({ currentTarget: { dataset: { ci: 0, f: 'driverPhone' } } });
  ok(pp.data.drvFocus === 0 && pp.data.drvField === 'driverPhone' && pp.data.kb === true && !(pp.data.drvList || []).length, '聚焦电话：这一格高亮、浮条让位，不弹车牌 / 司机备选');
  pp.onCarInput && pp.onCarInput({ currentTarget: { dataset: { ci: 0, f: 'driverPhone' } }, detail: { value: '1380000' } });
  ok(pp.data.cars[0].driverPhone === '1380000', 'B1 边输边存照旧');
  pp.onFieldBlur({ currentTarget: { dataset: { ci: 0, f: 'driverPhone' } }, detail: { value: '1380000' } });
  ok(pp.data.drvField === '' && /11 位/.test(pp.data.cars[0].err || ''), '失焦：高亮收掉，照旧校验（电话要 11 位）');

  console.log('\n④ D14 首屏没动');
  const w = rd('pages/stock/index.wxml'), snap = fs.readFileSync(path.join(__dirname, '_快照', 'stock-首屏-D14.wxml'), 'utf8');
  ok(w.indexOf(snap) === 0, '看板首屏与快照逐字一致');

// 2026-09-23 1.13 返修（审核）：闻喜库冻结——emptydraw 带 legacy 出改版前那一版，wxtask 两处都带
{
  const EW = require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/components/emptydraw/index.wxml'), 'utf8');
  const EJ = require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/components/emptydraw/index.js'), 'utf8');
  const WW = require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/pages/wxtask/index.wxml'), 'utf8');
  ok(/<view class="ed" wx:if="\{\{show && legacy\}\}">\s*<view class="edcv" style="\{\{edStyle\}\}"><\/view>\s*<view class="edt">\{\{text\}\}<\/view>/.test(EW) && /legacy: \{ type: Boolean, value: false \}/.test(EJ), '⑫ 空态组件 legacy：原样出改版前那一版（描好的钢材垛 + 灰字）');
  ok((WW.match(/<emptydraw\b[^>]*legacy="\{\{true\}\}"/g) || []).length === 2, '⑫ 闻喜库 wxtask 两处空态都带 legacy（冻结页不跟组件改版）');
}

  console.log(bad ? '\n❌ d189 有 ' + bad + ' 处不对' : '\n✅ d189 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
