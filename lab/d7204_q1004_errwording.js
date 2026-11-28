// -*- coding: utf-8 -*-
// d7204 · 问1004 乙18 报错措辞：库管别账单、不存在单、封账关闭，真 id 与假 id 回包逐字节一致（d7111 转绿验收＋撤修反证，逐处各撤一次）
const F = 'cloudfunctions/api/index.js';
require('./d7200_mut').run('d7204', 'd7111_q1004_red_errwording.js', [
  { file: F, from: "  if (!ord) return fail(NOPE_MSG);   // 2026-11-12 问1004 乙18：不存在与别账的单同一句，防探号", to: "  if (!ord) return fail('单据不存在，请下拉刷新');", alone: true, why: 'markPlanExported 不存在措辞' },
  { file: F, from: "  const ord = c && c.data;\n  if (!ord) return fail(NOPE_MSG);\n  if (keeperBookDenied(me, ord, true) || !bookLegalDoc(ord)) return fail(NOPE_MSG);", to: "  const ord = c && c.data;\n  if (!ord) return fail(NOPE_MSG);\n  if (!bookLegalDoc(ord)) return fail(NOPE_MSG);", alone: true, why: 'savePlanTrucks 撤账本判' },
  { file: F, from: "同一句\n  if (keeperBookDenied(me, order, true) || !bookLegalDoc(order)) return fail(NOPE_MSG);", to: "同一句\n  if (!bookLegalDoc(order)) return fail(NOPE_MSG);", alone: true, why: 'keeperConfirmBill 撤账本判' },
  { file: F, from: " || keeperBookDenied(me, ro.data)) return fail(NOPE_MSG);", to: ") return fail(NOPE_MSG);", alone: true, why: 'qPendingReq 撤账本判', also: [{ file: F, from: "  if (keeperBookDenied(me, o)) return false;   // 问1123s-04／05", to: "  if (false) return false;   // 问1123s-04／05" }] },
  { file: F, from: "!canSeeOrder(me, r.data) || keeperBookDenied(me, r.data)", to: "!canSeeOrder(me, r.data)", alone: true, why: 'qOrderDoc 撤账本判', also: [{ file: F, from: "  if (keeperBookDenied(me, o)) return false;   // 问1123s-04／05", to: "  if (false) return false;   // 问1123s-04／05" }] },
  { file: F, from: "if (!okList.length && skip.length && skip.every(function (x) { return x.why === NOPE_MSG; })) return fail(NOPE_MSG);", to: "", alone: true, why: 'sealTodo 整次同一句' }
]);
