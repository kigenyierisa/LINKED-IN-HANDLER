import { useState, type ReactNode } from "react";
import {
  PenLine, MessageSquareReply, CalendarClock, Settings2, Wand2, Copy, RefreshCw,
  Check, Clock, AlertTriangle, Trash2, CalendarPlus, Send, ShieldCheck, Fingerprint, Zap,
  ChevronRight, ThumbsUp, MessageCircle, Repeat2, KeyRound, Cpu,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";

export type Tab = "write" | "reply" | "queue" | "settings";
const TABS: { id: Tab; label: string; icon: typeof PenLine }[] = [
  { id: "write", label: "Write", icon: PenLine },
  { id: "reply", label: "Reply", icon: MessageSquareReply },
  { id: "queue", label: "Queue", icon: CalendarClock },
  { id: "settings", label: "Settings", icon: Settings2 },
];

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <div className="relative grid place-items-center rounded-full bg-aurora shadow-glow" style={{ width: size, height: size }}>
      <span className="font-semibold leading-none text-primary-foreground" style={{ fontSize: size * 0.62 }}>L</span>
    </div>
  );
}

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("glass rounded-lg p-4", className)}>{children}</section>;
}
function Label({ children }: { children: ReactNode }) {
  return <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{children}</p>;
}
function PrimaryButton({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <button className={cn("group relative flex h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-aurora text-sm font-semibold text-primary-foreground shadow-glow transition hover:brightness-110 active:scale-[0.99]", className)}>
      <span className="pointer-events-none absolute inset-0 shimmer" />
      {children}
    </button>
  );
}
function GhostButton({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <button className={cn("flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-input px-3 text-xs font-medium text-secondary-foreground transition hover:bg-secondary", className)}>
      {children}
    </button>
  );
}
function Chips({ items, active }: { items: string[]; active: string }) {
  const [sel, setSel] = useState(active);
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((t) => (
        <button key={t} onClick={() => setSel(t)}
          className={cn("rounded-full border px-3 py-1 text-xs font-medium transition",
            sel === t ? "border-primary bg-primary text-primary-foreground" : "border-border bg-input text-muted-foreground hover:text-foreground")}>
          {t}
        </button>
      ))}
    </div>
  );
}

function WriteScreen() {
  const drafts = [
    { tag: "Story", text: "Two weeks after our AI forecast shipped, the numbers missed by 40%. Nobody asked the one question that mattered: what did we assume the model knew?" },
    { tag: "Listicle", text: "5 steps before you let AI make a business decision:\n1. Define the decision\n2. Audit your data\n3. Set guardrails…" },
    { tag: "Contrarian", text: "Unpopular opinion: most AI pilots don't fail because of the model. They fail because nobody owns the override button." },
  ];
  const [i, setI] = useState(0);
  const d = drafts[i] ?? drafts[0];
  if (!d) return null;
  return (
    <div className="space-y-3">
      <Card>
        <h2 className="text-xl font-semibold tracking-tight">Turn an idea into a post</h2>
        <p className="mt-1 text-xs text-muted-foreground">Three distinct drafts, written in your voice.</p>
        <div className="mt-4 rounded-xl border border-border bg-input p-3 focus-within:border-primary">
          <textarea rows={3} defaultValue="Lessons from shipping an AI forecasting tool that got it wrong" className="w-full resize-none bg-transparent text-sm outline-hidden placeholder:text-muted-foreground" />
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1"><Fingerprint className="h-3 w-3 text-accent" /> Voice DNA on</span>
            <span>62 / 500</span>
          </div>
        </div>
        <div className="mt-4"><Label>Tone</Label><Chips items={["Professional", "Story", "Bold", "Witty", "Humble"]} active="Story" /></div>
        <PrimaryButton className="mt-4"><Wand2 className="h-4 w-4" /> Generate 3 drafts</PrimaryButton>
      </Card>
      <Card className="p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <span className="flex items-center gap-2 text-sm font-semibold"><PenLine className="h-4 w-4 text-accent" /> Drafts</span>
          <div className="flex gap-1">
            {drafts.map((x, k) => (
              <button key={x.tag} onClick={() => setI(k)} className={cn("h-1.5 rounded-full transition-all", k === i ? "w-6 bg-accent" : "w-1.5 bg-muted-foreground/40")} aria-label={`Draft ${k + 1}`} />
            ))}
          </div>
        </div>
        <div className="p-4">
          <span className="rounded-md bg-accent/10 px-2 py-0.5 text-[11px] font-semibold text-accent">Draft {i + 1} · {d.tag}</span>
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-secondary-foreground">{d.text}</p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <GhostButton><Copy className="h-3.5 w-3.5" />Copy</GhostButton>
            <GhostButton><RefreshCw className="h-3.5 w-3.5" />Rewrite</GhostButton>
            <GhostButton className="border-accent/50 bg-accent/10"><CalendarPlus className="h-3.5 w-3.5" />Schedule</GhostButton>
          </div>
        </div>
      </Card>
    </div>
  );
}

function ReplyScreen() {
  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-center justify-between">
          <Label>Replying to</Label>
          <span className="flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success"><Check className="h-3 w-3" /> Context read</span>
        </div>
        <div className="rounded-xl border border-border bg-input p-3">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-secondary text-xs font-bold text-foreground">AN</div>
            <div className="min-w-0"><p className="truncate text-sm font-semibold">Amara Nankya</p><p className="truncate text-[11px] text-muted-foreground">Head of Data · Kampala · 2h</p></div>
          </div>
          <p className="mt-2.5 line-clamp-3 text-sm text-secondary-foreground">Hot take: the hardest part of AI adoption in East Africa isn't compute. It's trusted, local data. Who's building the pipelines?</p>
          <div className="mt-2.5 flex gap-4 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1"><ThumbsUp className="h-3 w-3" />284</span>
            <span className="flex items-center gap-1"><MessageCircle className="h-3 w-3" />41</span>
            <span className="flex items-center gap-1"><Repeat2 className="h-3 w-3" />12</span>
          </div>
        </div>
        <div className="mt-3 rounded-xl bg-accent/10 px-3 py-2 text-xs text-secondary-foreground">
          <span className="font-semibold text-accent">Thread context:</span> 41 comments, mostly on data quality and funding. Top comment from David O. asks about open datasets.
        </div>
      </Card>
      <Card>
        <Label>Reply as</Label>
        <Chips items={["Add insight", "Agree +", "Ask a question", "Respectful pushback"]} active="Add insight" />
        <PrimaryButton className="mt-4"><MessageSquareReply className="h-4 w-4" /> Generate 3 replies</PrimaryButton>
      </Card>
      {["Fully agree, Amara. At UCU we've found the bottleneck is labelling, not collection. Happy to share our field protocol.",
        "Great point. Curious: are you seeing more traction with government open data or private partnerships?"].map((r, k) => (
        <Card key={k} className="p-3.5">
          <p className="text-sm leading-relaxed text-secondary-foreground">{r}</p>
          <div className="mt-3 flex gap-2"><GhostButton className="flex-1"><Copy className="h-3.5 w-3.5" />Copy</GhostButton><GhostButton className="flex-1 border-accent/50 bg-accent/10"><Send className="h-3.5 w-3.5" />Insert reply</GhostButton></div>
        </Card>
      ))}
    </div>
  );
}

function QueueScreen() {
  const items = [
    { s: "scheduled", t: "Today · 6:30 PM", text: "Proud to have been part of UCU's 2nd Trans-Disciplinary Research Symposium…" },
    { s: "scheduled", t: "Mon · 9:00 AM", text: "5 steps before you let AI make a business decision…" },
    { s: "failed", t: "Yesterday · 8:00 AM", text: "Unpopular opinion: most AI pilots don't fail because of the model…" },
    { s: "done", t: "Dec 12 · 12:37 PM", text: "A startup team gathers around a whiteboard, betting the next quarter…" },
  ] as const;
  const meta = {
    scheduled: { icon: Clock, cls: "text-accent bg-accent/15", label: "Scheduled" },
    failed: { icon: AlertTriangle, cls: "text-warning bg-warning/15", label: "Needs attention" },
    done: { icon: Check, cls: "text-success bg-success/15", label: "Posted" },
  };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {[["2", "Scheduled", "text-accent"], ["1", "Failed", "text-warning"], ["5", "Posted", "text-success"]].map(([n, l, c]) => (
          <div key={l} className="glass rounded-xl p-3 text-center"><p className={cn("text-2xl font-semibold tracking-tight", c)}>{n}</p><p className="text-[11px] text-muted-foreground">{l}</p></div>
        ))}
      </div>
      <p className="flex items-start gap-2 rounded-xl bg-input px-3 py-2 text-[11px] text-muted-foreground"><Zap className="mt-0.5 h-3 w-3 shrink-0 text-accent" />Posts publish while Chrome is open. Missed ones retry when you reopen it.</p>
      <div className="relative space-y-3 pl-5">
        <div className="absolute bottom-2 left-[7px] top-2 w-px bg-border" />
        {items.map((it, k) => {
          const m = meta[it.s]; const Icon = m.icon;
          return (
            <div key={k} className="relative">
              <span className={cn("absolute -left-5 top-4 grid h-3.5 w-3.5 place-items-center rounded-full ring-4 ring-background", it.s === "done" ? "bg-success" : it.s === "failed" ? "bg-warning" : "bg-aurora")} />
              <Card className={cn("p-3.5", it.s === "done" && "opacity-70")}>
                <div className="flex items-center justify-between">
                  <span className={cn("flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold", m.cls)}><Icon className="h-3 w-3" />{m.label}</span>
                  <span className="text-[11px] text-muted-foreground">{it.t}</span>
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-secondary-foreground">{it.text}</p>
                {it.s !== "done" && (
                  <div className="mt-3 flex gap-2">
                    <GhostButton className="flex-1"><CalendarClock className="h-3.5 w-3.5" />Reschedule</GhostButton>
                    {it.s === "failed" ? <GhostButton className="flex-1 border-warning/40 bg-warning/10"><RefreshCw className="h-3.5 w-3.5" />Retry now</GhostButton>
                      : <GhostButton className="flex-1"><Send className="h-3.5 w-3.5" />Post now</GhostButton>}
                    <GhostButton className="px-2.5 text-destructive"><Trash2 className="h-3.5 w-3.5" /></GhostButton>
                  </div>
                )}
              </Card>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SettingsScreen() {
  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold tracking-tight">AI provider</h2>
          <span className="flex items-center gap-1.5 rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success"><span className="h-1.5 w-1.5 rounded-full bg-success" />Connected · 320ms</span>
        </div>
        <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground"><ShieldCheck className="h-3 w-3" />Keys stay in this browser only.</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {["NVIDIA", "OpenAI", "Gemini"].map((p, k) => (
            <button key={p} className={cn("rounded-xl border p-2.5 text-xs font-semibold transition", k === 0 ? "border-primary bg-accent/10" : "border-border bg-input text-muted-foreground")}>{p}</button>
          ))}
        </div>
        <div className="mt-3 space-y-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-border bg-input px-3 py-2.5"><KeyRound className="h-4 w-4 text-muted-foreground" /><span className="flex-1 text-sm tracking-widest">••••••••••••••••a55b</span></div>
          <div className="flex items-center gap-2 rounded-xl border border-border bg-input px-3 py-2.5"><Cpu className="h-4 w-4 text-muted-foreground" /><span className="flex-1 truncate text-sm">nvidia/nemotron-3-ultra-550b</span><ChevronRight className="h-4 w-4 text-muted-foreground" /></div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2"><GhostButton className="h-10">Save</GhostButton><PrimaryButton className="h-10">Test connection</PrimaryButton></div>
      </Card>
      <Card>
        <div className="flex items-center gap-2"><Fingerprint className="h-5 w-5 text-accent" /><h2 className="text-base font-semibold tracking-tight">Voice DNA</h2></div>
        <p className="mt-1 text-xs text-muted-foreground">Paste past posts. LinkedPilot learns how you sound.</p>
        <div className="mt-3 rounded-xl border border-border bg-input p-3 text-sm text-secondary-foreground line-clamp-4">Proud to have been part of UCU's 2nd Trans-Disciplinary Research Symposium 2026: three days of bold ideas, honest conversations, and research that actually speaks to Uganda's realities…</div>
        <div className="mt-4">
          <div className="flex justify-between text-[11px]"><span className="text-muted-foreground">Voice match strength</span><span className="font-semibold text-accent">Strong · 82%</span></div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-input"><div className="h-full w-[82%] rounded-full bg-accent" /></div>
          <div className="mt-3 flex flex-wrap gap-1.5">{["Warm", "Local pride", "Data-driven", "Short paragraphs"].map((t) => <span key={t} className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-secondary-foreground">{t}</span>)}</div>
        </div>
      </Card>
    </div>
  );
}

export function Panel({ initial = "write" }: { initial?: Tab }) {
  const [tab, setTab] = useState<Tab>(initial);
  return (
    <div className="relative flex h-[760px] w-[400px] flex-col overflow-hidden rounded-[20px] bg-panel font-sans text-foreground shadow-panel">
      <header className="flex items-center gap-3 px-5 pb-3 pt-5">
        <Logo />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold tracking-tight leading-none">Linked<span className="text-aurora">Pilot</span></p>
          <p className="text-[11px] text-muted-foreground">Writing desk for LinkedIn</p>
        </div>
        <span className="flex items-center gap-1.5 rounded-full glass px-2.5 py-1 text-[10px] font-semibold text-success"><span className="relative flex h-1.5 w-1.5"><span className="h-1.5 w-1.5 rounded-full bg-success" /></span>Live</span>
      </header>
      <nav className="mx-4 grid grid-cols-4 gap-1 rounded-lg glass p-1" role="tablist">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={cn("flex flex-col items-center gap-0.5 rounded-md border py-2 text-[11px] font-semibold transition",
              tab === id ? "border-border bg-secondary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
            <Icon className="h-4 w-4" />{label}
          </button>
        ))}
      </nav>
      <ScrollArea key={tab} type="always" className="min-h-0 flex-1">
      <main className="px-4 pb-5 pt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
        {tab === "write" && <WriteScreen />}
        {tab === "reply" && <ReplyScreen />}
        {tab === "queue" && <QueueScreen />}
        {tab === "settings" && <SettingsScreen />}
      </main>
      </ScrollArea>
    </div>
  );
}

export function InlineButtons() {
  return (
    <div className="w-[560px] rounded-lg glass p-5 font-sans text-card-foreground shadow-panel">
      <div className="flex items-center gap-2.5">
        <div className="grid h-10 w-10 place-items-center rounded-full bg-secondary text-xs font-bold">AN</div>
        <div><p className="text-sm font-semibold">Amara Nankya</p><p className="text-[11px] text-muted-foreground">Head of Data · 2h</p></div>
      </div>
      <p className="mt-3 text-sm text-secondary-foreground">Hot take: the hardest part of AI adoption in East Africa isn't compute. It's trusted, local data.</p>
      <div className="mt-4 flex items-center gap-2 border-t border-border pt-3">
        {["Like", "Comment", "Repost"].map((a) => <span key={a} className="rounded-md px-3 py-1.5 text-xs text-muted-foreground">{a}</span>)}
        <button className="ml-auto flex items-center gap-1.5 rounded-full bg-aurora px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-glow"><PenLine className="h-3.5 w-3.5" />Reply with LinkedPilot</button>
      </div>
      <div className="mt-4 rounded-xl bg-input p-3">
        <div className="flex items-start gap-2">
          <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-secondary text-[10px] font-bold">DO</div>
          <div className="flex-1"><p className="text-xs font-semibold">David Okello</p><p className="text-xs text-secondary-foreground">Are there any open datasets you'd recommend?</p></div>
          <button className="flex items-center gap-1 rounded-full border border-accent/50 bg-accent/10 px-2.5 py-1 text-[10px] font-semibold"><MessageSquareReply className="h-3 w-3 text-accent" />Draft reply</button>
        </div>
      </div>
    </div>
  );
}
