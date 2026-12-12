/**
 * Signing in with a Nova account (OAuth with PKCE through chrome.identity; client nova-ai-browser,
 * audience nova-browser): no API key. The person's organization decides whether the browser
 * extension may be used and with which models.
 *
 * The refresh token and the current access token stay in chrome.storage.local, which the side
 * panel, the settings page and the service worker share. Nova's Auth rotates the refresh token on
 * every use and ends the whole sign-in when one is used twice, so they renew one at a time under a
 * Web Lock and take a token another page just renewed.
 *
 * While signed in this way, the settings' apiKey holds NOVA_ACCOUNT_KEY: everything that asks
 * "is Nova connected?" keeps working, and novaFetch() swaps in the account's token.
 */

export const PRODUCTION_AUTH_URL = 'https://auth.nova.datalabrotterdam.nl';
export const CLIENT_ID = 'nova-ai-browser';
export const AUDIENCE = 'nova-browser';
export const SCOPES = ['openid', 'profile', 'email', 'offline_access', 'chat:access', 'llm:call', 'models:read', 'audio:transcribe'];
/** Stands in for an API key in the settings while a Nova account is signed in. Never sent. */
export const NOVA_ACCOUNT_KEY = 'nova-account';

const STORAGE_KEY = 'novaAccount';
const LOCK = 'nova-account-renewal';
/** Renew this long before the access token expires, so a request never carries a dying one. */
const EARLY_RENEWAL_MS = 30_000;

export interface NovaAccount {
    refresh_token: string;
    access_token?: string;
    /** Milliseconds since the epoch. */
    expires_at?: number;
    email?: string;
    name?: string;
    organization_id?: string;
}

/** The sign-in ended at Nova (signed out elsewhere, removed, the extension switched off): only a new sign-in helps. */
export class SignInEndedError extends Error {
    constructor(readonly code: string, message?: string) {
        super(message || 'Your Nova sign-in has ended. Sign in again to continue.');
        this.name = 'SignInEndedError';
    }
}

type Fetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/** What the module needs from the browser; tests pass fakes. */
export interface AccountEnvironment {
    fetch: Fetch;
    storage: { get(key: string): Promise<Record<string, unknown>>; set(items: Record<string, unknown>): Promise<void>; remove(key: string): Promise<void> };
    /** Opens Nova's sign-in page and resolves with the address Nova sent the browser back to. */
    launchWebAuthFlow(url: string): Promise<string>;
    redirectUrl(): string;
    lock<T>(name: string, work: () => Promise<T>): Promise<T>;
    authUrl(): string;
}

const text = (value: unknown) => (typeof value === 'string' && value ? value : undefined);
const base64url = (bytes: ArrayBuffer | Uint8Array) =>
    btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (size: number) => base64url(crypto.getRandomValues(new Uint8Array(size)));

/** A token's claims: who signed in (the ID token) and for which organization. Not verified; Gateway does that. */
export function tokenClaims(token: string): Pick<NovaAccount, 'email' | 'name' | 'organization_id'> {
    try {
        const part = (token.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/');
        const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0)))) as Record<string, unknown>;
        const name = text(claims.name) ?? text(claims.preferred_username);
        return {
            ...(text(claims.email) ? { email: text(claims.email) } : {}),
            ...(name ? { name } : {}),
            ...(text(claims.organization_id) ? { organization_id: text(claims.organization_id) } : {})
        };
    } catch {
        return {};
    }
}

function refusal(error?: string, description?: string | null): string {
    if (error === 'access_denied')
        return description && !/request was denied|user denied/i.test(description)
            ? description
            : 'Signing in was cancelled, or your organization does not let you use Nova AI in the browser.';
    return description || 'Nova did not sign you in. Try again.';
}

export function createNovaAccount(env: AccountEnvironment) {
    let renewing: Promise<string> | null = null;

    async function read(): Promise<NovaAccount | undefined> {
        const stored = (await env.storage.get(STORAGE_KEY))[STORAGE_KEY] as NovaAccount | undefined;
        return stored && typeof stored.refresh_token === 'string' ? stored : undefined;
    }

    async function post(path: string, params: Record<string, string>) {
        const response = await env.fetch(`${env.authUrl()}${path}`, {
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
            body: new URLSearchParams({ client_id: CLIENT_ID, ...params }).toString()
        });
        return { status: response.status, body: (await response.json().catch(() => ({}))) as Record<string, unknown> };
    }

    async function store(body: Record<string, unknown>, previous?: NovaAccount): Promise<NovaAccount> {
        if (typeof body.access_token !== 'string' || typeof body.refresh_token !== 'string')
            throw new Error("Nova's sign-in returned no refresh token.");
        const lifetime = typeof body.expires_in === 'number' ? body.expires_in : 300;
        const account: NovaAccount = {
            ...previous,
            ...tokenClaims(body.access_token),
            ...(typeof body.id_token === 'string' ? tokenClaims(body.id_token) : {}),
            refresh_token: body.refresh_token,
            access_token: body.access_token,
            expires_at: Date.now() + lifetime * 1000
        };
        await env.storage.set({ [STORAGE_KEY]: account });
        return account;
    }

    const fresh = (account: NovaAccount, rejected?: string) =>
        Boolean(account.access_token && account.access_token !== rejected && (account.expires_at ?? 0) - EARLY_RENEWAL_MS > Date.now());

    async function renew(rejected?: string): Promise<string> {
        return env.lock(LOCK, async () => {
            // Another page may have renewed while this one waited for the lock.
            const latest = await read();
            if (!latest) throw new SignInEndedError('signed_out', 'Sign in to Nova to continue.');
            if (fresh(latest, rejected)) return latest.access_token!;
            const { status, body } = await post('/oauth/token', { grant_type: 'refresh_token', refresh_token: latest.refresh_token });
            if (status !== 200) {
                const error = text(body.error) ?? `http_${status}`;
                if (error === 'invalid_grant' || error === 'access_denied' || error === 'invalid_client') {
                    await env.storage.remove(STORAGE_KEY);
                    throw new SignInEndedError(error);
                }
                throw new Error(`Nova could not renew your sign-in: ${text(body.error_description) ?? error}`);
            }
            return (await store(body, latest)).access_token!;
        });
    }

    const account = {
        read,

        /** Signs in on Nova's page in a browser window; resolves once the sign-in is stored. */
        async signIn(): Promise<NovaAccount> {
            const verifier = random(32);
            const state = random(16);
            const redirectUri = env.redirectUrl();
            const challenge = base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
            const page = new URL(`${env.authUrl()}/oauth/authorize`);
            page.search = new URLSearchParams({
                response_type: 'code',
                client_id: CLIENT_ID,
                redirect_uri: redirectUri,
                scope: SCOPES.join(' '),
                audience: AUDIENCE,
                state,
                code_challenge: challenge,
                code_challenge_method: 'S256'
            }).toString();
            const back = new URL(await env.launchWebAuthFlow(page.toString()));
            if (back.searchParams.get('state') !== state) throw new Error('Nova sent back a different sign-in. Try again.');
            const error = back.searchParams.get('error');
            if (error) throw new SignInEndedError(error, refusal(error, back.searchParams.get('error_description')));
            const code = back.searchParams.get('code');
            if (!code) throw new Error('Nova sent no sign-in code back. Try again.');
            const { status, body } = await post('/oauth/token', { grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verifier });
            if (status !== 200) throw new SignInEndedError(text(body.error) ?? `http_${status}`, refusal(text(body.error), text(body.error_description)));
            return store(body);
        },

        /** A current access token. `rejected` is one Gateway just refused: renew even if it looks current. */
        async accessToken(options: { rejected?: string } = {}): Promise<string> {
            const current = await read();
            if (!current) throw new SignInEndedError('signed_out', 'Sign in to Nova to continue.');
            if (fresh(current, options.rejected)) return current.access_token!;
            renewing ??= renew(options.rejected).finally(() => {
                renewing = null;
            });
            return renewing;
        },

        /** A fetch for the Nova SDK: a current token on every request, renewed once after a 401. */
        async fetch(input: string, init?: RequestInit): Promise<Response> {
            const send = (token: string) => {
                const headers = new Headers(init?.headers);
                headers.set('authorization', `Bearer ${token}`);
                return env.fetch(input, { ...init, headers });
            };
            const token = await account.accessToken();
            const response = await send(token);
            if (response.status !== 401) return response;
            return send(await account.accessToken({ rejected: token }));
        },

        /** Ends the sign-in at Nova and here. Never waits long on the network. */
        async signOut(): Promise<void> {
            const current = await read();
            await env.storage.remove(STORAGE_KEY);
            if (!current) return;
            await env.fetch(`${env.authUrl()}/oauth/revoke`, {
                method: 'POST',
                headers: { 'content-type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({ client_id: CLIENT_ID, token: current.refresh_token, token_type_hint: 'refresh_token' }).toString(),
                signal: AbortSignal.timeout(5_000)
            }).catch(() => undefined);
        }
    };
    return account;
}

/** Nova's Auth beside the Gateway the settings point at: production unless the Gateway is a local one. */
export function authUrlFor(baseUrl: string): string {
    try {
        const gateway = new URL(baseUrl);
        // The local dev stack: Gateway on 3002, Auth on 3012.
        if (/^(localhost|127\.0\.0\.1)$/.test(gateway.hostname)) return `${gateway.protocol}//${gateway.hostname}:3012`;
    } catch {
        // Not an address: production.
    }
    return PRODUCTION_AUTH_URL;
}

let gatewayBase = '';

/** The extension's account, on the real browser APIs. */
export const novaAccount = createNovaAccount({
    fetch: (input, init) => fetch(input, init),
    storage: {
        get: (key) => chrome.storage.local.get(key),
        set: (items) => chrome.storage.local.set(items),
        remove: (key) => chrome.storage.local.remove(key)
    },
    launchWebAuthFlow: async (url) => {
        const back = await chrome.identity.launchWebAuthFlow({ url, interactive: true });
        if (!back) throw new SignInEndedError('cancelled', 'Signing in was cancelled.');
        return back;
    },
    redirectUrl: () => chrome.identity.getRedirectURL(),
    lock: (name, work) => navigator.locks.request(name, work),
    authUrl: () => authUrlFor(gatewayBase)
});

/** Points the account at the Auth beside this Gateway (the settings' baseUrl). */
export function useGateway(baseUrl: string): void {
    gatewayBase = baseUrl;
}

/** The fetch a Nova SDK client gets for this apiKey: the account's when signed in with Nova. */
export function novaFetch(apiKey: string, baseUrl: string): (input: string, init?: RequestInit) => Promise<Response> {
    if (apiKey !== NOVA_ACCOUNT_KEY) return (input, init) => fetch(input, init);
    useGateway(baseUrl);
    return async (input, init) => {
        try {
            return await novaAccount.fetch(input, init);
        } catch (error) {
            // Signed out elsewhere, removed, or the extension switched off: show the sign-in again.
            if (error instanceof SignInEndedError) {
                const { saveSettings } = await import('./settings');
                await saveSettings({ apiKey: '' });
            }
            throw error;
        }
    };
}
