import type { OAuthProviderDef } from "@/core/types";
import { consumeOAuthPkce, saveOAuthPkce, saveOAuthReturnSession } from "@/core/storage";
import { generatePkceChallenge, generateRandomString } from "./pkce";

const env = (import.meta.env || {}) as Record<string, string | undefined>;

export const OAUTH_PROVIDERS: OAuthProviderDef[] = [
  {
    id: "google",
    name: "Google",
    abbr: "G",
    iconKey: "google",
    flow: "Client OAuth2 Implicit",
    scopes: ["openid", "profile", "email"],
    clientIdEnv: "VITE_OAUTH_GOOGLE_CLIENT_ID",
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    profileEndpoint: "https://www.googleapis.com/oauth2/v3/userinfo",
    usesPkce: false,
    explanation:
      "Requests basic OpenID Connect profile + email scopes and queries Google's /oauth2/v3/userinfo endpoint using an in-memory bearer token.",
    code: `const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
  headers: { Authorization: "Bearer " + accessToken }
});
const profile = await res.json();`,
    samplePayload: {
      sub: "110248495921238986420",
      name: "Alex Rivera",
      given_name: "Alex",
      family_name: "Rivera",
      email: "alex@example.com",
      email_verified: true,
      locale: "en",
      picture: "https://lh3.googleusercontent.com/a/example",
    },
  },
  {
    id: "github",
    name: "GitHub",
    abbr: "GH",
    iconKey: "github",
    flow: "OAuth Code + Edge Exchange",
    scopes: ["read:user", "user:email"],
    clientIdEnv: "VITE_OAUTH_GITHUB_CLIENT_ID",
    authUrl: "https://github.com/login/oauth/authorize",
    profileEndpoint: "/api/oauth/exchange",
    usesPkce: false,
    usesEdgeExchange: true,
    explanation:
      "GitHub blocks browser CORS on token exchange, so our stateless Cloudflare Function /api/oauth/exchange swaps the code, fetches /user, and discards the token immediately.",
    code: `// Stateless Cloudflare Function (functions/api/oauth/exchange.ts):
const res = await fetch("https://api.github.com/user", {
  headers: { Authorization: "Bearer " + accessToken }
});`,
    samplePayload: {
      login: "alexdev",
      id: 4829104,
      name: "Alex Rivera",
      company: "@acme",
      location: "Bangkok",
      email: "alex@example.com",
      public_repos: 42,
      followers: 128,
      created_at: "2019-04-12T08:15:00Z",
    },
  },
  {
    id: "discord",
    name: "Discord",
    abbr: "DC",
    iconKey: "discord",
    flow: "Client OAuth2 Implicit",
    scopes: ["identify", "email"],
    clientIdEnv: "VITE_OAUTH_DISCORD_CLIENT_ID",
    authUrl: "https://discord.com/oauth2/authorize",
    profileEndpoint: "https://discord.com/api/users/@me",
    usesPkce: false,
    explanation:
      "Fetches Discord's /users/@me endpoint purely in the browser, exposing username, global name, verified email, MFA status, locale, and Nitro tier.",
    code: `const res = await fetch("https://discord.com/api/users/@me", {
  headers: { Authorization: "Bearer " + accessToken }
});`,
    samplePayload: {
      id: "80351110224678912",
      username: "alexdev",
      global_name: "Alex",
      email: "alex@example.com",
      verified: true,
      mfa_enabled: true,
      locale: "en-US",
      premium_type: 2,
    },
  },
  {
    id: "microsoft",
    name: "Microsoft Entra",
    abbr: "MS",
    iconKey: "microsoft",
    flow: "Client SPA PKCE",
    scopes: ["openid", "profile", "User.Read"],
    clientIdEnv: "VITE_OAUTH_MICROSOFT_CLIENT_ID",
    authUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    profileEndpoint: "https://graph.microsoft.com/v1.0/me",
    usesPkce: true,
    explanation:
      "Uses pure client-side SPA PKCE against Microsoft Entra ID to query Microsoft Graph /v1.0/me.",
    code: `const res = await fetch("https://graph.microsoft.com/v1.0/me", {
  headers: { Authorization: "Bearer " + accessToken }
});`,
    samplePayload: {
      id: "87d349ed-44d7-43e1-9a83-5f2406dee5bd",
      displayName: "Alex Rivera",
      userPrincipalName: "alex@outlook.com",
      preferredLanguage: "en-US",
      jobTitle: "Engineer",
    },
  },
  {
    id: "spotify",
    name: "Spotify",
    abbr: "SP",
    iconKey: "spotify",
    flow: "Client PKCE",
    scopes: ["user-read-private", "user-read-email"],
    clientIdEnv: "VITE_OAUTH_SPOTIFY_CLIENT_ID",
    authUrl: "https://accounts.spotify.com/authorize",
    profileEndpoint: "https://api.spotify.com/v1/me",
    usesPkce: true,
    explanation:
      "Pure client-side PKCE flow querying Spotify /v1/me for display name, email, country, subscription tier, and explicit content filters.",
    code: `const res = await fetch("https://api.spotify.com/v1/me", {
  headers: { Authorization: "Bearer " + accessToken }
});`,
    samplePayload: {
      display_name: "Alex",
      email: "alex@example.com",
      country: "TH",
      product: "premium",
      followers: { total: 19 },
      explicit_content: { filter_enabled: false },
    },
  },
  {
    id: "twitch",
    name: "Twitch",
    abbr: "TW",
    iconKey: "twitch",
    flow: "Client Implicit",
    scopes: ["user:read:email"],
    clientIdEnv: "VITE_OAUTH_TWITCH_CLIENT_ID",
    authUrl: "https://id.twitch.tv/oauth2/authorize",
    profileEndpoint: "https://api.twitch.tv/helix/users",
    usesPkce: false,
    explanation:
      "Pure client-side Implicit grant querying Twitch Helix /users for login, broadcaster type, email, and account creation timestamp.",
    code: `const res = await fetch("https://api.twitch.tv/helix/users", {
  headers: { Authorization: "Bearer " + accessToken, "Client-Id": clientId }
});`,
    samplePayload: {
      id: "141981764",
      login: "alexstreams",
      display_name: "AlexStreams",
      broadcaster_type: "affiliate",
      email: "alex@example.com",
      created_at: "2016-12-14T20:32:28Z",
    },
  },
];

export function getProviderClientId(provider: OAuthProviderDef): string {
  return (env[provider.clientIdEnv] || "").trim();
}

export async function startOAuthLogin(provider: OAuthProviderDef): Promise<void> {
  const clientId = getProviderClientId(provider);
  if (!clientId) {
    throw new Error(`Missing ${provider.clientIdEnv}`);
  }

  const stateToken = generateRandomString(16);
  const codeVerifier = provider.usesPkce ? generateRandomString(48) : "";
  const redirectUri = `${window.location.origin}${window.location.pathname}`;

  saveOAuthPkce({
    providerId: provider.id,
    state: stateToken,
    codeVerifier,
    createdAt: Date.now(),
  });
  saveOAuthReturnSession({
    oauthReturnLayers: { l0: true, l1: true, l2: true, l3: false, l4: false, l5: true },
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: provider.scopes.join(" "),
    state: stateToken,
    response_type: provider.usesPkce || provider.usesEdgeExchange ? "code" : "token",
  });

  if (provider.usesPkce) {
    const challenge = await generatePkceChallenge(codeVerifier);
    params.set("code_challenge", challenge);
    params.set("code_challenge_method", "S256");
  }

  window.location.assign(`${provider.authUrl}?${params.toString()}`);
}

export interface OAuthCallbackResult {
  providerId: string;
  payload: Record<string, unknown>;
  isLive: true;
}

const TOKEN_ENDPOINTS: Record<string, string> = {
  microsoft: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
  spotify: "https://accounts.spotify.com/api/token",
};

async function safeReadJson(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text) {
    return { status: res.status, error: res.statusText || "Empty response" };
  }
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object") {
      return parsed as Record<string, unknown>;
    }
    return { status: res.status, value: parsed };
  } catch {
    return { status: res.status, error: text.trim() };
  }
}

export async function handleOAuthCallbackIfPresent(): Promise<OAuthCallbackResult | null> {
  if (typeof window === "undefined") return null;

  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));

  const code = query.get("code");
  const accessToken = hash.get("access_token");
  const oauthError = query.get("error") || hash.get("error");
  const oauthErrorDesc = query.get("error_description") || hash.get("error_description");
  const returnedState = query.get("state") || hash.get("state");

  if (!code && !accessToken && !oauthError) return null;

  const saved = consumeOAuthPkce();
  // Clean sensitive params from address bar immediately
  try {
    window.history.replaceState(null, "", window.location.pathname);
  } catch {
    // ignore
  }

  if (!saved || (returnedState && saved.state !== returnedState)) {
    return null;
  }

  const provider = OAUTH_PROVIDERS.find((p) => p.id === saved.providerId);
  if (!provider) return null;

  if (oauthError) {
    return {
      providerId: provider.id,
      payload: {
        error: oauthError,
        error_description: oauthErrorDesc || "Provider denied or cancelled authorization.",
      },
      isLive: true,
    };
  }

  const clientId = getProviderClientId(provider);
  const redirectUri = `${window.location.origin}${window.location.pathname}`;

  if (provider.usesEdgeExchange && code) {
    const res = await fetch("/api/oauth/exchange", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider: provider.id, code, redirectUri }),
    });
    const data = await safeReadJson(res);
    return { providerId: provider.id, payload: data, isLive: true };
  }

  let token = accessToken || "";
  if (!token && code && provider.usesPkce && TOKEN_ENDPOINTS[provider.id]) {
    const tokenRes = await fetch(TOKEN_ENDPOINTS[provider.id], {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: clientId,
        code,
        redirect_uri: redirectUri,
        code_verifier: saved.codeVerifier,
      }),
    });
    const tokenJson = await safeReadJson(tokenRes);
    if (!tokenRes.ok || typeof tokenJson.access_token !== "string" || !tokenJson.access_token) {
      return {
        providerId: provider.id,
        payload: {
          stage: "token_exchange",
          status: tokenRes.status,
          ...tokenJson,
        },
        isLive: true,
      };
    }
    token = tokenJson.access_token;
  }

  if (!token) return null;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (provider.id === "twitch" && clientId) {
    headers["Client-Id"] = clientId;
  }

  const profileRes = await fetch(provider.profileEndpoint, { headers });
  const payload = await safeReadJson(profileRes);
  return { providerId: provider.id, payload, isLive: true };
}
