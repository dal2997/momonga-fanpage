"use client";
import { useEffect, useRef, useState } from "react";
import { createReviewMessageHandler } from "@/lib/privateInvestReviewBridge";
import { supabase } from "@/lib/supabase/client";

type State = "loading" | "signed-out" | "denied" | "failed" | "ready";
export default function InvestClient() {
  const [state, setState] = useState<State>("loading");
  const [html, setHtml] = useState("");
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    let active = true, generation = 0, token = "", userId = "", displayed = false, outstanding = 0;
    let loadedRelease = "";
    async function load(accessToken: string, id: string) {
      if (id === userId && displayed) { token = accessToken; return; }
      const run = ++generation; token = accessToken; userId = id; displayed = false;
      setHtml(""); setUpdateAvailable(false); setState("loading");
      if (!accessToken) { setState("signed-out"); return; }
      try {
        const response = await fetch("/api/private-invest/app", { headers: { Authorization: "Bearer " + accessToken }, cache: "no-store" });
        if (!active || generation !== run) return;
        if (response.status === 404) { setState("denied"); return; }
        if (!response.ok) throw new Error("Unavailable");
        const body: unknown = await response.json();
        if (!active || generation !== run) return;
        if (!body || typeof body !== "object" || !("html" in body) || typeof body.html !== "string") throw new Error("Invalid response");
        loadedRelease = "release" in body && typeof body.release === "string" ? body.release : "";
        displayed = true; setHtml(body.html); setState("ready");
      } catch { if (active && generation === run) setState("failed"); }
    }
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      void load(session?.access_token ?? "", session?.user.id ?? "");
    });
    void supabase.auth.getSession().then(({ data }) => load(data.session?.access_token ?? "", data.session?.user.id ?? ""));
    async function checkSession() {
      if (!token || !displayed) return;
      try {
        const response = await fetch("/api/private-invest/session", { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
        if (response.status === 404 && active) { generation++; token = ""; displayed = false; setHtml(""); setState("denied"); }
        const currentRelease = response.headers.get("X-Invest-App-Release");
        if (response.ok && active && loadedRelease && currentRelease && currentRelease !== loadedRelease) setUpdateAvailable(true);
      } catch { /* A transient offline state does not grant access to anyone else. */ }
    }
    let marketFlight: Promise<unknown> | null = null;
    async function marketMessage(event: MessageEvent) {
      const request: unknown = event.data;
      if (event.source !== frame.current?.contentWindow || !token || !request || typeof request !== "object" || !("type" in request) || request.type !== "invest-market-request" || !("id" in request) || typeof request.id !== "string" || !/^\d{1,8}$/.test(request.id)) return;
      const target = frame.current?.contentWindow; const id = request.id;
      if (outstanding >= 8) { target?.postMessage({ type: "invest-market-response", id, ok: false }, "*"); return; }
      outstanding++;
      try {
        if (!marketFlight) {
          const requestToken = token;
          marketFlight = (async () => {
            const response = await fetch("/api/private-invest/market", { headers: { Authorization: "Bearer " + requestToken }, cache: "no-store", signal: AbortSignal.timeout(20000) });
            if (!response.ok) throw new Error("Unavailable");
            return response.json() as Promise<unknown>;
          })().finally(() => { marketFlight = null; });
        }
        const body: unknown = await marketFlight;
        if (active && target === frame.current?.contentWindow) target?.postMessage({ type: "invest-market-response", id, ok: true, body }, "*");
      } catch { if (active && target === frame.current?.contentWindow) target?.postMessage({ type: "invest-market-response", id, ok: false }, "*"); }
      finally { outstanding--; }
    }
    const reviewMessage = createReviewMessageHandler({ frame: () => frame.current?.contentWindow, token: () => token, generation: () => generation, active: () => active });
    window.addEventListener("message", reviewMessage);
    const interval = setInterval(() => { void checkSession(); }, 60000);
    window.addEventListener("message", marketMessage);
    window.addEventListener("focus", checkSession);
    window.addEventListener("pageshow", checkSession);
    return () => { active = false; generation++; token = ""; subscription.subscription.unsubscribe(); clearInterval(interval); window.removeEventListener("message", marketMessage); window.removeEventListener("message", reviewMessage); window.removeEventListener("focus", checkSession); window.removeEventListener("pageshow", checkSession); };
  }, []);
  if (state === "ready") return <><iframe ref={frame} title="나의 투자 복기" srcDoc={html} sandbox="allow-scripts allow-downloads allow-forms allow-popups" referrerPolicy="no-referrer" style={{ position: "fixed", inset: 0, width: "100%", height: "100dvh", border: 0, zIndex: 100 }} />{updateAvailable && <button onClick={() => location.reload()} style={{ position: "fixed", right: 16, bottom: "calc(20px + env(safe-area-inset-bottom))", zIndex: 200, border: 0, borderRadius: 14, padding: "14px 18px", background: "#191f28", color: "white", boxShadow: "0 4px 18px #0003" }}>최신 내용으로 새로고침</button>}</>;
  return <main className="min-h-dvh flex items-center justify-center p-6 text-center"><div>
    <h1 className="text-lg font-semibold">{state === "denied" ? "페이지를 찾을 수 없습니다." : state === "failed" ? "잠시 후 다시 시도해주세요." : state === "signed-out" ? "로그인이 필요합니다." : "확인 중…"}</h1>
    {state === "signed-out" && <a className="inline-block mt-5 underline" href="/login?next=%2Fs%2Finvest">모몽가 로그인</a>}
    {state === "failed" && <button className="block mx-auto mt-5 underline" onClick={() => location.reload()}>다시 시도</button>}
  </div></main>;
}
