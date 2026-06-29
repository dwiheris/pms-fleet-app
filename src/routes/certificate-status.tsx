import { createFileRoute } from "@tanstack/react-router";
import { CalendarClock, FileCheck2, ShieldAlert, Ship } from "lucide-react";

import { FleetModuleDashboard } from "@/components/fleet-module-dashboard";

export const Route = createFileRoute("/certificate-status")({
  head: () => ({ meta: [{ title: "Certificate Status | BKS HERI Control" }] }),
  component: CertificateStatus,
});

function CertificateStatus() {
  return (
    <FleetModuleDashboard
      eyebrow="Fleet Compliance Control"
      title="Certificate Status"
      description="Monitor vessel statutory, class, trading, crew, and equipment certificates with expiry control and renewal planning."
      accent="from-slate-950 via-blue-950 to-cyan-600"
      icon={FileCheck2}
      searchPlaceholder="Search vessel, certificate, or authority..."
      metrics={[
        { label: "Vessels", value: "0", detail: "Registered fleet", icon: Ship },
        { label: "Certificates", value: "0", detail: "All certificate records", icon: FileCheck2 },
        { label: "Expiring soon", value: "0", detail: "Due within 90 days", icon: CalendarClock },
        { label: "Expired", value: "0", detail: "Immediate attention", icon: ShieldAlert },
      ]}
      features={[
        {
          title: "Certificate Register",
          description: "Certificate number, issuer, issue date, expiry date, and vessel ownership.",
          icon: FileCheck2,
        },
        {
          title: "Expiry Monitoring",
          description: "Status valid, due soon, and expired with configurable warning periods.",
          icon: CalendarClock,
        },
        {
          title: "Renewal Control",
          description: "Track renewal plans, responsible persons, document updates, and remarks.",
          icon: ShieldAlert,
        },
      ]}
    />
  );
}
