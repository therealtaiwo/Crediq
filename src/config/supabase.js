/**
 * CrediQ — Zero-Bandwidth Native Supabase Client (Auth + PostgREST + RPC + Edge Functions)
 * Connects directly to the existing CREDIQ Supabase project (glkzjciuoqdcfkkavioj).
 */

const DEFAULT_SUPABASE_URL = "https://glkzjciuoqdcfkkavioj.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdsa3pqY2l1b3FkY2Zra2F2aW9qIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc2NjU3MDUsImV4cCI6MjEwMzI0MTcwNX0.eWPsiQNbjOtU7Q7C0PXDyLYRqqrNdv-YRza1B3m3FQ4";

const getEnv = (key, fallback = "") => {
  try {
    if (typeof import.meta !== "undefined" && import.meta.env && import.meta.env[key]) {
      return import.meta.env[key];
    }
  } catch {}
  try {
    if (typeof process !== "undefined" && process.env && process.env[key]) {
      return process.env[key];
    }
  } catch {}
  return fallback;
};

export const SUPABASE_URL = getEnv("VITE_SUPABASE_URL", getEnv("SUPABASE_URL", DEFAULT_SUPABASE_URL)).replace(/\/$/, "");
export const SUPABASE_ANON_KEY = getEnv(
  "VITE_SUPABASE_ANON_KEY",
  getEnv("SUPABASE_ANON_KEY", DEFAULT_SUPABASE_ANON_KEY)
);
export const SUPABASE_PUBLISHABLE_KEY = getEnv(
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "sb_publishable_4TVUyZk_TguehhVF0j4lTg_-Kbm_0p6"
);

const SESSION_STORAGE_KEY = "sb-glkzjciuoqdcfkkavioj-auth-token";
const authListeners = new Set();

function readStoredSession() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStoredSession(session) {
  if (typeof window === "undefined") return;
  try {
    if (!session) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {}
}

function notifyAuthListeners(event, session) {
  for (const cb of authListeners) {
    try {
      cb(event, session);
    } catch (err) {
      console.error("[Supabase Auth Listener Error]", err);
    }
  }
}

function normalizeSession(data) {
  if (!data || !data.access_token) return null;
  const expiresAt =
    data.expires_at ||
    (data.expires_in ? Math.floor(Date.now() / 1000) + Number(data.expires_in) : Math.floor(Date.now() / 1000) + 3600);
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token || null,
    token_type: data.token_type || "bearer",
    expires_in: data.expires_in || 3600,
    expires_at: expiresAt,
    user: data.user || null,
  };
}

let refreshPromise = null;

function getJwtExpiry(token) {
  try {
    const payloadPart = String(token || "").split(".")[1];
    if (!payloadPart) return null;
    const normalized = payloadPart.replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(normalized));
    const expiry = Number(claims?.exp);
    return Number.isFinite(expiry) && expiry > 0 ? expiry : null;
  } catch {
    return null;
  }
}

async function ensureFreshSession(forceRefresh = false) {
  let session = readStoredSession();
  if (!session) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  const expiryCandidates = [Number(session.expires_at), getJwtExpiry(session.access_token)]
    .filter((value) => Number.isFinite(value) && value > 0);
  const effectiveExpiry = expiryCandidates.length ? Math.min(...expiryCandidates) : null;
  if (!forceRefresh && effectiveExpiry && effectiveExpiry - nowSec > 60) {
    return session;
  }
  if (!session.refresh_token) return session;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 10_000) : null;
        const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: SUPABASE_ANON_KEY,
          },
          body: JSON.stringify({ refresh_token: session.refresh_token }),
          signal: ctrl?.signal,
        });
        if (!res.ok) {
          if (timer) clearTimeout(timer);
          if (res.status === 400 || res.status === 401) {
            writeStoredSession(null);
            notifyAuthListeners("SIGNED_OUT", null);
            return null;
          }
          return session;
        }
        if (timer) clearTimeout(timer);
        const data = await res.json();
        const next = normalizeSession(data);
        if (next) {
          writeStoredSession(next);
          notifyAuthListeners("TOKEN_REFRESHED", next);
        }
        return next;
      } catch {
        return session;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

// Parse OAuth hash/query callback (#access_token=... or ?error_description=...) on browser startup
async function checkUrlHashForOAuthSession() {
  if (typeof window === "undefined") return null;
  const rawHash = (window.location.hash || "").replace(/^#/, "");
  const rawSearch = window.location.search || "";
  if (!rawHash && !rawSearch) return null;
  try {
    const hashParams = new URLSearchParams(rawHash);
    const queryParams = new URLSearchParams(rawSearch);
    const oauthErr =
      hashParams.get("error_description") ||
      queryParams.get("error_description") ||
      hashParams.get("error") ||
      queryParams.get("error");
    if (oauthErr) {
      try {
        window.sessionStorage.setItem("cq_oauth_error", decodeURIComponent(oauthErr.replace(/\+/g, " ")));
      } catch {}
      window.history.replaceState(null, "", window.location.pathname);
      return null;
    }
    const access_token = hashParams.get("access_token");
    const refresh_token = hashParams.get("refresh_token");
    const expires_in = Number(hashParams.get("expires_in") || 3600);
    if (!access_token) return null;

    // Immediately clean OAuth tokens from URL bar before any network call
    try {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    } catch {}

    // Decode JWT payload as an instant fallback if /auth/v1/user is slow on mobile networks
    let jwtUser = null;
    try {
      const b64 = access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      const claims = JSON.parse(atob(b64));
      if (claims?.sub) {
        jwtUser = {
          id: claims.sub,
          email: claims.email || "",
          user_metadata: claims.user_metadata || {},
          app_metadata: claims.app_metadata || {},
        };
      }
    } catch {}

    let user = null;
    try {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 3500) : null;
      const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${access_token}`,
        },
        signal: ctrl?.signal,
      });
      if (timer) clearTimeout(timer);
      if (userRes.ok) user = await userRes.json();
    } catch {}

    user = user || jwtUser;
    if (!user) return null;

    const session = normalizeSession({
      access_token,
      refresh_token,
      expires_in,
      user,
    });
    writeStoredSession(session);
    notifyAuthListeners("SIGNED_IN", session);
    return session;
  } catch {
    return null;
  }
}

async function getHeaders(overrideToken = null, extra = {}) {
  let token = overrideToken;
  if (!token) {
    const session = await ensureFreshSession();
    token = session?.access_token || SUPABASE_ANON_KEY;
  }
  return {
    "Content-Type": "application/json",
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${token}`,
    ...extra,
  };
}

class PostgrestQueryBuilder {
  constructor(table, overrideToken = null) {
    this.table = table;
    this.overrideToken = overrideToken;
    this.method = "GET";
    this.selectCols = "*";
    this.filters = [];
    this.orderCol = null;
    this.limitVal = null;
    this.bodyData = null;
    this.preferHeaders = [];
    this.expectSingle = false;
    this.maybeSingleFlag = false;
  }

  select(cols = "*") {
    this.selectCols = cols;
    if (this.method !== " GET" && (this.method === "POST" || this.method === "PATCH")) {
      if (!this.preferHeaders.includes("return=representation")) {
        this.preferHeaders.push("return=representation");
      }
    }
    return this;
  }

  insert(payload) {
    this.method = "POST";
    this.bodyData = payload;
    this.preferHeaders.push("return=representation");
    return this;
  }

  upsert(payload, { onConflict } = {}) {
    this.method = "POST";
    this.bodyData = payload;
    this.onConflict = onConflict || null;
    this.preferHeaders.push("resolution=merge-duplicates", "return=representation");
    return this;
  }

  update(payload) {
    this.method = "PATCH";
    this.bodyData = payload;
    this.preferHeaders.push("return=representation");
    return this;
  }

  delete() {
    this.method = "DELETE";
    return this;
  }

  eq(col, val) {
    this.filters.push([col, `eq.${val}`]);
    return this;
  }

  neq(col, val) {
    this.filters.push([col, `neq.${val}`]);
    return this;
  }

  in(col, arr) {
    const formatted = Array.isArray(arr) ? arr.map((v) => `"${String(v).replace(/"/g, '\\"')}"`).join(",") : "";
    this.filters.push([col, `in.(${formatted})`]);
    return this;
  }

  is(col, val) {
    this.filters.push([col, `is.${val === null ? "null" : val}`]);
    return this;
  }

  gt(col, val) {
    this.filters.push([col, `gt.${val}`]);
    return this;
  }

  gte(col, val) {
    this.filters.push([col, `gte.${val}`]);
    return this;
  }

  order(col, { ascending = true } = {}) {
    this.orderCol = `${col}.${ascending ? "asc" : "desc"}`;
    return this;
  }

  limit(n) {
    this.limitVal = n;
    return this;
  }

  single() {
    this.expectSingle = true;
    this.limitVal = 1;
    return this;
  }

  maybeSingle() {
    this.maybeSingleFlag = true;
    this.limitVal = 1;
    return this;
  }

  async execute() {
    try {
      const params = new URLSearchParams();
      if (this.method === "GET" || this.preferHeaders.includes("return=representation")) {
        params.set("select", this.selectCols);
      }
      if (this.onConflict) {
        params.set("on_conflict", this.onConflict);
      }
      for (const [k, v] of this.filters) {
        params.append(k, v);
      }
      if (this.orderCol) params.set("order", this.orderCol);
      if (this.limitVal != null) params.set("limit", String(this.limitVal));

      const extraHeaders = {};
      if (this.preferHeaders.length > 0) {
        extraHeaders.Prefer = Array.from(new Set(this.preferHeaders)).join(",");
      }
      const headers = await getHeaders(this.overrideToken, extraHeaders);
      const url = `${SUPABASE_URL}/rest/v1/${this.table}?${params.toString()}`;

      const requestInit = {
        method: this.method,
        headers,
        body: this.bodyData !== null ? JSON.stringify(this.bodyData) : undefined,
      };
      let res = await fetch(url, requestInit);
      if ((res.status === 401 || res.status === 403) && !this.overrideToken) {
        const refreshed = await ensureFreshSession(true);
        if (refreshed?.access_token) {
          res = await fetch(url, {
            ...requestInit,
            headers: { ...headers, Authorization: `Bearer ${refreshed.access_token}` },
          });
        }
      }

      const text = await res.text();
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }

      if (!res.ok) {
        return {
          data: null,
          error: {
            message: json?.message || json?.error || `HTTP ${res.status}`,
            code: json?.code || String(res.status),
            details: json?.details || null,
          },
        };
      }

      if (this.expectSingle) {
        if (!Array.isArray(json) || json.length === 0) {
          return { data: null, error: { message: "Row not found", code: "PGRST116" } };
        }
        return { data: json[0], error: null };
      }

      if (this.maybeSingleFlag) {
        return { data: Array.isArray(json) ? json[0] || null : json, error: null };
      }

      return { data: json, error: null };
    } catch (err) {
      return { data: null, error: { message: err?.message || "Network error", code: "NETWORK_ERROR" } };
    }
  }

  then(resolve, reject) {
    return this.execute().then(resolve, reject);
  }

  catch(onRejected) {
    return this.execute().catch(onRejected);
  }
}

export function createSupabaseClient(overrideToken = null) {
  return {
    from(table) {
      return new PostgrestQueryBuilder(table, overrideToken);
    },

    async rpc(fnName, args = {}) {
      try {
        const headers = await getHeaders(overrideToken);
        const url = `${SUPABASE_URL}/rest/v1/rpc/${fnName}`;
        const requestInit = { method: "POST", headers, body: JSON.stringify(args) };
        let res = await fetch(url, requestInit);
        if ((res.status === 401 || res.status === 403) && !overrideToken) {
          const refreshed = await ensureFreshSession(true);
          if (refreshed?.access_token) {
            res = await fetch(url, {
              ...requestInit,
              headers: { ...headers, Authorization: `Bearer ${refreshed.access_token}` },
            });
          }
        }
        const text = await res.text();
        let json = null;
        try {
          json = text ? JSON.parse(text) : null;
        } catch {
          json = text;
        }
        if (!res.ok) {
          return {
            data: null,
            error: {
              message: json?.message || json?.error || `RPC ${fnName} failed (${res.status})`,
              code: json?.code || String(res.status),
            },
          };
        }
        return { data: json, error: null };
      } catch (err) {
        return { data: null, error: { message: err?.message || "RPC network error" } };
      }
    },

    functions: {
      async invoke(fnSlug, { body = {}, headers: customHeaders = {} } = {}) {
        try {
          const headers = await getHeaders(overrideToken, customHeaders);
          const res = await fetch(`${SUPABASE_URL}/functions/v1/${fnSlug}`, {
            method: "POST",
            headers,
            body: JSON.stringify(body),
          });
          const text = await res.text();
          let json = null;
          try {
            json = text ? JSON.parse(text) : null;
          } catch {
            json = { text };
          }
          if (!res.ok) {
            return {
              data: null,
              error: {
                message: json?.error || json?.message || `Edge Function ${fnSlug} returned ${res.status}`,
                status: res.status,
              },
            };
          }
          return { data: json, error: null };
        } catch (err) {
          return { data: null, error: { message: err?.message || "Edge function network error" } };
        }
      },
    },

    auth: {
      async getSession() {
        await checkUrlHashForOAuthSession();
        const session = await ensureFreshSession();
        return { data: { session }, error: null };
      },

      async getUser(jwt = null) {
        try {
          const headers = await getHeaders(jwt);
          const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers });
          if (!res.ok) {
            return { data: { user: null }, error: { message: "Invalid or expired token", status: res.status } };
          }
          const user = await res.json();
          return { data: { user }, error: null };
        } catch (err) {
          return { data: { user: null }, error: { message: err?.message || "Auth check failed" } };
        }
      },

      async signUp({ email, password, options = {} }) {
        try {
          const res = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: SUPABASE_ANON_KEY,
            },
            body: JSON.stringify({
              email,
              password,
              data: options.data || {},
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            return {
              data: { user: null, session: null },
              error: { message: data?.msg || data?.error_description || data?.message || "Sign up failed", code: data?.error_code },
            };
          }
          const session = normalizeSession(data);
          const user = data.user || session?.user || (data.id ? data : null);
          if (session) {
            writeStoredSession(session);
            notifyAuthListeners("SIGNED_IN", session);
          }
          return { data: { user, session }, error: null };
        } catch (err) {
          return { data: { user: null, session: null }, error: { message: err?.message || "Network error" } };
        }
      },

      async signInWithPassword({ email, password }) {
        try {
          const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: SUPABASE_ANON_KEY,
            },
            body: JSON.stringify({ email, password }),
          });
          const data = await res.json();
          if (!res.ok) {
            return {
              data: { user: null, session: null },
              error: {
                message: data?.error_description || data?.msg || data?.message || "Invalid email or password",
                code: data?.error_code || "invalid_credentials",
              },
            };
          }
          const session = normalizeSession(data);
          if (session) {
            writeStoredSession(session);
            notifyAuthListeners("SIGNED_IN", session);
          }
          return { data: { user: session?.user || null, session }, error: null };
        } catch (err) {
          return { data: { user: null, session: null }, error: { message: err?.message || "Network error" } };
        }
      },

      async signInWithOAuth({ provider = "google", options = {} }) {
        if (typeof window === "undefined") {
          return { data: null, error: { message: "OAuth requires a browser window" } };
        }
        const redirectTo = options.redirectTo || `${window.location.origin}/`;
        const params = new URLSearchParams({
          provider,
          redirect_to: redirectTo,
          prompt: "select_account",
        });
        const url = `${SUPABASE_URL}/auth/v1/authorize?${params.toString()}`;
        window.location.href = url;
        return { data: { provider, url }, error: null };
      },

      async resetPasswordForEmail(email, options = {}) {
        try {
          const redirectTo =
            options.redirectTo || (typeof window !== "undefined" ? window.location.origin : "https://crediq.com.ng");
          const res = await fetch(
            `${SUPABASE_URL}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                apikey: SUPABASE_ANON_KEY,
              },
              body: JSON.stringify({ email }),
            }
          );
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            return {
              data: null,
              error: { message: data?.msg || data?.message || "Failed to send password reset email" },
            };
          }
          return { data: {}, error: null };
        } catch (err) {
          return { data: null, error: { message: err?.message || "Network error" } };
        }
      },

      async signOut() {
        const session = readStoredSession();
        writeStoredSession(null);
        if (session?.access_token) {
          fetch(`${SUPABASE_URL}/auth/v1/logout`, {
            method: "POST",
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${session.access_token}`,
            },
          }).catch(() => {});
        }
        notifyAuthListeners("SIGNED_OUT", null);
        return { error: null };
      },

      onAuthStateChange(callback) {
        authListeners.add(callback);
        // Fire initial session check asynchronously (avoid double-firing when OAuth hash already notified SIGNED_IN)
        (async () => {
          const oauthSession = await checkUrlHashForOAuthSession();
          if (oauthSession) return;
          const session = await ensureFreshSession();
          callback("INITIAL_SESSION", session);
        })();
        return {
          data: {
            subscription: {
              unsubscribe() {
                authListeners.delete(callback);
              },
            },
          },
        };
      },
    },
  };
}

export const supabase = createSupabaseClient();
export default supabase;
