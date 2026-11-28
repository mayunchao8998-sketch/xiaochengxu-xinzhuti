const assert=require('assert'),fs=require('fs'),path=require('path');const {mkPage}=require('./mpload');
const p=mkPage('pages/add/index.js',{});
assert.strictEqual(typeof p.onKeyboardHeight,'function','批准的悬浮坞必须随键盘移动');
p.onKeyboardHeight({detail:{height:312}});assert.strictEqual(p.data.keyboardHeight,312);
p.onKeyboardHeight({detail:{height:-1}});assert.strictEqual(p.data.keyboardHeight,0);
p.onKeyboardHeight({detail:{height:NaN}});assert.strictEqual(p.data.keyboardHeight,0);
const scroll=[];global.wx.getWindowInfo=()=>({windowHeight:800});global.wx.pageScrollTo=o=>scroll.push(o);
global.wx.createSelectorQuery=()=>({in(){return this;},selectAll(){return this;},boundingClientRect(){return this;},selectViewport(){return this;},scrollOffset(){return this;},exec(cb){cb([[{dataset:{field:'remark'},bottom:720}],[].length?null:{scrollTop:100}]);}});
p.onKeyboardHeight({detail:{height:300},currentTarget:{dataset:{field:'remark'}}});assert.strictEqual(scroll[0].scrollTop,408,'备注露在键盘和坞之上，不只移动按钮');
p.onKeyboardHeight({detail:{height:0},currentTarget:{dataset:{field:'remark'}}});assert.strictEqual(scroll.length,1);
const w=fs.readFileSync(path.join(__dirname,'../miniprogram/pages/add/index.wxml'),'utf8');
assert(w.includes('keyboardHeight + 8'));for(const m of w.matchAll(/<input\b[\s\S]*?\/>/g)){assert(m[0].includes('bindkeyboardheightchange="onKeyboardHeight"'),'每个输入框接键盘坞');assert(m[0].includes('adjust-position="{{false}}"'));}
console.log('d1064 入库：键盘高度、退回安全底距、每个输入框自管顶页');
