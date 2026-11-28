import numpy as np, cv2
im=cv2.imread('原图.jpg')
H,W=im.shape[:2]
gray=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY).astype(np.float32)
# 区域（x0,y0,x1,y1）：说明见 去水印清单.md
BOXES={
 '字幕':(45,762,1085,838),
 '祁县融媒+认证标':(200,888,440,942),
 '42个朋友关注':(200,955,440,1000),
 '时间码':(1040,680,1175,725),
 '耳机图标':(1205,680,1270,732),
 '点赞图标':(765,890,840,955),'点赞数':(780,985,815,1010),
 '转发图标':(905,890,980,950),'转发数':(925,985,965,1010),
 '评论图标':(1055,890,1130,955),'评论数':(1075,985,1105,1010),
 '收藏图标':(1205,885,1272,950),'收藏数':(1220,985,1250,1010),
}
K=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(15,15))
opened=cv2.morphologyEx(im,cv2.MORPH_OPEN,K)          # 去掉比周围亮的细笔画＝半透明白字/图标
th=cv2.morphologyEx(gray.astype(np.uint8),cv2.MORPH_TOPHAT,K).astype(np.float32)
mask=np.zeros((H,W),np.uint8)
for n,(x0,y0,x1,y1) in BOXES.items():
    mask[y0:y1,x0:x1]|=((th[y0:y1,x0:x1]>2.5).astype(np.uint8)*255)
mask[816:865,380:476]=0   # 小门匾「乔家大院」是画面本身的字，保留
mask=cv2.dilate(mask,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))
soft=cv2.GaussianBlur(mask,(0,0),1.2).astype(np.float32)[...,None]/255
res=(im.astype(np.float32)*(1-soft)+opened.astype(np.float32)*soft)
res=res.astype(np.uint8)
# 台标圆盘、认证标：整块补
big=np.zeros((H,W),np.uint8)
cv2.circle(big,(114,946),74,255,-1)
cv2.circle(big,(418,915),20,255,-1)
big[1120:,:]=255
mask|=big
res=cv2.inpaint(res,big,6,cv2.INPAINT_TELEA)
cv2.imwrite('_mask.png',mask)
cv2.imwrite('去水印.png',res)
cv2.imwrite('_cmp.png',np.hstack([im[740:1120,0:700],res[740:1120,0:700]]))
cv2.imwrite('_cmp2.png',np.hstack([im[660:1120,700:1320],res[660:1120,700:1320]]))
