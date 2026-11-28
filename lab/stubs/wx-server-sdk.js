// 假 wx-server-sdk：内存 DB，只为本地演练。
// 放在 stubs/ 而不是 node_modules/：npm install 会把 node_modules 里没在 package.json
// 声明过的包当孤儿删掉（2026-08-28 踩过一次，装 xlsx-js-style 顺手把桩删了）。
const STORE = { __openid: 'openid-boss' };
function nid(){ return 'id' + Math.random().toString(36).slice(2,12); }
// 2026-10-03 清单 204（202 尾巴 3 起 api readAll 遇非字符串 _id 整次失败）：真库每行都有字符串 _id，演练手写样本常不写——查询时给缺 _id 的行补一个确定的（按出现顺序，'~' 排在显式 _id 之后），不改已有 _id
let AUTO_ID = 0;
function fillIds(c){ if (process.env.LAB_NO_FILL_IDS) return;   /* 反证开关（d500）：关掉补 _id */ for (const d of c) if (d && typeof d === 'object' && d._id === undefined) d._id = '~auto' + String(++AUTO_ID).padStart(8, '0'); }
function clone(o){ return o === undefined ? o : JSON.parse(JSON.stringify(o, (k,v)=> v instanceof Date ? {__d:v.getTime()} : v), (k,v)=> v && v.__d ? new Date(v.__d) : v); }
// 与真机对齐（2026-09-19）：云库 add/update/set **不接受文档里含 undefined 的字段**，整条写入抛错。
// 原来 clone 走 JSON.stringify 会把 undefined 悄悄丢掉，于是 JH-202609-003 那类"脏字段"错在桩里
// 永远复现不出来。这里在写入前扫一遍，遇到 undefined 就像真机一样抛——命令/Date/serverDate 不扫。
function assertDefined(v, where){
  if (v === undefined) { const e = new Error('云库拒绝写入：字段 ' + where + ' 是 undefined'); e.errMsg = e.message; throw e; }
  if (v === null || typeof v !== 'object') return;
  if (v instanceof Date) return;
  if (v[OP]) return;                       // 数据库命令（inc/push/set…）：内部不扫
  if (v.__serverDate) return;
  Object.keys(v).forEach(function(k){ assertDefined(v[k], where + '.' + k); });
}
const OP = Symbol('op');
function op(type, val){ return { [OP]: type, v: val }; }
const _ = {
  eq:v=>op('eq',v), neq:v=>op('neq',v), lt:v=>op('lt',v), lte:v=>op('lte',v),
  gt:v=>op('gt',v), gte:v=>op('gte',v), in:v=>op('in',v), nin:v=>op('nin',v),
  exists:v=>op('exists',v), or:(...a)=>op('or', a.length===1&&Array.isArray(a[0])?a[0]:a),
  and:(...a)=>op('and', a.length===1&&Array.isArray(a[0])?a[0]:a),
  push:v=>op('push',v), pop:()=>op('pop'), inc:v=>op('inc',v), set:v=>op('set',v),
  remove:()=>op('remove'), pull:v=>op('pull',v), unshift:v=>op('unshift',v),
  // 聚合表达式：桩原来一个都没有，export 的库存台账用了 sum/cond/eq，
  // 一调就是 "Cannot read properties of undefined"，那张表的演练等于没覆盖。
  aggregate: {
    sum:  v => ({ __agg:'sum',  v }),
    cond: v => ({ __agg:'cond', v }),
    eq:   v => ({ __agg:'eq',   v }),
    add:  v => ({ __agg:'add',  v }),
    multiply: v => ({ __agg:'multiply', v }),
    min:  v => ({ __agg:'min',  v }),   // 2026-10-03 190补 2：同真机 $min，忽略 null / 缺字段，组内全空得 null
  },
};
// 链式：_.gte(a).and(_.lte(b))，项目里到处在用，桩必须支持
function chainable(o){
  o.and = (...rest) => { const parts = [o].concat(rest.length===1&&Array.isArray(rest[0])?rest[0]:rest); return chainable(op('and', parts)); };
  o.or  = (...rest) => { const parts = [o].concat(rest.length===1&&Array.isArray(rest[0])?rest[0]:rest); return chainable(op('or', parts)); };
  return o;
}
['eq','neq','lt','lte','gt','gte','in','nin','exists','and','or'].forEach(k=>{
  const f=_[k]; _[k]=(...a)=>chainable(f(...a));
});
function isOp(x){ return x && typeof x === 'object' && x[OP]; }
// 2026-09-24 云会话代码：补云库的数组语义——路径中间碰到数组（且下一段不是下标）就对每个元素取（'notices.scene' 查的是任一版的 scene）
// 2026-10-05 E13：数组套数组（'trucks.rows.spec'）同云库，先摊平再取下一段
const flatA = a => a.reduce((r,y)=> r.concat(Array.isArray(y) ? flatA(y) : [y]), []);
function dig(doc, path){ return String(path).split('.').reduce((o,k)=> (o==null?undefined:(Array.isArray(o) && !/^\d+$/.test(k) ? flatA(o).map(x=>x==null?undefined:x[k]) : o[k])), doc); }
function val(x){ return x instanceof Date ? x.getTime() : x; }
// 2026-10-10 F 路 d1210：STORE.__typedCmp 为真时比较按类型分开（同云库 / MongoDB）：Date 只和 Date 比、数只和数比、串只和串比，
// 跨类型的大小比较一律不中、等值不中；eq(null) 同云库连缺字段一起中。
// 默认只对顶层 createTime 字段按类型比（qFlow 分段游标依赖它；云函数里只有 flowScan 拿 createTime 做大小比较），其他字段照旧宽松比较。
const TYPED_FIELDS = { createTime: true };
function tcls(x){ return Object.prototype.toString.call(x) === '[object Date]' ? 'date' : x === null ? 'null' : typeof x; }   // 不用 instanceof：演练里换过全局 Date（d1111 定时钟）时新旧实例照样算日期
function typedMiss(t, cur, v, ty){
  if (!(STORE.__typedCmp || ty) || v === undefined) return null;
  if (v === null) { if (t === 'eq') return cur == null; if (t === 'neq') return cur != null; return false; }
  if (tcls(cur) === tcls(v)) return null;
  return t === 'neq';
}
const TRANK = { undefined: 0, null: 1, number: 2, string: 3, object: 4, boolean: 5, date: 6 };
function matchCond(cur, cond, ty){
  if (isOp(cond)) {
    const t = cond[OP], v = cond.v;
    if (['eq','neq','lt','lte','gt','gte'].indexOf(t) >= 0) { const tm = typedMiss(t, cur, v, ty); if (tm !== null) return tm; }
    switch(t){
      case 'eq': return val(cur) === val(v);
      case 'neq': return val(cur) !== val(v);
      case 'lt': return val(cur) < val(v);
      case 'lte': return val(cur) <= val(v);
      case 'gt': return val(cur) > val(v);
      case 'gte': return val(cur) >= val(v);
      case 'in': return (v||[]).some(x=>val(x)===val(cur));
      case 'nin': return !(v||[]).some(x=>val(x)===val(cur));
      case 'exists': return v ? cur !== undefined : cur === undefined;
      case 'and': return (v||[]).every(c=>matchCond(cur,c,ty));
      case 'or': return (v||[]).some(c=>matchCond(cur,c,ty));
      // 2026-10-04 E13：db.RegExp（qSearch 用）——字符串按正则测，数组（含 a.b.c 跨数组取出的嵌套数组）任一元素命中即中，同云库
      case 'regex': { const flat = x => Array.isArray(x) ? x.some(flat) : (typeof x === 'string' && new RegExp(v.regexp, v.options || '').test(x)); return flat(cur); }
      default: throw new Error('未支持的命令 '+String(t));
    }
  }
  if (cond && typeof cond === 'object' && !(cond instanceof Date) && !Array.isArray(cond)) {
    return Object.keys(cond).every(k => matchCond(cur==null?undefined:cur[k], cond[k]));
  }
  if (Array.isArray(cur) && !Array.isArray(cond)) return cur.some(x=>val(x)===val(cond));   // 云库：数组字段等值 = 有一个元素相等
  { const tm = typedMiss('eq', cur, cond, ty); if (tm !== null) return tm; }
  return val(cur) === val(cond);
}
function match(doc, w){
  if (!w) return true;
  if (isOp(w)) {
    const t = w[OP];
    if (t === 'or') return (w.v||[]).some(c=>match(doc,c));
    if (t === 'and') return (w.v||[]).every(c=>match(doc,c));
    throw new Error('顶层不支持 '+String(t));
  }
  return Object.keys(w).every(k=>{
    const cond = w[k];
    if (isOp(cond) && (cond[OP]==='or'||cond[OP]==='and')) {
      const parts = cond.v || [];
      const fn = cond[OP]==='or' ? 'some' : 'every';
      return parts[fn](c=>matchCond(dig(doc,k), c, TYPED_FIELDS[k]));
    }
    return matchCond(dig(doc,k), cond, TYPED_FIELDS[k]);
  });
}
// 2026-10-12 与真机对齐（opt-in：module.exports.__FLATTEN=true，目前只有 aitrade 夹具打开）：真机 doc().update({data}) 把嵌套普通对象拍平成点路径 $set，
// 父字段现值为 null / 非对象时 Mongo 报 Cannot create field 'x' in element {f: null}；用 _.set(obj) 才是整体替换。doc().set() 不拍平。
function isPlain(v){ return v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !v[OP] && !v.__serverDate && Object.keys(v).length > 0; }
function applyUpd(doc, upd, noFlat){
  if (module.exports.__FLATTEN && !noFlat) {
    const flat = {};
    (function walk(pre, o){ Object.keys(o).forEach(k=>{ const v = o[k], key = pre ? pre + '.' + k : k; if (isPlain(v)) walk(key, v); else flat[key] = v; }); })('', upd);
    upd = flat;
  }
  Object.keys(upd).forEach(k=>{
    const v = upd[k];
    const parts = String(k).split('.');
    let o = doc;
    for (let i=0;i<parts.length-1;i++){
      if (module.exports.__FLATTEN && !noFlat && o[parts[i]] !== undefined && (o[parts[i]] === null || typeof o[parts[i]] !== 'object')) { const e = new Error("Cannot create field '" + parts[i+1] + "' in element {" + parts[i] + ': ' + JSON.stringify(o[parts[i]]) + '}'); e.errMsg = e.message; throw e; }
      if(o[parts[i]]==null) o[parts[i]]={}; o=o[parts[i]]; }
    const last = parts[parts.length-1];
    if (isOp(v)) {
      const t = v[OP];
      if (t==='push'){ assertDefined(v.v, k+'(push)'); if(!Array.isArray(o[last])) o[last]=[];
        // 2026-09-25 审核 5bb 58：云库 push 支持 { each, slice }（追加一组、只留最后 N 个）——reqTrail / doneReqs 用
        if (v.v && typeof v.v === 'object' && !Array.isArray(v.v) && Array.isArray(v.v.each)) { o[last].push(...clone(v.v.each)); if (typeof v.v.slice === 'number' && v.v.slice < 0) o[last] = o[last].slice(v.v.slice); }
        else { const a=Array.isArray(v.v)?v.v:[v.v]; o[last].push(...clone(a)); } }
      else if (t==='unshift'){ assertDefined(v.v, k+'(unshift)'); if(!Array.isArray(o[last])) o[last]=[]; const a=Array.isArray(v.v)?v.v:[v.v]; o[last].unshift(...clone(a)); }
      else if (t==='inc') o[last] = Number(o[last]||0) + Number(v.v||0);
      else if (t==='set') { assertDefined(v.v, k+'(set)'); o[last] = clone(v.v); }
      else if (t==='remove') delete o[last];
      else if (t==='pop'){ if(Array.isArray(o[last])) o[last].pop(); }
      else throw new Error('未支持更新命令 '+String(t));
    } else if (v && v.__serverDate) { o[last] = new Date();
    } else { assertDefined(v, k); o[last] = clone(v); }
  });
}
function col(name){ if(!STORE[name]) STORE[name]=[]; return STORE[name]; }
// 2026-09-26 审核 5bm 56（规格 §7.3）：事务撤销日志——只记经 tx.collection 写过的文档，回滚时原地还原（对象不换，演练手里拿着的引用照样对）；
// 事务回调里用 db.collection（不经 tx）写的不在事务里，真机不回滚，这里也不回滚
function txNote(q, entry){ const j = q && q.opt && q.opt.tx; if (j) j.push(entry); }
function txUndo(j){
  for (let i = j.length - 1; i >= 0; i--) {
    const e = j[i], c = col(e.name);
    if (e.ref) { Object.keys(e.ref).forEach(k=>delete e.ref[k]); Object.assign(e.ref, e.before); }
    else if (e.added) { const at = c.indexOf(e.added); if (at >= 0) c.splice(at, 1); }
    else if (e.removed) c.splice(Math.min(e.at, c.length), 0, e.removed);
  }
}
class Query {
  constructor(name, w, opt){ this.name=name; this.w=w||null; this.opt=opt||{}; }
  where(w){ return new Query(this.name, this.w?{...this.w,...w}:w, this.opt); }
  orderBy(f,d){ return new Query(this.name,this.w,{...this.opt,order:[...(this.opt.order||[]),[f,d]]}); }
  limit(n){ return new Query(this.name,this.w,{...this.opt,limit:n}); }
  skip(n){ return new Query(this.name,this.w,{...this.opt,skip:n}); }
  field(f){ return new Query(this.name,this.w,{...this.opt,field:f}); }
  _rows(){
    let r = col(this.name).filter(d=>match(d,this.w));
    // 多个 orderBy 与云数据库一致：第一个字段为主，后面的依次决胜（原来逐个稳定排序，最后一个反成主键）
    const order = this.opt.order||[];
    if (order.length) r = r.slice().sort((a,b)=>{
      for (const [f,d] of order) { if (STORE.__typedCmp || TYPED_FIELDS[f]) { const ra=TRANK[tcls(dig(a,f))], rb=TRANK[tcls(dig(b,f))]; if (ra!==rb) { const c0 = ra<rb?-1:1; return d==='desc'?-c0:c0; } }
        const x=val(dig(a,f)), y=val(dig(b,f));
        if(x===y) continue; const c = (x===undefined?-1:y===undefined?1:(x<y?-1:1)); return d==='desc'?-c:c; }
      return 0; });
    if (this.opt.skip) r = r.slice(this.opt.skip);
    if (this.opt.limit != null) r = r.slice(0, this.opt.limit);
    if (this.opt.field) {
      // field 有两种用法，真机都支持，桩原来只认第一种：
      //   ① 白名单 {a:true,b:true} —— 只留这几个
      //   ② 黑名单 {logs:false,photos:false} —— 只去掉这几个，其余全留
      // 只认第一种的后果是：凡是用黑名单的查询（getAllOrders 就是），
      // 桩里每一行都被削成 {_id}，演练跑出来「一条数据都没有」，
      // 而真机上是好的——查半天以为是业务逻辑写错了。
      const f = this.opt.field;
      const keys = Object.keys(f);
      const keep = keys.filter(k=>f[k]);
      if (keep.length) {
        r = r.map(d=>{ const o={_id:d._id}; keep.forEach(k=>{ const v=dig(d,k); if(v!==undefined) o[k]=v; }); return o; });
      } else if (keys.length) {
        r = r.map(d=>{ const o=clone(d); keys.forEach(k=>{ delete o[k]; }); return o; });
      }
    }
    return r;
  }
  // 2026-09-24：演练可把集合名放进 S.__missing（即 STORE.__missing） 模拟「线上还没建这个集合」（云库报 -502005 collection not exists）
  // 2026-09-24 审核：__throwOn 在 where().get() 上也生效（止血包开关已改走 where({_id}).get()，原来只模拟 doc().get() → 超时根本没被模拟出来）
  // 2026-09-24 F11 三次返修：S.__hold = { col, p } —— 下一次读这个集合时先等 p（一次性），模拟「请求卡在半路」
  // 2026-09-25 审核 5bh 50e：S.__throwNth = { col, skip } —— 这个集合第 skip+1 次按条件读报错（只坏那一下，前面的读照常）
  // 2026-09-27 T1 返修 ②：S.__hold 带 after:true —— 按条件读先照常读出来、再等 p（读完卡住，模拟「查完了、还没提交」那一段）；when 只卡符合条件的那种读
  async get(){ { const ah = afterHold(this.name, this.w || {}); if (ah) { const r0 = await this.get(); await ah; return r0; } } await holdHook(this.name); { const tn = STORE.__throwNth; if (tn && tn.col === this.name && (!tn.when || tn.when(this.w || {}))) {   /* when：只坏符合条件的那种读 */ if ((tn.skip || 0) > 0) tn.skip--; else { STORE.__throwNth = null; const e1 = new Error('database request timeout (stub nth)'); e1.errCode = -501001; throw e1; } } }
    if (STORE.__throwOn && STORE.__throwOn[this.name]) { const e0 = new Error(STORE.__throwOn[this.name]); e0.errCode = -501001; throw e0; }
    fillIds(col(this.name));
    // 2026-09-24 E8 §十五：新门槛开关；读不到用 S.__newGate = 'error'（2026-09-27 第 54 条起，没记录默认按关，见下）
    if (this.name === 'switches' && this.w && this.w._id === 'newGate' && STORE.__newGate === 'error') { const e1 = new Error('database request timeout'); e1.errCode = -501001; throw e1; }
    // 2026-09-27 第 54 条（审核 09-26 ⑤）：没记录、没写 S.__newGate='on' → 按关（同生产 gateMode 默认关）；要开闸必须显式写 S.switches 或 S.__newGate='on'
    if (this.name === 'switches' && this.w && this.w._id === 'newGate' && STORE.__newGate === 'on'
        && !((STORE.__missing || []).indexOf('switches') >= 0) && !col('switches').some(d => d._id === 'newGate')) return { data: [{ _id: 'newGate', open: true }] };
    if ((STORE.__missing || []).indexOf(this.name) >= 0) { const e = new Error('database collection not exists'); e.errCode = -502005; throw e; } return { data: clone(this._rows()) }; }
  async count(){ return { total: col(this.name).filter(d=>match(d,this.w)).length }; }
  // 2026-09-24 F11 二次返修：S.__crashAfterWrite = { action } —— 这个动作的业务写都做完之后、落结果之前（reqEnd 写完成标记 doneReqId 那一刻）抛错，
  // 模拟「写成功、回包前云函数被杀 / 超时」。只认 reqResults 里登记为该动作的那个键
  // 2026-09-25 审核 5v 第 50 条：S.__zeroDone = true —— 打完成标记（doneReqId）的 update 命中 0 条（模拟被别的请求盖掉），reqEnd 该判不算完成
  // 2026-09-28 V4 存疑 2：S.__updThrowOn = { 集合名: '报错原文' } —— 这个集合的按条件改、按 _id 改一律报错（验「占位没写上不发、不吞」）
  async update(o){ crashHook(o); eatTrail(this.name, o); updThrowHook(this.name);
    if (STORE.__zeroDone && o && o.data && (o.data.doneReqId || o.data.doneReqs)) return { stats:{updated:0} };   // 2026-09-25 5bb 58：完成标记改成 doneReqs
    const rows = col(this.name).filter(d=>match(d,this.w));
    // 2026-09-25 审核 5bd 58b：S.__trailPartial = { col, keep } —— 这个集合一次按条件批量改，只有前 keep 张写上 reqTrail（模拟批量改只盖上一部分）
    const tp = STORE.__trailPartial;
    if (tp && tp.col === this.name && o && o.data && o.data.reqTrail !== undefined && rows.length > 1) {
      const lite = Object.assign({}, o.data); delete lite.reqTrail; STORE.__trailPartial = null;
      rows.forEach((d, i) => applyUpd(d, i < (tp.keep || 0) ? o.data : lite)); return { stats:{updated:rows.length} };
    }
    rows.forEach(d=>{ txNote(this, { name: this.name, ref: d, before: clone(d) }); applyUpd(d,o.data); }); return { stats:{updated:rows.length} }; }
  async remove(){ const c=col(this.name); let n=0; for(let i=c.length-1;i>=0;i--) if(match(c[i],this.w)){ txNote(this, { name: this.name, removed: c[i], at: i }); c.splice(i,1);n++;} return { stats:{removed:n} }; }
  // 2026-09-24 第 3-4 批 4-4：S.__missing 对 add、doc().get() 也生效（原来只 where().get() 认）——真机上集合没建，读写都报 -502005
  // 2026-09-25 审核 5v 第 50 条：S.__failAdd = { 集合名: code } —— 往这个集合 add 一条 code 等于它的记录时报错（模拟别名落不上）
  async add(o){ missingHook(this.name); assertDefined(o.data, 'add.data'); eatTrail(this.name, o);
    // 2026-09-27 第 73 条：S.__addThrowOn = { 集合名: '报错原文' } —— 这个集合的写入一律失败（验「审计没写上」）
    if (STORE.__addThrowOn && STORE.__addThrowOn[this.name]) { const e0 = new Error(STORE.__addThrowOn[this.name]); e0.errCode = -501001; throw e0; }
    if (STORE.__failAdd && o.data && STORE.__failAdd[this.name] !== undefined && o.data.code === STORE.__failAdd[this.name]) { const e = new Error('database request timeout (stub)'); e.errCode = -501001; throw e; } const d = clone(o.data)||{}; if(!d._id) d._id=nid();
    // 与真机对齐（2026-09-23 F2）：显式 _id 已存在时整条写入失败（云库唯一主键，errCode -502001）——占位锁、幂等都靠它
    if (col(this.name).some(x=>x._id===d._id)) { const e = new Error('database.add:fail -502001 duplicate key error'); e.errCode = -502001; throw e; }
    col(this.name).push(d); txNote(this, { name: this.name, added: d }); return { _id:d._id }; }
  doc(id){ const self=this; return {
    // 2026-09-24：S.__throwOn = { 集合名: '报错原文' } 模拟读超时 / 没权限这类「不是不存在」的错
    // 2026-09-27 第 71 条：S.__throwNth 带 doc:true 时只管按 _id 读（when 收到 { _id }），只坏那一下——验「读失败当不存在」逐处改对；不带 doc 的照旧只管按条件读
    async get(){ await holdHook(self.name); missingHook(self.name); { const tn = STORE.__throwNth; if (tn && tn.doc === true && tn.col === self.name && (!tn.when || tn.when({ _id: id, __doc: true }))) { if ((tn.skip || 0) > 0) tn.skip--; else { STORE.__throwNth = null; const e1 = new Error('database request timeout (stub nth doc)'); e1.errCode = -501001; throw e1; } } } if (STORE.__throwOn && STORE.__throwOn[self.name]) { const e0 = new Error(STORE.__throwOn[self.name]); e0.errCode = -501001; throw e0; } const d = col(self.name).find(x=>x._id===id); if(!d){ const e=new Error('document.get document does not exist'); e.errCode=-1; throw e; } return { data: clone(d) }; },
    async update(o){ eatTrail(self.name, o); updThrowHook(self.name); const d = col(self.name).find(x=>x._id===id); if(!d) return {stats:{updated:0}}; txNote(self, { name: self.name, ref: d, before: clone(d) }); applyUpd(d,o.data); return {stats:{updated:1}}; },
    async set(o){ let d = col(self.name).find(x=>x._id===id); if(!d){ d={_id:id}; col(self.name).push(d); txNote(self, { name: self.name, added: d }); } else txNote(self, { name: self.name, ref: d, before: clone(d) }); Object.keys(d).forEach(k=>{if(k!=='_id')delete d[k];}); applyUpd(d,o.data,true); return {stats:{updated:1}}; },
    async remove(){ const c=col(self.name); const i=c.findIndex(x=>x._id===id); if(i>=0){ txNote(self, { name: self.name, removed: c[i], at: i }); c.splice(i,1); } return {stats:{removed:i>=0?1:0}}; },
  }; }
}
function updThrowHook(name) { if (STORE.__updThrowOn && STORE.__updThrowOn[name]) { const e = new Error(STORE.__updThrowOn[name]); e.errCode = -501001; throw e; } }
function missingHook(name) { if ((STORE.__missing || []).indexOf(name) >= 0) { const e = new Error('database collection not exists'); e.errCode = -502005; throw e; } }
function afterHold(name, w) { const h = STORE.__hold; if (!h || !h.after || h.col !== name || (h.when && !h.when(w))) return null; if (h.skip > 0) { h.skip--; return null; } STORE.__hold = null; return h.p; }
async function holdHook(name) { const h = STORE.__hold; if (h && !h.after && h.col === name) { if (h.skip > 0) { h.skip--; return; } STORE.__hold = null; await h.p; } }   // skip：先放过前几次读
// 2026-09-25 审核 5bb 58：S.__eatTrail = { col, skip } —— 这个集合的第 skip+1 次带 reqTrail 的写，把 reqTrail 吃掉（模拟「同集合两条只盖上一条」）
function eatTrail(name, o) {
  const h = STORE.__eatTrail;
  if (!h || h.col !== name || !o || !o.data || o.data.reqTrail === undefined) return;
  if ((h.skip || 0) > 0) { h.skip--; return; }
  const d = Object.assign({}, o.data); delete d.reqTrail; o.data = d; STORE.__eatTrail = h.then ? Object.assign({ col: h.col }, h.then) : null;   // 2026-09-27 79：then 接着再吃一次（批准后给单写 noticeAt 也是一次带 reqTrail 的写）
}
function crashHook(o) {
  const dr = o && o.data && o.data.doneReqs, rid = o && o.data && (o.data.doneReqId || (dr && dr.v && dr.v.each && dr.v.each[0]));   // 2026-09-25 5bb 58：doneReqs 的 push
  const h = STORE.__crashAfterWrite;
  if (!h || !rid) return;
  const rec = (STORE.reqResults || []).find(x => x._id === rid);
  if (rec && (!h.action || rec.action === h.action)) { const e = new Error('crash after write (stub)'); e.errCode = -504003; throw e; }
}
// ── 聚合管道 ────────────────────────────────────────────────────
// 只实现项目真正在用的这几节：match / unwind / group / limit / end。
// 不求通用，求**跟真机同结果**——够 export 的库存台账、api 的月进出聚合跑起来就行。
// 真本用到桩没实现的行为时先补桩，不要绕开真本自己写一份逻辑（自检表 3.8 第 6 条）。
function aggField(doc, path) {
  if (typeof path !== 'string' || path[0] !== '$') return path;
  return dig(doc, path.slice(1));
}
function aggEval(doc, e) {
  if (e === null || e === undefined) return e;
  if (typeof e === 'string' && e[0] === '$') return aggField(doc, e);
  if (typeof e !== 'object') return e;
  if (e.__agg === 'eq')   return aggEval(doc, e.v[0]) === aggEval(doc, e.v[1]);
  if (e.__agg === 'cond') return aggEval(doc, e.v.if) ? aggEval(doc, e.v.then) : aggEval(doc, e.v.else);
  if (e.__agg === 'add')  return e.v.reduce((a, x) => a + (Number(aggEval(doc, x)) || 0), 0);
  if (e.__agg === 'multiply') return e.v.reduce((a, x) => a * (Number(aggEval(doc, x)) || 0), 1);
  return e;
}
class Agg {
  constructor(name){ this.name = name; this.rows = col(name).slice(); this.lim = null; }
  match(w){ this.rows = this.rows.filter(d => match(d, w)); return this; }
  unwind(f){
    const k = typeof f === 'string' && f[0] === '$' ? f.slice(1) : f;
    const out = [];
    this.rows.forEach(d => {
      const arr = dig(d, k);
      if (!Array.isArray(arr)) return;              // 真机也是：不是数组就整条丢掉
      arr.forEach(item => { const c = clone(d); c[k] = item; out.push(c); });
    });
    this.rows = out; return this;
  }
  group(g){
    const bag = {};
    this.rows.forEach(d => {
      const key = JSON.stringify(aggEval(d, g._id));
      if (!bag[key]) { bag[key] = { _id: aggEval(d, g._id) };
        Object.keys(g).forEach(k => { if (k !== '_id') bag[key][k] = (g[k] && g[k].__agg === 'min') ? null : 0; }); }
      Object.keys(g).forEach(k => {
        if (k === '_id') return;
        const spec = g[k];
        if (spec && spec.__agg === 'sum') bag[key][k] += Number(aggEval(d, spec.v)) || 0;
        else if (spec && spec.__agg === 'min') { const v = aggEval(d, spec.v); if (v !== null && v !== undefined && (bag[key][k] === null || v < bag[key][k])) bag[key][k] = v; }
        else bag[key][k] = aggEval(d, spec);
      });
    });
    this.rows = Object.keys(bag).map(k => bag[k]); return this;
  }
  sort(){ return this; }
  limit(n){ this.lim = n; return this; }
  skip(n){ this.rows = this.rows.slice(n); return this; }
  // 2026-09-26 77b：聚合读也认 S.__throwOn；S.__aggThrowOn = { 集合: 原话 } 只坏聚合、普通读照常
  // S.__hold 也认聚合（行在发起聚合那一刻就取好了——卡在这里时再改库，不影响这次结果，同真机一次查询一个时点）；
  // S.__aggThrowNth = { col, skip }：这个集合第 skip+1 次聚合报错
  async end(){ await holdHook(this.name); { const tn = STORE.__aggThrowNth; if (tn && tn.col === this.name) { if ((tn.skip || 0) > 0) tn.skip--; else { STORE.__aggThrowNth = null; const e2 = new Error('database request timeout (stub agg nth)'); e2.errCode = -501001; throw e2; } } } const tOn = (STORE.__aggThrowOn && STORE.__aggThrowOn[this.name]) || (STORE.__throwOn && STORE.__throwOn[this.name]); if (tOn) { const e1 = new Error(tOn); e1.errCode = -501001; throw e1; } if (STORE.__throwOn && STORE.__throwOn[this.name]) { const e0 = new Error(STORE.__throwOn[this.name]); e0.errCode = -501001; throw e0; } return { list: clone(this.lim == null ? this.rows : this.rows.slice(0, this.lim)) }; }
}

const db = {
  collection: n => Object.assign(new Query(n), { aggregate: () => new Agg(n) }),
  command: _,
  serverDate: () => new Date(),
  RegExp: o => op('regex', { regexp: String((o && o.regexp) || ''), options: String((o && o.options) || '') }),   // 2026-10-04 E13：同云库 db.RegExp({ regexp, options })
  // 事务排队执行：真机事务有隔离和冲突重试，桩里若任由并发交错，「读 seq→写 seq+1」会全部读到同一个值（2026-09-17）
  runTransaction(fn){
    const run = () => this._runTx(fn);
    const p = (this.__txq || Promise.resolve()).then(run, run);
    this.__txq = p.catch(() => {});
    return p;
  },
  async _runTx(fn){
    const journal = [];
    const tx = { collection: n => new Query(n, null, { tx: journal }), rollback(v){ const e=new Error('tx rollback'); e.__rb=true; e.result=v; throw e; } };
    try { return await fn(tx); }
    // 2026-09-26 审核 5bm 56（规格 §7.3）：回调里抛任何错都回滚事务里写过的（真机就是这样），不只 tx.rollback()——原来别的错不回滚，会把真机上不存在的半截数据当真
    catch(e){ txUndo(journal); if(e && e.__rb) return e.result; throw e; }
  },
};
module.exports = {
  init(){}, DYNAMIC_CURRENT_ENV:'DYNAMIC_CURRENT_ENV',
  database: () => db,
  // 2026-09-26 76d：ENV 桩成演练里 fileID 用的那个环境号（S.__env 可改，设成 '' 模拟取不到）
  // 2026-09-28 V2（第十二轮；Codex 第十一轮 §二）：api 不再回落老主体，桩默认给老主体 appid（原先靠回落拿到的就是它）；__setAppid('') 模拟定时触发没 APPID
  getWXContext: () => ({ OPENID: STORE.__openid, APPID: (STORE.__appid !== undefined ? STORE.__appid : 'wx6522e339a13645ea'), UNIONID:'', SOURCE: STORE.__source, ENV: (STORE.__env !== undefined ? STORE.__env : 'cloud1-d8gm4yyok2f032df9') }),
  // 2026-11-11 问876：云函数互调无 OPENID 模式。STORE.__callHook 设成 async ({name,data}) => ...，演练用它把互调路由到别的函数的 main；
  //   __interCall(routes) 是现成的：被调函数里 getWXContext().OPENID 为空（线上实测互调就是这样）、SOURCE 非客户端，event 过一遍 JSON 并被平台塞 userInfo／tcbContext，返回后还原调用方的身份。
  callFunction: async (o) => STORE.__callHook ? STORE.__callHook(o) : ({ result:{} }),
  // 导出类云函数最后会把文件传云存储；演练只关心生成的内容，给个假 fileID 就行
  // 2026-09-24：记下传上去的内容（STORE.__uploads），演练要看导出的 Word 里有哪几节
  uploadFile: async (o) => { try { (STORE.__uploads = STORE.__uploads || []).push({ path: String((o && o.cloudPath) || ''), content: o && o.fileContent }); } catch (e) {} return { fileID: 'cloud://lab/' + String((o && o.cloudPath) || 'f.xlsx'), statusCode: 200 }; },
  downloadFile: async () => ({ fileContent: Buffer.alloc(0) }),
  deleteFile: async () => ({ fileList: [] }),
  getTempFileURL: async (o) => ({ fileList: ((o && o.fileList) || []).map(f => ({ fileID: f, tempFileURL: 'https://lab/' + f })) }),
  // openapi 一律成功，但把发出去的东西记进 STORE.__sent —— 订阅消息这类"发出去就看不见"的
  // 调用，只有把参数留下来才验得到（模板 ID 对不对、字段名对不对、格式带不带秒）。
  openapi: new Proxy({}, { get(_t, ns){ return new Proxy({},{ get(_t2, fn){
    return async (arg) => {
      if (!Array.isArray(STORE.__sent)) STORE.__sent = [];
      STORE.__sent.push({ api: String(ns) + '.' + String(fn), arg: arg });
      return { errCode: 0 };
    };
  } }); } }),
  __STORE: STORE, __setOpenid(o){ STORE.__openid = o; },
  __interCall(routes, log){
    STORE.__callHook = async (o) => {
      const fn = routes[o && o.name]; if (!fn) return { result: { ok: false, msg: '无此函数' } };
      const ev = JSON.parse(JSON.stringify((o && o.data) || {})); ev.userInfo = { appId: 'wx-lab' }; ev.tcbContext = { lab: true };
      const keep = { o: STORE.__openid, s: STORE.__source };
      STORE.__openid = ''; STORE.__source = 'wx_cloud';   // 互调：没有 OPENID
      try { const r = await fn.main(ev); if (log) log.push({ name: o.name, action: ev.action, result: r }); return { result: JSON.parse(JSON.stringify(r)) }; }
      finally { STORE.__openid = keep.o; STORE.__source = keep.s; }
    };
  },
  __interCallOff(){ delete STORE.__callHook; },
  __setAppid(a){ STORE.__appid = a; },
  __sent(){ return STORE.__sent || []; },
  __clearSent(){ STORE.__sent = []; },
};
