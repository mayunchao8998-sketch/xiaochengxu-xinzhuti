// 生成文件，禁止手改：正本 cloudfunctions/ai/api.js，由 tools/build_marketbrief_runtime.py 生成。正本 sha256 93f4f46748b58e06e2d78bbf799ca528ba188002fc4f4ebab7a83bde8825ae80
// 云函数里用不到 utils/api.js：它是小程序端调云函数的壳（wx.cloud.callFunction + 缓存）。
// 这里只提供同名占位，让 price.js 能原样 require——price.js 是从 miniprogram/utils
// 逐字复制过来的镜像，一个字都不许改（改了两边就分叉，同一个价会算出两个数）。
// 真被调到说明有人在云函数里走了前端那条取数路径，直接抛错，不许静默返回空。
function call() { throw new Error('云函数里不能调用 utils/api.js 的 call，请直接查数据库'); }
module.exports = { call: call, dropCache: function () {}, alert: function () {}, askNotice: function () {} };
