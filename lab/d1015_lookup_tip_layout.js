// 24-lookup第5帧：错误→AI提示→入口；提示不应掉到两个选择按钮下面。
const assert = require('assert'), fs = require('fs'), path = require('path');
const w = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/lookup/index.wxml'), 'utf8');
assert(w.indexOf('<ai-note') > w.indexOf('class="err"'));
assert(w.indexOf('<ai-note') < w.indexOf('class="entry"'), 'AI提示应在入口图标前，与定稿第5帧一致');
assert(w.includes('level="info" tight text="{{aiTip}}"'), '提示原文与提示级别不变');
console.log('d1015：查库存识别失败的AI提示位置与预览一致');
