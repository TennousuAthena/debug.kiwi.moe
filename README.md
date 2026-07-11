# Kiwi 网络诊断与调试

基于 **Bun + Vite + Vue 3** 的前端网络诊断页，数据均来自真实公开接口 / 浏览器能力检测。

## 功能

- **IP 相关信息** — Cloudflare Trace、ip.sb、ipwho.is、ipinfo.io、ip-api
- **DNS 相关信息** — DNSPod / AliDNS / 360 / Cloudflare（及 Google 回退）DoH
- **Cloudflare Warp** — `cdn-cgi/trace`
- **Cloudflare IP Threat Score** — Cloudflare Pages Function `/api/cf`（`request.cf.threatScore`）
- **浏览器相关信息** — UA / Cookie / JS / localStorage / Flash / WebP / GPU
- **POP / CDN RTT** — 多 Cloudflare 节点探测
- **域名连接测试** — 百度、网易、腾讯、微博等
- **速度测试** — Cloudflare Speed 下载测速

## 开发

```bash
bun install
bun dev
```

## 构建

```bash
bun run build
bun run preview
```

## 部署（Cloudflare Pages）

威胁指数依赖 Cloudflare 边缘属性，需部署到 Cloudflare Pages：

1. 构建命令：`bun run build`
2. 输出目录：`dist`
3. 仓库内 `functions/api/cf.ts` 会自动作为 Pages Function 提供 `/api/cf`

也可使用 Wrangler：

```bash
bunx wrangler pages deploy dist
```
