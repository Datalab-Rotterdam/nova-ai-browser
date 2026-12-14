import { describe, expect, it } from 'vitest';
import { authUrlFor, createNovaAccount, PRODUCTION_AUTH_URL, SignInEndedError, type AccountEnvironment } from '../src/lib/novaAccount';

const jwt = (claims: Record<string, unknown>) => `e30.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.sig`;
const REDIRECT = 'https://lnoimoijcjpcebjepmenoepmhbdgnipo.chromiumapp.org/';

/** A fake Nova Auth, chrome.storage and Web Locks: refresh tokens work once, as Nova's do. */
function world() {
    const items = new Map<string, unknown>();
    const auth = {
        requests: [] as { path: string; params: URLSearchParams }[],
        issued: 0,
        lifetime: 300,
        live: new Set<string>(),
        ended: false,
        /** What Nova's page does: sign in, or refuse. */
        answer: (page: URL) => `${REDIRECT}?code=code-1&state=${page.searchParams.get('state')}`,
        pages: [] as URL[]
    };
    const queue = new Map<string, Promise<unknown>>();
    const env: AccountEnvironment = {
        authUrl: () => 'https://auth.test',
        redirectUrl: () => REDIRECT,
        launchWebAuthFlow: async (url) => {
            const page = new URL(url);
            auth.pages.push(page);
            return auth.answer(page);
        },
        storage: {
            get: async (key) => (items.has(key) ? { [key]: structuredClone(items.get(key)) } : {}),
            set: async (values) => {
                for (const [key, value] of Object.entries(values)) items.set(key, structuredClone(value));
            },
            remove: async (key) => void items.delete(key)
        },
        // Web Locks: one holder at a time, in order.
        lock: (name, work) => {
            const run = (queue.get(name) ?? Promise.resolve()).catch(() => undefined).then(work);
            queue.set(name, run);
            return run;
        },
        fetch: async (input, init) => {
            const url = new URL(String(input));
            const params = new URLSearchParams(String(init?.body ?? ''));
            auth.requests.push({ path: url.pathname, params });
            if (url.pathname === '/oauth/revoke') return new Response(null, { status: 200 });
            const grant = params.get('grant_type');
            if (grant === 'refresh_token' && (auth.ended || !auth.live.delete(params.get('refresh_token')!))) {
                auth.ended = true;
                return Response.json({ error: 'invalid_grant' }, { status: 400 });
            }
            if (grant === 'authorization_code' && (params.get('code') !== 'code-1' || !params.get('code_verifier')))
                return Response.json({ error: 'invalid_grant' }, { status: 400 });
            auth.issued += 1;
            const refresh = `refresh-${auth.issued}`;
            auth.live.add(refresh);
            return Response.json({
                access_token: jwt({ organization_id: 'org-1', aud: 'nova-browser', n: auth.issued }),
                refresh_token: refresh,
                expires_in: auth.lifetime,
                ...(grant === 'authorization_code' ? { id_token: jwt({ email: 'person@example.test' }) } : {})
            });
        }
    };
    return { auth, env, items };
}

describe('Nova account in the browser extension', () => {
    it('signs in on Nova’s page with PKCE for the nova-browser service', async () => {
        const { auth, env } = world();
        const account = createNovaAccount(env);
        const stored = await account.signIn();
        const page = auth.pages[0]!;
        expect(page.origin + page.pathname).toBe('https://auth.test/oauth/authorize');
        expect(page.searchParams.get('client_id')).toBe('nova-ai-browser');
        expect(page.searchParams.get('audience')).toBe('nova-browser');
        expect(page.searchParams.get('redirect_uri')).toBe(REDIRECT);
        expect(page.searchParams.get('code_challenge_method')).toBe('S256');
        expect(page.searchParams.get('scope')).toContain('audio:transcribe');
        expect(stored).toMatchObject({ email: 'person@example.test', organization_id: 'org-1', refresh_token: 'refresh-1' });
        expect(auth.requests.at(-1)!.params.get('redirect_uri')).toBe(REDIRECT);
    });

    it('a refusal on Nova’s page is shown in words, and nothing is stored', async () => {
        const { auth, env } = world();
        auth.answer = (page) => `${REDIRECT}?error=access_denied&error_description=Service+is+not+enabled+for+this+organization&state=${page.searchParams.get('state')}`;
        const account = createNovaAccount(env);
        await expect(account.signIn()).rejects.toThrow('Service is not enabled for this organization');
        expect(await account.read()).toBeUndefined();
    });

    it('two pages renewing at once use the refresh token once and share the new token', async () => {
        const { auth, env } = world();
        auth.lifetime = 10; // inside the early-renewal margin
        const panel = createNovaAccount(env);
        await panel.signIn();
        auth.lifetime = 300;
        auth.requests.length = 0;
        const settingsPage = createNovaAccount(env);
        const tokens = await Promise.all([panel.accessToken(), settingsPage.accessToken(), panel.accessToken(), settingsPage.accessToken()]);
        expect(auth.requests.filter((r) => r.params.get('grant_type') === 'refresh_token')).toHaveLength(1);
        expect(new Set(tokens).size).toBe(1);
        expect(auth.ended).toBe(false);
        expect((await panel.read())?.email).toBe('person@example.test');
    });

    it('an ended sign-in is forgotten', async () => {
        const { auth, env } = world();
        const account = createNovaAccount(env);
        await account.signIn();
        auth.ended = true;
        await expect(account.accessToken({ rejected: (await account.read())!.access_token })).rejects.toBeInstanceOf(SignInEndedError);
        expect(await account.read()).toBeUndefined();
    });

    it('the SDK fetch sends the current token and renews once after a 401', async () => {
        const { env } = world();
        const account = createNovaAccount(env);
        await account.signIn();
        const first = (await account.read())!.access_token!;
        const seen: string[] = [];
        const auth = env.fetch;
        env.fetch = async (input, init) => {
            if (!String(input).startsWith('https://gateway.test')) return auth(input, init);
            const token = new Headers(init?.headers).get('authorization')!.replace(/^Bearer /, '');
            seen.push(token);
            return new Response('{}', { status: token === first ? 401 : 200 });
        };
        expect((await account.fetch('https://gateway.test/v1/models')).status).toBe(200);
        expect(seen[0]).toBe(first);
        expect(seen[1]).not.toBe(first);
    });

    it('signing out revokes the sign-in at Nova', async () => {
        const { auth, env } = world();
        const account = createNovaAccount(env);
        await account.signIn();
        await account.signOut();
        expect(await account.read()).toBeUndefined();
        const revoke = auth.requests.at(-1)!;
        expect(revoke.path).toBe('/oauth/revoke');
        expect(revoke.params.get('token')).toBe('refresh-1');
    });

    it('uses the Auth beside the Gateway: production, or the local dev stack', () => {
        expect(authUrlFor('https://api.nova.datalabrotterdam.nl/v1')).toBe(PRODUCTION_AUTH_URL);
        expect(authUrlFor('http://localhost:3002/v1')).toBe('http://localhost:3012');
        expect(authUrlFor('not a url')).toBe(PRODUCTION_AUTH_URL);
    });
});
