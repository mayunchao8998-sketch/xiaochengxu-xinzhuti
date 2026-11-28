// 首屏降级判定（看板、启动页、公开页共用）：低端机（benchmarkLevel 0～19）关全部动效，只留静帧。
// 2026-10-06：看板第三、四幕（乔家、平遥）的三张图已打进本包 images/board4，不再走云存储地址，这里只剩降级判定。
function lite() { try { const b = wx.getDeviceInfo ? wx.getDeviceInfo().benchmarkLevel : -1; return b >= 0 && b < 20; } catch (e) { return false; } }
module.exports = { lite: lite };
