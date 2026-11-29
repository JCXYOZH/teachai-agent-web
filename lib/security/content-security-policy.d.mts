export interface ContentSecurityPolicyOptions {
  /** 构建期 NEXT_PUBLIC_API_BASE_URL，未配置时为 undefined。 */
  apiBaseUrl: string | undefined;
  /** next dev 为 true：放开 webpack eval 与 HMR websocket。 */
  dev: boolean;
}

export function buildContentSecurityPolicy(options: ContentSecurityPolicyOptions): string;
