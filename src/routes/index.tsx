import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BarChart3,
  Boxes,
  CalendarDays,
  ClipboardCheck,
  Clock3,
  FileCheck2,
  FileText,
  FileWarning,
  Gauge,
  Settings,
  Ship,
  Wrench,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BKS | Bahtera Khatulistiwa Ship Management" },
      {
        name: "description",
        content: "Integrated ship management monitoring and control center.",
      },
    ],
  }),
  component: ControlCenter,
});

const modules = [
  {
    title: "Class Status",
    description:
      "Monitor class surveys, statutory items, CMS, recommendations, memoranda, and due dates.",
    icon: ClipboardCheck,
    status: "active",
    href: "/class-status",
    accent: "from-blue-600 to-cyan-500",
  },
  {
    title: "PMS",
    description:
      "Planned maintenance, machinery schedules, work orders, running hours, and maintenance history.",
    icon: Settings,
    status: "active",
    href: "/pms",
    accent: "from-indigo-600 to-blue-500",
  },
  {
    title: "Defect List",
    description:
      "Centralized vessel defect tracking, corrective actions, ownership, and close-out.",
    icon: FileWarning,
    status: "active",
    href: "/defects",
    accent: "from-orange-500 to-amber-400",
  },
  {
    title: "Outstanding REQ",
    description:
      "Monitor open requisitions, purchasing progress, delivery status, and critical needs.",
    icon: Clock3,
    status: "active",
    href: "/outstanding-req",
    accent: "from-violet-600 to-purple-400",
  },
  {
    title: "Noon Report",
    description:
      "Voyage progress, weather, fuel consumption, performance, and position monitoring.",
    icon: Gauge,
    status: "active",
    href: "/noon-report",
    accent: "from-sky-600 to-blue-400",
  },
  {
    title: "Certificate Status",
    description:
      "Monitor statutory, class, trading, crew, and equipment certificates with expiry and renewal control.",
    icon: FileCheck2,
    status: "active",
    href: "/certificate-status",
    accent: "from-cyan-700 to-blue-500",
  },
  {
    title: "Performance Report",
    description:
      "Fleet analytics for speed, fuel efficiency, voyage results, engine performance, and operational trends.",
    icon: BarChart3,
    status: "active",
    href: "/performance-report",
    accent: "from-indigo-700 to-blue-500",
  },
  {
    title: "Critical Spare",
    description:
      "Control critical spare stock, minimum quantity, vessel readiness, and requisition progress.",
    icon: Boxes,
    status: "active",
    href: "/critical-spare",
    accent: "from-rose-700 to-orange-500",
  },
  {
    title: "Vessel Report",
    description:
      "Generate complete vessel follow-up reports from Class, PMS, Defect, and Outstanding REQ data.",
    icon: FileText,
    status: "active",
    href: "/vessel-report",
    accent: "from-slate-800 to-cyan-600",
  },
  {
    title: "Daily Report",
    description: "Daily operational, technical, safety, and vessel activity reporting.",
    icon: CalendarDays,
    status: "coming",
    accent: "from-emerald-600 to-teal-400",
  },
  {
    title: "Breakdown & Machinery Reliability",
    description:
      "Track breakdowns, recurring failures, downtime, root causes, and machinery reliability.",
    icon: Wrench,
    status: "coming",
    accent: "from-red-600 to-rose-400",
  },
  {
    title: "Summary",
    description:
      "Executive fleet overview combining class, PMS, defects, reports, requisitions, and reliability.",
    icon: BarChart3,
    status: "coming",
    accent: "from-slate-700 to-slate-500",
  },
] as const;

function ControlCenter() {
  return (
    <div className="space-y-10 pb-10">
      <section className="relative overflow-hidden rounded-3xl bg-slate-950 px-6 py-10 text-white shadow-2xl md:px-10 md:py-14">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(14,165,233,0.28),transparent_34%),radial-gradient(circle_at_bottom_left,rgba(37,99,235,0.22),transparent_35%)]" />
        <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full border border-white/10" />
        <div className="absolute -right-4 -top-8 h-44 w-44 rounded-full border border-white/10" />

        <div className="relative grid items-center gap-10 lg:grid-cols-[1fr_360px]">
          <div>
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <Badge className="border border-cyan-300/20 bg-cyan-400/10 text-cyan-200">
                Fleet Control Center
              </Badge>
              <span className="text-xs font-medium uppercase tracking-[0.22em] text-slate-400">
                Integrated Ship Management
              </span>
            </div>
            <h1 className="max-w-4xl text-3xl font-bold leading-tight tracking-tight md:text-5xl">
              BAHTERA KHATULISTIWA
              <span className="block bg-gradient-to-r from-cyan-300 to-blue-400 bg-clip-text text-transparent">
                SHIP MANAGEMENT CONTROL
              </span>
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-slate-300 md:text-lg">
              One control center for fleet technical performance, compliance, maintenance, and
              operational reporting.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="bg-blue-600 text-white hover:bg-blue-500">
                <Link to="/class-status">
                  Open Class Status
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-300">
                <Ship className="h-4 w-4 text-cyan-300" />
                Fleet-wide monitoring
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white p-6 shadow-xl">
            <img
              src="/bks-ship-management-logo.png"
              alt="BKS Ship Management"
              className="mx-auto h-auto w-full object-contain"
            />
          </div>
        </div>
      </section>

      <section>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-blue-600">
              Control Modules
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight md:text-3xl">
              Fleet management workspace
            </h2>
          </div>
          <p className="max-w-xl text-sm leading-6 text-muted-foreground">
            Each module will use one consistent vessel database and reporting structure, building
            toward a complete management summary.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {modules.map((module) => (
            <ModuleCard key={module.title} module={module} />
          ))}
        </div>
      </section>
    </div>
  );
}

function ModuleCard({ module }: { module: (typeof modules)[number] }) {
  const Icon = module.icon;
  const content = (
    <div className="group relative h-full overflow-hidden rounded-2xl border bg-card p-6 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl">
      <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${module.accent}`} />
      <div className="flex items-start justify-between gap-4">
        <div
          className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-md ${module.accent}`}
        >
          <Icon className="h-6 w-6" />
        </div>
        <ModuleStatus status={module.status} />
      </div>
      <h3 className="mt-5 text-lg font-semibold tracking-tight">{module.title}</h3>
      <p className="mt-2 min-h-20 text-sm leading-6 text-muted-foreground">{module.description}</p>
      <div className="mt-5 flex items-center text-sm font-semibold">
        {module.status === "active" ? (
          <>
            Open module
            <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
          </>
        ) : module.status === "integration" ? (
          "Ready for PMS integration"
        ) : (
          "Module in roadmap"
        )}
      </div>
    </div>
  );

  if (module.href) {
    return (
      <Link to={module.href} className="block h-full">
        {content}
      </Link>
    );
  }

  return content;
}

function ModuleStatus({ status }: { status: (typeof modules)[number]["status"] }) {
  if (status === "active") {
    return <Badge className="bg-emerald-600 text-white">Live</Badge>;
  }
  if (status === "integration") {
    return <Badge className="bg-blue-100 text-blue-700">Integration Ready</Badge>;
  }
  return <Badge variant="outline">Coming Soon</Badge>;
}
