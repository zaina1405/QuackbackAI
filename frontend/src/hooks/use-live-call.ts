import { useCallback, useEffect, useRef, useState } from "react";
import { checkLive, openLive, saveLiveTranscript, type Nudge } from "@/lib/api";
import {
  addDelta,
  CHECK_WORDS,
  taughtWords,
  toLines,
  type Segment,
  type TranscriptDelta,
} from "@/lib/live-call";

export type CallState = "idle" | "connecting" | "live" | "ended";
/** Check again this long after the user goes quiet, even if they said only a few words. */
const PAUSE_MS = 700;
const BOARD_FPS = 2;

function iceReady(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 3000); // send what we have rather than hang
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState === "complete") {
        clearTimeout(timer);
        resolve();
      }
    });
  });
}

/** Copies the board onto white paper twice a second. The board itself is transparent. */
function boardVideo(board: HTMLCanvasElement) {
  const copy = document.createElement("canvas");
  const paint = () => {
    const scale = Math.min(1, 1280 / (board.width || 1));
    const width = Math.max(2, Math.round((board.width * scale) / 2) * 2);
    const height = Math.max(2, Math.round((board.height * scale) / 2) * 2);
    if (copy.width !== width || copy.height !== height) {
      copy.width = width;
      copy.height = height;
    }
    const ctx = copy.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(board, 0, 0, width, height);
  };
  paint();
  const timer = setInterval(paint, 1000 / BOARD_FPS);
  const track = copy.captureStream(BOARD_FPS).getVideoTracks()[0];
  return {
    track,
    stop: () => {
      clearInterval(timer);
      track?.stop();
    },
  };
}

/** One live call with Sam: mic in, voice out, a running transcript and the hidden checker. */
export function useLiveCall(sessionId: string) {
  const [state, setState] = useState<CallState>("idle");
  const [segments, setSegments] = useState<Segment[]>([]);
  const [caught, setCaught] = useState<Nudge[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  const pc = useRef<RTCPeerConnection | null>(null);
  const channel = useRef<RTCDataChannel | null>(null);
  const mic = useRef<MediaStream | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const video = useRef<RTCRtpSender | null>(null);
  const board = useRef<ReturnType<typeof boardVideo> | null>(null);
  const segs = useRef<Segment[]>([]);
  const raised = useRef<string[]>([]);
  const checkedWords = useRef(0);
  const checking = useRef(false);
  const pause = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ticker = useRef<ReturnType<typeof setInterval> | null>(null);

  const release = useCallback(() => {
    if (pause.current) clearTimeout(pause.current);
    if (ticker.current) clearInterval(ticker.current);
    board.current?.stop();
    board.current = null;
    mic.current?.getTracks().forEach((t) => t.stop());
    channel.current?.close();
    pc.current?.close();
    if (audio.current) audio.current.srcObject = null;
    mic.current = null;
    channel.current = null;
    pc.current = null;
    video.current = null;
    setSharing(false);
  }, []);

  /** Ends the call and saves it for scoring. Safe to call twice. */
  const end = useCallback(async () => {
    if (channel.current?.readyState === "open")
      channel.current.send(JSON.stringify({ type: "session.close" }));
    release();
    setState((s) => (s === "idle" ? s : "ended"));
    const lines = toLines(segs.current);
    if (lines.length) await saveLiveTranscript(sessionId, lines);
  }, [release, sessionId]);

  useEffect(
    () => () => {
      if (channel.current?.readyState === "open")
        channel.current.send(JSON.stringify({ type: "session.close" }));
      release();
    },
    [release],
  );

  const check = useCallback(async () => {
    const lines = toLines(segs.current);
    const words = taughtWords(lines);
    if (checking.current || words <= checkedWords.current) return;
    checking.current = true;
    checkedWords.current = words;
    try {
      const { nudge } = await checkLive(sessionId, lines, raised.current);
      if (nudge && channel.current?.readyState === "open") {
        raised.current = [...raised.current, nudge.quote].slice(-50);
        channel.current.send(
          JSON.stringify({
            type: "session.instructions.append",
            delegation_id: null,
            content: nudge.instruction,
          }),
        );
        setCaught((x) => [...x, nudge]);
      }
    } catch {
      /* a missed check must never break the call */
    } finally {
      checking.current = false;
      // They kept talking while the checker was thinking, so look again.
      if (
        channel.current?.readyState === "open" &&
        taughtWords(toLines(segs.current)) - checkedWords.current >= CHECK_WORDS
      )
        void check();
    }
  }, [sessionId]);

  const onEvent = useCallback(
    (raw: string) => {
      const event = JSON.parse(raw) as { type: string; error?: { message?: string } };
      if (
        event.type === "session.input_transcript.delta" ||
        event.type === "session.output_transcript.delta"
      ) {
        segs.current = addDelta(segs.current, event as TranscriptDelta);
        setSegments(segs.current);
        if (event.type === "session.input_transcript.delta") {
          if (pause.current) clearTimeout(pause.current);
          pause.current = setTimeout(() => void check(), PAUSE_MS);
          if (taughtWords(toLines(segs.current)) - checkedWords.current >= CHECK_WORDS)
            void check();
        }
      } else if (event.type === "session.started") setState("live");
      else if (event.type === "session.closed") void end().catch(() => {});
      else if (event.type === "error")
        setError(event.error?.message ?? "Something went wrong on the call.");
    },
    [check, end],
  );

  const start = useCallback(async () => {
    setError(null);
    setState("connecting");
    try {
      mic.current = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      const peer = new RTCPeerConnection();
      pc.current = peer;
      mic.current.getAudioTracks().forEach((t) => peer.addTrack(t, mic.current!));
      // Reserve a video slot now, so the whiteboard can join later without a new call.
      video.current = peer.addTransceiver("video", { direction: "sendonly" }).sender;
      peer.ontrack = (e) => {
        if (e.track.kind !== "audio") return;
        audio.current ??= new Audio();
        audio.current.srcObject = e.streams[0] ?? new MediaStream([e.track]);
        void audio.current
          .play()
          .catch(() => setError("Your browser blocked Sam's voice. Tap the page, then try again."));
      };
      peer.onconnectionstatechange = () => {
        if (peer.connectionState === "failed") {
          setError("The call dropped. What you said is saved, so you can still get your score.");
          void end().catch(() => {});
        }
      };
      const events = peer.createDataChannel("oai-events");
      channel.current = events;
      events.onmessage = (e) => onEvent(String(e.data));
      await peer.setLocalDescription(await peer.createOffer());
      await iceReady(peer);
      const answer = await openLive(sessionId, peer.localDescription!.sdp);
      if (pc.current !== peer) return; // they left while it was connecting
      await peer.setRemoteDescription({ type: "answer", sdp: answer.sdp });
      const stopAt = Date.now() + answer.max_seconds * 1000;
      setSecondsLeft(answer.max_seconds);
      ticker.current = setInterval(() => {
        const left = (stopAt - Date.now()) / 1000;
        setSecondsLeft(Math.max(0, left));
        if (left <= 0)
          void end().catch(() => setError("Couldn't save the call. Check your connection."));
      }, 1000);
    } catch (e) {
      release();
      setState("idle");
      const denied = e instanceof DOMException && e.name === "NotAllowedError";
      setError(
        denied
          ? "Microphone access is off. Allow it in your browser's address bar, then try again."
          : e instanceof Error
            ? e.message
            : "Couldn't start the call.",
      );
    }
  }, [end, onEvent, release, sessionId]);

  const toggleMute = useCallback(() => {
    const next = !muted;
    mic.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
  }, [muted]);

  /** Video costs extra per minute, so the board is only sent while this is on. */
  const shareBoard = useCallback(async (canvas: HTMLCanvasElement | null) => {
    board.current?.stop();
    board.current = canvas ? boardVideo(canvas) : null;
    await video.current?.replaceTrack(board.current?.track ?? null);
    setSharing(Boolean(canvas));
  }, []);

  return {
    state,
    segments,
    caught,
    error,
    muted,
    sharing,
    secondsLeft,
    start,
    end,
    toggleMute,
    shareBoard,
  };
}
