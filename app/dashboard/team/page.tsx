"use client";

import DashboardShell from "@/components/DashboardShell";
import TeamSection from "@/components/TeamSection";
import { useTelemetry } from "@/lib/telemetry/useTelemetry";

export default function TeamPage() {
  const { deviceStatus } = useTelemetry({
    range: "1h",
    limit: 5,
    autoRefresh: false,
    redirectOnUnauth: true,
  });

  return (
    <DashboardShell
      title="Our Team — Group 5"
      subtitle="Identitas tim pengembang METEORA AIoT Weather Station · Electrical Engineering · Telkom University Purwokerto."
      deviceStatus={deviceStatus}
    >
      <section className="m-panel">
        <TeamSection />
      </section>
    </DashboardShell>
  );
}
