// -*- coding: utf-8 -*-
// d5187 · 落地B3b：行279 invoice、行280 ledgerdraft 去卡。每条带撤修必红
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/', f), 'utf8');
const S = { iC: rd('invoice/index.wxss'), lC: rd('ledgerdraft/index.wxss') };
// 问419 清红二1102 项4：主钮／分享由定稿黑横扫改青瓷染色玻璃（同 8bf01582），2/4 同向重钉：规则体须含青瓷底＋cel-ink 字、降级 #D6E6E0、同选择器不许再有定稿黑；新增「改回黑必红」撤修
const CEL = '[^{]*\\{[^}]*rgba\\(176,214,203,\\.7\\),rgba\\(214,230,224,\\.85\\)\\)[^}]*color:var\\(--cel-ink\\)';
const cel = (t, sel) => new RegExp('\\n' + sel + CEL).test(t);
const blk = (t, sel) => new RegExp('\\n' + sel + '[^{]*\\{[^}]*(#21201C|#3A3935|var\\(--sand-12\\)|var\\(--ondark\\))').test(t);
const T = [
  ['1 invoice 各块去卡', S => /落地B3b 行279/.test(S.iC) && /\.page \.g3[^{]*\{[^}]*background:transparent/.test(S.iC)],
  ['2 invoice 存在差异不做粉红块、主钮青瓷（问419）', S => /\.verdict\.warn[^{]*\{[^}]*background:transparent/.test(S.iC) && cel(S.iC, '\\.v15\\.v15 \\.cap\\.main') && !blk(S.iC, '(\\.lite)?\\.v15\\.v15 \\.cap\\.main') && /\n\.lite\.v15\.v15 \.cap\.main\{background:#D6E6E0;\}\n/.test(S.iC)],   // 问1061-02 声明间空格压紧后的现行写法（invoice/index.wxss 行 164），精确匹配,
  ['3 ledgerdraft 六块去卡', S => /落地B3b 行280/.test(S.lC) && /\.page \.gl[^{]*\{[^}]*background:transparent/.test(S.lC)],
  ['4 ledgerdraft 胶囊只留字、分享青瓷（问419）、超15天块去卡', S => /\.page \.bdg[^{]*\{[^}]*background:transparent/.test(S.lC) && cel(S.lC, '\\.page \\.lacts \\.pc\\.cel,') && !blk(S.lC, '(\\.page|\\.lite) \\.lacts \\.pc\\.cel') && /\n\.lite \.lacts \.pc\.cel\{ background:#D6E6E0/.test(S.lC) && /\.page \.amb,[^{]*\{[^}]*background:transparent/.test(S.lC)],
];
const M = { '反1': ['iC', '落地B3b 行279', 'x', 1], '反2': ['iC', '.v15.v15 .cap.main,.lite.v15.v15 .cap.main{background:linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,0) 55%),linear-gradient(160deg,rgba(176,214,203,.7),rgba(214,230,224,.85))', '.q', 2], '反2黑': ['iC', ',.lite.v15.v15 .cap.main{background:linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,0) 55%),linear-gradient(160deg,rgba(176,214,203,.7),rgba(214,230,224,.85))', ',.lite.v15.v15 .cap.main{background:linear-gradient(180deg,#3A3935,#21201C)', 2], '反2降级': ['iC', '.lite.v15.v15 .cap.main{background:#D6E6E0;}', '.lite.v15.v15 .cap.main{background:#21201C;}', 2], '反3': ['lC', '.page .gl, .lite .gl{ margin-bottom:0', '.zz{ margin-bottom:0', 3], '反4': ['lC', '.page .amb, .lite .amb{ margin-top:0', '.zz{ margin-top:0', 4], '反4黑': ['lC', '.lite .lacts .pc.cel{ background:linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,0) 55%),linear-gradient(160deg,rgba(176,214,203,.7),rgba(214,230,224,.85))', '.lite .lacts .pc.cel{ background:linear-gradient(180deg,#3A3935,#21201C)', 4], '反4降级': ['lC', '.lite .lacts .pc.cel{ background:#D6E6E0', '.lite .lacts .pc.cel{ background:#21201C', 4] };
const run = S => T.map(([n, f]) => [n, !!f(S)]);
let fail = 0;
run(S).forEach(([n, o]) => { console.log((o ? '  ✅ ' : '  ❌ ') + n); if (!o) fail++; });
for (const k in M) {
  const [key, a, b, id] = M[k], c = Object.assign({}, S);
  if (S[key].split(a).length !== 2) { console.log('  ❌ ' + k + '：撤修锚点在现行文件中不是恰好一处（空转风险）'); fail++; continue; }
  c[key] = S[key].split(a).join(b);
  const r = run(c)[id - 1]; console.log((r[1] ? '  ❌ ' : '  ✅ ') + k + (r[1] ? '：撤修仍绿' : '：撤修变红')); if (r[1]) fail++;
}
console.log(fail ? 'd5187 FAIL ' + fail : 'd5187 ALL PASS');
process.exit(fail ? 1 : 0);
