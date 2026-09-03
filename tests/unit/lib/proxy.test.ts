import proxy from '@/../proxy';

if (typeof (global as any).Response === 'undefined') {
  (global as any).Response = class {
    status: number;
    headers: { get: (name: string) => string | null };
    constructor(_body: any, init: { status: number; headers: Record<string, string> }) {
      this.status = init?.status;
      const hMap = new Map(
        Object.entries(init?.headers || {}).map(([k, v]) => [k.toLowerCase(), v])
      );
      this.headers = { get: (k: string) => hMap.get(k.toLowerCase()) || null };
    }
  };
}

describe('Vercel Edge Proxy HTTP Basic Auth', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      BASIC_AUTH_USER: 'testuser',
      BASIC_AUTH_PASS: 'testpass123',
    };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  const createReq = (url: string, auth?: string) => ({
    url,
    headers: {
      get: (name: string) => (name.toLowerCase() === 'authorization' ? auth || null : null),
    },
  });

  it('blocks unauthenticated requests with 401 and WWW-Authenticate header', () => {
    const req = createReq('https://tab-ulate.vercel.app/');
    const res = proxy(req);

    expect(res).toBeDefined();
    expect(res?.status).toBe(401);
    expect(res?.headers.get('www-authenticate')).toBe(
      'Basic realm="Tabulate Household Secure Area"'
    );
  });

  it('allows favicon and touch icon through unauthenticated', () => {
    const req1 = createReq('https://tab-ulate.vercel.app/favicon.ico');
    expect(proxy(req1)).toBeUndefined();

    const req2 = createReq('https://tab-ulate.vercel.app/apple-touch-icon.png');
    expect(proxy(req2)).toBeUndefined();
  });

  it('rejects invalid credentials with 401', () => {
    const badAuth = 'Basic ' + Buffer.from('wrong:creds').toString('base64');
    const req = createReq('https://tab-ulate.vercel.app/', badAuth);
    const res = proxy(req);

    expect(res?.status).toBe(401);
  });

  it('allows access when valid credentials are provided', () => {
    const goodAuth = 'Basic ' + Buffer.from('testuser:testpass123').toString('base64');
    const req = createReq('https://tab-ulate.vercel.app/', goodAuth);
    const res = proxy(req);

    expect(res).toBeUndefined();
  });
});
