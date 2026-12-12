# 理论考试与综合问答

## 练习范围

[民航局飞行标准司《民用无人驾驶航空器操控员执照考试管理办法》MD-92-FS-02](https://pilot.caac.gov.cn/servlet/FileUploadManagerServlet?method=noDownload&UUID=ecc0832a-2652-4318-be4d-defdd82ceffe)第 5、8、9 页分别列出理论考试和实践考试的形式、时限、通过分数与范围。下表采用超视距等级对应栏。

| 科目 | 题量 | 时间 | 通过分数 |
| --- | ---: | ---: | ---: |
| 超视距等级理论考试 | 100 | 120 分钟 | 80 |
| 实践考试第一项综合问答 | 10 | 20 分钟 | 7 |

本工程收录 112 道原创练习题。民航局公开文件规定考试范围，游戏自行设计题目、干扰项、解析和抽题比例。单选三选一、每题 1 分、错题与未答题计 0 分均为本作的实现选择。题目难度未经考生样本或正式试卷校准。练习结果无法替代正式考试、授权训练或实际运行所需的许可。

## 组卷

[题目数据](../src/quiz.js)的每一条依次记录题干、正确答案、两项干扰答案和解析。[组卷程序](../src/paper.js)随机排列题序和选项。

| 题池 | 题号 | 内容 |
| --- | --- | --- |
| questions | 1–8 | 系统基础知识 |
| questions | 9–16 | 操控原理 |
| questions | 17–24 | 动力系统选配 |
| questions | 25–32 | 通用与应急操作程序 |
| theory | 1–10 | 民航法律法规及相关文件 |
| theory | 11–20 | 一般知识 |
| theory | 21–30 | 性能、飞行计划和装载 |
| theory | 31–40 | 航空气象 |
| theory | 41–50 | 操作程序 |
| theory | 51–60 | 飞行原理 |
| theory | 61–70 | 无线电通话 |
| theory | 71–80 | 紧急及非正常情况处理 |

同轮先为综合问答从四组各取 3、3、2、2 题。另从余下 22 题中取 20 题，和 80 道理论专项题组成理论试卷。同轮两张试卷题目互不重叠。题池容量有限，反复组卷会遇到相同题目。

## 依据及适用条件

- **法规。** 按[《无人驾驶航空器飞行管理暂行条例》](https://app.www.gov.cn/govdata/gov/202306/28/504796/article.html)第十、二十五、三十、三十二、三十三、四十、六十二条核对登记、主体责任、准备报告、行为规范、避让、异常处置和分类。操控员等级参考[《民用无人驾驶航空器运行安全管理规则》CCAR-92](https://xxgk.mot.gov.cn/2020/jigou/fgs/202401/t20240103_3980642.html)第 92.51 和 92.53 条。题目针对所给情境，实际运行需另核对适用限制、例外情形和最新空域要求。
- **考试程序。** 上述 MD-92-FS-02 第 17–18 页用于多旋翼风速分级及超视距实践飞行要求，第 23–26 页用于地面站阶段、操作时限和应急返航考核。题中的时间和位置误差限值须结合科目理解，不作为通用机型性能参数。
- **系统与动力。** 传感器和飞行模式参考 [PX4 多旋翼说明](https://docs.px4.io/v1.14/en/config_mc/)、[返航模式](https://docs.px4.io/main/en/flight_modes/return)和[电池制造商安全指引](https://dl.djicdn.com/downloads/inspire_1/en/Intelligent_Flight_Battery_Safety_Guidelines__en.pdf)。ATTI 杆量定义见[本项目飞行模型](physics.md)。真实机型的操作程序、告警与返航条件以对应手册及获准运行程序为准。
- **航空气象。** 使用[航空气象手册 FAA-H-8083-28B](https://www.faa.gov/regulationspolicies/handbooksmanuals/aviation/faa-h-8083-28b-aviation-weather-handbook)及 [METAR 编码释义](https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap7_section_1.html)核对一般气象知识和风组单位。题面会区分米每秒和节。
- **通话。** 基础英语词义及遇险、紧急信号参考[中国民航局航空通话材料](https://pilot.caac.gov.cn/servlet/FileUploadManagerServlet?UUID=b704c725-2bef-4cec-92c4-5120e4794e10&method=noDownload)、[标准通话用词](https://www.caac.gov.cn/PHONE/XXGK_17/XXGK/BZGF/HYBZ/201511/P020170804579259214829.pdf)和[国际拼读表](https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC-150-5210-7E-ARFF-Comm.pdf)。仅练习基础术语，不构成特定空域的通信许可或通话程序。
- **计算题。** 各题给定的电量预留、载荷、飞行功率、速度、航程等均为算例。未考虑的损耗或风场变化不应从简化结果反推到实际飞行计划。
