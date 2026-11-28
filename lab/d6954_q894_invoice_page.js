// 演练 d6954 · 问894 条 1／2／18／20 前端：用后端 verdict、只核销对平的按钮、未回填清单、失败车数提示、数字格式、撤销回执带封账与失败
const fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SJ = R('miniprogram/pages/add-tool/sheets/invoice-sheet/index.js'), SW = R('miniprogram/pages/add-tool/sheets/invoice-sheet/index.wxml');
const PJ = R('miniprogram/pages/invoice/index.js'), PW = R('miniprogram/pages/invoice/index.wxml');
console.log('\n【d6954】问894 发票页');
for (const [n, J, W] of [['发票半屏', SJ, SW], ['发票页', PJ, PW]]) {
  ok(/IS\.stateOf\(rec,/.test(J) && /state === 'partial' && rec\.internalOk === true && okRows > 0/.test(J) && /canPartial/.test(J) && /internalOk/.test(J), n + '：判定用后端 verdict，canPartial 要求发票自身平（internalOk）且有对平项');
  ok(/applyPartial/.test(J) && /this\.doApply\(true\)/.test(J) && /partial === true \? \{ fileID: this\._fileID, partial: true \}/.test(J), n + '：「只核销对平的」按钮带 partial:true 调用后端');
  ok(/bindtap="applyPartial"/.test(W) && /只核销对平的/.test(W), n + '：wxml 有「只核销对平的」按钮');
  ok(/applied \|\| \{\}\)\.held/.test(J) && /applied\.held/.test(W) && /未回填/.test(W), n + '：未回填清单（规格、吨、金额、原因）进回执');
  ok(/res\.state === 'failed'/.test(J) && /u\.failed && u\.failed\.cars/.test(J) && /没能核销完整/.test(J), n + '：事务失败车数进回执并弹窗');
  ok(/frozenKept/.test(J), n + '：撤销回执带封账单未撤数');
}
ok(/const t3\b/.test(SJ) && /const y2\b/.test(SJ) && /t3\(/.test(SJ) && /y2\(/.test(SJ), '发票半屏：吨走 t3（三位）、元走 y2（两位千分位），没数留空');
console.log('\n' + (bad ? '❌ d6954 有 ' + bad + ' 处不对' : '✅ d6954 全部通过'));
process.exit(bad ? 1 : 0);
