/**
 * 页面级 Content-Security-Policy：构建期生成，随 next.config.mjs 的 headers() 写进
 * routes manifest（next.config.mjs 执行时 .env* 尚未加载，值只来自 shell 或
 * Docker build args）。
 *
 * 取舍：
 * - Next 13 水合与互动组件都依赖内联脚本/样式，script-src、style-src 只能保留
 *   'unsafe-inline'；这条策略的价值在于封死外链脚本，以及 img/media/connect 三个
 *   指令对第三方域名的数据外传。
 * - iframe srcdoc 会继承页面策略，并与 lib/classroom/interactive-document.ts 注入的
 *   严格策略取交集（两边都放行的才放行），所以 img/font/media 必须保留 data:，
 *   否则会误伤使用 base64 资源的互动组件。
 * - frame-src 放开 about: 是为了兼容 srcdoc 初始化（about:srcdoc），其他外部 frame 仍然阻断。
 *
 * connect-src 的 API 来源在构建期决定：
 * - 相对路径（生产：/api/v1，Nginx 同源反代）→ 'self' 已覆盖；
 * - 绝对地址 → 追加其 origin；指向 localhost / 127.0.0.1 时，运行时主机名会被替换为
 *   页面主机名（见 lib/api/base-url.ts），只能按协议放开；
 * - 未配置 → 前端回退到 http://${hostname}:8000/api/v1，同样只能按协议放开。
 *
 * 开发服务器额外放开 'unsafe-eval'（webpack dev）与 ws/wss（HMR）。
 */
const BASE_DIRECTIVES = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  "media-src 'self' blob: data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-src 'self' about:",
  "frame-ancestors 'none'",
];

function connectSources(apiBaseUrl, dev) {
  const sources = ["'self'"];
  const configured = (apiBaseUrl || '').trim();

  if (!configured) {
    sources.push('http:');
  } else {
    try {
      const url = new URL(configured);
      const isLoopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
      sources.push(isLoopback ? url.protocol : url.origin);
    } catch {
      // 相对路径：'self' 已覆盖。
    }
  }

  if (dev) {
    sources.push('ws:', 'wss:');
  }

  return sources.join(' ');
}

export function buildContentSecurityPolicy({ apiBaseUrl, dev }) {
  const scriptSources = dev
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
    : "script-src 'self' 'unsafe-inline'";

  return [
    ...BASE_DIRECTIVES,
    scriptSources,
    `connect-src ${connectSources(apiBaseUrl, dev)}`,
  ].join('; ');
}
