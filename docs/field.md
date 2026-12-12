# 训练场美术与资源

模拟场地为虚构的郊区飞行训练园区。机库、观察室、防护栏、标识、风向袋、树带与山脉均为程序化模型，没有对应的真实考点。场地标线与考核半径由考试模块单独控制。

## 外部素材

| 内置文件 | 素材与作者 | 授权及处理 |
| --- | --- | --- |
| `src/landscape/cloud_layers.webp` | [Cloud Layers](https://polyhaven.com/a/cloud_layers) · Greg Zaal | CC0。由 [8K 全景 JPEG](https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/cloud_layers.jpg) 降采样为 4096×2048 WebP，用于天空背景与材质环境反射。 |
| `src/landscape/leafy_grass.webp` | [Leafy Grass](https://polyhaven.com/a/leafy_grass) · Charlotte Baglioni | CC0。由 [2K 漫反射 JPEG](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/leafy_grass/leafy_grass_diff_2k.jpg) 降采样为 1024×1024 WebP。 |

以上均采用 [Poly Haven 资源许可](https://polyhaven.com/license) 中列明的 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。打包时资源以内嵌数据写入 HTML，运行时无需连接素材站。

## 显示与模拟边界

- 草坪使用两种采样尺度、程序化颜色变化和近处草叶。草叶按相机距离逐渐收缩，远景草地根据像素覆盖的地面范围加宽纹理过滤。八字、边界、刻度与起降垫在草坪材质中一次绘制，细线按屏幕像素覆盖率抗锯齿。园区重复建筑构件采用实例绘制，林带使用运行时生成的树冠图集。
- 均衡画质根据帧率调整内部渲染分辨率。窗口改变和自动缩放只记录待更新状态，下一次绘制前统一调整画布，避免清掉刚渲染完的画面。
- 光源的阴影视锥跟随机体，机身投影随高度和光照方向改变。大部分远景明暗及树下接触阴影使用预计算的近似效果。
- 天空贴图来自同一张全景。晴天、阴天、黄昏与雨天使用不同光照、色彩和能见度，雨滴、草叶和风向袋接受模拟风矢量。风向袋朝下风方向延伸，形变仅为示意，不用于读出精确风速。
- 空气动力学与考试判定独立于渲染。场外建筑和林带只提供目视参照。
