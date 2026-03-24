# 部署指南

Markit Editor 现在是一个标准的 Vite 静态前端项目。部署思路很简单：先构建，再发布 `dist/`。

## 一、构建项目

```powershell
npm install
npm run build
```

如果当前 PowerShell 找不到 `npm`，使用：

```powershell
$env:Path = 'C:\Program Files\nodejs;' + $env:Path
& 'C:\Program Files\nodejs\npm.cmd' install
& 'C:\Program Files\nodejs\npm.cmd' run build
```

构建完成后产物位于：

```text
dist/
```

## 二、本地预览构建产物

### 方式一：Vite preview

```powershell
npm run preview
```

### 方式二：Python 静态服务

`serve.py` 会优先服务 `dist/`，适合构建后快速验收：

```powershell
python serve.py
```

默认地址：

```text
http://127.0.0.1:8080
```

## 三、部署到静态服务器

`dist/` 是纯静态目录，可以直接部署到：

- Nginx
- Apache
- IIS
- GitHub Pages
- Netlify
- Vercel
- Cloudflare Pages
- 任意对象存储静态托管

## 四、Nginx 示例

```nginx
server {
    listen 80;
    server_name your-domain.com;

    root /var/www/markit-editor/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

## 五、IIS / Windows 静态托管

把 `dist/` 目录发布到站点根目录即可，确保：

- `index.html` 是默认文档
- `.js`、`.css`、`.html` MIME 类型正常

## 六、上线检查清单

1. `npm run build` 成功
2. `dist/index.html` 已生成
3. 页面能正常加载编辑器
4. 打开 `.md` 功能可用
5. 保存 `.md` 功能可用
6. PDF 导出能正常打开打印窗口
7. 打印样式下工具栏和侧栏会隐藏

## 七、浏览器建议

推荐浏览器：

- Edge 最新版
- Chrome 最新版

原因：

- File System Access API 支持更稳定
- 打印导出 PDF 更一致
- 编辑器键盘行为更接近预期

## 八、补充说明

开发阶段不要用普通静态服务器直接服务源码根目录，因为源码依赖 Vite 处理模块导入。源码开发请使用 `npm run dev`；静态服务应当面向构建后的 `dist/`。
