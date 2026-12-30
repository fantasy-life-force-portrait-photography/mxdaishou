# 游戏账号交易租赁平台（独立部署版）

移动端 H5 平台：账号买卖、租号、代练、道具装备、中介担保、自由市场、发布商品、站内消息、个人中心。
注册为「用户名 + 密码 + 手机号」，无短信验证码。零外部依赖，只需要 Node.js（建议 18+，最低 16）。

## 目录结构

```
server.js            后端（Node 内置 http，零依赖）
public/              前端（index.html / style.css / app.js）
data/db.json         数据文件（首次启动自动生成，含预置示例商品）
Dockerfile           Docker 镜像
docker-compose.yml   Docker 一键部署
.env.example         环境变量示例
```

## 本地运行

```bash
node server.js
# 打开 http://localhost:3000
```

改端口：`PORT=8080 node server.js`

## 部署到自己的服务器 + 域名（正式上线）

你需要准备：**一个域名** + **一台云服务器**（阿里云/腾讯云轻量等，2核2G 足够起步）。

### 第 1 步：域名解析

在域名服务商后台添加 DNS 记录，把域名指向服务器公网 IP：

| 记录类型 | 主机记录 | 记录值 |
|---|---|---|
| A | @ | 服务器公网 IP |
| A | www | 服务器公网 IP |

> ⚠️ **ICP 备案提醒**：服务器在中国大陆时，域名必须先完成 ICP 备案才能正常对外访问（在阿里云/腾讯云后台提交，个人备案一般 1–3 周）。服务器在香港/海外则无需备案，但国内访问速度稍慢。

### 第 2 步：把代码传到服务器

```bash
scp -r youxi-platform-deploy root@服务器IP:/opt/
ssh root@服务器IP
cd /opt/youxi-platform-deploy
```

### 第 3 步：启动（二选一）

**方式 A：Docker（推荐）**

```bash
# 先改 docker-compose.yml 里的 SESSION_SECRET 为一串随机字符
docker compose up -d --build
docker compose logs -f   # 看到「平台已启动」即成功
```

**方式 B：直接 Node + pm2 守护**

```bash
# 安装 Node 20（以 Ubuntu 为例）
curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && apt install -y nodejs
npm i -g pm2
SESSION_SECRET=你的随机字符串 COOKIE_SECURE=1 pm2 start server.js --name youxi
pm2 save && pm2 startup
```

### 第 4 步：nginx 反向代理 + HTTPS

安装 nginx 和 certbot 后，新建 `/etc/nginx/conf.d/youxi.conf`（把 `your-domain.com` 换成你的域名）：

```nginx
server {
    listen 80;
    server_name your-domain.com www.your-domain.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
nginx -t && systemctl reload nginx
# 申请免费 HTTPS 证书（自动改 nginx 配置并续期）
certbot --nginx -d your-domain.com -d www.your-domain.com
```

完成后访问 `https://your-domain.com` 就是你的网站，地址栏全程是你自己的域名。
记得在云服务器安全组/防火墙放行 80、443 端口（3000 不要对公网开放）。

## 管理员后台

管理员账号**不会默认存在**，需要你自己开通，避免公开代码里有默认弱口令：

1. 设置环境变量 `ADMIN_PASSWORD=你自己定的管理员密码`（Render 在服务页 Environment 里加，服务器在启动命令 / docker-compose 里加）。
2. 重启服务，日志出现「admin 账号已开通」即成功。
3. 在网站登录页用用户名 `admin` + 你设置的密码登录，进「我的 → 管理后台」。

后台能做的事：

- **概览**：用户数、商品数、订单数、订单总金额、用户余额总额、咨询消息数、服务申请数。
- **咨询消息**：看到所有用户在站内咨询卖家/客服的对话（客服咨询表单也在这一页），可以直接回复，用户在自己的消息页能看到你的回复。
- **用户金额**：看到每个用户的用户名、手机号、当前余额，可直接把某个账号的钱包余额改成指定金额。
- **订单**：看全部订单，可改订单金额和状态。
- **商品价格**：看全部商品，可改售价（租号是租金/天）。
- **服务申请**：中介担保、回收、估值、客服咨询等全部申请，可改处理状态。

注意：

- **改管理员密码 = 改 `ADMIN_PASSWORD` 环境变量后重启**。每次启动都会把 admin 密码同步为环境变量的值，所以只在站内「设置」里改密码，重启后会被环境变量覆盖回去。忘了密码也用这个方法重置。
- `ADMIN_PASSWORD` 不要写进代码、不要提交到公开仓库，只放在部署平台的环境变量里，密码设长一点。
- 没设置 `ADMIN_PASSWORD` 时 admin 账号不存在、无法登录，日志会提示如何开通。
- 普通用户注册不了 `admin` 这个用户名。
- ⚠️ **免费托管提醒**：用 Render 等免费托管时数据存在临时文件系统里，服务重启/休眠后注册账号、订单、消息和你改过的余额都可能丢失（见部署说明）。正式运营请换自己的服务器并定期备份 `data/db.json`。

## 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `PORT` | 3000 | 监听端口 |
| `HOST` | 0.0.0.0 | 监听地址 |
| `SESSION_SECRET` | 无（有警告） | 会话密钥，正式上线必须改成随机字符串 |
| `ADMIN_PASSWORD` | 未设（管理员未开通） | 管理员 admin 的密码；设置后重启开通，改密码改这个变量再重启 |
| `DATA_DIR` | `./data` | 数据目录 |
| `COOKIE_SECURE` | 未设 | HTTPS 反代后设为 1 |

## 数据与备份

所有数据（用户、商品、订单、消息等）都在 `data/db.json` 一个文件里。
备份就是复制这个文件，建议每天定时备份一份到别处：

```bash
cp data/db.json ~/backup/db-$(date +%F).json
```

恢复时停服、把备份文件放回 `data/db.json`、再启动即可。

## 安全说明

- 密码用 scrypt 加盐哈希存储，不存明文。
- 登录 cookie 为 httpOnly + SameSite=Lax，HTTPS 下自动加 Secure。
- 下单、发布、收藏、砍价、消息、服务申请等接口均需登录。
- 前端对用户输入统一转义，防 XSS。
- 当前下单为**站内订单流程，未接入真实支付**；接微信/支付宝收款需要商户号，届时再对接。

## 更新代码

把新版 `server.js` 和 `public/` 覆盖到服务器后重启即可（Docker: `docker compose up -d --build`；pm2: `pm2 restart youxi`），`data/` 不要覆盖。
