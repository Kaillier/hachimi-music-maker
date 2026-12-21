# Hachimi Local Studio

本地哈基米音乐改编工作室。导入歌曲后，在本机通过 **Demucs** 分离人声与伴奏、**Vocal2Midi** 自动转谱并保留音高曲线，在网页端逐字编排或一键循环后，由 **OpenUtau（WORLDLINE-R）** 原生渲染导出成品 WAV。

> **分支说明**：`main` 分支包含成熟稳定的人声歌曲改编流程与「工程广场」（支持分享、筛选、下载 MIDI/USTX，以及直接导入 USTX）；`dev` 分支额外包含实验性的纯音乐自动转录与分段选轨工作台（MuScriptor，多乐器自动扒谱效果仍在改进中）。

---

## 一、配置方法

### 面向普通用户：一键整合包（推荐）

面向大众发布的网盘一键整合包已预置运行环境、模型权重与预编译组件。解压后**直接双击 `start_website.bat`**，等待浏览器自动打开 <http://127.0.0.1:4175> 即可使用，无需手动配置开发环境。

> 打包或移动项目时，如果已配置好 `backend/runtime/demucs/huggingface`，可直接一并复制到另一台电脑相同位置复用模型权重，免去重复下载。

---

### 从源码配置（面向开发者）

源码仓库提供网页前端、Node 本地服务、Python 流水线脚本、C# 桥接源码以及现用声库（基础音效位于 `audio/`，扩展音效位于 `voicebanks/selected/`），大体积运行环境与模型权重未提交到 Git，需自行在本机准备：

#### 1. 基础环境
* Windows x64
* **Node.js**（用于网页构建与本地服务）
* **64 位 Python `3.10–3.14`**（用于安装 Demucs 独立环境）
* **.NET 8 SDK**（用于构建 `openutau-native` 桥接）
* **Git**（用于拉取固定版本的 OpenUtau 与可选 LDDC 源码）

#### 2. 放置 Vocal2Midi 便携环境（必需）
从 [Vocal2Midi](https://github.com/Xiantaidu/Vocal2Midi) 获取 Windows 便携环境并放在项目根目录的 `Vocal2Midi/`（需包含 `Vocal2Midi/python/python.exe`、`ffmpeg.exe` 与所需模型）。
中文转写使用 Vocal2Midi 当前保存的 Qwen3-ASR / TiFA / GAME / RMVPE 设置，需要 DirectML 可用；其他语言是否可用取决于已安装的 Vocal2Midi 语言依赖。

#### 3. 获取 OpenUtau 源码并构建原生桥接（必需）
```powershell
git clone https://github.com/openutau/OpenUtau.git backend/runtime/openutau-source
git -C backend/runtime/openutau-source checkout a60ca5830b9064556157245d4bf8f5920d93e5f8
dotnet build backend/runtime/openutau-native/Hachimi.OpenUtau.Native.csproj -c Release
```

#### 4. 配置 Demucs 分轨环境与 HTDemucs 权重（必需）
双击 `setup_demucs.bat`，或在命令行运行：
```powershell
# 默认 CPU
.\setup_demucs.bat

# 配有支持 CUDA 的 NVIDIA 显卡时使用 CUDA 加速
.\setup_demucs.bat -UseCuda
```
脚本会创建独立虚拟环境 `backend/runtime/demucs/venv` 并下载固定版本的 HTDemucs 权重至 `backend/runtime/demucs/huggingface`。如已复制校验通过的模型缓存目录到该位置，脚本会自动复用。

默认路径可通过环境变量覆盖：
* `HACHIMI_DEMUCS_PYTHON`：自定义 Demucs Python 可执行文件路径
* `HACHIMI_DEMUCS_CACHE`：自定义 HuggingFace 模型缓存目录

#### 5. 配置 LDDC 参考歌词依赖（可选）
用于导入歌曲时自动查找纯文本参考歌词（不启动桌面程序、不发送音频、不使用时间戳）。未配置时 Vocal2Midi 仍会自动识别歌词。
```powershell
git clone --depth 1 --branch v0.9.2 https://github.com/chenmozhijin/LDDC.git backend/runtime/lddc-source
Vocal2Midi/python/python.exe -m pip install --target backend/runtime/lddc-python -r backend/runtime/lddc-source/requirements.txt socksio
```
网页默认让 LDDC 子进程直连；如需继承系统代理环境变量，可设置 `HACHIMI_LDDC_USE_PROXY=1`。

#### 6. 配置 MuScriptor 纯音乐转录（仅 `dev` 分支，可选）
完成 Demucs 配置后运行 `setup_muscriptor.bat`，并将本机已有的 MuScriptor `model.safetensors` 与 `config.json` 放在项目根目录（或通过环境变量 `HACHIMI_MUSCRIPTOR_MODEL` 指定路径）。

---

## 二、使用方法

### 1. 启动工作室
配置完成后双击 **`start_website.bat`**（首次启动如缺少前端图标构建文件会自动执行 `npm install` 与 `npm run build`），或在项目根目录执行：
```powershell
node website/serve.mjs 4175
```
随后在浏览器打开 <http://127.0.0.1:4175>。

### 2. 人声歌曲改编（推荐主流程）
1. 在「生成工程」（`/generate`）选择或拖入歌曲文件（MP3、WAV、FLAC 等），选择演唱语言；可选上传 LRC / UTF-8 TXT 参考歌词，或允许 LDDC 按元数据联网查找纯文本歌词。
2. 等待本机依次完成 Demucs 分轨、Vocal2Midi 转谱和 USTX 索引，完成后自动进入「歌词编排」（`/arrange`）。
   * 顶部提供「USTX 工程」下载和「纯人声」试听。
   * 「生成工程」页保留完整生成记录与任务日志，刷新网页不会丢失后端任务。
3. 在「歌词编排」中逐段选择音效并试听：
   * 支持逐字点击现用声库（哈、基、米、曼、波、叮咚鸡、大狗叫、奶龙等 15 套音效组），填满当前段后可试听并确认进入下一段，也可标记整段或单个字保留原唱。
   * 全部确认后可「整首试听」并「导出 WAV」。
   * **快速一键生成**：在工程顶部选择「循环音效组」，点击「整首循环生成」，即可用所选音效组替换整首编排并导出 WAV。

### 3. 工程广场（`/square`）
用于分享、检索和下载 **MIDI（`.mid` / `.midi`）** 与 **USTX（`.ustx`）** 曲谱文件（单文件上限 16 MiB），支持填写作者署名、选择「纯音乐」或「有人声」分类并组合筛选。
* **USTX**：点击「在工作室使用」会跳转并预填到样板工具，选配伴奏即可生成样板，署名保存在 `score-credit.txt`。
* **MIDI**：主分支可下载原文件；`dev` 分支点击「在工作室使用」可直接生成分段选轨工程。
* **多人共享广场模式**：默认数据保存在本机 `backend/runtime/square/`。如需局域网/公网共享，可在服务器上运行独立广场服务（仅开放广场页面与曲谱接口，音频处理仍在各自电脑本地完成）：
  ```powershell
  $env:HACHIMI_SQUARE_HOST = '0.0.0.0'
  node website/square-server.mjs
  ```
  可用 `HACHIMI_SQUARE_PORT`（默认 `4176`）和 `HACHIMI_SQUARE_DATA` 指定端口与存储目录；其他用户在启动工作室前设置 `HACHIMI_SQUARE_URL`（如 `http://192.168.1.10:4176`）即可接入同一广场。

### 4. 更多音频工具与纯音乐（`dev`）
* 「生成工程」中的**「更多工具」**提供独立人声/伴奏分离，以及手动上传 USTX + 伴奏生成样板。
* 在 `dev` 分支勾选**「纯音乐」**导入音频或 MIDI 后，可进入主旋律工程（`/instrumental`）试听原曲和各候选音轨，按时间切分并指定每段主旋律或留白。导出按音符起音分段，保留原时序、延音与和弦。

### 5. 本地隐私说明
所有分轨、转谱、编排和渲染均在本机完成。页面中的「上传」仅发送到 `127.0.0.1` 本地服务，**不会上传你的歌曲、人声或声库到外部平台**（仅在勾选允许 LDDC 联网查找且本地无歌词时，会按歌名/歌手/时长查询纯文本歌词，不发送音频）。

---

## 三、工作原理、目录结构与验证

### 工作原理与渲染约束
* 直接调用 Vocal2Midi 官方命令行 `scripts/auto_lyric_cli.py`，输入 Demucs 分离出的人声，启用 USTX 和音高曲线输出；不再执行自定义字切分、拍子吸附或音高后处理。
* 编排单位直接读取源 USTX：一个主歌词音符及其延音属于同一单位，每 12 个单位作为回退分页，不修改谱面、时序、速度或 `PITD` 曲线。OpenUtau 原生校验可能处理 `snap_first` 控制点，次数会写入任务报告。
* 仅在主音符上替换音效别名，延音保留归属；休止后的延音使用同一音效重新起音，不延长前音符、不改变休止、不推进循环。
* 渲染时将原始 `audio/` / `voicebanks/selected/` 声库、`oto.ini`、FRQ 与元数据复制到任务副本中运行，由 OpenUtau WORLDLINE-R 合成后与伴奏混合；不会改动原始声库。

### 目录结构
```text
audio/                            五个基础原始音效及音源配置（禁止覆盖）
voicebanks/selected/              扩展梗图音效库及配置
music/                            原始歌曲与歌词
Vocal2Midi/                       已安装的便携程序、Python、模型与 ffmpeg
backend/pipeline/                 分轨、USTX 索引、渲染与纯音乐脚本
backend/runtime/demucs/           Windows Demucs 环境与 HTDemucs 模型缓存
backend/runtime/lddc-source/      可选 LDDC 源码
backend/runtime/lddc-python/      可选 LDDC 独立 Python 依赖
backend/runtime/openutau-native/  OpenUtau C# 无界面桥接
backend/runtime/openutau-source/  OpenUtau 源码依赖
backend/runtime/square/           默认本机工程广场曲谱存储
backend/runtime/web-server/       任务历史、完整 UTF-8 日志与渲染缓存
projects/v2m-<id>/                每个新生成人声工程的输入、分轨、USTX 与清单
projects/instrumental-<id>/       纯音乐主旋律工程（dev）
website/                          本地网页、服务与测试
```

### 测试与验证
```powershell
node --test website/tests/*.test.mjs
Vocal2Midi/python/python.exe -X utf8 -m unittest discover -s backend/pipeline -p "test_*.py"
dotnet build backend/runtime/openutau-native/Hachimi.OpenUtau.Native.csproj -c Release --no-restore
npm --prefix website run build
```
真实歌曲端到端检查：`node website/scripts/smoke-local.mjs`；试听/导出接口校验：`node website/scripts/verify-local.mjs`（会在本地创建测试工程与音频）。

更多网页接口细节见 [website/README.md](website/README.md)。

---

## 四、开源致谢与相关链接

本项目依赖并受益于以下优秀的开源项目与开放模型，在此向所有作者与社区致以诚挚感谢：

| 项目 / 组件 | 本项目中的用途 | 开源协议 | 链接 |
| :--- | :--- | :--- | :--- |
| **Vocal2Midi** | 端到端人声转谱（USTX + 音高曲线）与命令行推理流水线 | Apache-2.0 | <https://github.com/Xiantaidu/Vocal2Midi> |
| **OpenUtau**（含 **WORLDLINE-R**） | 原生 USTX 校验、音素处理与人声合成渲染引擎 | GPLv3 | <https://github.com/openutau/OpenUtau> |
| **Demucs / HTDemucs** | 本地人声与伴奏分离模型 | MIT | <https://github.com/adefossez/demucs> · <https://huggingface.co/adefossez/HTDemucs> |
| **LDDC** | 可选参考歌词读取与纯文本匹配（`v0.9.2`） | GPLv3 | <https://github.com/chenmozhijin/LDDC> |
| **MuScriptor**（Kyutai × Mirelo） | `dev` 分支纯音乐多乐器自动转录实验依赖 | MIT | <https://github.com/muscriptor/muscriptor> |
| **mido** | `dev` 分支 MIDI 文件读取与组装 | MIT | <https://github.com/mido/mido> |
| **NAudio** | C# 原生桥接中的 WAV 解码与混音输出 | MIT | <https://github.com/naudio/NAudio> |
| **FFmpeg** | 本地音频解码与格式转换 | LGPL / GPL | <https://ffmpeg.org/> |
| **Lucide** | 网页端界面图标库 | ISC | <https://github.com/lucide-icons/lucide> |
| **Geist Font** | 网页端拉丁字体 | SIL OFL 1.1 | <https://github.com/vercel/geist-font> |

同时感谢 **Vocal2Midi** 内部所集成的 Qwen3-ASR、TiFA、GAME、RMVPE 等上游开源模型与工具的作者，以及哈基米二创社区分享的音源与创作灵感。

> **分发与版权提醒**：如打包或二次分发包含 OpenUtau / LDDC 等 GPLv3 组件的整合包，请一并保留对应的许可证声明与源码获取链接；请勿在公开仓库或分享包中未经授权打包受版权保护的商业歌曲音频。
