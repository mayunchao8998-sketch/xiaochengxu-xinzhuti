// F11 提交三种结果 / F12 多端同时操作版本校验（设计 2026-09-23）。依赖 custstockD。
const B = require('./flow78-D批客户存货.js'), F5 = require('./flow82-F5F6.js');
const clone = o => JSON.parse(JSON.stringify(o));
const ap = B.b['custstockD#i'];
const f = (base, over, nav) => { const x = clone(base); Object.assign(x.data, over); if (nav) x.nav = nav; return x; };
const ok = f(ap, { res: { cls: 'ok', ic: '✓', t: '已提交 · KC-RK0925-01', lines: ['待审批 · 等 领导', '2 车 · 60.400 吨'], b1: '回我的存货', b2: '看这一单' } });
const unk = f(ap, { res: { cls: 'unk', ic: '?', t: '正在确认有没有提交上', lines: ['网络断了一下'], b1: '', b2: '' } });
const fail = f(ap, { res: { cls: 'fail', ic: '!', t: '没提交上', lines: ['网络不通', '填的内容都还在'], b1: '先不交', b2: '再交一次' } });
const dup = f(ap, { res: { cls: 'fail', ic: '!', t: '这辆车已有一笔在办', lines: ['KC-RK0924-03 · 晋M·C0916 · 待库管导出', '填的内容都还在'], b1: '改车号', b2: '去看那一张' } });
// F12：标题「对象 · 状态」；状态行（真实 13 态 · 等谁）和「下一步」分两行（Codex §3.2）
const st = f(F5.b['custstockD#k1'], { stale: '这张单刚被客户改过（第 3 版）', detSt: '待库管导出', detWait: '· 等 库管', detNext: '闻喜库现场作业' }, '存货出库 · 待导出');
module.exports = { title: 'F11 F12', intro: '<div class="x-intro"><h1>F11 提交三种结果 ｜ F12 按单据版本校验</h1><p>Codex《完整操作逻辑与人为容错方案》§3.3、§4.4、审核意见八节「多端同时操作」。数据是示意。</p></div>',
  rows: [
    ['F11 客户提交存货申请的结果', '已成功 ｜ 结果未明（自动查） ｜ 未成功 ｜ 被拦（重复）', 'a', [['custstockD#ok', '已成功'], ['custstockD#unk', '结果未明'], ['custstockD#fail', '未成功'], ['custstockD#dup', '被拦 · 重复']]],
    ['F12 过期操作', '库管打开的是第 2 版，客户已改到第 3 版（抢先类动作：同意改单）', 'b', [['custstockD#st', '顶部提示 + 按钮停用']]],
  ],
  a: { todo: 0, 'custstockD#ok': ok, 'custstockD#unk': unk, 'custstockD#fail': fail, 'custstockD#dup': dup }, b: { todo: 0, 'custstockD#st': st } };
