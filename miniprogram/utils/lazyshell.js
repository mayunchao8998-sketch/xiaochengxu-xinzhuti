// 问1007 主包瘦身：页面里只在点按后才用的大方法体放进分包模块，页面留薄壳。
// loader 必须由页面文件写 require.async 字面路径（打包器按字面路径找分包文件）；加载失败给可见提示并停手；加载中重复触发直接丢弃。
module.exports = function (loader, name, help) {
  return function () {
    const k = '_lz_' + name, me = this, a = [].slice.call(arguments);
    if (me[k]) return;
    me[k] = 1;
    let p;
    try { p = loader(); } catch (e) { p = Promise.reject(e); }
    p.then(function (m) { me[k] = 0; m[name].apply(me, [help ? help() : undefined].concat(a)); },
      function () { me[k] = 0; wx.showToast({ title: '加载失败，请重试', icon: 'none' }); });
  };
};
