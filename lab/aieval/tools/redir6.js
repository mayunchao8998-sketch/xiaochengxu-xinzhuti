// 预加载：把 run.js 读 cases.train5.json（roles／profit_price）或 cases.train1.json（其余面）改读 cases.train6.json，不改 run.js。
// 用法（在 lab/aieval 下）：node -r ./tools/redir6.js surfaces/<面>/run.js --model stub --split train5   （roles、profit_price）
//                          node -r ./tools/redir6.js surfaces/<面>/run.js --model stub --split train1   （其余面）
'use strict';
const fs = require('fs'), rft = fs.readFileSync;
fs.readFileSync = function (p, ...r) {
  if (typeof p === 'string' && /surfaces[\\/][a-z_]+[\\/]cases\.train[15]\.json$/.test(p)) p = p.replace(/cases\.train[15]\.json$/, 'cases.train6.json');
  return rft.call(fs, p, ...r);
};
