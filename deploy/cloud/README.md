# Linux 主机部署

目标是将当前 Next.js 应用、后台视频任务、LibTV CLI、AI 网关、PostgreSQL、Redis 和作品存储运行在一台独立 Linux 主机上。当前本机服务不会被替换。

## 访问和存储

只开放网站 80/443 端口和指定来源的 SSH。工作台所有页面、接口和素材都由 HTTPS 登录保护。AI 网关管理端口仅绑定主机的 127.0.0.1，PostgreSQL 和 Redis 不发布端口。

作品记录、图片、上传素材、视频任务状态、LibTV 登录状态及数据库分别使用 Docker 持久卷。停止或更新容器不会删除这些卷；不要执行 `docker compose down -v`。

部署包只含代码、公共网站素材和空白配置模板。本机的 `.env.local`、账号令牌、生成素材和历史记录不在包内。后续迁移历史时应单独核对迁移内容。

## 主机准备

主机需 Docker Engine、Docker Compose 插件及用于配置初始化的 Node.js 18+。应用本身使用容器内 Node.js 24。按 Docker 官方 Ubuntu 安装步骤安装，不更改已有主机防火墙或其他服务：

https://docs.docker.com/engine/install/ubuntu/

SSH 来源地址应限制为实际管理员地址；网站公开 80/443。不需要公开 3000、8080、5432 或 6379。不要对现有服务器执行无条件清理或卸载。

## 部署

克隆本部署版本或下载并解压其 GitHub ZIP，在项目根目录操作。先将一个域名解析到目标主机，并为 HTTPS 放通 80/443。

在解压目录中初始化：

```text
node deploy/cloud/initialize.mjs workbench.<公网IPv4>.sslip.io
docker compose --env-file deploy/cloud/cloud.env -f deploy/cloud/compose.yaml config --quiet
docker compose --env-file deploy/cloud/cloud.env -f deploy/cloud/compose.yaml up -d --build
```

初始化会生成随机的工作台登录密码、网关管理员密码、数据库密码和固定加密密钥，存入仅所有者可读的配置文件。初始化不会覆盖已有配置。登录资料位于 `deploy/cloud/access.txt`，不要提交到 Git、公开网站或截图中。

## 启用 AI 与视频

从本机建立 SSH 隧道访问云端网关：

```text
ssh -L 18080:127.0.0.1:8080 ubuntu@<公网IPv4>
```

在浏览器打开 `http://127.0.0.1:18080`，用新主机生成的管理员信息登录，按网关的正常流程授权上游账号，并为网站创建专用 API Key。将该 Key 填入云端的 `deploy/cloud/app.env`，然后仅重建应用容器：

```text
docker compose --env-file deploy/cloud/cloud.env -f deploy/cloud/compose.yaml up -d --force-recreate app
```

云端 LibTV 是独立登录环境，需要通过容器内官方 CLI 完成登录。登录状态保存在持久卷中。不要直接公开或打包本机的令牌。

```text
docker compose --env-file deploy/cloud/cloud.env -f deploy/cloud/compose.yaml exec app libtv login web
```

## 验收和更新

确认未登录访问页面、AI API 和素材均返回 401；正确登录后可以打开工作台。检查 `/api/health`，再进行一次简短真实 AI 对话。视频验证先检查 CLI 登录与模型读取，不提交付费生成作为测试。

更新只替换新源码并运行 `up -d --build`，保留配置文件和持久卷。AI 网关、数据库及其他镜像目前使用其官方主版本标签，生产维护时应记录实际拉取的镜像摘要。

本包的本地构建和配置验证不能替代目标 Linux 主机的实际 Docker 构建、HTTPS 和登录验收；拿到云账号和主机后还需完成这些步骤。
