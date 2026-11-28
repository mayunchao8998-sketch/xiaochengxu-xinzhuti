// -*- coding: utf-8 -*-
'use strict';
// d7364 问1004-39：落地页与 resolveBiz。只录红不修。
//   入口：api/index.js:21993 分发→13443 actResolveBiz→2041 bizReadable（plan/order/settle 走各自详情只核权路径）；user/reqverify 走 1477 regUnitOk（本件不涉，属注册审批）；
//   落地页：miniprogram/pages/detail/index.js:360 _gate 先问 resolveBiz，不 ok 只置 denied；wxml:589 无权块只显示固定一句。
//   断言：①他账的人（含空单位老领导、客户、未登录两种：不存在的 openid、空 openid）带他家 plan／order／settle 单号调 resolveBiz，必须 ok:false、currentId 空、回包整串无任何三家哨兵、无标题缩略图金额字段；
//        ②回包键集只许 ok、msg（未登录错误信封）、reason、currentId、parent、pending、target；③本账有权的人（领导、库管）正向对照真 ok:true，防全空假绿；
//        ④落地页静态：detail 页无权块不绑业务字段（title／图／金额），_gate 失败分支不调取单接口。
//   现状：现绿，无红项（未登录者回 {ok:false,msg}，只带固定提示，无业务字段）。
//   规矩：库管矩阵（问1018）贸易库管见自营＋本部不见集采；运维全看只记不计红；杨晓锋档三账分看；其他公司领导、空单位老领导只见自营。
//   杨晓锋正对照：o-yx 在三账都应 ok:true（bookAll）；合计不适用（resolveBiz 无合计字段）。
//   反证（D7364_MUT）：1 撤 bizReadable 归属校验（plan/order/settle 读闸改恒真）；2 撤 actResolveBiz 入口 isActive 校验；3 无权回包改带 currentId（撤 no() 的空 id）；4 撤 1+2+3。
//   反证结果：M1 234 红、M2 单撤不红（入口 isActive 被 main 的身份层先挡：未登录者在到达 actResolveBiz 前已回 {ok:false,msg}，另有 bizReadable 兜底）、M3 168 红、M4 246 红。
//   没验到：真机落地页渲染（只做静态）；cs／request／us 三类（不在本件单号范围）；分享卡片 onShareAppMessage 无带单号入口（grep 为空）。
const MUT = Number(process.env.D7364_MUT || 0);
const API = 'cloudfunctions/api/index.js';
const M1 = [API, 'return !!(probe && probe.ok);\n}', 'return true;\n}'];
const M2 = [API, 'if (!isActive(me) || !id || !BIZ_PARENT[t] || !parent) return no();', 'if (!id || !BIZ_PARENT[t] || !parent) return no();'];
const M3 = [API, "return done({ ok: false, reason: NOPE_MSG, currentId: '', parent: parent });", "return done({ ok: false, reason: NOPE_MSG, currentId: id, parent: parent });"];
const C = require('./d7351_q1004_39_common');
C.installMut({ 1: [M1], 2: [M2], 3: [M3], 4: [M1, M2, M3] }, MUT);
const fs = require('fs'), path = require('path');
const { L, S, as, J, H, TOK, NM, seed, seen, ok, finish } = C;
const api = L.load(API);
const FAMS = ['', J, H];
const SEES = { 'o-bb': ['自营', '本部'],   /* 问1025：贸易分公司领导看本部（贸易两账），集采仍不许 */ 'o-e0': ['自营'], 'o-pb': ['自营'], 'o-sb': ['自营'], 'o-kb': ['自营', '本部'], 'o-gl': ['自营', '集采', '本部'], 'o-yx': ['自营', '集采', '本部'], 'o-bj': ['集采'], 'o-kj': ['集采'], 'o-sj': ['集采'], 'o-pj': ['集采'], 'o-bh': ['本部'], 'o-kh': ['本部'], 'o-sh': ['本部'], 'o-ph': ['本部'], 'o-g': [], 'o-nobody': [], '': [], 'o-a': ['自营', '集采', '本部'] };
const KEYS = ['ok', 'msg', 'reason', 'currentId', 'parent', 'pending', 'target'];
(async () => {
  console.log('\n【d7364】问1004-39 落地页与 resolveBiz' + (MUT ? '（反证 M' + MUT + '）' : ''));
  seed();
  const ids = [];
  FAMS.forEach(ow => {
    const t = TOK[ow];
    const o = S.orders.find(x => x.mode === 'out' && String(x._id).indexOf(t) >= 0);
    ids.push(['plan', 'p' + t, ow], ['order', o && o._id, ow], ['settle', o && o.saleCode, ow]);
  });
  const call = async (who, bizType, bizId) => { as(who); try { const r = await api.main({ action: 'resolveBiz', bizType, bizId }); return r && r.data !== undefined ? r.data : r; } catch (e) { return { thrown: String(e && e.message) }; } };
  let pos = 0;
  for (const [ty, id, ow] of ids) {
    ok(!!id, NM[ow] + ' ' + ty + ' 样本单号存在（防空造数）');
    for (const who of Object.keys(SEES)) {
      const sees = SEES[who].indexOf(NM[ow]) >= 0, r = await call(who, ty, id), js = JSON.stringify(r || {});
      const tag = ty + ' ' + NM[ow] + '单 ← ' + (who || '空openid');
      if (who === 'o-a') continue;                          // 运维全看，只记不计
      if (!sees) {
        ok(r && r.ok === false, tag + '：他账的人必须落无权（实 ok=' + (r && r.ok) + ' ' + (r && r.thrown || '') + '）');
        ok(!r || !r.currentId, tag + '：无权回包 currentId 必须为空（实 ' + (r && r.currentId) + '）');
        ok(!seen(js).length, tag + '：无权回包不含任何三家哨兵（含 ' + seen(js).join('＋') + '）');
        ok(!Object.keys(r || {}).some(k => KEYS.indexOf(k) < 0), tag + '：无权回包无标题、缩略图、金额等业务字段（键 ' + Object.keys(r || {}).join(',') + '）');
      } else if (['o-bb', 'o-bj', 'o-bh', 'o-yx', 'o-gl', 'o-kb', 'o-kj', 'o-kh'].indexOf(who) >= 0 && (ty !== 'plan' || /^o-(b|y|g)/.test(who))) {
        if (r && r.ok) pos++;
      }
    }
  }
  ok(pos > 0, '正向对照：本账有权的领导、库管真拿到 ok:true（实 ' + pos + ' 次，防全空假绿）');
  for (const ow of FAMS) { const r = await call('o-yx', 'order', ids.find(x => x[0] === 'order' && x[2] === ow)[1]); ok(r && r.ok === true, '杨晓锋正对照：' + NM[ow] + ' 单 resolveBiz ok:true（实 ' + (r && r.ok) + '）'); }
  // 落地页静态
  const R = f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/detail', f), 'utf8');
  const W = R('index.wxml'), J0 = R('index.js');
  const blk = (W.match(/<view class="gate-msg"[\s\S]*?<\/view>\s*<\/view>/) || [''])[0];
  ok(blk.length > 20, '落地页无权块在 wxml 里找得到');
  ok(!/\{\{\s*(o|plan|cs|settle)\./.test(blk) && !/<image/.test(blk), '落地页无权块不绑 o／plan／cs／settle 字段、不放图');
  ok(/else this\.setData\(\{ ready: true, denied: true, deniedParent/.test(J0), '_gate 非 ok 分支只置 denied，不调取单接口');
  ok(!/onShareAppMessage/.test(J0), '详情页无分享卡片入口（分享卡片不带单号标题）');
  finish('d7364');
})();
