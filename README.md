# BNU 收藏课程实时课表

北京师范大学「本研一体化教务管理系统」的选课页面增强：把你收藏的课程汇总成一张周课表，并在收藏/取消收藏时自动更新。

![收藏课表预览（合成演示数据）](docs/preview.png)

> 预览图使用虚构的演示课程、教师和教室，不包含任何真实用户信息。

## 功能

- **实时同步**：在「选择收藏课程」里收藏或取消收藏后，课表自动更新，并弹出“已同步 · 新增/移除「课程名」”提示。
- **周课表**：按周一到周五（有周末课时自动出现周六/周日）× 第 1–12 节渲染；连堂课自动合并卡片高度，同一门课的多个时段共用同一种颜色。
- **按周筛选**：可以只看某一教学周有课的时段，没课的周次自动隐藏。
- **不排时间的课程**：单独列在课表下方，不占用网格。
- **收藏清单**：可在「周课表 / 收藏清单」之间切换，查看学分、学时、班级、教师、各时段的周次和地点；点击课表卡片可跳转到对应清单项。
- **统计**：已收藏门数、总学分、排入课表门数、时间冲突数（同一天、节次重叠且周次有交集才算冲突）。
- **不挡操作**：面板默认停靠左侧，让出表格右侧的「收藏状态 / 操作」列；可一键切换到右侧，或最小化成左下角的小胶囊（收起后仍在后台同步）。

## 安装与使用

### 方式一：Edge / Chrome 扩展（推荐，长期生效）

1. 下载本仓库（`Code → Download ZIP`）并解压，或 `git clone`。
2. 打开 `edge://extensions/`（Chrome 用 `chrome://extensions/`），打开右上角的「开发人员模式」。
3. 点击「加载解压缩的扩展」，选择本仓库中的 `extension` 文件夹。
4. 打开或刷新选课页面：`https://ss.bnu.edu.cn/www/dd/home/index/zy_xsxk_xkym?...`（即「选课 → 选择收藏课程」所在页面）。
5. 页面左侧会出现「收藏课表」面板；之后新开的标签页、刷新、重开浏览器都会自动生效。

> `extension/timetable.js` 是根目录 `timetable.js` 的副本，修改时请同步两份。

### 方式二：CDP 临时注入（开发调试）

前提：Windows、已安装 Python 3 和 Playwright。

```powershell
pip install -r requirements.txt
```

在仓库根目录启动一个使用独立临时配置的 Edge：

```powershell
$edge = Join-Path ${env:ProgramFiles(x86)} "Microsoft\Edge\Application\msedge.exe"
Start-Process $edge -ArgumentList @(
  "--remote-debugging-port=9225",
  "--remote-allow-origins=*",
  "--user-data-dir=.edge-debug-profile",
  "--profile-directory=Default",
  "--no-first-run",
  "https://ss.bnu.edu.cn/www/dd/home/index/zy_xsxk_xkym"
)
```

在这个窗口里登录并进入「选择收藏课程」，然后运行：

```powershell
python inject.py
```

脚本会连接本机的 `http://127.0.0.1:9225`，把课表面板注入当前已打开的教务系统标签页。该方式重启浏览器后失效，日常使用建议用扩展；`.edge-debug-profile/` 已加入 `.gitignore`。

## 工作原理

- 读取收藏：`POST /www/zy/xsxk/sc_sclb`。返回的 `data.jhkc` 是课程列表，`data.sckcxq[jxjhid]` 存在即表示已收藏该门课程的某个教学班。
- 读取完整课表：`POST /www/zy/xsxk/xk_xklist_xq`（`xkjd=7`），按收藏的班级 `skbjdm` / `sckc` 过滤 `kclist`，用结构化的 `zcxl`（周次）、`jcxl`（节次）、`zj`（星期）生成课表。
  - 注意：收藏列表接口返回的 `cdmc` 摘要通常只显示第一段上课时间；同一门课一周有多个上课时段时，必须按班级再拉一次详情才能完整落格。
- 实时性：在子 iframe 中挂钩 `XMLHttpRequest`，当页面调用 `sc_sckc` / `sc_sclb` 时立即通知顶层刷新；同时每 1 秒轮询一次作为兜底。页面不可见时暂停轮询。
- 所有请求都使用页面自身的同源登录 Cookie，不读取、不保存、不外传账号密码；课程颜色映射仅保存在浏览器本地 `localStorage`。

## 文件结构

```
.
├── timetable.js              # 完整脚本：样式、数据拉取、解析与渲染
├── inject.py                 # 通过 CDP 将脚本注入已打开的页面（开发调试）
├── requirements.txt
├── extension/
│   ├── manifest.json         # Manifest V3，world: "MAIN"，all_frames
│   └── timetable.js          # 与根目录 timetable.js 相同
└── docs/
    └── preview.png           # 合成演示数据截图
```

## 已知限制

- 仅适用于 `ss.bnu.edu.cn` 上使用 `/www/zy/xsxk/...` 接口的本研一体化教务系统。学校更新页面或接口后可能需要同步调整。
- 需要先登录并处于对应的选课页面（URL 中带有 `pcid`、`xn`、`xqm`）。
- 课表中的“时间冲突”只做同日、节次重叠且周次有交集的静态提示，不代表选课系统的正式冲突校验结果。
- 请合理使用，遵守学校教务系统的相关规定。

## License

[MIT](LICENSE)
