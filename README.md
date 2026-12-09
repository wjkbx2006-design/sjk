# 我们的作品集

用 **Vite + React** 写的作品集网站，部署在 **Cloudflare Pages**，两个人通过 **GitHub** 协作。

---

## 一、准备工作（每人各做一次）

1. 安装 **Git**：https://git-scm.com/download/win （一路默认下一步）
2. 安装 **Node.js**（选 LTS 版本）：https://nodejs.org
3. 安装 **VS Code**：https://code.visualstudio.com
4. 注册 **GitHub** 账号：https://github.com
5. 首次使用 Git，打开终端设置名字和邮箱：
   ```bash
   git config --global user.name "你的名字"
   git config --global user.email "你的GitHub邮箱"
   ```

## 二、本地运行

```bash
npm install      # 第一次运行前安装依赖
npm run dev      # 启动本地预览，浏览器打开 http://localhost:5173
```

改代码保存后，浏览器会自动刷新。

## 三、改内容去哪里？

| 想改的东西 | 文件 |
|---|---|
| 网站标题、介绍、邮箱、成员信息、作品列表 | `src/data.js` ⭐ 最常改 |
| 颜色、字体、布局 | `src/index.css` |
| 顶部导航 | `src/components/Navbar.jsx` |
| 首屏大标题 | `src/components/Hero.jsx` |
| 作品区（筛选、卡片） | `src/components/Projects.jsx` |
| 成员介绍 | `src/components/About.jsx` |
| 联系方式和页脚 | `src/components/Contact.jsx` |
| 图片 | 放进 `public/images/`，代码里写 `/images/文件名.png` |

> 💡 两个人尽量分工改不同的文件，这样几乎不会冲突。

## 四、日常协作流程

**每次开始干活前，先拉取对方的最新修改：**
```bash
git pull
```

**改完之后，上传自己的修改：**
```bash
git add .
git commit -m "简单描述改了什么，比如：新增天气App作品"
git push
```

推送后约 1 分钟，Cloudflare Pages 会自动重新部署，网站就更新了。

### 遇到冲突怎么办？

如果 `git push` 被拒绝，说明对方先推送了，先执行：
```bash
git pull
```
- 如果改的是不同地方，Git 会自动合并，再 `git push` 即可。
- 如果两人改了同一行，VS Code 会标出冲突，选择"保留当前 / 保留传入 / 都保留"，保存后再：
  ```bash
  git add .
  git commit -m "解决冲突"
  git push
  ```

## 五、实时一起写代码（可选）

1. 两人都在 VS Code 里安装 **Live Share** 插件。
2. 一人点击左下角 **Live Share** → 复制链接发给对方。
3. 对方点开链接，就能同时编辑同一个文件、看到彼此的光标。

## 六、部署设置（Cloudflare Pages）

| 设置项 | 填写 |
|---|---|
| Framework preset | `Vite`（或 `React (Vite)`） |
| Build command | `npm run build` |
| Build output directory | `dist` |
