# 拾光相册 · Shiguang

把手机照片复制到自己的电脑，按画面、日期、文字和人物找回它们，再把选片做成画册、短片或三维展览。

**只需分享 [拾光相册首页](https://rhr-jz.github.io/shiguang-album/)。** 点「用示例做彩虹」，等 20 张风景照完成取色，点「导出 PNG」即可保存第一幅作品。也可点「选择我的照片」。无需登录或安装模型，临时图库请在刷新或关闭前导出。

网站提供[功能一览](https://rhr-jz.github.io/shiguang-album/#features)、[使用指南](https://rhr-jz.github.io/shiguang-album/#guide)、[设备推荐与下载](https://rhr-jz.github.io/shiguang-album/#download)和[可搜索的 48 条 AI 提示词](https://rhr-jz.github.io/shiguang-album/#prompts)。手机优先用网页。电脑按浏览器提供的系统和处理器信息推荐，信息不足时可手动选版。首页分享只包含网站地址。

[好友测试步骤](TESTING.md) · [提示词全文](PROMPTS.md) · [连接自己的本地 AI](LOCAL_AI.md) · [测试记录](https://github.com/rhr-jz/shiguang-album/blob/main/VALIDATION.md) · [提交反馈](https://github.com/rhr-jz/shiguang-album/issues/new?template=testing.yml)

[体验网页版](https://rhr-jz.github.io/shiguang-album/)　·　[下载 Windows x64 测试版](https://github.com/rhr-jz/shiguang-album/releases/download/v0.3.0/Shiguang-Windows-x64.zip)　·　[版本记录](https://github.com/rhr-jz/shiguang-album/releases)

![拾光相册示例图库](preview.jpg)

## 选择适合你的版本

[五分钟真机测试与排障](TESTING.md)　·　[通用离线版](https://github.com/rhr-jz/shiguang-album/releases/download/v0.3.0/Shiguang-Offline.zip)　·　[全部桌面版本](https://github.com/rhr-jz/shiguang-album/releases/tag/v0.3.0)

通用离线版解压后双击 Shiguang.html，适合新版浏览器，不需要安装 Python、登录或联网。Windows x64 完整版附带本地智能索引运行环境。macOS 和 Linux 轻量版支持本地持久化、按内容去重和已挂载的相机目录。所有桌面版均可选接本机聊天模型排片。操作系统阻止未签名程序运行时，请选通用离线版。

## 从选片到第一幅作品

用自己的照片时，打开普通图库，点「选择」，勾选照片，点底部「创作」。先试 4 至 12 张。工坊每批最多 2,048 张可预览的普通照片，自动排除私密、收起、视频和 RAW。每次只在当前页面制作，关窗前导出。

| 作品 | 做法 | 结果 |
| --- | --- | --- |
| 七彩虹图 | 每张缩略图采样 32 × 32 像素，去掉透明、暗部和近灰色，用色相分七组 | 1800 × 1250 PNG。色带有基础宽度，额外宽度随有效像素比例变化，缺色用灰线表示 |
| 一线光 | 按记录时间，每张预览取正中一列。移动指针或滑块，点小图查看来源 | PNG 的宽度等于张数，高为 560 像素。少量选片导出会很窄 |
| 像素墙 | 按时间从左至右无缝排版，居中裁切 | 1080 × 1920 PNG，含真实画面，请审查后再分享 |
| 本地 AI 排片 | 每次选 1 至 24 张，交换编号、平均色、画幅和可选年月 | 查看建议，决定是否导出方案或新的排片墙。不会自动写回图库 |

「七彩虹图」比较选片的彩色像素。「记忆展馆 → 一年的颜色」从每天的照片选出代表色。工坊使用缩略图，时间可能来自文件名或文件时间，不能替代原件归档、精确的色彩测量或日期核实。

## 第一次用手机测试

1. 在 Windows 电脑上解压完整压缩包，双击 `Shiguang.exe`。保留程序窗口，浏览器会自动打开这台电脑的图库。测试版未做代码签名。
2. 使用能传数据的线连接并解锁手机。Android 选择「文件传输 / MTP」，iPhone 选择「信任」并允许访问照片。先确认 Windows 资源管理器能看见本地原件。云端占位文件需先下载。
3. 点左下方「连接手机」，勾选要复制的目录。先勾选一个来源并点「试读 1 项」，确认临时副本已清理。再导入前 20 项，最后按需选择「所选目录全部内容」。导入时保持解锁。移动端浏览器的入口位于菜单中。
4. 打开照片，试试收藏、置顶、写备注、搜索、找相似和批量导出。在「图库管理 → 本地智能索引」中可选择文字识别、画面搜索或人物分组。
5. 确认「核对原件完整性」通过，并另做一份独立备份。核对只能检验已经复制的文件。请勿据此删除手机原件。

USB 导入通过 Windows Shell 读取系统暴露的 DCIM、Pictures、Movies 等目录。iPhone 仅适用于 Windows 能读取的相册目录，不读取 iCloud。若没有列出设备，可改用系统照片应用导入，再在拾光里选文件夹。连接步骤见 [Android 文件传输](https://support.google.com/android/answer/9064445) 和 [Apple 导入指南](https://support.apple.com/zh-cn/120267)。已用一台实体手机在 Windows 验证目录枚举、单项复制、预览、重复导入和完整性检查。品牌和平台覆盖范围有限，无法保证每部手机都通过 USB 直接读取。

## 选择运行方式

| 功能 | 网页 | Windows 程序 |
|---|---|---|
| 本地文件、多选、文件夹、拖放 | 支持，浏览器内单文件上限 512 MB | 支持 |
| USB 设备目录枚举和复制 | 需启动 Windows 版 | 支持系统可见目录 |
| 数据存储 | 默认临时，网页版可选 IndexedDB | SQLite、原件和预览文件 |
| 时间、备注、专题、收起、私密分区、导出 | 支持 | 支持 |
| 文字与相似搜索 | 文件信息、备注、缩略图相似度 | 另有本地 OCR 与中文图文向量 |
| 人物与同框 | 手工标注 | 另有本地分组、命名、移组和忽略 |
| 照片与视频 | 解码取决于浏览器 | 另有 HEIC 解码、视频首帧和 RAW 原件归档 |
| 十种回忆作品 | 支持 | 支持 |
| 创作工坊和排片 JSON | 支持 | 支持 |
| 自有聊天模型 | 手动复制与导入 | 可选直连本机 Ollama 或 LM Studio |

网页、离线文件和桌面图库互相独立。示例图库使用 20 张可公开展示的照片和虚构的日期、坐标，不会混入真实导入。网页默认只保留当前页面的临时图库。要找回旧浏览器图库或主动保存新文件，请点「切换图库 → 浏览器保存」。开启保存后，清除网站数据、隐私模式结束或浏览器回收空间可能导致丢失。GitHub Pages 同一域名下的页面共享浏览器存储权限。敏感资料请优先使用可信电脑上的离线版本。

原片均按内容摘要去重。遇到同名不同内容会保留两个原件。中断后重新选择目录会重新传输、校验并跳过已入库内容，没有字节级断点续传。程序不会写回手机收藏、移动或删除手机文件。浏览器批量 ZIP 建议分批，当前限制 700 MB，单个大文件可在详情下载。视频播放受浏览器编码支持限制。不可解码的格式可能只显示原件入口。文件名或文件时间推断的日期会在详情标明。

## 从管理到创作

- 输入文字查日期、设备、文件名、地点、备注或识别结果。点「筛选」限定日期、相机、收藏，或在已建索引时输入中文画面描述和排除词。相似度排序不保证识别正确。
- 选择照片后，可存入固定专题、导出原件和 CSV、滑动对照、放映或制作离线画册。未选照片时保存专题会记录筛选条件。每日精选按置顶、收藏和像素数自动挑选，每天一张。
- 人生地图使用本地坐标和 Natural Earth 离线底图，点地图上的缩略图可查看附近照片。无坐标照片可在「未定位」中查看，填写地点文字只用于搜索。
- 我的四季根据照片方向调整排版。点箭头换片、点序号选择文件、点画面看大图。默认「完整显示」，可选择「铺满画框」居中裁切。保存选片会记住显示方式，导出四联图会沿用预览取景。
- 时间折叠包含滑杆和叠放。一年的颜色支持日历与 PNG。被遗忘的一天支持抽取和手记。
- 人生摄影展可调序、写展签。记忆放映机可收藏片单并导出无声 WebM。重返现场可制作复拍卡。家庭时光机按人物名筛同框照。三维美术馆可用 WASD、方向键、触屏和点地移动，手动选片最多 24 幅。
- 这是独立的公开测试版。原个人站点的云同步、远程家庭邀请、个人旧作、精细地理瓦片、自动几何配准、复杂的选片模型、视频剪辑与 MP4 导出未移植。人物校对没有完整的审计与撤销历史。RAW 目前独立归档，不自动配对或替代 JPEG。

## AI 与分享隐私

基础功能和三项工坊制图不需要 AI。内置索引处理照片内容，外接聊天模型处理选片描述。两者单独启用，互不依赖。对外提供的输入输出格式、离线排序示例和直连限制见 [本地 AI 指南](LOCAL_AI.md)。连接本机服务前确认服务本身不转发到云端，模型可能生成错误方案，先检查再使用。

所有基础操作都不要求 API 密钥。Windows 完整版中 OCR、中文画面搜索和人物分组均需分别确认，任务只处理当前可见照片与视频预览，不自动扫描手机，也不常驻监控新增文件。图片向量、文字和人脸特征属于本机的衍生数据。首次缺少模型时会提示来源与大小，只有明确同意后才联网下载，模型校验失败会停止。可在图库管理中清除 AI 索引与分组。此操作不会清除已导出的副本、备份或缓存的模型文件。清除后不会继续后台分析。

「导出分享副本」会重新编码静态照片，使用编号并去除原有 EXIF、GPS、备注与文件名。它不遮挡画面中的人脸、证件和屏幕信息。分享前请自行审查。需要保留完整元数据时请用原件导出。

## 保管你的资料

macOS 和 Linux 默认保存在 `~/ShiguangAlbum`。Windows 默认保存在 `%LOCALAPPDATA%\ShiguangAlbum`。程序和资料库分开，更新时可以更换程序目录。大图库可从启动时指定其他磁盘，例如 `Shiguang.exe --data "D:\MyGallery"`。请固定使用同一路径。退出程序后复制整个资料库目录可备份原件、预览、标记、人物特征、作品和模型。恢复时从备份的完整副本启动。不要同时打开同一资料库的多个进程。

「图库管理」里的 JSON 仅用于恢复普通可见照片的整理记录，含手记和展馆设置，可能含姓名等敏感信息。恢复前先导入同一批原件，只使用自己生成的文件。收起和私密是显示分区，不提供加密。收起或转私密时清除该媒体的自动识别结果，其他照片的分组、人工命名、已有导出和作品记录仍可能包含关联信息。仅在可信电脑上使用，不转发启动地址与端口。导出的原片可携带完整 EXIF、坐标及个人信息。

程序只监听 `127.0.0.1`，使用一次性随机会话入口、同源检查和本机 Cookie。导入、检索、制作作品不向相册服务上传照片。首次启用画面或人脸分析会分别从 Hugging Face 或 GitHub 下载模型，并验证 SHA-256。文字识别随桌面版提供。模型链接和摘要见 [intelligence.py](app/intelligence.py)。也可将对应文件按列表里的短文件名预放在资料库的 `models` 目录。请自行核对模型授权，取得相应同意后再处理他人影像。

## 从旧拾光迁移标记

可选的 [迁移脚本](scripts/legacy.py) 只匹配已经在新库导入且摘要相同的普通可见照片。它以只读方式打开旧库，保留新库已有的标记和索引，补充收藏、置顶、备注及兼容的向量、OCR。不会复制原片、处理旧私密分区或连接旧网站。请在备份后关闭程序，先预检。示例中的路径需要换成你自己的目录。

```powershell
python scripts/legacy.py "D:\OldAlbum\library"
python scripts/legacy.py "D:\OldAlbum\library" --apply
```

## 开发与测试

使用 Python 3.12 和 Windows x64。源代码和模型分开，静态目录可以直接托管到 HTTPS 站点。网页使用相对路径，不需要 Node 构建。

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe start.py
.venv\Scripts\python.exe -m unittest discover -s tests -v
.venv\Scripts\python.exe -m pip install pyinstaller==6.22.3
.\scripts\build.ps1 -Python .venv\Scripts\python.exe
```

可使用 `python -m http.server 8000 --bind 127.0.0.1 --directory docs` 预览纯网页。另装 Playwright Python 包与 Edge 后，在新建的测试资料库或静态预览上运行 `python tests/web.py http://127.0.0.1:8000/`。测试会写入样本、切换私密状态并检查 ZIP，禁止对日常图库执行。

运行 `python tests/portal.py http://127.0.0.1:8000/` 测试网站首页、导航、设备推荐、下载选择、提示词和导入后返回。修改 `PROMPTS.md` 后运行 `python scripts/prompt_page.py` 生成站内数据和兼容旧链接的页面。修改站点文案后可安装 fonttools 并执行 `python scripts/site_font.py` 更新网页字体子集，动态文字仍可用随附完整字体。

核心模块为 `app/phone.ps1` 与 `phone.py` 的设备桥、`library.py` 的原件库、`intelligence.py` 的本机推理和 `server.py` 的回环服务。前端通过 `docs/store.js` 切换 IndexedDB 与本机服务。生产网站只发布 `docs/`，不把整个项目或任何用户数据目录用作网站根目录。

轻量版使用 `requirements-core.txt`，在干净的 Python 3.12 虚拟环境里安装依赖和 PyInstaller 后运行 `bash scripts/build-core.sh`。脚本会用模拟资料库对产物进行离线启动、权限、导入、去重和导出检查。Mac 和 Linux 的 USB 功能依赖操作系统挂载。Windows 版另经系统 WPD 接口读取。

`python scripts/offline.py` 使用 esbuild 0.28.2 生成单页版，支持用 `--esbuild` 指定二进制文件路径。离线包内嵌字体、地图、示例和脚本，浏览器仅可读取本地资源。浏览器测试可指定环境变量 `ENGINE=firefox` 或 `ENGINE=webkit`。

## 第三方资源

- [示例图片和原始链接](docs/demo/credits.txt) 来自 [Unsplash](https://unsplash.com/license)，只作演示用途，拍摄地点与日期并非真实标注。
- 霞鹜文楷 GB 屏幕阅读版随 [OFL](docs/font/OFL.txt) 提供。Three.js、exifr、fflate 与 Lucide 的许可见 [vendor](docs/vendor)。粗底图来自 [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/)。
- Windows 压缩包的 licenses 目录汇集 Python 及随包依赖的许可。可选模型为 [Chinese-CLIP](https://huggingface.co/Xenova/chinese-clip-vit-base-patch16)、[YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) 和 [SFace](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface)。OCR 使用 [RapidOCR](https://github.com/RapidAI/RapidOCR)。
