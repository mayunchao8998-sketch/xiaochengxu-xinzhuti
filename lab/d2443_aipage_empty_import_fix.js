// d2443 AI 页补充二 帧 14「缺数据→去导入」、帧 18「被纠正→改了：」（前端识别；服务端口径不动）
//   14：库存类工具查了但结果表为空 → 回答下方出「去导入」，落现有一键导入页；工具被拒、有数据、不能进导入页的岗位、非库存工具都不出。
//   18：这句是纠正（不对／不是／错了／改成…开头的短句）且前面已有回答 → 新回答前缀「改了：」；服务端已带「改了：」不重复；普通追问、没有上一条回答都不加。
//   反证：改坏任一处，对应断言必须变红。
const fs = require('fs'), path = require('path');
const R = f => path.join(__dirname, '..', f);
const FILES = ['miniprogram/pages/aiask/aiText.js', 'miniprogram/pages/aiask/index.js', 'miniprogram/pages/aiask/index.wxml'];
let n = 0, bad = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function suite(texts) {
  const m = { exports: {} };
  new Function('module', 'exports', 'require', texts[0])(m, m.exports, require);
  const T = m.exports, js = texts[1], wx = texts[2];
  const emp = [{ tool: 'getStock', denied: false }], full = [{ tool: 'getStock', denied: false, n: 3 }];
  ok(T.importOf(emp, 'purchase') && T.importOf(emp, 'purchase').url === '/pages/import/index', '1 库存查了没数据：采购看到「去导入」，落一键导入页');
  ok(T.importOf(emp, 'boss') && T.importOf(emp, 'admin'), '2 领导、运维也看到');
  ok(!T.importOf(full, 'purchase'), '3 有数据不出');
  ok(!T.importOf([{ tool: 'getStock', denied: true }], 'purchase'), '4 工具被拒不算缺数据');
  ok(!T.importOf(emp, 'sales') && !T.importOf(emp, 'keeper') && !T.importOf(emp, 'guest') && !T.importOf(emp, 'wenxi'), '5 业务经理、库管、客户、闻喜库进不了导入页，不出');
  ok(!T.importOf([{ tool: 'getMyPlans', denied: false }], 'purchase'), '6 非库存工具没数据不出');
  ok(!T.importOf(null, 'purchase') && !T.importOf([], 'purchase'), '7 没有 steps 不出');
  ok(T.isFix('不对，是 32 的', true) && T.isFix('错了，我要 32 的', true) && T.isFix('应该是华澳', true), '8 纠正句被认出');
  ok(!T.isFix('不对，是 32 的', false), '9 前面没有回答就不算纠正');
  ok(!T.isFix('三级螺纹 32 还剩几吨', true) && !T.isFix('再查一下待开票', true) && !T.isFix('', true), '10 普通追问不算纠正');
  ok(!T.isFix('不是' + '很'.repeat(40), true), '11 过长的不算纠正（它是新问题）');
  ok(T.fixText('三级螺纹 32 现在这样：', true) === '改了：三级螺纹 32 现在这样：', '12 纠正后的回答前缀「改了：」');
  ok(T.fixText('改了：三级螺纹 32', true) === '改了：三级螺纹 32' && T.fixText('三级螺纹 32', false) === '三级螺纹 32', '13 服务端自带不重复；非纠正不加');
  ok(/imp: aiText\.importOf\(d\.steps, getRole\(\)\)/.test(js) && /goImport\(e\)/.test(js) && /\.go\('navigateTo', m\.imp\.url/.test(js), '14 页面把 importOf 挂到回答上、点了走导航');
  ok(/aiText\.isFix\(req\.question,/.test(js) && /d\.text = aiText\.fixText\(d\.text, true\)/.test(js), '15 页面在回答落地前处理「改了：」');
  ok(/wx:if="\{\{item\.done && item\.imp\}\}"[^>]*>.*bindtap="goImport"/.test(wx), '16 回答下方有「去导入」胶囊且绑 goImport');
}
(async () => {
  console.log('【d2443】补充二 14／18');
  const base = FILES.map(f => fs.readFileSync(R(f), 'utf8'));
  suite(base);
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = (tag, i, from, to) => {
    const t = base.slice(); if (t[i].indexOf(from) < 0) { ok(false, '反证 ' + tag + ' 找不到原文'); return; }
    t[i] = t[i].split(from).join(to);
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { suite(t); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：去掉修复后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌ /, '').slice(0, 40) + '…）');
  };
  rev('任何岗位都给去导入', 0, "IMPORT_ROLES.indexOf(role) < 0", 'false');
  rev('工具被拒也算缺数据', 0, "x && !x.denied && IMPORT_TOOLS", 'x && IMPORT_TOOLS');
  rev('有数据也出', 0, "&& !(Number(x.n) > 0)", '');
  rev('非库存工具也出', 0, "IMPORT_TOOLS[x.tool] === 1", 'true');
  rev('没有上一条回答也算纠正', 0, "!!hasPrev && s.length", 's.length');
  rev('任何追问都算纠正', 0, "&& FIX_RE.test(s)", '');
  rev('服务端自带也再加一遍', 0, "&& !/^\\s*改了：/.test(s)", '');
  rev('页面不挂去导入', 1, "imp: aiText.importOf(d.steps, getRole()),", '');
  rev('页面不处理改了', 1, "d.text = aiText.fixText(d.text, true)", '0');
  rev('胶囊不绑点击', 2, 'bindtap="goImport"', '');
  console.log(bad ? '\n❌ d2443 有 ' + bad + ' 处不对（共 ' + n + ' 条）' : '\n✅ d2443 全部通过（共 ' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})();
