# Upscayl 本地测试

独立的本机 GPU 服务与网页。源代码位于正式网站仓库，运行文件和用户图片存放在已忽略的 .runtime/，不会混入网站静态资源。现有 3000 端口网站无需停止。

## 启动

双击 start.bat，或在此目录执行：

    node setup.mjs
    powershell -ExecutionPolicy Bypass -File start.ps1

需要 Windows、Node.js 24+、网站现有的 sharp 依赖和支持 Vulkan 的 GPU。首次下载官方 Upscayl v2.15.0 命令行引擎、运行库和标准/轻量模型，使用官方 Git tree 的 blob SHA-1 与大小验证每个下载文件；.runtime/manifest.json 记录 SHA-256 和官方来源。再次启动可离线复用。

浏览器访问 http://127.0.0.1:47831 。关闭浏览器不会终止处理服务。重启 Windows 后需再次运行 start.bat。

网站开发模式可通过 /upscale 访问同一个服务。生产模式下该桥接入口返回 404；公网接入仍需单独配置身份验证、连接方式和运行服务。

## 图片与限制

支持 JPG、PNG、静态 WebP，2x / 4x，输出 PNG，保留透明通道。输入最多 20 MiB、600 万像素，输出最多 6400 万像素。单 GPU 串行处理，最多四个进行中/等待中的任务，单次最多 3 分钟；可取消。任务状态、标准化原图、放大结果和引擎日志保存在 .runtime/jobs/<UUID>/。

服务只绑定 127.0.0.1，拒绝外部 Host、外部 Origin 和跨站请求。上传的文件名不进入命令参数或存储路径。UI 不会将图片发送至第三方。测试文件不自动清理；按需保存结果后再清理自己的测试数据。

刷新网页可恢复当前任务。重启服务后保留已完成任务，未完成任务标记失败，可重新提交。

## API

- GET /api/health — 引擎版本、设备信息、队列。
- POST /api/jobs?scale=4&model=standard — 原始二进制图片请求体，Content-Type 为 image/png、image/jpeg 或 image/webp；返回 202 和任务 ID。
- GET /api/jobs/<id> — 状态、实际进度、输出尺寸和耗时。
- DELETE /api/jobs/<id> — 取消排队或处理中的任务。
- GET /api/files/<id>/output.png?download=1 — 下载结果。

运行 node smoke-test.mjs 做真实 GPU 与接口边界测试。结果写入 .runtime/test-report.json。

## 开源来源

引擎与运行库来自 https://github.com/upscayl/upscayl/tree/v2.15.0 ，保持上游二进制不变。AGPL-3.0 和 Real-ESRGAN 许可原文随下载保存在 .runtime/。模型使用以对应上游许可为准；公开服务前应核对选用模型的许可。自定义网页与服务源文件位于本目录，未对第三方引擎做修改。
