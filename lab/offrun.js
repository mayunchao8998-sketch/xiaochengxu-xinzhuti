// 2026-09-24 E8 §十五（审核：隔离审查 offrun）：同一份演练在「新门槛开关关着」的世界里再跑一遍（S.__newGate='off'：没记录按关）。
// 用法：node offrun.js d201_i8_staff_moves.js ——演练自己 seed 时不清 __ 开头的键，所以整份都在关着的世界里跑
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load');
L.S.__newGate = 'off';
process.env.GATE = 'off';
require(path.join(__dirname, process.argv[2]));
