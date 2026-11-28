const assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path');let p;const nav=[],wxStub={setStorageSync(){}};
const signed=m=>!!(m&&m.status==='active'&&!m.loggedOut&&(m.phoneVerified||m.role==='admin'));
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../miniprogram/pages/welcome/index.js'),'utf8'),{
 Page:x=>{p=x;},wx:wxStub,console,setTimeout:f=>{f();return 1;},
 require:n=>n.endsWith('/user.js')?{signedIn:signed,needPhone:m=>!!(m&&m.status==='active'&&!m.loggedOut&&!m.phoneVerified&&m.role!=='admin')}
 :n.endsWith('/role.js')?{setRole(){},ROLE_NAME:{sales:'业务经理'},tabsOf:()=>[{text:'看板',path:'/pages/stock/index'}],isTabBarPage:()=>true}
 :n.endsWith('/intent.js')?{clearAll(){}}:n.endsWith('/submitFlow.js')?{clearFlow(){}}:{}
});p.setData=d=>Object.assign(p.data,d);const realNav=p.nav;p.nav=(fn,url)=>nav.push([fn,url]);p.routeIntent=()=>false;
for(const [me,msg] of [[null,'这个微信还没注册过'],[{status:'pending'},'账号还在等审批'],[{status:'rejected'},'注册没通过'],[{status:'retired'},'账号已停用'],[{status:'active',loggedOut:true},'已退出登录'],[{status:'active',role:'sales',phoneVerified:false},'还没验证手机号'],[{status:'active',role:'sales',phoneVerified:true},'正在进入…']]){
 p.decide(me,Date.now());assert.strictEqual(p.data.msg,msg);assert(p.data.diag,'每档都有身份诊断');
}
p.decide(undefined,Date.now());assert.strictEqual(p.data.netErr,true);assert.strictEqual(p.data.msg,'','断网时不能叠旧“正在进入”判定卡');assert.strictEqual(p.data.hint,'');assert.strictEqual(p.data.diag,'');
p.nav=realNav;p.data.netErr=false;wxStub.reLaunch=o=>o.fail({errMsg:'synthetic navigation failure'});p.nav('reLaunch','/pages/browse/index');assert.strictEqual(p.data.msg,'没能进入');assert.strictEqual(p.data.hint,'请退出小程序重新进入');assert.strictEqual(p.data.netErr,false,'导航失败不是网络失败');
const css=fs.readFileSync(path.join(__dirname,'../miniprogram/pages/welcome/index.wxss'),'utf8');assert(css.includes('.verdict, .neterr'));assert(!css.includes('spglow')&&css.includes('.lite{ background:var(--bg); }'));
const json=JSON.parse(fs.readFileSync(path.join(__dirname,'../miniprogram/pages/welcome/index.json'),'utf8'));assert.strictEqual(json.navigationBarTextStyle,'black');
console.log('d1040：欢迎判定七态、网络失败不叠旧结论、统一玻璃/lite和浅底黑状态栏');
