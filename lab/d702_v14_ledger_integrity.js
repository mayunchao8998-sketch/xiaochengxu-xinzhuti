const assert = require('assert'), fs = require('fs'), path = require('path');
const ledger = require('./v14ledger');
const source = fs.readFileSync(path.join(__dirname, '../docs/V1-4-路由角色状态台账-20261004.md'), 'utf8');
assert.strictEqual(source, ledger.render(), '台账必须跟当前注册、角色、状态、权限表一致');
assert.strictEqual(new Set(ledger.pages).size, ledger.pages.length, '注册页面不能重复');
for (const page of ledger.pages) assert(fs.existsSync(path.join(__dirname, '../miniprogram', page + '.js')), '缺少注册页 ' + page);
assert(source.includes('未逐动作验证') && source.includes('未取得结果'), '登记不得伪称全流程通过');
console.log('d702 passed: 当前全部 ' + ledger.pages.length + ' 注册页面、392 状态登记格；仅验证登记完整性');
