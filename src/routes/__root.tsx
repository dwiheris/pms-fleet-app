import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import {
  Anchor,
  BarChart3,
  Boxes,
  FileCheck2,
  FileText,
  FileWarning,
  Gauge,
  Home,
  LayoutDashboard,
  Clock3,
  Settings,
} from "lucide-react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Toaster } from "@/components/ui/sonner";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">{error.message}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "BKS HERI Control" },
      {
        name: "description",
        content: "Bahtera Khatulistiwa Ship Management integrated fleet control center.",
      },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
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
      <div className="min-h-screen bg-background text-foreground">
        <header className="app-navbar sticky top-0 z-40 border-b border-border bg-card/80 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center gap-4 px-6 py-3">
            <Link to="/" className="flex shrink-0 items-center gap-2 font-semibold tracking-tight">
              <Anchor className="h-5 w-5 text-primary" />
              <span>BKS CONTROL</span>
            </Link>
            <nav className="ml-auto flex items-center gap-1 overflow-x-auto text-xs">
              <NavLink to="/" exact icon={<Home className="h-4 w-4" />}>
                Home
              </NavLink>
              <NavLink to="/class-status" exact icon={<LayoutDashboard className="h-4 w-4" />}>
                Class Status
              </NavLink>
              <NavLink to="/pms" icon={<Settings className="h-4 w-4" />}>
                PMS
              </NavLink>
              <NavLink to="/defects" icon={<FileWarning className="h-4 w-4" />}>
                Defect List
              </NavLink>
              <NavLink to="/outstanding-req" icon={<Clock3 className="h-4 w-4" />}>
                Outstanding PR
              </NavLink>
              <NavLink to="/noon-report" icon={<Gauge className="h-4 w-4" />}>
                Noon Report
              </NavLink>
              <NavLink to="/certificate-status" icon={<FileCheck2 className="h-4 w-4" />}>
                Certificate
              </NavLink>
              <NavLink to="/performance-report" icon={<BarChart3 className="h-4 w-4" />}>
                Performance
              </NavLink>
              <NavLink to="/critical-spare" icon={<Boxes className="h-4 w-4" />}>
                Critical Spare
              </NavLink>
              <NavLink to="/vessel-report" exact icon={<FileText className="h-4 w-4" />}>
                Vessel Report
              </NavLink>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-6 py-8">
          <Outlet />
        </main>
        <Toaster richColors position="top-right" />
      </div>
    </QueryClientProvider>
  );
}

function NavLink({
  to,
  children,
  icon,
  exact,
}: {
  to: string;
  children: ReactNode;
  icon?: ReactNode;
  exact?: boolean;
}) {
  return (
    <Link
      to={to}
      activeOptions={{ exact: !!exact }}
      activeProps={{ className: "bg-primary text-primary-foreground hover:bg-primary/90" }}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
    >
      {icon}
      {children}
    </Link>
  );
}
