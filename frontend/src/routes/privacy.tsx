import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage } from "@/components/app/LegalPage";
import { btn } from "@/lib/ui";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy policy — QuackBack" },
      { name: "description", content: "What QuackBack stores, what it sends, and who receives it." },
      { property: "og:title", content: "Privacy policy — QuackBack" },
      { property: "og:description", content: "What QuackBack stores, what it sends, and who receives it." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Privacy,
});

const sections: { h: string; p: string[] }[] = [
  { h: "The short version", p: [
    "QuackBack is a study app where you teach a topic to Sam, an AI duck. To do that it needs what you say, type, draw or upload. We use it only to run your study sessions and score them.",
  ] },
  { h: "What you give us", p: [
    "Topics, notes and files you add to a session (such as slides, PDFs, documents or images), what you say or type while teaching, and the scores and feedback that come out of it.",
    "If you create an account: your name, email and password. If you use the demo, no account details are needed.",
    "Sam's name, outfit, colors and app theme you pick.",
  ] },
  { h: "What's stored on your device", p: [
    "Right now, your account, sign-in, Sam's look and your demo settings are saved in your browser's local storage on this device. Clearing your browser data removes them. They are not shared across devices.",
    "Session details like Sam's opening question are kept in your browser's session storage and are cleared when you close the tab.",
    "Earned XP is saved separately in this browser as completed session IDs and their awarded scores. It survives refreshes and older sessions leaving the demo history, but clearing site data removes it.",
    "In the browser demo, up to 100 sessions (topics, source notes, typed explanations, transcripts and scores) are saved locally so history, streaks and badges survive a refresh. Whiteboard sketches are saved in this tab's session storage for your report. Neither is sent to a study service in demo mode. Clearing site data removes this history.",
    "Study sheets and score images are created on your device and downloaded or copied only when you choose. A score image contains the topic, score and duck outfit; check it before sharing.",
    "Friends in the browser demo are fictional profiles. Your friend list and incoming or outgoing request changes are saved locally, separately for each demo account. Demo requests are not sent to real people; no notes, transcripts, email addresses or whiteboards are shared with these profiles.",
  ] },
  { h: "Voice", p: [
    "When you tap the mic, QuackBack uses your browser's built-in speech recognition. Depending on your browser, your voice may be sent to your browser maker (for example Google in Chrome) to turn it into text. Sam's spoken replies use your device's built-in voices.",
    "On a live call with Sam, your voice, and the whiteboard if you choose to show it, are sent to OpenAI so Sam can listen and answer in real time.",
  ] },
  { h: "Our study service", p: [
    "When QuackBack is connected to its study service, your topics, notes, uploaded files and what you teach are sent there so Sam can reply, ask questions and grade the session. That service may use an AI provider to generate Sam's replies.",
  ] },
  { h: "Live board links", p: [
    "When you copy a whiteboard link, what you draw is relayed through a public message service so another device can watch it. Anyone who has the link can see that board. Close the link when you're done.",
  ] },
  { h: "Analytics and cookies", p: [
    "QuackBack runs no analytics and no ads, and sets no cookies of its own.",
  ] },
  { h: "Fonts", p: [
    "Our fonts load from Google Fonts, so your browser contacts Google's servers when you open the site, which shares your IP address and browser details with Google.",
  ] },
  { h: "Your choices", p: [
    "You can use the demo without an account, type instead of using the mic, and delete what's stored in your browser by signing out and clearing site data.",
  ] },
  { h: "Changes", p: ["If this policy changes, we'll update this page and the date above."] },
];

function Privacy() {
  return (
    <LegalPage
      label="Legal"
      title="Privacy policy"
      updated="Last updated December 31, 2026"
      sections={sections}
      actions={
        <>
          <Link to="/" className={btn.primary}>Back to QuackBack</Link>
          <Link to="/cookies" className={btn.outline}>Cookie policy</Link>
        </>
      }
    />
  );
}
