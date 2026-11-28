const assert = require('assert'), fs = require('fs'), path = require('path');
const c = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aistats/index.wxss'), 'utf8');
const blocks = [...c.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
const sheet = blocks.filter(m => m[1].trim() === '.qsheet').map(m => m[2]).join(';');
assert(!/background:\s*#FFFDF9/i.test(sheet), '额度半屏不应保留旧暖纸底');
assert(/background:\s*linear-gradient/.test(sheet) && /backdrop-filter:\s*blur/.test(sheet), '定稿额度半屏应有中性玻璃承载面');
assert(blocks.some(m => m[1].trim() === '.lite .qsheet' && /backdrop-filter:\s*none/.test(m[2]) && /box-shadow:\s*none/.test(m[2])));
assert(blocks.some(m => m[1].trim() === '.fin' && /min-width:\s*0/.test(m[2])), '次数/token输入框允许在窄屏缩小');
console.log('d1017：AI额度半屏中性玻璃、lite实底、输入缩放契约通过');
