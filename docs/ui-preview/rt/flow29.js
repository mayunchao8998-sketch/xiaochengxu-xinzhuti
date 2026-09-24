const base={gx:0,gy:0};
const data=Object.assign({},base,{
  loading:false, netErr:false, editMode:true, nameChanged:false, saving:false,
  me:{name:'马芸超',position:'业务经理',role:'sales',status:'active'},
  name:'马芸超', phone:'138****8998', phoneVerified:true,
  company:'', roleName:'业务经理', reason:'', ferr:{}
});
module.exports={
  title:'账号资料页样板',
  intro:'<div class="x-intro"><h1>账号资料页 · 精简样板</h1><p>撤品牌hero、删4条字段规则小字、删底部重复、按钮改动作。规则改在交互上（保存弹「已提交等领导批准」）。</p></div>',
  rows:[['register','账号资料 editMode','staff',[['register','精简后']]]],
  staff:{todo:0, register:{nav:'账号资料', data}}
};
