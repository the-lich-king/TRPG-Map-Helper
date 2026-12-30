# TRPG Map Studio — 通用动态探索地图工具（v1.1.1）

面向跑团主持人（KP / DM）的通用地图渐进开放工具。支持网页本地运行与跨平台 Electron 桌面端打包。

## 常用命令

```bash
npm install          # 安装依赖
npm run dev          # 网页开发模式（内置本地文件接口）
npm run build        # 编译前端静态产物到 dist/
npm start            # 本地生产模式启动（http://127.0.0.1:4173）
npm run electron:start  # 直接以桌面窗口启动预览
npm run dist:win     # 打包 Windows 安装包到 release/
npm run dist:mac     # 打包 macOS .dmg（需在 macOS 或 GitHub Actions 运行）
npm run dist:linux   # 打包 Linux .AppImage（需在 Linux 或 GitHub Actions 运行）
```

## 本地固定存档位置（网页版与桌面端共用）

- **Windows**：`%APPDATA%\trpg-map-studio\maps-store.json`
- **macOS**：`~/Library/Application Support/trpg-map-studio/maps-store.json`
- **Linux**：`$XDG_CONFIG_HOME/trpg-map-studio/maps-store.json`（默认 `~/.config/trpg-map-studio/maps-store.json`）

## 核心功能（v1.0）

- **可折叠「我的地图」与地图册系统**：按模组归类管理地图，未指定归属的自动放入「默认地图册」，支持拖拽或按钮跨地图册移动。
- **固定本地存档 + 路径引用底图**：不拷贝原图，原图移动或改名时自动弹窗提示【跳过】/【选择】，跳过后列表置灰，点击再次弹窗重连；并支持手动导出/导入 JSON 配置。
- **地图与图例样式**：右侧独立可折叠「样式与图例」面板（彻底释放左侧地点列表空间），支持图例开关、8 方位位置切换（上下左右与四角）、大/中/小三档字号、不透明度滑块、连续顺排编号（隐藏空号）、4 套标点与图例配色风格（羊皮 / 朱红 / 青墨 / 暗夜）。
- **网站三套界面主题**：顶栏一键切换「质感 / 清透 / 黑夜」。
- **原图格式自适应导出**：按底图原生分辨率自动匹配 JPG / PNG / WebP 格式导出。
