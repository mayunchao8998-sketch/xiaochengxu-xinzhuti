// D10：闻喜库客户存货任务加「异常说明」一栏（用户 09-23 定）。当前 ｜ 定稿。依赖镜像 wxtaskD。
const IMG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNoaGgAAAMEAYHi8ZjaAAAAAElFTkSuQmCC';
const rows=[{ spec:'Φ12', disp:'Φ12 HRB400E 12m', byTon:false, planPieces:96, actText:'94', actW:'29.473', diff:true },{ spec:'Φ20', disp:'Φ20 HRB400E 12m', byTon:false, planPieces:40, actText:'40', actW:'15.960', diff:false }];
const files={ bill:[IMG], stamp:[], head:[IMG], tail:[IMG] };
const cur={ code:'KC-RK0922-03-1', truck:'晋M·C0916', party:'客户存货 · 运城中铁建设有限公司', rows, files, retakeNote:'', custStock:true, hasDiff:true, excNote:'' };
const G=[{key:'bill',label:'入库单'},{key:'head',label:'车头照片'},{key:'tail',label:'车尾照片'}];
const d=(c)=>({ nav:'提货任务', data:{ gx:0,gy:0, loading:false, cur:c, groups:G } });
module.exports={ title:'D10 闻喜库异常说明', intro:'<div class="x-intro"><h1>D10 · 闻喜库客户存货任务加「异常说明」：当前 ｜ 定稿</h1><p>只加这一栏，其余流程、拍法、按钮不动；公司货的提货任务不出这一栏。</p></div>',
  rows:[['闻喜库 · 客户存货任务上传半屏','件数 94 / 96 对不上时，框描琥珀边','w',[['wxtask','当前'],['wxtaskD','定稿'],['wxtaskD#f','定稿 · 已填']]]],
  w:{ todo:0, wxtask:d(Object.assign({},cur,{custStock:false})), wxtaskD:d(cur), 'wxtaskD#f':d(Object.assign({},cur,{excNote:'司机说出厂少装 2 件，单据上也是 94 件'})) } };
