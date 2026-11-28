// 识别状态条（问044/问079）：run 识别中｜done 已回填｜fail 失败。
// 左侧：有照片显示真缩略图（圆角、细亮边）；没照片用单据线性图标放在染色液态玻璃小底上（识别中青瓷、失败琥珀）。
// 不写说明性灰字。计数药丸：已识别／待核对／已改／未识别，为 0 的不出。
Component({
  options: { addGlobalClass: true },
  properties: {
    state: { type: String, value: 'run' },
    thumb: { type: String, value: '' },
    title: { type: String, value: '' },
    cnt: { type: Object, value: {} },
    inner: { type: Boolean, value: false },
    lite: { type: Boolean, value: false }
  },
  methods: {
    onCancel() { this.triggerEvent('cancel'); },
    onRetake() { this.triggerEvent('retake'); },
    onManual() { this.triggerEvent('manual'); },
    onThumb() { if (this.data.thumb) this.triggerEvent('preview', { src: this.data.thumb }); }
  }
});
