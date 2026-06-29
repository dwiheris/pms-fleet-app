import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock3,
  Database,
  FileSpreadsheet,
  Search,
  ShieldCheck,
  Ship,
  Upload,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type ModuleMetric = {
  label: string;
  value: string;
  detail: string;
  icon?: LucideIcon;
};

type ModuleFeature = {
  title: string;
  description: string;
  icon?: LucideIcon;
};

type FleetModuleDashboardProps = {
  eyebrow: string;
  title: string;
  description: string;
  accent: string;
  icon: LucideIcon;
  metrics: ModuleMetric[];
  features: ModuleFeature[];
  searchPlaceholder: string;
};

export function FleetModuleDashboard({
  eyebrow,
  title,
  description,
  accent,
  icon: ModuleIcon,
  metrics,
  features,
  searchPlaceholder,
}: FleetModuleDashboardProps) {
  return (
    <div className="space-y-7 pb-10">
      <section
        className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${accent} p-7 text-white shadow-xl md:p-9`}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.22),transparent_32%),radial-gradient(circle_at_bottom_left,rgba(15,23,42,0.35),transparent_40%)]" />
        <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full border border-white/10" />
        <div className="relative grid items-center gap-8 lg:grid-cols-[1fr_250px]">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
                <ModuleIcon className="h-6 w-6" />
              </div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/75">
                {eyebrow}
              </p>
            </div>
            <h1 className="mt-5 text-3xl font-bold tracking-tight md:text-4xl">{title}</h1>
            <p className="mt-3 max-w-3xl leading-7 text-white/80">{description}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button className="bg-white text-slate-950 hover:bg-white/90" disabled>
                <Upload className="mr-2 h-4 w-4" />
                Upload Excel / Folder
              </Button>
              <Badge className="border border-white/20 bg-white/10 px-3 py-2 text-white">
                Module foundation ready
              </Badge>
            </div>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white p-5 shadow-2xl">
            <img
              src="/bks-ship-management-logo.png"
              alt="BKS Ship Management"
              className="mx-auto max-h-28 w-full object-contain"
            />
            <p className="mt-3 border-t border-slate-200 pt-3 text-center text-[10px] font-bold uppercase tracking-[0.2em] text-blue-950">
              Integrated Fleet Control
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon ?? BarChart3;
          return (
            <Card key={metric.label} className="border-blue-100 shadow-sm">
              <CardContent className="flex items-center gap-3 p-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-blue-950">{metric.value}</p>
                  <p className="text-sm font-semibold">{metric.label}</p>
                  <p className="text-[11px] text-muted-foreground">{metric.detail}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <section className="overflow-hidden rounded-2xl border border-blue-100 bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b p-5">
          <div>
            <h2 className="text-lg font-semibold text-blue-950">Fleet Control Workspace</h2>
            <p className="text-sm text-muted-foreground">
              Struktur awal modul siap dihubungkan dengan parser Excel dan database lokal.
            </p>
          </div>
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-9" placeholder={searchPlaceholder} disabled />
          </div>
        </div>

        <div className="grid gap-4 p-5 md:grid-cols-2 xl:grid-cols-3">
          {features.map((feature) => {
            const Icon = feature.icon ?? CheckCircle2;
            return (
              <div
                key={feature.title}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
              >
                <Icon className="h-5 w-5 text-blue-700" />
                <h3 className="mt-3 font-semibold text-blue-950">{feature.title}</h3>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  {feature.description}
                </p>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-blue-50/50 px-5 py-4">
          <div className="flex items-center gap-2 text-sm text-blue-950">
            <Database className="h-4 w-4 text-blue-700" />
            Data akan disimpan pada database lokal browser tanpa menyimpan file Excel asli.
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/">
              Back to control center
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}

export const moduleIcons = {
  vessels: Ship,
  valid: ShieldCheck,
  due: Clock3,
  files: FileSpreadsheet,
  checked: CheckCircle2,
};
