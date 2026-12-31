# 在自己的电脑上用 AI 排片

[打开拾光](https://rhr-jz.github.io/shiguang-album/) · [版本下载](https://github.com/rhr-jz/shiguang-album/releases/tag/v0.3.0) · [48 条提示词](PROMPTS.md) · [测试指南](TESTING.md)

## 从四张图开始

1. 用示例图库点「选择」，勾选四张照片，点底部「创作 → 本地 AI」。直接点侧栏「创作工坊」可以试用全部 20 张示例。每批排片 1 至 24 张。
2. 看左边色卡。每张自动生成一个编号，按时间从早到晚。模型默认只读编号、平均色与横竖幅。需要看年月变化时，主动勾选「附带年月」。文件时间有时只是复制时间。
3. 选择「从暖到冷」「对比与呼应」或「时间回顾」。先试第一种。改变目标或年月选项会更新批号，需重新复制。
4. 按下面任意一种方式取得建议。检查标题、理由、编号顺序和画面。满意后点「导出排片墙」或「保存方案」。原图、备注、专题和收藏均不会被改写。
5. 关窗前导出想要的结果。批号只属于当前这一次选片。保存方案和选片 JSON 便于留档，不保存原图映射，也不能跨次自动重建图库。

## 方式一　在任何版本中手动交给本地模型

点「复制提示词」，把内容粘贴到自己电脑上**明确使用本地权重**的模型聊天窗口。若浏览器不允许复制，可展开「查看提示词与发送内容」手动复制。把返回的纯 JSON 粘贴到「粘贴或导入排片 JSON」，点「预览方案」。这条路径适合网页版、离线版、开启了 API 密钥验证的服务和自定义端口。

如果想让本地视觉模型看照片，先核查「导出分享副本」生成的画面，按需要遮挡人脸、证件或屏幕，再另行选取副本。分享副本带有实际画面，模型可能留存历史。网页和工坊本身不会把图像发给排片模型。

## 方式二　从桌面程序连接本机服务

桌面版在 Windows、macOS 和 Linux 上都能用这个功能。只支持下面两个默认回环端口。无需修改拾光的启动链接，无需把图库目录交给模型，无需开放局域网或浏览器跨域访问。

| 服务 | 准备 | 连接 |
| --- | --- | --- |
| [Ollama](https://docs.ollama.com/api/openai-compatibility) | 安装后准备一个已下载的本地聊天模型。用 `ollama list` 检查。按[官方本地运行说明](https://docs.ollama.com/faq)设置 `OLLAMA_NO_CLOUD=1` 后重启服务。模型下载需要联网 | 选 Ollama，默认 `127.0.0.1:11434` |
| [LM Studio](https://lmstudio.ai/docs/developer/openai-compat/chat-completions) | 先加载兼容[结构化输出](https://lmstudio.ai/docs/developer/openai-compat/structured-output)的本地聊天模型，在开发者页面启动服务。保持[局域网共享关闭](https://lmstudio.ai/docs/developer/core/server/settings)。已启用鉴权时使用方式一 | 选 LM Studio，默认 `127.0.0.1:1234` |

- 点「读取本机模型」才会请求模型名称。选择已加载的聊天模型，避免选嵌入模型。点「确认仅发送描述」才会传送这次的色卡数据和内置任务。外部聊天模型与拾光内置的 OCR、人物分组和画面搜索相互独立。
- 服务只接受预设的回环目标，不读取系统代理，不跟随重定向，不转发相册 Cookie。只列出本机服务报告的可用模型，过滤明显的云模型标记。拾光无法证明第三方服务始终离线。首次请用示例图库，必要时在模型准备好后断网测试。请勿转发程序启动链接或数据库。
- 本机服务可能记录提示词、模型名与响应。不要把选片包粘贴到不信任的聊天产品。即使不含原片，色彩顺序和可选月份仍可能构成个人信息。清除内置 AI 索引不能清除第三方聊天历史。
- 「无法连接」时检查服务是否启动，是否使用默认端口。返回 401 时保留鉴权，改用手动方式。模型只输出说明、编号重复、等待超过 90 秒时，减少到四张，换支持结构化输出的非推理模型，或手工调整 JSON。小模型的审美和排片理由需要本人核对。

## 给本地智能体的文件接口

本接口只交换声明式 JSON，不需要相册登录凭据。**请把选片包放在一个单独的目录里，只授权智能体读取这一个文件和写入新结果。** 不要把图库、启动 URL、手机目录或个人资料库开放给第三方。已导出的批号不授予任何访问权限。

### 输入　Shiguang-selection.json

```json
{
  "version": "shiguang.selection.v1",
  "batch": "123456abcdef",
  "frames": [
    {"id": "P01", "color": "#D09A67", "shape": "horizontal"},
    {"id": "P02", "color": "#79A6A7", "shape": "vertical"},
    {"id": "P03", "color": "#374E84", "shape": "square"}
  ]
}
```

`batch` 为 12 位小写十六进制的临时批号。`frames` 为 1 至 24 张，按顺序编号 `P01` 到 `P24`。`color` 是缩略图抽样得到的 RGB 均值。`shape` 表示横幅、竖幅、方形。唯一允许的附加字段是每帧的 `month`，格式 `YYYY-MM`。文件不包含文件路径、原名、内容指纹、图片字节、经纬度、OCR、人物、人脸特征或备注。未选择、视频、RAW、私密、收起和无法解码的项目不参与。

### 输出　Shiguang-plan.json

```json
{
  "version": "shiguang.plan.v1",
  "batch": "123456abcdef",
  "title": "暖光入海",
  "order": ["P01", "P02", "P03"],
  "reason": "暖棕开场，经浅青过渡到深蓝，最后以方幅收束。"
}
```

只允许上述五个字段。批号必须与当前输入一致，展名 1 至 48 字、理由 1 至 500 字、编号非空且不重复，可选子集。示例批号无法用来操作别人的照片。导入时不执行命令、不解释 HTML、不自动写回。选片变化、取消或关闭后重新生成。

### Python 命令行

[下载独立脚本](https://raw.githubusercontent.com/rhr-jz/shiguang-album/v0.3.0/app/director.py) 或使用源码中的 `app/director.py`。只依赖 Python 3.10 及以上标准库。把脚本、这次导出的选片包放在同一目录，打开终端。Mac 和 Linux 可把 `python` 换成 `python3`。

```shell
python -X utf8 director.py --input Shiguang-selection.json
python -X utf8 director.py --provider ollama
python -X utf8 director.py --provider ollama --model "把这里换成本地模型名称" --goal spectrum --input Shiguang-selection.json --send-local --output plan.json
```

第一条只校验格式。第二条查询名称。第三条经过显式授权连接本机，并新建结果文件。`--provider` 也可用 `lmstudio`，`--goal` 支持 `spectrum`、`contrast`、`diary`。已有输出文件不会被覆盖。把 `plan.json` 导入**仍然打开的同批工坊**。不想连接模型时，可直接编写读取色值、按色相排序的程序，参见[离线示例](scripts/color_order.py)。

### 给编程助手的优化任务

```text
读取当前目录唯一授权的 Shiguang-selection.json。严守 LOCAL_AI.md 输入输出约定。只允许在本目录新建 plan.json，禁止联网、读取其他目录或改写输入。先用 HSV 色相做基准排序，低饱和色单列，再比较相邻颜色距离和画幅节奏，生成温暖起始、冷色结尾的一版。说明改动依据，检查 order 无重复、没有新编号，保持 batch 原样。未提供原图，不得推断地点、人物和事件。只输出符合约定的方案。缺少输入时停止。
```

桌面版内部的 `POST /api/studio/models` 和 `POST /api/studio/plan` 由本机页面在同源会话内使用。前者需要 provider 和本次 consent，后者另需 model、goal、selection。外部工具请使用上面的文件协议或独立脚本，不需要提取会话、关闭保护或暴露端口。
