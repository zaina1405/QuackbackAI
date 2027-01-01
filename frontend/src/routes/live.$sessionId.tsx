import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Flag, Mic, MicOff, PencilLine, Phone } from "lucide-react";
import { Duck, type DuckMood } from "@/components/app/Duck";
import { Transcript } from "@/components/app/Transcript";
import { Whiteboard } from "@/components/app/Whiteboard";
import { Button } from "@/components/ui/button";
import { useLiveCall } from "@/hooks/use-live-call";
import { finish, getSession } from "@/lib/api";
import { useNameCopy } from "@/lib/companion-name";
import { clock, toLines } from "@/lib/live-call";
import { ui } from "@/lib/ui";

export const Route = createFileRoute("/live/$sessionId")({
  head: () => ({
    meta: [
      { title: "Live call — QuackBack" },
      { name: "description", content: "Teach your study companion out loud, in real time." },
    ],
  }),
  component: LivePage,
});

function LivePage() {
  const { sessionId } = Route.useParams();
  return <LiveCall key={sessionId} sessionId={sessionId} />;
}

function LiveCall({ sessionId }: { sessionId: string }) {
  const nameCopy = useNameCopy();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const session = useQuery({
    queryKey: ["session", sessionId],
    queryFn: () => getSession(sessionId),
    retry: false,
    refetchOnWindowFocus: false,
  });
  const call = useLiveCall(sessionId);
  const [boardOpen, setBoardOpen] = useState(false);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const lines = toLines(call.segments);
  const taught = lines.some((l) => l.role === "teacher");
  const last = lines.at(-1);

  const score = useMutation({
    mutationFn: async () => {
      await call.end();
      return finish(sessionId);
    },
    onSuccess: (report) => {
      sessionStorage.setItem(`report:${sessionId}`, JSON.stringify(report));
      qc.invalidateQueries({ queryKey: ["sessions"] });
      navigate({ to: "/report/$sessionId", params: { sessionId } });
    },
  });

  const live = call.state === "live";
  const mood: DuckMood = !live
    ? "idle"
    : call.caught.length && last?.role === "student"
      ? "confused"
      : last?.role === "student"
        ? "talking"
        : "listening";
  const status = {
    idle: "Use headphones if you can, so Sam doesn't hear himself.",
    connecting: "Calling Sam…",
    live: call.muted
      ? "You're muted."
      : "Sam is listening. Just talk, and he'll cut in if something's off.",
    ended: taught
      ? "Call ended. Get your score when you're ready."
      : "Call ended before you taught anything.",
  }[call.state];

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 px-5 py-8 md:px-10">
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-48">
          <p className={ui.eyebrow}>Live call · beta</p>
          <h1 className="truncate text-2xl font-semibold">{session.data?.topic ?? "…"}</h1>
        </div>
        {live && call.secondsLeft !== null && (
          <span className="font-mono text-sm text-muted-foreground" aria-label="Time left">
            {clock(call.secondsLeft)}
          </span>
        )}
      </header>

      <section className="grid justify-items-center gap-4 text-center">
        <Duck mood={mood} className="w-32" />
        <p role="status" className="text-sm text-muted-foreground">
          {nameCopy(status)}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {call.state === "idle" && (
            <Button onClick={() => void call.start()} disabled={!session.data}>
              <Phone /> {nameCopy("Call Sam")}
            </Button>
          )}
          {live && (
            <>
              <Button variant="outline" aria-pressed={call.muted} onClick={call.toggleMute}>
                {call.muted ? <MicOff /> : <Mic />} {call.muted ? "Unmute" : "Mute"}
              </Button>
              <Button
                variant="outline"
                aria-pressed={boardOpen}
                onClick={() => {
                  if (boardOpen) void call.shareBoard(null);
                  setBoardOpen(!boardOpen);
                }}
              >
                <PencilLine /> {boardOpen ? "Close whiteboard" : "Whiteboard"}
              </Button>
            </>
          )}
          {(live || (call.state === "ended" && taught)) && (
            <Button onClick={() => score.mutate()} disabled={!taught || score.isPending}>
              <Flag /> {score.isPending ? "Grading…" : "Finish & score"}
            </Button>
          )}
        </div>
        {call.error && (
          <p role="alert" className="text-sm text-destructive">
            {nameCopy(call.error)}
          </p>
        )}
        {score.error && (
          <p role="alert" className="text-sm text-destructive">
            Couldn't grade yet: {score.error.message}
          </p>
        )}
        {session.error && (
          <p role="alert" className="text-sm text-destructive">
            {nameCopy("Sam can't find this session. Start a new one from the dashboard.")}
          </p>
        )}
      </section>

      {live && boardOpen && (
        <section aria-label="Whiteboard">
          <label className="mb-2 flex w-fit cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={call.sharing}
              onChange={(e) => void call.shareBoard(e.target.checked ? canvas : null)}
              className="accent-[var(--primary)]"
            />
            {nameCopy("Let Sam see the board")}
          </label>
          <Whiteboard sessionId={sessionId} onCanvas={setCanvas} />
        </section>
      )}

      {lines.length > 0 && (
        <section aria-label="Transcript">
          <Transcript turns={lines.map((l) => ({ ...l, at: "" }))} />
        </section>
      )}
    </main>
  );
}
