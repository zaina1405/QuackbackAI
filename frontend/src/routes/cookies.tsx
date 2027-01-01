import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage } from "@/components/app/LegalPage";
import { btn } from "@/lib/ui";

export const Route = createFileRoute("/cookies")({
  head: () => ({
    meta: [
      { title: "Cookie policy — QuackBack" },
      { name: "description", content: "What QuackBack stores in your browser, and why there is no cookie banner." },
      { property: "og:title", content: "Cookie policy — QuackBack" },
      { property: "og:description", content: "What QuackBack stores in your browser, and why there is no cookie banner." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Cookies,
});

const sections: { h: string; p: string[] }[] = [
  {
    h: "The short version",
    p: [
      "QuackBack sets no cookies of its own and runs no analytics or ads, so there is nothing to accept or reject.",
    ],
  },
  {
    h: "What we store instead",
    p: [
      "Your sign-in, Sam's look, your settings and your demo sessions are kept in your browser's local storage so the app works, as the privacy policy explains. Clearing your browser's site data removes them.",
    ],
  },
  {
    h: "Fonts",
    p: [
      "Our fonts load from Google Fonts, so Google sees the request that fetches them, including your IP address.",
    ],
  },
];

function Cookies() {
  return (
    <LegalPage
      label="Legal"
      title="Cookie policy"
      updated="Last updated December 31, 2026"
      sections={sections}
      actions={
        <>
          <Link to="/privacy" className={btn.outline}>Privacy policy</Link>
          <Link to="/" className={btn.outline}>Back to QuackBack</Link>
        </>
      }
    />
  );
}
