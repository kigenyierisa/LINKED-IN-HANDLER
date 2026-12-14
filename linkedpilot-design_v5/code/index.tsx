import { createFileRoute } from "@tanstack/react-router";
import { Panel, InlineButtons, Logo, type Tab } from "@/components/linkedpilot/Panel";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "LinkedPilot — Extension interface design" },
      { name: "description", content: "A charcoal-glass interface design for LinkedPilot, the AI agent that writes, replies to and schedules LinkedIn posts." },
      { property: "og:title", content: "LinkedPilot — Extension interface design" },
      { property: "og:description", content: "Write, reply, queue and settings screens for the LinkedPilot browser extension." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const SCREENS: { tab: Tab; title: string }[] = [
  { tab: "write", title: "Write" },
  { tab: "reply", title: "Reply" },
  { tab: "queue", title: "Queue" },
  { tab: "settings", title: "Settings" },
];

function Index() {
  return (
    <div className="min-h-screen bg-gallery px-8 py-14 font-sans">
      <header className="mx-auto flex max-w-6xl items-center gap-4">
        <Logo size={44} />
        <div>
          <h1 className="text-3xl font-semibold">Linked<span className="text-aurora">Pilot</span></h1>
          <p className="text-sm text-muted-foreground">Side panel interface for the LinkedIn AI agent. Every panel is clickable.</p>
        </div>
      </header>
      <div className="mx-auto mt-12 flex max-w-[1760px] flex-wrap justify-center gap-10">
        {SCREENS.map((s) => (
          <figure key={s.tab} data-testid={`screen-${s.tab}`} className="flex flex-col items-center gap-3">
            <Panel initial={s.tab} />
            <figcaption className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">{s.title}</figcaption>
          </figure>
        ))}
        <figure data-testid="screen-inline" className="flex flex-col items-center gap-3">
          <InlineButtons />
          <figcaption className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">On LinkedIn: inline buttons</figcaption>
        </figure>
      </div>
    </div>
  );
}
