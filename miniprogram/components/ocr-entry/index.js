// 拍照识别入口（问044）：「拍照识别」青瓷染色玻璃胶囊 + 「相册」白玻璃胶囊。
// 权限由页面按原上传入口同一判断决定渲染与否（isKeeper、isPurchase、isSales），本组件只出两个按钮。
Component({
  options: { addGlobalClass: true },
  properties: {
    inner: { type: Boolean, value: false },   // 放在卡内/半屏内：不再留页边
    lite: { type: Boolean, value: false },
    off: { type: Boolean, value: false }      // 识别中：两颗按钮不响应
  },
  methods: {
    onCam() { if (!this.data.off) this.triggerEvent('pick', { src: 'camera' }); },
    onAlbum() { if (!this.data.off) this.triggerEvent('pick', { src: 'album' }); }
  }
});
