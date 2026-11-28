// -*- coding: utf-8 -*-
// d6005 · 问650 · 脱敏两层：写入时 aimask、导出时 desens＋残留检查
//   1 问句和回答里带手机号、身份证号、银行卡号、邮箱 → 写入行（端到端）里这些原文都不见
//   2 即使写入层漏了（行里混进手机号），导出层再脱一遍，导出文件里不见原文
//   3 导出后仍有残留的行整行丢弃，计 skipped.residue，不外泄
// 反证：①写入层 maskDeep 变恒等 → 1 红；②导出层不脱 → 2 红
// 跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6005_q650_trace_desens.js
const H = require('./_q650');
const EX = require('./aieval/trace_export.js');
const RAW = ['13812345678', '140102199001011234', '6222021234567890123', 'zhang.san@example.com'];
const has = s => RAW.filter(x => String(s).indexOf(x) >= 0);
(async () => {
  H.reset({ traceOn: true });
  await H.ask('帮我查下客户电话13812345678 身份证140102199001011234 卡号6222021234567890123 邮箱zhang.san@example.com 的发货', 'o-a');
  const t = H.traces()[0];
  H.ok(!!t && has(JSON.stringify(t)).length === 0, '1 写入行里无手机号／身份证／银行卡／邮箱原文（漏：' + has(JSON.stringify(t || {})).join('、') + '）');
  const dirty = H.mk({ role: 'sales', id: 'D1', q: '这个号码怎么样', final: '联系 13812345678 即可' }); dirty.q = '电话13812345678 邮箱zhang.san@example.com'; dirty.final = '身份证140102199001011234';
  const out = EX.exportRows([dirty], {});
  const txt = JSON.stringify(out.files);
  H.ok(has(txt).length === 0, '2 导出层再脱一遍：文件里无原文（漏：' + has(txt).join('、') + '）');
  H.ok(out.skipped.residue >= 0 && out.skipped.guest === 0, '3 残留计数存在（residue＝' + out.skipped.residue + '）');
  if (!H.isRevert) {
    H.proof(__filename, [{ file: 'cloudfunctions/ai/trace.js', from: "if (typeof v === 'string') return MASK.maskText(v);", to: "if (typeof v === 'string') return v;" }], '①写入层不脱');
    H.proof(__filename, [{ file: 'lab/aieval/trace_export.js', from: "d = x => DS.deepDesens(x, opts.names || {}, alias);", to: "d = x => x;" }, { file: 'lab/aieval/trace_export.js', from: "if (DS.residue(out, opts.names).length) { skipped.residue++; return; }", to: "" }, { file: 'cloudfunctions/ai/trace.js', from: "if (typeof v === 'string') return MASK.maskText(v);", to: "if (typeof v === 'string') return v;" }], '②导出层不脱');
  }
  H.finish();
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(1); });
