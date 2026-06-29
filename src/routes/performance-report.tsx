import { createFileRoute } from "@tanstack/react-router";
import { Activity, BarChart3, Fuel, Gauge, Ship } from "lucide-react";

import { FleetModuleDashboard } from "@/components/fleet-module-dashboard";

export const Route = createFileRoute("/performance-report")({
  head: () => ({ meta: [{ title: "Performance Report | BKS HERI Control" }] }),
  component: PerformanceReport,
});

function PerformanceReport() {
  return (
    <FleetModuleDashboard
      eyebrow="Fleet Performance Analytics"
      title="Performance Report"
      description="Analyze vessel speed, fuel efficiency, engine performance, voyage results, and operational trends across reporting periods."
      accent="from-slate-950 via-indigo-950 to-blue-600"
      icon={BarChart3}
      searchPlaceholder="Search vessel, voyage, or report period..."
      metrics={[
        { label: "Vessels", value: "0", detail: "Fleet in analysis", icon: Ship },
        { label: "Reports", value: "0", detail: "Performance periods", icon: BarChart3 },
        { label: "Average speed", value: "-", detail: "Fleet weighted average", icon: Gauge },
        { label: "Fuel efficiency", value: "-", detail: "Consumption per NM", icon: Fuel },
      ]}
      features={[
        {
          title: "Voyage Performance",
          description: "Compare actual speed, reference speed, distance, steaming time, and RPM.",
          icon: Gauge,
        },
        {
          title: "Fuel Efficiency",
          description: "Analyze fuel consumption by type, distance, voyage, and operating condition.",
          icon: Fuel,
        },
        {
          title: "Trend Analysis",
          description: "Monthly vessel comparison and early visibility of performance degradation.",
          icon: Activity,
        },
      ]}
    />
  );
}
