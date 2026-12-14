import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { State, UserManager, WebStorageStateStore, type UserManagerSettings } from "oidc-client-ts";
import { AuthProvider, useAuth } from "react-oidc-context";
import type { Form } from "./types";

const env = import.meta.env;
const origins = ["https://rendei.amplify.app", "http://localhost:5173", "http://127.0.0.1:5173"];
const domain = env.VITE_COGNITO_DOMAIN;
const callback = location.origin + "/";
const draftKey = "rendei.draft.v1";
const enabled = env.VITE_AUTH_ENABLED === "true";
const params = new URLSearchParams(location.search);
export const returning = ["code", "state", "error"].some(key => params.has(key));

function cleanUrl() {
  if (returning) history.replaceState(null, "", "/");
}

function settings(): UserManagerSettings | undefined {
  const authority = env.VITE_COGNITO_AUTHORITY, client_id = env.VITE_COGNITO_CLIENT_ID;
  const scope = env.VITE_COGNITO_SCOPE;
  if (!enabled || !origins.includes(location.origin) || location.pathname !== "/" ||
      authority !== "https://cognito-idp.us-east-2.amazonaws.com/us-east-2_Je2Uas8oc" ||
      domain !== "https://us-east-2je2uas8oc.auth.us-east-2.amazoncognito.com" ||
      client_id !== "46fgkaoubi9vuu3g9ksj8frm3c" ||
      scope?.split(/\s+/).sort().join(" ") !== "email openid rendei-api/access") return;
  try {
    return {
      authority, client_id, scope, redirect_uri: callback, response_type: "code",
      disablePKCE: false, automaticSilentRenew: false, loadUserInfo: false,
      validateSubOnSilentRenew: true, requestTimeoutInSeconds: 10,
      stateStore: new WebStorageStateStore({ store: sessionStorage, prefix: "rendei.state." }),
      userStore: new WebStorageStateStore({ store: sessionStorage, prefix: "rendei.session." }),
      metadata: { issuer: authority, authorization_endpoint: domain + "/oauth2/authorize",
        token_endpoint: domain + "/oauth2/token" },
    };
  } catch { return; }
}

const config = settings();
if (!config) cleanUrl();

export function discardDraft() {
  try { sessionStorage.removeItem(draftKey); } catch { /* Almacenamiento deshabilitado. */ }
}

export function pendingDraft(): Form | undefined {
  try {
    const raw = sessionStorage.getItem(draftKey);
    if (!raw) return;
    const draft = JSON.parse(raw);
    if (draft.until > Date.now() && draft.form && typeof draft.form === "object" &&
        Object.values(draft.form).every(v => typeof v === "string")) return draft.form;
  } catch { /* El invitado puede continuar sin almacenamiento. */ }
  discardDraft();
}

type Session = {
  loading: boolean; message?: string; token?: string;
  login?: (form: Form | undefined, register: boolean) => Promise<void>;
  logout?: () => Promise<void>;
  expire?: () => void;
};
export const canRegister = env.VITE_COGNITO_SIGNUP_ENABLED === "true";
const SessionContext = createContext<Session>({
  loading: false, message: enabled ? "El acceso no está disponible en este origen o configuración."
    : "El acceso a cuentas está desactivado en esta versión.",
});
export const useSession = () => useContext(SessionContext);

function SessionProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const [message, setMessage] = useState("");
  const [ending, setEnding] = useState(false);
  const user = !ending && auth.isAuthenticated && !auth.user?.expired ? auth.user : undefined;

  function expire() {
    setMessage("Tu sesión terminó. Vuelve a iniciar sesión.");
    setEnding(true);
    discardDraft();
    void auth.removeUser().catch(() => {});
  }

  useEffect(() => {
    if (!auth.isLoading) cleanUrl();
    if (auth.user?.expired) expire();
  }, [auth.isLoading, auth.user]);

  useEffect(() => {
    if (ending && auth.user) void auth.removeUser().catch(() => {});
  }, [ending, auth.user]);

  useEffect(() => {
    const expired = auth.events.addAccessTokenExpired(expire);
    const renew = auth.events.addAccessTokenExpiring(async () => {
      if (user?.refresh_token && !ending) {
        const refreshed = await auth.signinSilent();
        if (!refreshed) expire();
      }
    });
    return () => { expired(); renew(); };
  }, [user, ending]);

  async function login(form: Form | undefined, register: boolean) {
    discardDraft();
    if (form) {
      try {
        sessionStorage.setItem(draftKey, JSON.stringify({ form, until: Date.now() + 900_000 }));
      } catch {
        setMessage("No se pudo conservar el borrador. Desmarca la opción para continuar.");
        return;
      }
    }
    try {
      // La biblioteca genera el nonce y lo verifica al intercambiar el código.
      const nonce = new State({}).id;
      if (register && canRegister) {
        const managed = new UserManager({ ...config!, metadata: { ...config!.metadata,
          authorization_endpoint: domain + "/signup" } });
        await managed.signinRedirect({ nonce });
      } else {
        await auth.signinRedirect({ nonce });
      }
    } catch {
      setMessage("No se pudo abrir Cognito. Vuelve a intentarlo.");
    }
  }

  async function logout() {
    setEnding(true);
    discardDraft();
    try { await auth.removeUser(); }
    catch { setMessage("No se pudo limpiar la sesión. Cierra esta pestaña."); }
    finally {
      const url = new URL("/logout", domain);
      url.searchParams.set("client_id", config!.client_id);
      url.searchParams.set("logout_uri", callback);
      location.replace(url.href);
    }
  }

  const error = message || (auth.error ? "No se pudo validar la sesión. Vuelve a intentarlo." : "");
  // Al cambiar de cuenta, desmontar también los asistentes y sus solicitudes privadas.
  return <SessionContext.Provider key={user ? "user:" + user.profile.sub : "guest"}
    value={{ loading: auth.isLoading, token: user?.access_token, message: error, login, logout, expire }}>
    {children}
  </SessionContext.Provider>;
}

export function Accounts({ children }: { children: ReactNode }) {
  if (!config) return children;
  return <AuthProvider {...config} onSigninCallback={cleanUrl}>
    <SessionProvider>{children}</SessionProvider>
  </AuthProvider>;
}
