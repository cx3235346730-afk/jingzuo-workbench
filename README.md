# 境作工作台

适合团队自行部署的电商视觉创作工作台，包含自由画布、商品图制作、视频任务与作品记录。公开版的展示封面使用仓库内的原创几何示例。每个部署实例单独保存账号、素材和历史记录。

## 本机启动

安装 Node.js 24 和 npm，在解压后的项目根目录执行以下命令。

```sh
npm ci
npm run build
npm start -- --hostname 127.0.0.1 --port 3019
```

打开 [本机工作台](http://127.0.0.1:3019)。[健康检查](http://127.0.0.1:3019/api/health) 可用于确认服务就绪。

## 服务器部署

有域名的 Linux 主机可使用 [Docker Compose 部署指南](deploy/cloud/README.md) 配置 HTTPS、访问密码和数据卷。部署后请备份数据卷与本机保存的配置文件。

## 启用生成和发布

- 按需要复制 `.env.example` 为 `.env.local`，填写部署者自己的服务凭据，再重新构建、启动。
- LibTV 视频模型使用部署实例授权的 LibTV CLI。Symphony 使用独立的店铺会话及 [虚拟机 Worker](workers/tk-seller/)，环境变量见 [Worker 配置示例](workers/tk-seller/.env.example)。数据库迁移在 [supabase/migrations](supabase/migrations/)。
- 出海匠渠道需要授权自己的账号。若使用分组展示，请在 [店铺分组配置](src/server/lib/chuhaijiang/shop-roster.ts) 中用自己的渠道替换示例账号，并按实际网段配置办公室入口。
- 本地高清处理工具的安装方式见 [upscayl-local](tools/upscayl-local/README.md)。

## 许可

项目使用 [MIT 许可证](LICENSE)。页面动效组件另附[第三方许可与署名](src/components/editorial-motion.NOTICE.txt)。各外部模型和平台服务按其各自的授权开通。
