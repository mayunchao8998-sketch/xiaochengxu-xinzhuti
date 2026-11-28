// -*- coding: utf-8 -*-
// d4814 问235／问236：查不了时的备选只由程序给，模型自己编的（按每月分别查、各查一天、你可以改成……、方案一）整行不要；
// 点选项（pick）只来自程序生成的追问，不来自模型文字。
const K = require('./d4810_kit');
const H = require('../cloudfunctions/ai/solvehook239.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const MADE = /每月|各查一天|分别查|逐月|你可以|您可以|方案[一二三1-3]|^\s*[①②③]|^\s*[1-3][.、)）]/m;
const mk = t => [{ call: 'getOutbound', args: {} }, { call: 'getOutbound', args: {} }, { call: 'getInboundBatches', args: {} }, { call: 'getInboundBatches', args: {} }, { say: t }, { say: t }];
(async () => {
  // ---- 单元 ----
  const bait = '这个还查不了。\n你可以这样：\n1. 按每月分别查（1月到10月各查一天）\n2. 改成按周查\n方案一：换个日期。\n本单位的账只能看本单位的。';
  ok(MADE.test(bait), '反证：不过滤时，模型编的备选确实在文字里（过滤器关了就红）');
  const cut = H.dropMadeUpOptions(bait);
  console.log(JSON.stringify(cut));
  ok(!MADE.test(cut), '过滤后：编的备选整行不剩');
  ok(/这个还查不了/.test(cut) && /本单位的账只能看本单位的/.test(cut), '过滤后：真话（查不了、只能看本单位）保留');
  ok(H.dropMadeUpOptions('共出 50.000 吨。') === '共出 50.000 吨。', '没有备选的句子原样不动');
  // ---- 整链：本部问集采（程序判查不了），模型夹带编的备选 ----
  const x = await K.ask('o-bb', '集采分公司进出多少？', mk(bait));
  const d = (x.r && x.r.data) || {}; const t = String(d.text || '');
  console.log('【本部问集采】' + t.replace(/\n/g, ' | ').slice(0, 200));
  ok(!MADE.test(t), '整链：下发文字里没有模型编的备选');
  ok(d.verified !== true, '整链：不亮已核对');
  ok(t === '这里只能看本单位的寄存吨数，其他单位和自营的数据看不了。', '整链：本部问集采＝固定拦截句，不留模型正文、不挂编的备选（审核裁定-4）');
  const picks = JSON.stringify(d.pick || d.fups || '');
  ok(!MADE.test(picks), '整链：点选项和追问里没有模型编的备选');
  // ---- 同类：另两种身份、另一种对象 ----
  const y = await K.ask('o-jc', '贸易分公司进出多少利润多少？', mk(bait));
  ok(!MADE.test(String((y.r.data || {}).text || '')), '同类：集采问贸易分公司，下发文字没有编的备选');
  const z = await K.ask('o-my', '集采分公司进出多少？', mk(bait));
  ok(!MADE.test(String((z.r.data || {}).text || '')), '同类：贸易分公司问集采，下发文字没有编的备选');
  console.log(bad ? 'FAIL ' + bad : '全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('EXC', e && e.stack || e); process.exit(2); });
