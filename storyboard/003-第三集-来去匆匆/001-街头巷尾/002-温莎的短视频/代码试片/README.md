# 第三集第 1 场《长牛慢牛》代码试片

沿用[分镜总表](../../../README.md)的 14 秒时间轴，24 fps，3840×2160。未改剧本、原图、各段分镜及采用状态。程序按 UHD 逐帧合成。006–008 的 4K 源图经过 MetalFX 空间放大，原始尺寸和生成渠道见[生图记录](../生图.md)。

| 场内时间 | 素材与动作 |
| --- | --- |
| 0–4 秒 | 复用 001-序幕 的 index-片名动效预览.mp4，保留金属音和淡黑。 |
| 4–9 秒 | 006。手臂以桌面为支点，按音节点头、眨眼、开合喙，行情红线向右上延伸。 |
| 9–11 秒 | 007。回放同一节目，退到肩后，进度条推进，互动数字跳两次。 |
| 11–14 秒 | 008。匹配切到另一双手，拉焦到獾和松鼠，街声上来，接第 2 场。 |

本版用原图分层、局部深度投影、关节动画与光圈采样。头部转动范围受原机位限制，喙部和羽毛边缘有补景。街坊动作按收步交谈处理，没有完整步行周期。互动数字是演示值。温莎使用本地 Kokoro 1.1 普通话男声 zm_069 临时试配。街声含第二集素材和合成群杂，详见 sound/mix.py。播放器文字属于画面，无字幕。

## 复现

在项目根目录运行。需要 Apple Silicon Mac、Swift、Metal、Node.js、FFmpeg 和带 libx264 的编码器。构建默认复用 sound 下的 FLAC 和本地缓存的街景后层，临时文件保存在 .kacha/tmp/windsor。首次运行可按以下命令准备依赖。

```sh
W=.kacha/tmp/windsor
C=storyboard/003-第三集-来去匆匆/001-街头巷尾/002-温莎的短视频/代码试片
mkdir -p "$W/street"
npm install --prefix "$W" @napi-rs/canvas@1.2.1
python3 -m venv "$W/street/.venv"
"$W/street/.venv/bin/python" -m pip install numpy opencv-python-headless
node "$C/build.cjs" --street
```

已有街景缓存时只需运行 `node "$C/build.cjs"`。重做 008 后景时带上 `--street`。同名试片会重新输出。调整声线与节奏时同步检查 shot.metal 的 speech、点头和回放时钟。

- 整场输出到 dist/scripts/003-第三集-来去匆匆/index-第01场-长牛慢牛-代码试片-4k.mp4。
- 手机段输出到 dist/storyboard/003-第三集-来去匆匆/001-街头巷尾/002-温莎的短视频/index-代码试片-4k.mp4。
