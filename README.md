# Markit Editor

一个真正的 Markdown 所见即所得编辑器，基于 ProseMirror 实现。编辑区显示的是排版结果，不是原始 Markdown 文本；但文档依然可以导入 `.md`、导出 `.md`，并支持 PDF 打印导出。

## 这版实现了什么

- 所见即所得编辑：直接在排版后的文档上输入和修改
- Markdown 快捷输入：`# `、`## `、`- `、`1. `、`> `、``` ``` 会即时转换为对应结构
- 行内格式快捷输入：`**text**`、`*text*`、`` `code` `` 会转换为粗体、斜体、行内代码
- 打开 Markdown：支持导入 `.md` / `.markdown` / `.txt`
- 保存 Markdown：统一保存为 `.md`
- 导出 PDF：调用浏览器打印能力
- 草稿恢复：浏览器本地缓存当前文档
- 键盘快捷键：`Ctrl/Cmd + S / O / P / B / I`

## 技术栈

- Vite
- ProseMirror
- 原生 CSS

## 本地开发

### 1. 安装依赖

```powershell
npm install
```

如果当前 PowerShell 会话里 `npm` 不在 `PATH`，使用下面这组命令：

```powershell
$env:Path = 'C:\Program Files\nodejs;' + $env:Path
& 'C:\Program Files\nodejs\npm.cmd' install
```

### 2. 启动开发环境

```powershell
npm run dev
```

如果 `npm` 不在 `PATH`：

```powershell
$env:Path = 'C:\Program Files\nodejs;' + $env:Path
& 'C:\Program Files\nodejs\npm.cmd' run dev
```

默认开发地址通常为：

```text
http://127.0.0.1:5173
```

## 生产构建

```powershell
npm run build
```

构建产物输出到：

```text
dist/
```

本地预览生产包：

```powershell
npm run preview
```

或者在构建后使用 Python 服务 `dist/`：

```powershell
python serve.py
```

## 使用说明

1. 在主编辑区直接输入内容。
2. 输入 Markdown 快捷规则时，文档会即时变成对应的排版块。
3. 右侧会实时显示当前 Markdown 序列化结果。
4. 点击“保存 .md”后，文件会以 Markdown 格式写回本地。
5. 点击“导出 PDF”后，在系统打印窗口里选择“保存为 PDF”。

## 支持的语法范围

- 标题
- 段落
- 粗体
- 斜体
- 行内代码
- 引用块
- 无序列表
- 有序列表
- 代码块
- 分隔线
- 链接

当前不包含完整 CommonMark 高级能力，例如：表格、任务列表、脚注、图片上传、嵌套复杂列表工具栏管理等。

## 项目结构

```text
.
├─ src/
│  ├─ main.js         # 编辑器逻辑、文件操作、Markdown 序列化
│  └─ styles.css      # 页面与打印样式
├─ index.html         # Vite 入口页
├─ package.json       # 脚本与依赖
├─ serve.py           # 构建后静态服务脚本
└─ DEPLOY.md          # 部署指南
```

## 已知限制

- 分隔线插入和复杂块嵌套仍偏轻量，不是完整 Typora 复刻
- 链接编辑当前以插入和覆盖为主，没有单独的浮层编辑器
- 推荐使用 Edge 或 Chrome，以获得更稳定的文件系统 API 体验

## 部署

详细部署方式见 [DEPLOY.md](/d:/Markit/DEPLOY.md)。
