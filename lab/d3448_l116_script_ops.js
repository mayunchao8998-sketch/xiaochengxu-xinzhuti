// -*- coding: utf-8 -*-
// d3448 · 问088 L116 确定性操作用脚本：单位换算、数字归一由程序做，技能规则里不教模型算。（写好未跑）
// 反证：nokg 公斤不除 1000、noblock 去掉「万块」归一、nokuai 去掉「块」归一、teach 技能规则里教模型自己算。
const L = require('./lib_d313x');
const TGF = 'cloudfunctions/ai/toolguard.js', SK = 'cloudfunctions/ai/skills.js';
const MUTS = {
  nokg: [TGF, 'div = 1000;', 'div = 1;'],
  noblock: [TGF, '(万元|万块|万)$', '(万元|万)$'],
  nokuai: [TGF, '(元\\/吨|元每吨|块钱|块|元)$', '(元\\/吨|元每吨|元)$'],
  teach: [SK, "'三、不写没有依据的原因；不知道就说需要查哪一项。'", "'三、不写没有依据的原因；不知道就说需要查哪一项。', '四、需要时自己把万元乘一万换成元再算。'"]
};
L.mutate(MUTS);
const TG = require('../cloudfunctions/ai/toolguard.js');
L.ok(TG.numOf('tons', '500公斤').v === 0.5 && TG.numOf('tons', '12吨').v === 12, '1 公斤归一成吨由程序除，吨照原样');
L.ok(TG.numOf('amountWan', '50万块').v === 50 && TG.numOf('amountWan', '50万元').v === 50, '2 万块、万元都归一成万元数');
L.ok(TG.numOf('quote', '3850块').v === 3850 && TG.numOf('quote', '3850块钱').v === 3850 && TG.numOf('quote', '3,850元/吨').v === 3850, '3 报价里的块、块钱、元/吨归一');
L.ok(TG.numOf('tons', '约五吨').bad === true, '4 认不出的不让模型猜，仍回 bad');
const SKP = require('../cloudfunctions/ai/skills.js');
const txt = SKP.ids().map(id => SKP.PACKS[id].rules()).join('\n');
L.ok(!/(?<![不勿别])自己(?:把|算|乘|换)/.test(txt) && /不自己算/.test(txt), '5 技能规则不教模型换算、乘除，金额吨数由系统算');
L.done(__filename, MUTS);
