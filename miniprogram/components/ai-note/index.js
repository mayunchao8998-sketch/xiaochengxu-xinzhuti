// AI 提示条（③）：只提示，不禁用任何按钮
Component({
  properties: {
    text: { type: String, value: '' },
    level: { type: String, value: 'warn' },  // warn | info
    tight: { type: Boolean, value: false }   // 紧跟在页面错误条下面：贴近、圆角跟错误条一致
  }
});
