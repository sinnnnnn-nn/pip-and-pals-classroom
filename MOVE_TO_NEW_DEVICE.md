# 换设备使用说明 · Pip & Pals

这个压缩包包含 **完整应用代码 + 当前全部数据**。换设备后按下面步骤即可继续使用。

## 压缩包里有什么

```text
server.mjs               Node 服务端
teachers.mjs             教师账号（注册 / 密码登录 / 会话令牌）
library.mjs              教师自定义教材库后端
public/                  前端页面、样式、脚本
data/store.json          学生、班级和 NCE 测验进度
data/library.json        自定义教材、文件夹、作业和进度
data/uploads/            已上传的教材/练习文件（含教材 PDF）
data/teachers.json       教师账号（密码只保存哈希）
data/teacher-secret      教师登录会话签名密钥
screenshots/             产品页面截图
output/                  之前生成的其他文件
README.md                完整功能说明
CONTENT_GUIDE.md         内容维护说明
START_HERE.html          单文件中文总览页（可直接双击打开）
start.sh                 一键启动脚本
```

## 新设备要求

- 安装 **Node.js 18 或更高版本**：<https://nodejs.org/>
- 不需要数据库、不需要 `npm install`，本项目没有第三方依赖。
- 解压后确认 `server.mjs`、`public/`、`data/` 在同一个文件夹内。

## 启动方法

### macOS / Linux

```bash
cd 解压后的文件夹
chmod +x start.sh
./start.sh
```

如果系统提示没有 Node，请先安装 Node.js，或使用：

```bash
node server.mjs
```

### Windows

双击打开 PowerShell 或命令提示符，进入解压后的文件夹：

```powershell
cd 解压后的文件夹
node server.mjs
```

## 打开应用

启动后浏览器打开：

- 学生端：`http://127.0.0.1:4173/`
- 教师工作台：`http://127.0.0.1:4173/#/teacher`
- 教师注册：`http://127.0.0.1:4173/#/teacher/signup`
- 教师教材库：`http://127.0.0.1:4173/#/teacher/library`

当前 `data/teachers.json` 中没有教师账号。请在教师注册页创建自己的教师 ID 和密码。

备用演示 PIN：`2468`（教师登录页的 “PIN access” 标签）。

班级代码：`SUN1`。

## 换设备后哪些东西会保留

会保留：

- 所有学生、班级和 NCE 学习进度
- 自定义教材、文件夹、作业、分配关系
- 已上传的 PDF / 图片 / 音频 / 视频文件
- 教师账号（密码哈希和注册信息）

不会自动带过去：

- 浏览器里的登录会话（`sessionStorage`）。换设备后重新登录即可。
- 浏览器里的学习设置（大字号、自动朗读等）。可在学生端设置里重新打开。
- 浏览器最近学习者列表。重新输入班级代码和学习者姓名即可。

## 常见问题

### 端口 4173 被占用

临时换端口启动：

```bash
PORT=5000 ./start.sh
```

然后打开 `http://127.0.0.1:5000/`。

### 想让同一 Wi-Fi 下的平板/手机访问

```bash
HOST=0.0.0.0 ./start.sh
```

然后使用电脑的局域网 IP，例如 `http://192.168.1.20:4173/`。

### 中文文件名或教材 PDF 打不开

确认 `data/uploads/` 完整解压，且服务端从包含 `data/` 的目录启动。不要只复制 `public/`。

### 教师忘记密码

当前没有在线找回密码功能。可以在停止服务后删除 `data/teachers.json`，重新注册；这会清空所有教师账号，但不会动学生和教材数据。

## 数据备份建议

最重要的两个目录/文件：

```text
data/library.json
data/uploads/
```

教师账号相关：

```text
data/teachers.json
data/teacher-secret
```

`data/teacher-secret` 用于给教师会话签名，建议保持私密，不要公开分享压缩包。

## 安全提示

这是一个课堂/个人使用项目。若要放到公网，请：

1. 使用 HTTPS 反向代理；
2. 不要公开 `data/` 目录和 `data/teacher-secret`；
3. 把教师 PIN 改成自己的值；
4. 定期备份 `data/`。

## 快速自检

启动后打开：

```text
http://127.0.0.1:4173/api/health
```

看到类似下面的内容即表示服务正常：

```json
{"ok":true,"class":{"code":"SUN1","name":"Sunflower Class"}}
```
