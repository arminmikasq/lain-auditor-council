"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, Play, FileCode2, Loader2, Zap, AlertTriangle } from "lucide-react";
import { mdToHtml } from "@/lib/md";

type PersonaId = "whitehat" | "blackhat" | "optimist" | "foreman";

interface PanelMeta {
  id: PersonaId;
  name: string;
  title: string;
  emoji: string;
  color: string;
}

const PANEL_META: Record<PersonaId, PanelMeta> = {
  whitehat: { id: "whitehat", name: "Lain", title: "White-Hat Auditor", emoji: "🛡️", color: "#22d3ee" },
  blackhat: { id: "blackhat", name: "Yor", title: "Black-Hat Attacker", emoji: "🗡️", color: "#f43f5e" },
  optimist: { id: "optimist", name: "Aria", title: "VC Optimist", emoji: "🚀", color: "#a855f7" },
  foreman:  { id: "foreman",  name: "Foreman", title: "Council Verdict", emoji: "⚖️", color: "#fbbf24" },
};

const ORDER: PersonaId[] = ["whitehat", "blackhat", "optimist", "foreman"];

interface SampleSummary {
  id: string;
  name: string;
  blurb: string;
  flavor: string;
}

export default function Home() {
  const [source, setSource] = useState("");
  const [contractName, setContractName] = useState("");
  const [running, setRunning] = useState(false);
  const [activeId, setActiveId] = useState<PersonaId | null>(null);
  const [replies, setReplies] = useState<Record<PersonaId, string>>({
    whitehat: "", blackhat: "", optimist: "", foreman: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [reasoning, setReasoning] = useState<Record<PersonaId, number>>({
    whitehat: 0, blackhat: 0, optimist: 0, foreman: 0,
  });
  const [samples, setSamples] = useState<SampleSummary[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    fetch("/api/samples").then((r) => r.json()).then((d) => setSamples(d.samples ?? [])).catch(() => {});
  }, []);

  const loadSample = async (id: string) => {
    if (running) return;
    const r = await fetch(`/api/samples/${id}`);
    if (!r.ok) return;
    const s = await r.json();
    setSource(s.source);
    setContractName(s.name);
  };

  const reset = () => {
    setReplies({ whitehat: "", blackhat: "", optimist: "", foreman: "" });
    setErrors({});
    setReasoning({ whitehat: 0, blackhat: 0, optimist: 0, foreman: 0 });
    setActiveId(null);
  };

  const start = async () => {
    if (running || source.trim().length < 20) return;
    reset();
    setRunning(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const res = await fetch("/api/debate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, contractName: contractName || undefined }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const t = await res.text().catch(() => "");
        setErrors((e) => ({ ...e, _: `HTTP ${res.status}: ${t.slice(0, 160)}` }));
        setRunning(false);
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const events = buf.split("\n\n");
        buf = events.pop() ?? "";
        for (const evt of events) {
          if (!evt.trim()) continue;
          const lines = evt.split("\n");
          let event = "message";
          let data = "";
          for (const ln of lines) {
            if (ln.startsWith("event:")) event = ln.slice(6).trim();
            else if (ln.startsWith("data:")) data += ln.slice(5).trim();
          }
          if (!data) continue;
          let parsed: Record<string, unknown>;
          try { parsed = JSON.parse(data); } catch { continue; }
          handleEvent(event, parsed);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes("aborted")) setErrors((e) => ({ ...e, _: msg }));
    } finally {
      setRunning(false);
      setActiveId(null);
    }
  };

  const handleEvent = (event: string, data: Record<string, unknown>) => {
    if (event === "turn_start") {
      const id = data.id as PersonaId;
      setActiveId(id);
    } else if (event === "delta") {
      const id = data.id as PersonaId;
      const text = (data.text as string) ?? "";
      setReplies((prev) => ({ ...prev, [id]: prev[id] + text }));
    } else if (event === "reasoning") {
      const id = data.id as PersonaId;
      const chars = (data.chars as number) ?? 0;
      setReasoning((prev) => ({ ...prev, [id]: chars }));
    } else if (event === "error") {
      const id = data.id as string;
      const message = (data.message as string) ?? "unknown";
      setErrors((e) => ({ ...e, [id]: message }));
    } else if (event === "fatal") {
      setErrors((e) => ({ ...e, _: (data.message as string) ?? "fatal" }));
    }
  };

  const stop = () => {
    abortRef.current?.abort();
  };

  return (
    <main className="min-h-dvh px-4 py-6 max-w-7xl mx-auto">
      {/* Header */}
      <header className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl glass flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-cyan-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Lain Auditor Council</h1>
            <p className="text-xs text-[color:var(--text-dim)]">Three MiMo agents debate your Solidity. Live.</p>
          </div>
        </div>
        <div className="text-[10px] font-mono px-2 py-1 rounded-md glass text-[color:var(--text-dim)]">
          xmtp/mimo-v2.5-pro
        </div>
      </header>

      <div className="grid lg:grid-cols-[420px_1fr] gap-5">
        {/* LEFT — input */}
        <section className="glass-strong p-4 flex flex-col gap-3 lg:sticky lg:top-4 self-start">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <FileCode2 className="w-4 h-4 text-cyan-400" />
            Contract source
          </div>

          <input
            type="text"
            value={contractName}
            onChange={(e) => setContractName(e.target.value)}
            placeholder="Contract name (optional)"
            className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/10 text-sm font-mono focus:outline-none focus:border-cyan-400"
            disabled={running}
          />

          <textarea
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="Paste your Solidity contract here..."
            rows={12}
            className="code-area w-full"
            disabled={running}
            spellCheck={false}
            style={{ resize: "vertical", minHeight: "180px", maxHeight: "320px" }}
          />

          <div>
            <div className="text-[11px] uppercase tracking-wider text-[color:var(--text-dim)] mb-1.5">
              Or load sample
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {samples.map((s) => (
                <button
                  key={s.id}
                  onClick={() => loadSample(s.id)}
                  disabled={running}
                  className="text-left px-3 py-2 rounded-md glass hover:bg-white/[0.06] transition disabled:opacity-50"
                >
                  <div className="flex items-center gap-2">
                    <FlavorPill flavor={s.flavor} />
                    <span className="text-sm font-medium">{s.name}</span>
                  </div>
                  <div className="text-[11px] text-[color:var(--text-dim)] mt-0.5">{s.blurb}</div>
                </button>
              ))}
            </div>
          </div>

          {!running ? (
            <button
              className="btn-primary w-full"
              onClick={start}
              disabled={source.trim().length < 20}
            >
              <Play className="w-4 h-4" />
              Convene Council
            </button>
          ) : (
            <button className="btn-ghost w-full" onClick={stop}>
              <Loader2 className="w-4 h-4 animate-spin" />
              Stop debate
            </button>
          )}

          {errors._ && (
            <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-md px-3 py-2 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errors._}</span>
            </div>
          )}
        </section>

        {/* RIGHT — debate stream */}
        <section className="flex flex-col gap-4">
          {ORDER.map((id) => (
            <CouncilPanel
              key={id}
              meta={PANEL_META[id]}
              text={replies[id]}
              isActive={activeId === id}
              isCompleted={replies[id].length > 0 && activeId !== id && !running ? true : (replies[id].length > 0 && activeId !== id)}
              isPending={replies[id].length === 0 && activeId !== id}
              isForeman={id === "foreman"}
              error={errors[id]}
              reasoningChars={reasoning[id]}
            />
          ))}

          {!running && replies.foreman.length === 0 && replies.whitehat.length === 0 && (
            <EmptyState />
          )}
        </section>
      </div>

      <footer className="mt-10 text-center text-[11px] text-[color:var(--text-dim)] font-mono">
        MiMo Hackathon · 9router · multi-agent debate · streamed via SSE
      </footer>
    </main>
  );
}

function FlavorPill({ flavor }: { flavor: string }) {
  const styles: Record<string, string> = {
    honeypot: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    rugpull: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    legit: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    experimental: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  };
  const cls = styles[flavor] ?? "bg-white/5 text-white/70 border-white/10";
  return (
    <span className={`text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border ${cls} font-mono`}>
      {flavor}
    </span>
  );
}

function CouncilPanel({
  meta, text, isActive, isCompleted, isPending, isForeman, error, reasoningChars,
}: {
  meta: PanelMeta;
  text: string;
  isActive: boolean;
  isCompleted: boolean;
  isPending: boolean;
  isForeman: boolean;
  error?: string;
  reasoningChars: number;
}) {
  const isThinking = isActive && !text && reasoningChars > 0;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={`glass-strong p-4 transition-all ${isActive ? "ring-1" : ""} ${isForeman ? "border-amber-500/30" : ""}`}
      style={{
        boxShadow: isActive ? `0 0 0 1px ${meta.color}55, 0 0 30px ${meta.color}22` : undefined,
      }}
    >
      <div className="flex items-center gap-3 mb-3">
        <div
          className="w-9 h-9 rounded-full flex items-center justify-center text-lg shrink-0"
          style={{ background: `${meta.color}1a`, border: `1px solid ${meta.color}55` }}
        >
          {meta.emoji}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm" style={{ color: meta.color }}>{meta.name}</span>
            <span className="text-[11px] text-[color:var(--text-dim)] font-mono">{meta.title}</span>
          </div>
          <div className="text-[10px] text-[color:var(--text-dim)]">
            {isActive && !isThinking && <span className="inline-flex items-center gap-1.5 text-cyan-300"><Zap className="w-3 h-3" /> speaking…</span>}
            {isThinking && <span className="inline-flex items-center gap-1.5 text-purple-300"><Loader2 className="w-3 h-3 animate-spin" /> thinking… <span className="font-mono">({reasoningChars} chars reasoned)</span></span>}
            {isCompleted && <span className="text-emerald-400/80">delivered verdict</span>}
            {isPending && <span>awaiting turn…</span>}
          </div>
        </div>
      </div>

      {error && (
        <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-md px-3 py-2 mb-2">
          {error}
        </div>
      )}

      <AnimatePresence>
        {text ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className={`markdown-body text-sm text-[color:var(--text)] ${isForeman ? "font-medium" : ""}`}
            dangerouslySetInnerHTML={{ __html: mdToHtml(text) }}
          />
        ) : isActive ? (
          <div className="text-sm text-[color:var(--text-dim)]">
            <span className="typing-dot">●</span>
            <span className="typing-dot">●</span>
            <span className="typing-dot">●</span>
          </div>
        ) : (
          <div className="text-xs text-[color:var(--text-dim)] italic">
            {isForeman ? "will synthesize once council finishes" : "queued"}
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function EmptyState() {
  return (
    <div className="glass p-8 text-center">
      <div className="text-3xl mb-2">⚖️</div>
      <h3 className="font-semibold text-sm mb-1">Council is idle</h3>
      <p className="text-xs text-[color:var(--text-dim)] max-w-sm mx-auto">
        Paste a Solidity contract on the left, or load a sample. Three MiMo agents will debate it live, then a foreman will deliver the verdict.
      </p>
    </div>
  );
}
