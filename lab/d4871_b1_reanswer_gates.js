// -*- coding: utf-8 -*-
// d4871 审核 B1：首答之后另走的「模型重写」稿（核数拦下后的重答、领导答后自检重写、长稿收尾）必须过同三道闸（fabgate 编造归因、layout 先结论再依据、claimcheck 无据句撤回），
//   不能绕过首答的闸直接顶替回答。
//   ① 行为：首答编数（999）被核数拦下 → 重答给了对的数，但带一句编造归因「系统升级了，请联系管理员。」→ 终稿不得带这句；
//   ② 源码盘点：index.js 里模型写回答的路径共 N 条（chatTools 调用点），逐条登记「首答之前汇入 res（过三闸）／首答之后另走（须 gateAns）／只比对不顶替」，新增一条未登记的必红；
//   ③ 撤修版必红（子进程把 gateAns 接线去掉）。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d4871_b1_reanswer_gates.js
'use strict';
const fs = require('fs'), path = require('path');
const LD = require('./load');
if (process.env.D4871_MUT) {   // 反证：加载 index.js 时把指定一句去掉（load.js 的 replace 钩子）
  const _l = LD.load;
  LD.load = (rel, o) => (/cloudfunctions\/ai\/index\.js$/.test(rel) ? _l(rel, { replace: [{ from: process.env.D4871_MUT, to: process.env.D4871_MUT_TO || '' }] }) : _l(rel, o));
}
const K = require('./d4810_kit');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
(async () => {
  const x = await K.ask('o-ad', '库存还有多少', [{ call: 'getStock', args: {} }, { say: '库存 999.000 吨。' }, { say: '库存 140.000 吨。系统升级了，请联系管理员。' }]);
  const t = String((x.r && x.r.data && x.r.data.text) || (x.r && x.r.text) || '');
  console.log('终稿：' + t.slice(0, 120).replace(/\n/g, ' | '));
  ok(!/系统升级|联系管理员/.test(t), '① 重答稿的编造归因被撤，终稿不带「系统升级／联系管理员」');
  ok(!/999\.000/.test(t), '① 首答编的 999.000 没进终稿');

  let src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/index.js'), 'utf8');
  if (process.env.D4871_MUT) src = src.split(process.env.D4871_MUT).join(process.env.D4871_MUT_TO || '');   // 问583：源码盘点也吃反证改动
  const lines = src.split('\n');
  const sites = [];
  lines.forEach((l, i) => { const m = /(?:const|let|var)?\s*(\w+)\s*=\s*await (?:llm\.chatTools|chatCap)\(|^\s*(res)\s*=\s*await (?:llm\.chatTools|chatCap)\(/.exec(l); if (m && i > 1800) sites.push({ line: i + 1, name: m[1] || m[2] }); });
  const REG = { r: '问652-②：chatCap 统一入口（内部调模型；经它的路径封顶取数轮数）', r9: '首答之前汇入 res（过三闸）', res: '首答之前汇入 res（过三闸）', res4: '首答之前汇入 res（过三闸）', res5: '首答之前汇入 res（过三闸）', res2: '首答之后另走（须 gateAns）', res3: '首答之后另走（须 gateAns）', res6: '只比对不顶替', r7: '首答之后另走（须 gateAns）', res7: '违规重写一次（须 gateAns＋check，ebefa89f 问197 纠偏 2）' };
  const names = sites.map(s => s.name);
  console.log('共 ' + sites.length + ' 条回答路径：' + sites.map(s => s.name + '@' + s.line).join(' '));
  ok(sites.length === 9 && names.every(n => REG[n]) && names.indexOf('res6') < 0, '② 回答路径共 9 条（含 chatCap 统一入口；问1196 H05 起 res6 双跑稿已删）且全部登记（新增一条未登记的必红）');
  ok(/res2\.text = gateAns\(res2\.text\)/.test(src), '② 重答稿（res2）过 gateAns');
  ok(/res3\.text = gateAns\(res3\.text\)/.test(src), '② 自检重写稿（res3）过 gateAns');
  ok(/text = gateAns\(ld\.text, true\)/.test(src), '② 长稿收尾稿（r7→ld.text）过 gateAns');
  // 问583：1cb4ee0ba（问556 B 留痕）把 check(res7.text) 先存进 chk7 再判，判法不变；断言照新写法重钉，判据同样严：
  //   gateAns(res7.text, true) 之后紧跟 chk7 = check(res7.text)，且只在 chk7 为空时顶替；chk7 全文只赋值一次、t7 只在这一处顶替回答。
  ok(/res7\.text = gateAns\(res7\.text, true\);[\s\S]{0,160}const chk7 = check\(res7\.text\);[\s\S]{0,300}if \(!chk7\.length\) text = t7;/.test(src) && (src.match(/\bchk7\s*=[^=]/g) || []).length === 1 && (src.match(/text = t7\b/g) || []).length === 1, '② 违规重写稿（res7）过 gateAns 且 check 不过不顶替回答');
  ok(!/res6/.test(src) && /const cmp = SC\.moneyReconcile\(text, outs\.map\(o => o\.result\)\.concat\(\[q\]\)\);/.test(src) && !/text = t6/.test(src), '② 问1196 H05：金额双跑改程序对账，无第二次模型稿（res6 已删），回答只在对不上时追加 DUAL_NOTE');
  if (!process.env.D4871_CHILD) {
    const { execFileSync } = require('child_process');
    const MUTS = [['res2.text = gateAns(res2.text);', '', 'B1 撤：重答稿不过闸', 1], ['if (!chk7.length) text = t7;', 'text = t7;', '问583 撤：违规重写稿 check 不过也顶替', 1], ['res7.text = gateAns(res7.text, true);', '', '问583 撤：违规重写稿不过闸', 1]];
    for (const m of MUTS) {
      if (src.indexOf(m[0]) < 0) { ok(false, '反证锚点没找到：' + m[2]); continue; }
      let out = '';
      try { out = String(execFileSync(process.execPath, [__filename], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 250000, env: Object.assign({}, process.env, { D4871_CHILD: '1', D4871_MUT: m[0], D4871_MUT_TO: m[1] }) })); } catch (e) { out = String(e.stdout || ''); }
      const red = (out.match(/^FAIL/gm) || []).length;
      ok(red >= m[3], '反证 ' + m[2] + '：' + red + ' 条变红（应 ≥' + m[3] + '）');
    }
  }
  console.log(bad ? '未通过 ' + bad : '全部通过');
  process.exit(bad ? 1 : 0);
})();
