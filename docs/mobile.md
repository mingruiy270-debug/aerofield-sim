# 凌空飞行 · 手机训练

制作者 **Yang**

## 分享与安装

| 方式 | 操作 |
|---|---|
| 电脑单文件 | 单独发送 [dist/index.html](../dist/index.html)，下载后在支持 WebGL 2 的浏览器打开。聊天软件的文件预览可能不执行脚本 |
| Android 离线版 | 安装制作者提供的 `AeroField-Yang.apk`。游戏文件随安装包提供，无需网络。需 Android 8.0 或更高版本、支持 WebGL 2 的较新系统 WebView 与多点触控。只安装来源可信的文件 |
| Android 网页版 | 用 Chrome 打开[手机入口](https://mingruiy270-debug.github.io/aerofield-sim/?v=yang-mobile)，从浏览器菜单选择安装应用或添加到主屏幕 |
| iPhone 和 iPad | 在 Safari 打开同一网址，选择共享、添加到主屏幕。如有“作为网页 App 打开”选项，开启后添加。参见 [Apple 使用说明](https://support.apple.com/zh-cn/guide/iphone/iphea86e5236/27/ios/27) |

主屏幕版在第一次启动时需要联网。添加后请从新图标打开一次并等待完整加载，再尝试离线启动。浏览器或系统清除缓存后需要重新联网。当前没有签发 iOS 安装包。飞行记录、校准和设置按应用或浏览器分别存储，不随文件分享。

## 双拇指操控

1. 安卓 APK 默认横屏，可向左或向右横放手机。两手分别从摇杆中心起推。左杆控制升降与机头方向，右杆控制俯仰和横滚。
2. 松手回中。ATTI 仍保留水平惯性，使用短促反向杆量减速。点亮“精调”后触屏杆量降为 35%，适合小幅修正与轻落。再次点击即恢复。
3. 轻点左上任务卡展开提示。单指拖动画面环视，双指开合缩放，右上可切换镜头。自由飞行可切 GPS。模拟考试锁定地面观察位置，仅允许缩放。
4. 在地面站航图中点按布点、拖动改点、用加减按钮缩放，右侧面板可以上下滑动。进入仪表盲飞和回场阶段自动显示双杆。处于 H 点 15 m 范围内时可按降落口令切换 GPS，左杆下拉着陆。
5. Android 版飞行中按系统返回键暂停，主菜单下返回会退出。地面站专项练习切到后台时会暂停计时，模拟考试中的地面站仍继续计时。使用低功耗设备时可在设置选择流畅画质。

本次安卓更新为 1.0.1。已安装制作者提供的 1.0.0 时，直接用同一制作者签名的 APK 覆盖安装即可。无需卸载，卸载会移除本机的应用数据。

## 从源码打包

先按根目录说明安装 Node 依赖并运行 `npm run build`。使用项目已有图标即可构建。图标设计如需更新，可以在安装 Chrome 的开发机上运行 `node mobile/make-icons.mjs`。

**Web App**　运行 `node mobile/build-web.mjs`，将 `tmp/web` 里的 HTML、图标、清单和 Service Worker 一起放在同一 HTTPS 站点目录。这是托管版。独立分享的 HTML 仍在 `dist`。网页只缓存应用所在目录的游戏与图标。更新时应重新运行构建脚本并同步部署全部文件。

**Android**　使用 Python 3、JDK 17、Android SDK Platform 35 和 Build Tools 35。设置 `JAVA_HOME` 指向 JDK 目录，`AERO_BUILD_TOOLS` 指向含 aapt2、zipalign 及 lib 的构建工具目录，`AERO_ANDROID_JAR` 指向 API 35 的 android.jar。执行 `python mobile/build_android.py`，得到 `release/AeroField-Yang.apk`。脚本仅使用本地依赖。应用通过 WebView 的 [loadDataWithBaseURL](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content) 打开内置页面，无网络权限，无原生脚本桥。

**私钥保管**　首次构建在工程本地的 `local-android-key` 目录生成独立签名材料。请私下安全备份该目录，切勿分享、上传或连同工程目录打包发送。后续发布更新需保留同一签名，并递增清单中的版本号。其他人从公开源码自行构建时会生成自己的签名。APK 自签名用于确认更新来自相同密钥，不代表第三方认证。按 [Android 签名工具说明](https://developer.android.com/tools/apksigner)，构建顺序为先对齐，再签名和验证。

## 回归测试

- `node tests/phone.mjs` 检查手机尺寸、触屏和日常飞行。
- `node tests/pwa.mjs` 对本地构建的主屏幕版验证离线重开。也可附上已部署的 HTTPS 地址。
- PowerShell 设置 `$env:PHONE='1'` 后运行 `node tests/whole-exam.mjs`，检查手机布局完整考试流程。测试使用合成输入和加速时钟。
