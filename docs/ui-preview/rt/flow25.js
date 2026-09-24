// 按出问题的验：三处最坏情形
const IMG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNoaGgAAAMEAYHi8ZjaAAAAAElFTkSuQmCC';
const spec=(i)=>({ spec:'S'+i, disp:'Φ'+(12+i*2)+' HRB400E 12000mm 三级抗震', byTon:false, planPieces:64+i, diff:i%2===0 });
const rows8=[]; for(let i=0;i<8;i++) rows8.push(spec(i));
const files4=k=>({[k]:[IMG,IMG,IMG]});
const allFiles=Object.assign({},files4('bill'),files4('stamp'),files4('head'),files4('tail'));
const curBase={ code:'TH-0917-02', truck:'晋M·C0916', party:'运城中铁建设有限责任公司', rows:rows8, files:allFiles,
  retakeNote:'车尾照片反光看不清车牌，盖章出库单第二页的印章盖歪了压住了吨数那一栏，麻烦这两张都重拍一下，拍清楚点' };
// AI 输入框三态：一行/五行/十几行
const aiBar=(txt)=>({ gx:0,gy:0, on:true, ready:true, msgs:[{who:'ai',kind:'text',text:'你好，有什么可以帮你'}], input:txt, typing:false, usedUp:false, quicks:[], welcome:[], small:false, greet:null });
const long5='本月螺纹钢行情怎么看\n钢厂检修集中\n到货偏紧\n盘螺同步上行\n建议尽早锁价';
const long15=Array.from({length:15},(_,i)=>'第'+(i+1)+'行很长的问题内容占满一行宽度试试自增高到底会不会顶掉对话区').join('\n');
// plan 最近用过：5 个长名
const mru5=['马芸超（华北大区）','欧阳明轩（华东）','司马长风（西北区）','诸葛云帆（华南大区经理）','慕容雪见（东北）'];
module.exports={ title:'按出问题的验 · 三处最坏情形', intro:'<div class="x-intro"><h1>三处最坏情形</h1></div>',
  rows:[
    ['闻喜库弹层','8规格+4组各3图+retake三态','wenxi',[['wxtask#lock','锁定卡·可申请'],['wxtask#refuse','库管不同意·长原因']]],
    ['AI输入框','一行/五行/十五行','x',[['aiask#1','一行'],['aiask#5','五行'],['aiask#15','十五行']]],
    ['plan最近用过','5个长名','x',[['plan','候选撑行']]],
  ],
  wenxi:{ todo:0,
    'wxtask#lock':{ nav:'提货任务', data:{ gx:0,gy:0, loading:false, cur:curBase, groups:[{key:'bill',label:'盖章提货单'},{key:'stamp',label:'盖章出库单'},{key:'head',label:'车头照片'},{key:'tail',label:'车尾照片'}] } },
    'wxtask#refuse':{ nav:'提货任务', data:{ gx:0,gy:0, loading:false, list:[{ _id:'t', code:'TH-0916', truck:'晋L65338', locked:true, trucks:[{ truck:'晋L65338', done:true, retake:{ status:'refused', note:curBase.retakeNote } }] }], tab:'done' } },
  },
  x:{ todo:0,
    'aiask#1':{ nav:'AI 助手', data:aiBar('库存还有多少') },
    'aiask#5':{ nav:'AI 助手', data:aiBar(long5) },
    'aiask#15':{ nav:'AI 助手', data:aiBar(long15) },
    plan:{ nav:'提计划', data:{ gx:0,gy:0, isStaff:true, mruMgr:mru5, salesManager:'', salesNames:mru5, salesIdx:-1, mode:'single', carCount:1, cars:[], custList:[], countOpts:[1,2,3] } },
  },
};
