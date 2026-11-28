// 评测环境：只读加载云函数里的纯函数（核数、单据归一、规格表……），不连云、不写库。
// 沿用 lab/load.js 的做法：wx-server-sdk 换成 lab/stubs 里的假桩，模块搜索路径加上 lab/node_modules。
'use strict';
const path = require('path');
const LAB = path.join(__dirname, '..', '..', '..');
process.env.NODE_PATH = [path.join(LAB, 'node_modules'), path.join(LAB, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require(path.join(LAB, 'load'));
const CF = path.join(LAB, '..', 'cloudfunctions');
module.exports = { LAB, CF, ai: f => require(path.join(CF, 'ai', f)), trade: f => require(path.join(CF, 'aitrade', f)), read: f => require('fs').readFileSync(path.join(CF, f), 'utf8') };
