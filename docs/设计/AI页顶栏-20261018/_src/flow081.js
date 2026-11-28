const Q=[{key:'stock',label:'今日库存'},{key:'arrivals',label:'今日到货'},{key:'myPlans',label:'我的计划'},{key:'week',label:'本周经营'}];
const CH=[{key:'c1',label:'今天先办什么'},{key:'c2',label:'螺纹钢库存还剩多少'},{key:'c3',label:'本周毛利怎么样'}];
const base={gx:0,gy:0,on:true,ready:true,small:false,live:false,hello:'晚上好',greet:{title:'我是山晋国贸智能体'},quicks:Q,chips:CH,welcome:[],input:'',typing:false,thinking:false,usedUp:false,down:false,leftCalls:20,deck:[],role:''};
const chat=[{id:'u1',who:'me',text:'今天哪几个规格库存最紧？'},{id:'a1',who:'ai',kind:'answer',done:true,text:'目前最紧的是 Φ20 HRB400E，在库 36.420 吨，按近 7 天日均出库约能撑 4 天。',blocks:[{t:'p',segs:[{s:'目前最紧的是 Φ20 HRB400E，在库 36.420 吨，按近 7 天日均出库约能撑 4 天。'}]}],used:'库存、出库流水',readAt:'10-18 09:30',grid:[{k:'在库（吨）',v:'36.420'},{k:'日均出库（吨）',v:'9.105'}]}];
const o=(x)=>Object.assign({},base,x);
const F={
 'aiask#e':o({msgs:[]}),
 'aiask#c':o({msgs:chat}),
 'aiask#ei':o({incog:true,msgs:[]}),
 'aiask#ci':o({incog:true,msgs:chat}),
 'aiask#g':o({role:'guest',msgs:chat}),
 'aiask#ge':o({role:'guest',msgs:[]}),
 'aiask#l':o({lite:true,msgs:chat}),
 'aiask#le':o({lite:true,msgs:[]}),
 'aiask#li':o({lite:true,incog:true,msgs:chat}),
};
const x={todo:0};
for(const k in F) x[k]={nav:'AI 助手',back:true,data:F[k]};
const names=Object.keys(F);
module.exports={title:'问081',intro:'',rows:[['','', 'x', names.map(n=>[n,n])]],x};
