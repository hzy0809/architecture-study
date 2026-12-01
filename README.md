# 系统架构师互动研习平台

课程基于《系统架构设计师教程（第2版）》。本私有仓库包含 20 章课程、728 页教材 OCR 全文和对应扫描图。常规启动和构建只需要 Git、Node.js 24 和 npm。

## 在另一台电脑启动

用有权访问私有仓库的 GitHub 账号克隆，安装依赖后启动本地服务。

```sh
git clone https://github.com/hzy0809/architecture-study.git
cd architecture-study
npm ci
npm run dev
```

在浏览器中打开终端显示的本机地址，通常是 `http://127.0.0.1:5173/`。点击「开始研习」进入课程，或点击「阅读教材」查看识别文本与扫描原图。已经克隆旧版的电脑，在仓库目录运行 `git pull --ff-only`、`npm ci`、`npm run dev` 即可。Git 获取的 [textbook/](textbook/) 已包含阅读所需文件。

## 打开课程

用浏览器打开 [dist/index.html](dist/index.html)。分发离线版时一并保留同目录的 `scans/`。目录、全文搜索、练习和学习记录都在浏览器内运行。笔记、完成状态和测验成绩保存在当前浏览器的 localStorage。文件地址与本地服务地址各有自己的存储空间。

首页「开始研习」进入课程。「选择研习章节」可切换全书 20 章；也可在首页切换上篇、下篇，从对应章节进入。可以按节学习、点图查看各部件的关系、改参数试算或做章末题。案例作答和选择题的作答进度会自动保存。从讲解、题解或闪卡打开出处，再用浏览器后退可返回研习页。[上篇第 7 章](dist/index.html#lesson-7) · [下篇第 12 章](dist/index.html#lesson-12) · [第 19 章数据重算](dist/index.html#lesson-19/replay) · [第 20 章论文练习](dist/index.html#lesson-20)

首页「互动实验」可进入两项工程练习。沙盘从每秒 100 次请求的单体开始，支持逐秒回放、同条件架构对照与教材回查。工坊提供三道分步案例，标记和选择按项计分，文字理由与参考分析并列自评。刷新后可继续上次的推演或作答。[进入演进与故障沙盘](dist/index.html#lab-evolution) · [进入案例决策工坊](dist/index.html#lab-workshop)

首页「今日待复习」显示到期卡、今日新卡和待回练卡的合计。先回想再翻面，按「忘记」「模糊」或「掌握」评分。SM-2 安排下次到期日，忘记和模糊的卡还会在本轮末尾出现。每日队列最多引入 10 张新卡。同一张卡在章节、实验和每日复习中共享记录。[进入每日复习](dist/index.html#review)

提交章末测验或入门小测后，可按上、下篇查看各领域的最近正确率和题库覆盖率。点击错题的「重练」即可重新作答、看解析并回查教材。重练会更新雷达，同时保留章末成绩和单题作答历史。[掌握雷达](dist/index.html#mastery) · [错题本](dist/index.html#mistakes)

在首页所选篇或任一章节中打开「架构决策记录 / 学习总结」。可关联本篇教材小节，用自己的项目记录方案取舍、验证条件或学习所得。上、下篇各有两份独立草稿，随输入自动保存。导出的 Markdown 包含已填内容和所选教材出处。[返回首页选篇](dist/index.html#overview)

主导航的「考试重点与论文框架」可切换 12 个备考章节，阅读这些章节时也有本章入口。展开术语的出现页码即可回读原文。「案例答题模板」和「项目论文提纲」分别保存各章草稿。可导出 UTF-8 空白提纲反复练习，也可导出已填写的草稿继续写作。[打开备考标签](dist/index.html#exam-7)

运行 `npm run build` 生成离线版，也可用 `npm run preview` 通过本地 HTTP 预览。首次运行自动化浏览器检查时，用 Playwright 安装 Chromium。

```sh
npm run build
npx playwright install chromium
node scripts/check-review-schedule.mjs
node scripts/check-mastery-record.mjs
node scripts/check-mastery-view.mjs
node scripts/check-evolution-model.mjs
npm run verify:browser
```

全书 20 章的 503 个节与小节均可研习，也可打开对应的教材扫描及 OCR 文字。[课程计划](COURSE_PLAN.md)

## 查阅教材文件

仓库内的[教材清单](textbook/manifest.json)记录篇、章、节、页码和校验值。[逐页 OCR](textbook/ocr.json) 与[逐页扫描图](textbook/scans/)覆盖全部物理页。在课程中从搜索结果、题解或知识卡点击页码即可阅读。

## 维护教材时重新提取

以下步骤供重新生成教材资源时使用。在 Linux 或 WSL 下，将原始 `系统架构设计师教程（第2版）.pdf` 放在仓库根目录，并准备 Python 3.12 环境。

```sh
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements-ocr.txt
```

```sh
.venv/bin/python scripts/ocr_book.py --workers 6
.venv/bin/python scripts/table_layout.py
.venv/bin/python scripts/assemble_chapters.py
.venv/bin/python scripts/assemble_chapters.py --verify
.venv/bin/python scripts/table_layout.py --verify
.venv/bin/python scripts/verify_ocr.py
.venv/bin/python scripts/prepare_reader_scans.py
node scripts/refresh-textbook.mjs
```

`prepare_reader_scans.py` 核对页面绘制方式和透明蒙版，符合条件时复用原书内嵌的 JPEG。`refresh-textbook.mjs` 从本机提取结果重建 `textbook/`。更新后执行构建和浏览器检查。

OCR 脚本把每个物理页写成一张图像和一份 UTF-8 JSON，保留文本、识别框、置信度及原书摘要。再次执行会核对来源、模型设置和图像摘要，接着处理缺失或损坏的页。用 `--first`、`--last` 和独立的 `--output` 可单独试跑一段。

书中正文的 PDF 物理页等于印刷页加 15。封面、前言、目录和封底用物理页定位。目录校订底稿和正文抽样均绑定原书的 SHA-256。文字识别误差仍可出现在英文字母、数字、希腊字母、表格和公式中。涉及计算和出题时应核对对应扫描页。重新提取后，维护者还可在本机查看[校订目录](.cache/chapters/TOC.md)、[表格索引](.cache/chapters/TABLES.md)和 [OCR 核验结果](.cache/chapters/ocr-quality.json)。
