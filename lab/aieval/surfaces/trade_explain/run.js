// 交易智能体解释评测。node run.js --model stub|stub-bad|claude [--split dev|heldout] [--id x]
// system/user 直接用线上 explain.modelInput（真模块，不复制）。
'use strict';
const env = require('../_lib/env');
const explain = env.trade('explain.js');
const { grade, ctxOf } = require('./grade');
const surface = {
  name: 'trade_explain', minDev: 6,
  build: c => { const { v, vr } = ctxOf(c); const m = explain.modelInput(v, vr); return { system: m.system, user: m.user, maxTokens: m.maxTokens }; },
  grade,
  drift: () => [{ name: 'explain 调用口', ok: /llm\.call\(modelInput\(v, vr\)\)/.test(env.read('aitrade/explain.js')), why: 'explain 不再用 modelInput 调模型，评测的输入与线上不一致' }]
};
require('../_lib/runner').main(surface, __dirname);
