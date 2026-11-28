// d3832 问094-6-18：亏损风险规格行改半屏（不再行内展开）
//   断言：wxml 有 rkShow 半屏、行内 rkOpen 展开块已去；rkToggle 开半屏并带出所点规格；半屏里仍有卖还是压／挂牌区间／去提计划／问 AI
//   反证：没有测算的行点了不开；点另一行换成另一行；关闭后 rkShow=false；亏损待确认 lossOpen 未动（仍跳 losspending）
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram', 'pages', 'report');
const wxml = fs.readFileSync(path.join(MP, 'index.wxml'), 'utf8'), js = fs.readFileSync(path.join(MP, 'index.js'), 'utf8');
let fail = 0, pass = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
ok(/<sheet [^>]*show="\{\{rkShow\}\}"[^>]*bind:close="rkClose"/.test(wxml), '断言：wxml 有 rkShow 半屏');
ok(!/wx:if="\{\{rkOpen === item\.k/.test(wxml), '反证：行内 rkOpen 展开块已去');
const sh = (wxml.match(/<sheet [^>]*rkShow[\s\S]*?<\/sheet>/) || [''])[0];
['卖还是压', '挂牌区间', 'rkPlanSheet', 'rkAskSheet', 'rkSel.cells'].forEach(k => ok(sh.indexOf(k) >= 0, '断言：半屏含 ' + k));
ok(/neutral="\{\{true\}\}"/.test(sh) && !/tone=/.test(sh), '断言：半屏只用中性玻璃、不加底色');
const m = js.match(/rkToggle\(e\) \{[\s\S]*?\n  \},/);
ok(!!m, '断言：找到 rkToggle');
const fn = () => new Function('return ({' + m[0].replace(/,$/, '') + '})')().rkToggle;
const mk = () => { const o = { data: { rk: { rows: [{ k: 'a', spec: 'A', hasTest: true }, { k: 'b', spec: 'B', hasTest: false }, { k: 'c', spec: 'C', hasTest: true }] }, rkOpen: '', rkShow: false, rkSel: null, srcOpen: 'x' }, setData(d) { Object.assign(this.data, d); } }; o.rkToggle = fn(); return o; };
const ev = k => ({ currentTarget: { dataset: { k } } });
let o = mk(); o.rkToggle(ev('a'));
ok(o.data.rkShow === true && o.data.rkSel.spec === 'A' && o.data.srcOpen === '', '断言：点 A 行开半屏并带出 A');
o.rkToggle(ev('c')); ok(o.data.rkSel.spec === 'C', '反证：点 C 行换成 C');
o = mk(); o.rkToggle(ev('b')); ok(o.data.rkShow === false && o.data.rkSel === null, '反证：没有测算的行不开');
o = mk(); o.rkToggle(ev('zz')); ok(o.data.rkShow === false, '反证：找不到的行不开');
ok(/rkClose\(\) \{ this\.setData\(\{ rkShow: false/.test(js), '断言：rkClose 关半屏');
ok(/lossOpen\(\)/.test(js) && /losspending/.test(js), '反证：lossOpen 仍在且仍指向 losspending（不动）');
console.log(fail ? `❌ d3832 有 ${fail} 处失败` : `✅ d3832 全过（${pass} 项）`);
process.exit(fail ? 1 : 0);
