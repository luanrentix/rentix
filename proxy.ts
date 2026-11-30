import { NextResponse, type NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  if (process.env.NODE_ENV !== 'production') return NextResponse.next();

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.contrx.com.br';
  let apiOrigin = 'https://api.contrx.com.br';
  try {
    apiOrigin = new URL(apiUrl).origin;
  } catch {
    apiOrigin = apiUrl.replace(/\/$/, '');
  }

  const contentSecurityPolicy = [
    "default-src 'self'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "form-action 'self'",
    `connect-src 'self' ${apiOrigin} https://viacep.com.br https://brasilapi.com.br`,
    "img-src 'self' data: blob:",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    // Os documentos de impressão são gerados em iframes/srcdoc e janelas about:blank.
    // Esses contextos herdam a CSP da página; quando style-src possui nonce, o navegador
    // ignora 'unsafe-inline' e bloqueia os estilos do documento gerado. Mantemos nonce
    // estrito para scripts e liberamos somente estilos inline para preservar todos os impressos.
    "style-src 'self' 'unsafe-inline'",
  ].join('; ');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', contentSecurityPolicy);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set('Content-Security-Policy', contentSecurityPolicy);
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
