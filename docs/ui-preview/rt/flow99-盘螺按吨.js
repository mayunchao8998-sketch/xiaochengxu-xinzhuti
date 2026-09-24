// 盘螺按吨（用户原话「盘螺 6 闻喜库核对时，要用吨，不是件。盘螺是过磅」）：闻喜库上传半屏，改前（快照）｜ 改后（§116 真代码）。设计 09-24
const IMG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNoaGgAAAMEAYHi8ZjaAAAAAElFTkSuQmCC';
const rebar={ spec:'Φ16×12000', disp:'Φ16 HRB400E 12m', byTon:false, coil:false, planPieces:96, planW:'30.100', actText:'96', actW:'30.100', diff:false };
const coilBefore={ spec:'盘螺Φ6', disp:'盘螺 Φ6 HPB300', byTon:false, planPieces:20, planW:'10.000', actText:'20', actW:'10.000', diff:false };
const coilAfter={ spec:'盘螺Φ6', disp:'盘螺 Φ6 HPB300', byTon:false, coil:true, planPieces:20, planW:'10.000', actText:'9.86', actW:'9.860', diff:true };
const files={ bill:[IMG], stamp:[IMG], head:[IMG], tail:[IMG] };
const G=[{key:'bill',label:'盖章出库单'},{key:'stamp',label:'章面'},{key:'head',label:'车头照片'},{key:'tail',label:'车尾照片'}];
const cur=rows=>({ code:'SJTH-202609-029', truck:'晋M·C0916', party:'运城中铁建设有限公司', rows, files, retakeNote:'', custStock:false, hasDiff:rows.some(r=>r.diff), excNote:'' });
const d=c=>({ nav:'提货任务', data:{ gx:0, gy:0, loading:false, cur:c, groups:G } });
module.exports={ title:'盘螺按吨', intro:'<div class="x-intro"><h1>盘螺按吨</h1></div>',
  rows:[['闻喜库 · 上传半屏','','w',[['wxtask#b','改前'],['wxtask#a','改后']]]],
  w:{ todo:0, 'wxtask#b':d(cur([coilBefore, rebar])), 'wxtask#a':d(cur([coilAfter, rebar])) } };
