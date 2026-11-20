// Authenticated caller identity. Resolution (Access JWT/JWKS, kgx_sid session, Service Token allowlist) is WP-03.
export type Principal =
  | { readonly kind: 'ANONYMOUS' }
  | { readonly kind: 'ACCESS_IDENTITY'; readonly subject: string }
  | { readonly kind: 'HUMAN_ADMIN'; readonly adminId: string; readonly sessionId: string; readonly subject?: string }
  | { readonly kind: 'SERVICE_TOKEN'; readonly serviceTokenId: string };

export type PrincipalKind = Principal['kind'];

export const ANONYMOUS: Principal = Object.freeze({ kind: 'ANONYMOUS' });
