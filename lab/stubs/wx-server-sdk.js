// 假 wx-server-sdk：内存 DB，只为本地演练。
// 放在 stubs/ 而不是 node_modules/：npm install 会把 node_modules 里没在 package.json
// 声明过的包当孤儿删掉（2026-08-28 踩过一次，装 xlsx-js-style 顺手把桩删了）。
const STORE = { __openid: 'openid-boss' };
function nid(){ return 'id' + Math.random().toString(36).slice(2,12); }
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
function dig(doc, path){ return String(path).split('.').reduce((o,k)=> (o==null?undefined:(Array.isArray(o) && !/^\d+$/.test(k) ? o.map(x=>x==null?undefined:x[k]) : o[k])), doc); }
function val(x){ return x instanceof Date ? x.getTime() : x; }
function matchCond(cur, cond){
  if (isOp(cond)) {
    const t = cond[OP], v = cond.v;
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
      case 'and': return (v||[]).every(c=>matchCond(cur,c));
      case 'or': return (v||[]).some(c=>matchCond(cur,c));
      default: throw new Error('未支持的命令 '+String(t));
    }
  }
  if (cond && typeof cond === 'object' && !(cond instanceof Date) && !Array.isArray(cond)) {
    return Object.keys(cond).every(k => matchCond(cur==null?undefined:cur[k], cond[k]));
  }
  if (Array.isArray(cur) && !Array.isArray(cond)) return cur.some(x=>val(x)===val(cond));   // 云库：数组字段等值 = 有一个元素相等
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
      return parts[fn](c=>matchCond(dig(doc,k), c));
    }
    return matchCond(dig(doc,k), cond);
  });
}
function applyUpd(doc, upd){
  Object.keys(upd).forEach(k=>{
    const v = upd[k];
    const parts = String(k).split('.');
    let o = doc;
    for (let i=0;i<parts.length-1;i++){ if(o[parts[i]]==null) o[parts[i]]={}; o=o[parts[i]]; }
    const last = parts[parts.length-1];
    if (isOp(v)) {
      const t = v[OP];
      if (t==='push'){ assertDefined(v.v, k+'(push)'); if(!Array.isArray(o[last])) o[last]=[]; const a=Array.isArray(v.v)?v.v:[v.v]; o[last].push(...clone(a)); }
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
class Query {
  constructor(name, w, opt){ this.name=name; this.w=w||null; this.opt=opt||{}; }
  where(w){ return new Query(this.name, this.w?{...this.w,...w}:w, this.opt); }
  orderBy(f,d){ return new Query(this.name,this.w,{...this.opt,order:[...(this.opt.order||[]),[f,d]]}); }
  limit(n){ return new Query(this.name,this.w,{...this.opt,limit:n}); }
  skip(n){ return new Query(this.name,this.w,{...this.opt,skip:n}); }
  field(f){ return new Query(this.name,this.w,{...this.opt,field:f}); }
  _rows(){
    let r = col(this.name).filter(d=>match(d,this.w));
    (this.opt.order||[]).forEach(([f,d])=>{
      r = r.slice().sort((a,b)=>{ const x=val(dig(a,f)), y=val(dig(b,f));
        if(x===y) return 0; const c = (x===undefined?-1:y===undefined?1:(x<y?-1:1)); return d==='desc'?-c:c; });
    });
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
  async get(){ await holdHook(this.name); if (STORE.__throwOn && STORE.__throwOn[this.name]) { const e0 = new Error(STORE.__throwOn[this.name]); e0.errCode = -501001; throw e0; }
    // 2026-09-24 E8 §十五：演练世界默认是「上线结束」——新门槛开关没有记录时当开着（生产默认关）。
    // 要测等审核期间（开关关着 / 读不到）就显式写 S.switches 里 { _id:'newGate', open:false }，或 S.__newGate = 'off'
    if (this.name === 'switches' && this.w && this.w._id === 'newGate' && STORE.__newGate === 'error') { const e1 = new Error('database request timeout'); e1.errCode = -501001; throw e1; }
    if (this.name === 'switches' && this.w && this.w._id === 'newGate' && STORE.__newGate !== 'off'
        && !((STORE.__missing || []).indexOf('switches') >= 0) && !col('switches').some(d => d._id === 'newGate')) return { data: [{ _id: 'newGate', open: true }] };
    if ((STORE.__missing || []).indexOf(this.name) >= 0) { const e = new Error('database collection not exists'); e.errCode = -502005; throw e; } return { data: clone(this._rows()) }; }
  async count(){ return { total: col(this.name).filter(d=>match(d,this.w)).length }; }
  // 2026-09-24 F11 二次返修：S.__crashAfterWrite = { action } —— 这个动作的业务写都做完之后、落结果之前（reqEnd 写完成标记 doneReqId 那一刻）抛错，
  // 模拟「写成功、回包前云函数被杀 / 超时」。只认 reqResults 里登记为该动作的那个键
  async update(o){ crashHook(o);
    const rows = col(this.name).filter(d=>match(d,this.w)); rows.forEach(d=>applyUpd(d,o.data)); return { stats:{updated:rows.length} }; }
  async remove(){ const c=col(this.name); let n=0; for(let i=c.length-1;i>=0;i--) if(match(c[i],this.w)){c.splice(i,1);n++;} return { stats:{removed:n} }; }
  // 2026-09-24 第 3-4 批 4-4：S.__missing 对 add、doc().get() 也生效（原来只 where().get() 认）——真机上集合没建，读写都报 -502005
  async add(o){ missingHook(this.name); assertDefined(o.data, 'add.data'); const d = clone(o.data)||{}; if(!d._id) d._id=nid();
    // 与真机对齐（2026-09-23 F2）：显式 _id 已存在时整条写入失败（云库唯一主键，errCode -502001）——占位锁、幂等都靠它
    if (col(this.name).some(x=>x._id===d._id)) { const e = new Error('database.add:fail -502001 duplicate key error'); e.errCode = -502001; throw e; }
    col(this.name).push(d); return { _id:d._id }; }
  doc(id){ const self=this; return {
    // 2026-09-24：S.__throwOn = { 集合名: '报错原文' } 模拟读超时 / 没权限这类「不是不存在」的错
    async get(){ await holdHook(self.name); missingHook(self.name); if (STORE.__throwOn && STORE.__throwOn[self.name]) { const e0 = new Error(STORE.__throwOn[self.name]); e0.errCode = -501001; throw e0; } const d = col(self.name).find(x=>x._id===id); if(!d){ const e=new Error('document.get document does not exist'); e.errCode=-1; throw e; } return { data: clone(d) }; },
    async update(o){ const d = col(self.name).find(x=>x._id===id); if(!d) return {stats:{updated:0}}; applyUpd(d,o.data); return {stats:{updated:1}}; },
    async set(o){ let d = col(self.name).find(x=>x._id===id); if(!d){ d={_id:id}; col(self.name).push(d);} Object.keys(d).forEach(k=>{if(k!=='_id')delete d[k];}); applyUpd(d,o.data); return {stats:{updated:1}}; },
    async remove(){ const c=col(self.name); const i=c.findIndex(x=>x._id===id); if(i>=0)c.splice(i,1); return {stats:{removed:i>=0?1:0}}; },
  }; }
}
function missingHook(name) { if ((STORE.__missing || []).indexOf(name) >= 0) { const e = new Error('database collection not exists'); e.errCode = -502005; throw e; } }
async function holdHook(name) { const h = STORE.__hold; if (h && h.col === name) { if (h.skip > 0) { h.skip--; return; } STORE.__hold = null; await h.p; } }   // skip：先放过前几次读
function crashHook(o) {
  const h = STORE.__crashAfterWrite, rid = o && o.data && o.data.doneReqId;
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
  constructor(name){ this.name = name; this.rows = clone(col(name)); this.lim = null; }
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
        Object.keys(g).forEach(k => { if (k !== '_id') bag[key][k] = 0; }); }
      Object.keys(g).forEach(k => {
        if (k === '_id') return;
        const spec = g[k];
        if (spec && spec.__agg === 'sum') bag[key][k] += Number(aggEval(d, spec.v)) || 0;
        else bag[key][k] = aggEval(d, spec);
      });
    });
    this.rows = Object.keys(bag).map(k => bag[k]); return this;
  }
  sort(){ return this; }
  limit(n){ this.lim = n; return this; }
  skip(n){ this.rows = this.rows.slice(n); return this; }
  async end(){ return { list: clone(this.lim == null ? this.rows : this.rows.slice(0, this.lim)) }; }
}

const db = {
  collection: n => Object.assign(new Query(n), { aggregate: () => new Agg(n) }),
  command: _,
  serverDate: () => new Date(),
  // 事务排队执行：真机事务有隔离和冲突重试，桩里若任由并发交错，「读 seq→写 seq+1」会全部读到同一个值（2026-09-17）
  runTransaction(fn){
    const run = () => this._runTx(fn);
    const p = (this.__txq || Promise.resolve()).then(run, run);
    this.__txq = p.catch(() => {});
    return p;
  },
  async _runTx(fn){
    const snap = JSON.stringify(STORE);
    const tx = { collection: n => new Query(n), rollback(v){ const e=new Error('tx rollback'); e.__rb=true; e.result=v; throw e; } };
    try { return await fn(tx); }
    catch(e){ if(e && e.__rb){ Object.keys(STORE).forEach(k=>delete STORE[k]); Object.assign(STORE, JSON.parse(snap, (k,v)=> v&&v.__d?new Date(v.__d):v)); return e.result; } throw e; }
  },
};
module.exports = {
  init(){}, DYNAMIC_CURRENT_ENV:'DYNAMIC_CURRENT_ENV',
  database: () => db,
  getWXContext: () => ({ OPENID: STORE.__openid, APPID: (STORE.__appid || 'wxlab'), UNIONID:'' }),
  callFunction: async () => ({ result:{} }),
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
  __setAppid(a){ STORE.__appid = a; },
  __sent(){ return STORE.__sent || []; },
  __clearSent(){ STORE.__sent = []; },
};
