import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { type ReactNode } from "react";

import appCss from "../styles.css?url";
import { AppShell } from "../components/app/AppShell";
import { PresentationLayer } from "@/components/study/PresentationLayer";
import { EmptyState } from "@/components/app/EmptyState";
import { btn } from "@/lib/ui";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <EmptyState title="This page drifted away" body="The page you're looking for doesn't exist or has been moved.">
        <Link to="/" className={btn.primary}>Go home</Link>
      </EmptyState>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <EmptyState mood="thinking" title="This page didn't load"
        body="Something went wrong on our end. You can try again or head back home.">
        <button
          onClick={() => {
            router.invalidate();
            reset();
          }}
          className={btn.primary}
        >
          Try again
        </button>
        <Link to="/" className={btn.secondary}>Go home</Link>
      </EmptyState>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "QuackBack — Learn by teaching" },
      { name: "description", content: "Teach your study companion out loud. Find your gaps. Get your preparedness score." },
      { name: "author", content: "QuackBack" },
      { property: "og:title", content: "QuackBack — Learn by teaching" },
      { property: "og:description", content: "Teach your study companion out loud. Find your gaps. Get your preparedness score." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;600;700&display=swap",
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <AppShell>
        <Outlet />
      </AppShell>
      <PresentationLayer />
    </QueryClientProvider>
  );
}
