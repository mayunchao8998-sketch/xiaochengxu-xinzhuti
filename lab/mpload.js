// 加载小程序页面真本：伪造 Page/wx/getApp（挂全局），云调用由测试喂数据
const fs=require('fs'), path=require('path'), vm=require('vm'), Module=require('module');
// ROOT 必须是**本 lab 所在项目**的 miniprogram，不许写死目录名。
// 2026-08-30：这里和 load.js 都硬写着「小程序-新主体」，于是前端演练测的是新主体、
// 云函数演练也测新主体，而代码改在「在用」的那个——刚改完还没同步时，跑出来的是旧代码，
// 改了什么都验不出来（当天 d16 报「新加的字段全是 undefined」才暴露）。
const ROOT = path.join(__dirname, '..', 'miniprogram');

// 2026-09-23 D17：真机 getApp() 是同一个 App 实例；原来每次返回新对象，globalData 写了等于没写（待办脏标记、docOk 这类一次性传话测不到）
const __APP = { globalData:{} };
globalThis.getApp = () => __APP;
globalThis.wx = {
  nextTick(cb){ if (typeof cb === 'function') cb(); },   // 补桩：页面里用到（09-06）
  showToast(){}, hideToast(){}, showLoading(){}, hideLoading(){}, showModal(){},
  stopPullDownRefresh(){}, setNavigationBarTitle(){}, navigateTo(){}, switchTab(){},
  // 本地存储做成真的（2026-09-18）：草稿恢复那条链要能测——存进去、页面重开、再读出来
  _store: {},
  getStorageSync(k){ return Object.prototype.hasOwnProperty.call(globalThis.wx._store, k) ? globalThis.wx._store[k] : ''; },
  setStorageSync(k, v){ globalThis.wx._store[k] = v; },
  removeStorageSync(k){ delete globalThis.wx._store[k]; },
  getStorageInfoSync(){ return { keys: Object.keys(globalThis.wx._store) }; },   // 2026-09-23 F4 先修：草稿按身份清理要列本机所有键
  cloud:{ init(){}, callFunction: async()=>({result:{}}),
    database: () => ({ collection: () => ({ where:function(){return this;}, orderBy:function(){return this;},
      limit:function(){return this;}, field:function(){return this;}, get: async()=>({data:[]}),
      count: async()=>({total:0}), add: async()=>({_id:'x'}), doc: () => ({ get: async()=>({data:null}), update: async()=>({}) }) }),
      command: new Proxy({},{ get:()=>((v)=>v) }), serverDate:()=>new Date() }) },
  getSystemInfoSync:()=>({windowWidth:375, statusBarHeight:20}),
};

function mkPage(rel, handlers){
  const file = path.join(ROOT, rel);
  let captured = null;
  globalThis.Page = (cfg)=>{ captured = cfg; };
  globalThis.Component = (cfg)=>{ captured = cfg; };
  const cache = {};
  function req(id, fromDir){
    // 匹配要连「同目录相对引用」一起认：utils/price.js 里写的是 require('./api.js')，
    // 只匹配 utils/api 的话，price.js 拿到的是**真的** api.js，云调用打不到桩上，
    // 于是 fetchPricesFor 静默返回空价目表，页面显示「取不到指导价」——
    // 2026-08-30 写审批盈亏的演练时踩到，查了半天以为是取价逻辑坏了。
    if (/(^|\/)(utils\/)?api(\.js)?$/.test(id)) return { call: handlers.call, dropCache(){}, callRaw: handlers.call,
      // 2026-09-24 F11：照真 api.alert——结果未明一律换标题「还没确认是否提交上」（页面传什么标题都不算）
      alert: function(t, e, o){ const f = handlers.alert || function(){}; return (e && e.unknown) ? f('还没确认是否提交上', o && o.form ? '填的内容都还在' : '') : f(t, e); },   /* 2026-09-24：表单类同真 api.alert */ askNotice: handlers.askNotice || (async () => true),
      // 09-18 走查 E7：页面改用 api.modal，桩照真实实现转给 wx.showModal
      modal: handlers.modal || function(o){ o = Object.assign({}, o); delete o.danger; delete o.ok; return wx.showModal(o); },
      // 2026-09-24 F11：submit / newReqId / queryReq 照 utils/api.js 同一套三态逻辑转给 handlers.call（真 api.js 本身由 d212 直接加载核）
      newReqId: handlers.newReqId || (async () => 'r' + Math.random().toString(16).slice(2).padEnd(16, '0') + Math.random().toString(16).slice(2).padEnd(16, '0')),
      queryReq: rid => handlers.call('qReqResult', { id: rid }),
      submit: (a, d) => Promise.resolve().then(() => handlers.call(a, d)).then(x => ({ ok: true, data: x }), err => {
        if (!(err && err.unknown)) return { ok: false, msg: (err && err.message) || '操作失败' };
        const rid = err.reqId;
        return Promise.resolve().then(() => handlers.call('qReqResult', { id: rid })).then(q => {
          if (q && q.found && q.code === 'ok') return { ok: true, data: q.data, again: true };
          if (q && q.found && (q.code === 'rejected' || q.code === 'void')) return { ok: false, msg: q.msg || '操作失败', reqId: rid };
          return { unknown: true, reqId: rid };
        }, () => ({ unknown: true, reqId: rid }));
      }) };
    const p = path.resolve(fromDir, id);
    const f = fs.existsSync(p) && fs.statSync(p).isFile() ? p : p + '.js';
    if (cache[f]) return cache[f].exports;
    const src = fs.readFileSync(f,'utf8');
    const m = { exports:{} }; cache[f]=m;
    const fn = vm.runInThisContext(Module.wrap(src), { filename:f });
    fn.call(m.exports, m.exports, (i)=>req(i, path.dirname(f)), m, f, path.dirname(f));
    if (/utils\/price\.js$/.test(f) && handlers.loadPriced) m.exports.loadPriced = handlers.loadPriced;
    // 2026-09-23 待办 3.3：页面按 peekMe()（本机启动缓存）判岗位的，演练传 handlers.me 当「已登录的我」
    if (/utils\/user\.js$/.test(f) && handlers.me) m.exports.peekMe = function(){ return handlers.me; };
    return m.exports;
  }
  const src = fs.readFileSync(file,'utf8');
  const m = { exports:{} };
  const fn = vm.runInThisContext(Module.wrap(src), { filename:file });
  fn.call(m.exports, m.exports, (i)=>req(i, path.dirname(file)), m, file, path.dirname(file));
  // 造一个带 setData 的实例
  const inst = Object.assign({}, captured);
  inst.data = JSON.parse(JSON.stringify(captured.data || {}));
  // 回调照真机一样在数据落定后调（09-17 补：销项发票页 onParsed 靠它进挑单）
  inst.setData = function(o, cb){ if (typeof cb === 'function') Promise.resolve().then(() => cb.call(inst)); Object.keys(o).forEach(k=>{
    if (k.indexOf('.')<0 && k.indexOf('[')<0) { inst.data[k]=o[k]; return; }
    // 2026-09-23：路径同真机支持方括号下标（'cars[0].driver'、'list[1].cars[2].truck'）；原来只按「.」切，下标路径写到一个叫「cars[0]」的键上
    const ps=(k.match(/[^.[\]]+/g)||[]); let t=inst.data; for(let i=0;i<ps.length-1;i++){ if(t[ps[i]]==null)t[ps[i]]=(/^\d+$/.test(ps[i+1])?[]:{}); t=t[ps[i]]; } t[ps[ps.length-1]]=o[k];
  }); };
  // 页面里可能用到的组件/查询桩（09-06 补，返回惰性空对象，链式调用不炸）
  inst.selectComponent = function(){ return null; };
  inst.selectAllComponents = function(){ return []; };
  inst.createSelectorQuery = function(){ const q={ select:()=>q, selectAll:()=>q, boundingClientRect:()=>q, scrollOffset:()=>q, fields:()=>q, exec:(cb)=>{ if(typeof cb==='function') cb([]); } }; return q; };
  inst.animate = function(){};
  return inst;
}
module.exports = { mkPage, ROOT };
