"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const WS_URL = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:4000";

interface Ball {
  seq: number;
  innings: number;
  over_num: number;
  ball_in_over: number;
  batter: string;
  bowler: string;
  runs: number;
  extras: number;
  is_legal: boolean;
  is_wicket: boolean;
  wicket_type?: string | null;
  commentary?: string | null;
}

interface ChatMessage {
  id: number;
  user_name: string;
  text: string;
  created_at?: string;
}

export default function HomePage() {
  const [balls, setBalls] = useState<Ball[]>([]);
  const [summary, setSummary] = useState<string[]>([]);
  const [currentOver, setCurrentOver] = useState(0);
  const [currentInnings, setCurrentInnings] = useState(1);
  const [wsStatus, setWsStatus] = useState<"connecting" | "live" | "offline">("connecting");
  const [tab, setTab] = useState<"feed" | "predict" | "chat" | "ask">("feed");

  const [token, setToken] = useState<string>("");
  const [user, setUser] = useState<{ name: string; role: string } | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");

  const [bucket, setBucket] = useState<"0-5" | "6-10" | "11+">("6-10");
  const [leaderboard, setLeaderboard] = useState<Array<{ user_id: number; name: string; points: number }>>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [toast, setToast] = useState("");

  const lastSeqRef = useRef(0);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const scorecard = useMemo(() => {
    const inn = balls.filter((b) => b.innings === currentInnings);
    let runs = 0;
    let wickets = 0;
    let legal = 0;
    for (const b of inn) {
      runs += Number(b.runs || 0) + Number(b.extras || 0);
      if (b.is_wicket) wickets += 1;
      if (b.is_legal) legal += 1;
    }
    const overs = `${Math.floor(legal / 6)}.${legal % 6}`;
    const rr = legal > 0 ? ((runs / legal) * 6).toFixed(2) : "0.00";
    return { runs, wickets, overs, rr };
  }, [balls, currentInnings]);

  const loadLeaderboard = async () => {
    try {
      const r = await fetch(`${API_URL}/api/matches/demo/leaderboard`);
      const d = await r.json();
      setLeaderboard(d.leaderboard || []);
    } catch {}
  };

  const loadChat = async () => {
    try {
      const r = await fetch(`${API_URL}/api/matches/demo/chat`);
      const d = await r.json();
      setChat(d.messages || []);
    } catch {}
  };

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const cached = localStorage.getItem("krikbuzz_balls");
    if (cached) {
      try {
        const parsed = JSON.parse(cached) as Ball[];
        setBalls(parsed);
        if (parsed.length) lastSeqRef.current = parsed[parsed.length - 1].seq;
      } catch {}
    }

    fetch(`${API_URL}/api/matches`)
      .then((r) => r.json())
      .then((d) => {
        const m = d.matches?.[0];
        if (m) {
          setCurrentOver(m.current_over || 0);
          setCurrentInnings(m.current_innings || 1);
          if (Array.isArray(m.innings_summary)) setSummary(m.innings_summary);
        }
      })
      .catch(() => {});

    loadLeaderboard();
    loadChat();

    let ws: WebSocket;
    let retryTimer: any;

    const connect = () => {
      setWsStatus("connecting");
      ws = new WebSocket(`${WS_URL}/ws?matchId=demo&since=${lastSeqRef.current}`);
      ws.onopen = () => setWsStatus("live");
      ws.onclose = () => {
        setWsStatus("offline");
        retryTimer = setTimeout(connect, 2000);
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "ball") {
            setBalls((prev) => {
              if (prev.some((b) => b.seq === msg.seq)) return prev;
              const next = [...prev, msg].sort((a, b) => a.seq - b.seq);
              lastSeqRef.current = next[next.length - 1].seq;
              localStorage.setItem("krikbuzz_balls", JSON.stringify(next.slice(-120)));
              return next;
            });
            setCurrentOver(msg.over_num);
            if (msg.is_wicket && typeof Notification !== "undefined" && Notification.permission === "granted") {
              new Notification("WICKET!", { body: `${msg.batter} out off ${msg.bowler}` });
            }
          } else if (msg.type === "commentary") {
            setBalls((prev) => prev.map((b) => (b.seq === msg.seq ? { ...b, commentary: msg.commentary } : b)));
          } else if (msg.type === "innings_summary" && Array.isArray(msg.highlights)) {
            setSummary(msg.highlights);
          } else if (msg.type === "chat" && msg.message) {
            setChat((prev) => [...prev.slice(-49), msg.message]);
          } else if (msg.type === "leaderboard_update") {
            loadLeaderboard();
          }
        } catch {}
      };
    };

    connect();
    return () => {
      clearTimeout(retryTimer);
      ws?.close();
    };
  }, []);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const endpoint = authMode === "login" ? "/api/auth/login" : "/api/auth/signup";
    const body = authMode === "login" ? { email, password } : { email, password, name };
    const r = await fetch(`${API_URL}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const d = await r.json();
    if (!r.ok) return showToast(d.error || "Auth failed");
    setToken(d.token);
    setUser(d.user);
    showToast(`Signed in as ${d.user.name}`);
  };

  const submitPrediction = async () => {
    if (!token) return showToast("Log in first to predict");
    const r = await fetch(`${API_URL}/api/matches/demo/predictions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ innings: currentInnings, over: currentOver, bucket }),
    });
    const d = await r.json();
    showToast(r.ok ? `Predicted ${bucket} for over ${currentOver + 1}` : d.error || "Locked");
  };

  const sendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return showToast("Log in first to chat");
    if (!chatInput.trim()) return;
    const r = await fetch(`${API_URL}/api/matches/demo/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ text: chatInput }),
    });
    const d = await r.json();
    if (!r.ok) return showToast(d.error || "Blocked");
    setChatInput("");
  };

  const askMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    const r = await fetch(`${API_URL}/api/matches/demo/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });
    const d = await r.json();
    setAnswer(d.answer || "No answer");
  };

  const startVoiceAsk = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return showToast("Voice recognition not supported in this browser");
    const rec = new SR();
    rec.lang = "en-IN";
    rec.onresult = (ev: any) => {
      const transcript = ev.results[0][0].transcript;
      setQuestion(transcript);
    };
    rec.start();
  };

  const triggerAdminBall = async () => {
    if (!token) return;
    const r = await fetch(`${API_URL}/api/matches/demo/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({}),
    });
    const d = await r.json();
    showToast(r.ok ? `Simulated ball #${d.ball.seq}` : d.error);
  };

  return (
    <main className="max-w-xl mx-auto p-4 space-y-4">
      <header className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Krikbuzz Live</h1>
            <p className="text-xs text-slate-400">India vs Australia · Demo Match (v2)</p>
          </div>
          <span
            className={`text-xs px-2.5 py-1 rounded-full font-medium ${
              wsStatus === "live"
                ? "bg-emerald-500/20 text-emerald-300"
                : wsStatus === "connecting"
                ? "bg-amber-500/20 text-amber-300"
                : "bg-rose-500/20 text-rose-300"
            }`}
          >
            {wsStatus.toUpperCase()}
          </span>
        </div>

        <div className="flex items-baseline justify-between pt-2">
          <div className="text-4xl font-extrabold">
            {scorecard.runs}/{scorecard.wickets}
          </div>
          <div className="text-sm text-slate-300">
            Overs: <span className="font-semibold">{scorecard.overs}</span> · RR:{" "}
            <span className="font-semibold">{scorecard.rr}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          {typeof Notification !== "undefined" && Notification.permission !== "granted" && (
            <button
              onClick={() => Notification.requestPermission()}
              className="text-xs bg-sky-600/20 text-sky-300 border border-sky-500/40 px-3 py-1 rounded-lg"
            >
              Enable Wicket Alerts
            </button>
          )}
          {user?.role === "admin" && (
            <button
              onClick={triggerAdminBall}
              className="text-xs bg-amber-500/20 text-amber-300 border border-amber-500/40 px-3 py-1 rounded-lg"
            >
              Admin: Simulate Ball
            </button>
          )}
        </div>
      </header>

      {summary.length > 0 && (
        <section className="bg-indigo-950/60 border border-indigo-500/40 rounded-2xl p-3 space-y-1.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
            AI Innings Highlights
          </h2>
          <ul className="list-disc list-inside text-xs text-slate-200 space-y-1">
            {summary.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </section>
      )}

      {toast && (
        <div role="status" className="bg-sky-950 border border-sky-700 text-sky-200 text-sm px-3 py-2 rounded-xl">
          {toast}
        </div>
      )}

      <section className="bg-slate-900 border border-slate-800 rounded-2xl p-3">
        {user ? (
          <div className="flex items-center justify-between text-sm">
            <span>
              Signed in as <strong>{user.name}</strong> ({user.role})
            </span>
            <button
              onClick={() => {
                setToken("");
                setUser(null);
              }}
              className="text-xs text-rose-300 underline"
            >
              Sign out
            </button>
          </div>
        ) : (
          <form onSubmit={handleAuth} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            {authMode === "signup" && (
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name"
                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm"
                required
              />
            )}
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm"
              required
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm"
              required
            />
            <div className="flex gap-1.5">
              <button type="submit" className="flex-1 bg-sky-600 hover:bg-sky-500 rounded-lg px-3 py-1.5 text-sm font-medium">
                {authMode === "login" ? "Login" : "Sign up"}
              </button>
              <button
                type="button"
                onClick={() => setAuthMode(authMode === "login" ? "signup" : "login")}
                className="text-xs text-slate-400 px-2"
              >
                {authMode === "login" ? "Signup" : "Login"}
              </button>
            </div>
          </form>
        )}
      </section>

      <nav className="grid grid-cols-4 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
        {(["feed", "predict", "chat", "ask"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`py-2 rounded-lg text-sm font-medium capitalize ${
              tab === t ? "bg-sky-600 text-white" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {t === "ask" ? "Ask AI" : t}
          </button>
        ))}
      </nav>

      {tab === "feed" && (
        <section className="space-y-2">
          {[...balls].reverse().map((b) => (
            <article key={b.seq} className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  #{b.seq} · Over {b.over_num + 1}.{b.ball_in_over}
                </span>
                <span className={`font-bold ${b.is_wicket ? "text-rose-400" : b.runs >= 4 ? "text-emerald-400" : "text-slate-200"}`}>
                  {b.is_wicket ? "W" : !b.is_legal ? `${b.extras}WD` : `${b.runs}`}
                </span>
              </div>
              <div className="text-sm font-medium">
                {b.bowler} to {b.batter}
              </div>
              <p className="text-xs text-slate-300">{b.commentary || "Generating commentary..."}</p>
            </article>
          ))}
        </section>
      )}

      {tab === "predict" && (
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4">
          <div>
            <h2 className="font-semibold">Predict Over {currentOver + 1} Runs</h2>
            <p className="text-xs text-slate-400">Locked once the over starts. Exact: 10 pts, adjacent: 3 pts.</p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(["0-5", "6-10", "11+"] as const).map((b) => (
              <button
                key={b}
                onClick={() => setBucket(b)}
                className={`py-2.5 rounded-xl border text-sm font-semibold ${
                  bucket === b ? "border-sky-500 bg-sky-600/20 text-sky-200" : "border-slate-700 text-slate-300"
                }`}
              >
                {b}
              </button>
            ))}
          </div>
          <button onClick={submitPrediction} className="w-full bg-sky-600 hover:bg-sky-500 py-2.5 rounded-xl font-semibold">
            Submit Prediction
          </button>

          <div className="pt-2 border-t border-slate-800 space-y-2">
            <h3 className="text-sm font-semibold">Leaderboard</h3>
            {leaderboard.length === 0 ? (
              <p className="text-xs text-slate-400">No scored predictions yet.</p>
            ) : (
              leaderboard.map((row, idx) => (
                <div key={row.user_id} className="flex justify-between text-sm">
                  <span>
                    {idx + 1}. {row.name}
                  </span>
                  <span className="font-bold text-emerald-400">{row.points} pts</span>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {tab === "chat" && (
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="h-72 overflow-y-auto space-y-2 pr-1">
            {chat.map((m) => (
              <div key={m.id} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm">
                <span className="font-semibold text-sky-300">{m.user_name}: </span>
                <span>{m.text}</span>
              </div>
            ))}
          </div>
          <form onSubmit={sendChat} className="flex gap-2">
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Say something (5 msg / 10s limit)..."
              className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm"
            />
            <button type="submit" className="bg-sky-600 hover:bg-sky-500 px-4 rounded-xl text-sm font-semibold">
              Send
            </button>
          </form>
        </section>
      )}

      {tab === "ask" && (
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
          <h2 className="font-semibold">Ask the Match (Grounded AI)</h2>
          <form onSubmit={askMatch} className="flex gap-2">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Who is the top scorer?"
              className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm"
            />
            <button type="button" onClick={startVoiceAsk} className="bg-slate-800 px-3 rounded-xl text-xs">
              Voice
            </button>
            <button type="submit" className="bg-sky-600 hover:bg-sky-500 px-4 rounded-xl text-sm font-semibold">
              Ask
            </button>
          </form>
          {answer && (
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm text-slate-200">{answer}</div>
          )}
        </section>
      )}
    </main>
  );
}
