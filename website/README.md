# 官网源码

[影记官网](https://jingshenkeji.cn/) 的安装包、实录、示例原片、配图和笔记包存放在阿里云 OSS，下载域名为 `yj.jingshenkeji.cn`。

## 本地构建

```bash
python3 website/build.py --check
```

站点配置 `site.json` 保存平台独立版本、下载包、校验值和演示素材的对象名。首页模板通过 `{{version}}`、`{{download_url}}` 等字段读取配置。样式、脚本和小图标分别位于 `style.css`、`interaction.js` 和 `icons/`。构建将它们和图标许可嵌入 `index.html`，ECS 仍然只需切换这一个文件。

## 交互演示

- 首屏和功能入口使用同一条 40 秒实录，`#demo` 和 `#collections` 分别定位到飞书和定时同步。实录来自不同任务，剪辑略去了等待。
- `#compare` 对照的是独立的双黑洞示例短片，三组时间点与 Markdown 和三张原图匹配。更换原片时一起核对配图、时间点、文件大小和压缩包内的相对路径。
- 演示对象使用独立文件名，包含内容 SHA-256 的前 12 位。先上传新文件，确认匿名 GET 的完整摘要一致，视频要返回 `video/mp4` 并支持分段请求。更新 `demos` 对应的键后重新构建，保留旧对象以便回滚。安装包和更新清单有自己的版本约定，和演示文件分开管理。

## 发版

1. 将本次平台的正式安装包上传到上海 OSS 根目录，并将同一份文件附到对应的 GitHub 稳定 Release。文件名为 `Yingji-X.Y.Z-macOS-arm64.dmg` 或 `Yingji-X.Y.Z-Windows-x64.exe`。
2. 发布 Release 会触发 `Website release`。工作流从 OSS 读取本次安装包，比对 Release 附件的字节数和 SHA-256，分别记录两个平台的版本和发行说明。单平台发版会保留另一平台已开放的版本。Windows 下载按钮只在 OSS 对象可匿名访问时显示。
3. 如发布时 Windows EXE 尚未上传到 OSS，上传完成后在 Actions 手动运行 **Website release**，选择 `main` 并输入 Windows 包所属的 Release 标签。给已公开的 Release 补传附件也需要这样重跑。随后检查 Deploy 步骤及两个官网域名的下载按钮。

## 一次性准备

在 GitHub 仓库 Settings → Secrets and variables → Actions 配置：

- `YINGJI_ECS_HOST`
- `YINGJI_ECS_USER`
- `YINGJI_ECS_SSH_KEY`
- `YINGJI_ECS_PORT`

专用账号为 `yingji-deploy`。Actions 校验 `ecs_known_hosts` 中从可信 ECS 会话取得的服务器公钥；私钥只保存在 GitHub Actions secret 与发布机受限目录。

把本目录的 `deploy-ecs.sh` 安装为 root 管理的 `/usr/local/bin/deploy-yingji-website`（0755）。为专用账号配置以下两处，公钥替换为实际部署公钥。

```text
# ~yingji-deploy/.ssh/authorized_keys
restrict,command="sudo -n /usr/local/bin/deploy-yingji-website" ssh-ed25519 <部署公钥>

# /etc/sudoers.d/yingji-website
yingji-deploy ALL=(root) NOPASSWD: /usr/local/bin/deploy-yingji-website ""
```

部署命令从标准输入读取当前页面的 SHA-256，从公开仓库 main 取回对应页面，校验后原子替换。ECS 在本机检查站点返回的完整页面摘要；失败时恢复上一份页面。最近一次部署前的页面保存在 `/var/backups/yingji-website/index.previous.html`。

## 官网统计

只在正式官网两个 HTTPS 域名和本机试用服务提供自愿统计。默认关闭，取消后停止后续事件并删除浏览器中的统计标识。浏览器按北京时间每天生成一个新的随机编号，渠道 src 仅接受 xhs、bili、douyin、v2ex、group，其他统一记为 direct。同源 /events 接收 visit、mac、windows，不带 Cookie、完整来源页或下载地址。点击数不等于安装数。统计不可用时不影响下载。

正式站需先准备同源统计服务再部署页面。没有公开报表入口。统计事件与网关常规访问日志分开，生产统计保留 30 天，按天清理。客户端不使用此接口。

## 搜索与手机入口

官网首页的规范地址是 https://jingshenkeji.cn/ 。标题、简介、分享卡片和应用信息随模板直接输出。应用支持的平台依照本次可下载的安装包生成。仅向搜索引擎提交规范首页，下载锚点和来源参数不单独提交。网站服务另行提供 /robots.txt 和 /sitemap.xml，更新 HTML 不会替换站点服务。

手机首屏与安装区复制 https://jingshenkeji.cn/#install ，只保留统计中已定义的来源参数。链接交给用户自行发送，剪贴板不可用时显示手动复制地址。电脑安装区按系统调整显示顺序，芯片和签名信息见安装包下方。站内说明、仓库首页和分享内容均使用稳定下载入口，避免固定到历史安装包。

发版前执行 `python3 -B -m unittest discover -s website` 和 `python3 -B website/build.py --check`，核对生成的页面、安装地址与搜索信息，再提交模板和生成文件。

首页模板中的 baidu-site-verification 是百度要求长期保留的公开站点验证标签。发版时保持标签可在原始 HTML 中读取。请勿将站长账号、访问凭证或推送令牌放入网页和仓库。
