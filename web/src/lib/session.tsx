"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getToken, setToken, type Lang, type Me } from "./api";

interface SessionCtx {
  me: Me | null;
  loading: boolean;
  lang: Lang;
  setLang: (l: Lang) => void;
  refresh: () => Promise<Me | null>;
  signOut: () => void;
}

const Ctx = createContext<SessionCtx | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [lang, setLangState] = useState<Lang>("en");

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setMe(null);
      setLoading(false);
      return null;
    }
    try {
      const m = await api<Me>("/me");
      setMe(m);
      setLangState(m.user.language || "en");
      return m;
    } catch {
      setToken(null);
      setMe(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("haulkit.lang") as Lang | null;
      if (saved) setLangState(saved);
    } catch {}
    refresh();
  }, [refresh]);

  const setLang = (l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem("haulkit.lang", l);
    } catch {}
    if (me) api("/me", { method: "PATCH", json: { language: l } }).catch(() => {});
  };

  const signOut = () => {
    setToken(null);
    setMe(null);
    window.location.href = "/login";
  };

  return <Ctx.Provider value={{ me, loading, lang, setLang, refresh, signOut }}>{children}</Ctx.Provider>;
}

export function useSession() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useSession outside provider");
  return c;
}

export function homeFor(me: Me | null): string {
  if (!me) return "/login";
  if (me.user.role === "reviewer" || me.user.role === "superadmin") return "/review";
  if (!me.company) return "/setup";
  return me.user.role === "driver" ? "/app" : "/dashboard";
}
