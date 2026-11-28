const fs=require('fs'), path=require('path');
const app=fs.readFileSync(path.join(__dirname,'../miniprogram/app.wxss'),'utf8');
const add=fs.readFileSync(path.join(__dirname,'../miniprogram/pages/add/index.wxml'),'utf8');
const tool=fs.readFileSync(path.join(__dirname,'../miniprogram/pages/add-tool/index.wxml'),'utf8');
const checks=[
  ['app.wxss 不再用共享 .page.v2 作用域承载入库专题皮肤',!/^\.page\.v2(?:\s|\{|\.)/m.test(app)],
  ['入库页仍有专用 v7 根作用域',/<view class="v7 page v2/.test(add)],
  ['业务经理录入槽仍继承专用 v7 根作用域',/<view class="v7 page v2/.test(tool)],
  ['所有 V2 入库专题皮肤规则均以 .page.v7 限定',!/^\.page\.v2(?:\s|\{|\.)/m.test(app)&&/^\.page\.v7\{/m.test(app)],
  ['拨杆样式仍限定在 .lever 内',/\.lever \.lv\s*\{/.test(app)&&/\.lever \.lv\.on\s*\{/.test(app)]
];let bad=0;for(const [n,ok] of checks){console.log(`  ${ok?'ok':'FAIL'} ${n}`);if(!ok)bad++;}if(bad)process.exit(1);
