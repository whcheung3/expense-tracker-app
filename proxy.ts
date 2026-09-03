/**
 * Vercel Routing Middleware (Edge Proxy)
 * Intercepts incoming requests and requires HTTP Basic Authentication
 * before serving any page or API in Tabulate.
 */
export default function proxy(request: {
  headers: { get(name: string): string | null };
  url: string;
}) {
  const authHeader = request.headers.get('authorization');

  // Allow favicon / apple-touch-icon without authentication so mobile home screens can load icons
  const url = new URL(request.url);
  if (
    url.pathname === '/favicon.ico' ||
    url.pathname === '/favicon.png' ||
    url.pathname === '/apple-touch-icon.png'
  ) {
    return; // Pass through to static assets
  }

  if (authHeader) {
    const parts = authHeader.split(' ');
    if (parts.length === 2 && parts[0].toLowerCase() === 'basic') {
      try {
        const decoded = atob(parts[1]);
        const [user, pass] = decoded.split(':');

        const validUser = process.env.BASIC_AUTH_USER;
        const validPass = process.env.BASIC_AUTH_PASS;

        if (validUser && validPass && user === validUser && pass === validPass) {
          // Credentials match: continue to static site / application
          return;
        }
      } catch {
        // Invalid base64 encoding; reject with 401 below
      }
    }
  }

  // Not authenticated: send HTTP 401 challenge to trigger browser's native login popup
  return new Response('Access Denied: Authentication Required for Tabulate', {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="Tabulate Household Secure Area"',
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
}
