import { Router, type IRouter } from "express";
import { desc } from "drizzle-orm";
import {
  db,
  alertsTable,
  decoysTable,
  incidentsTable,
  playbookActionsTable,
  threatsTable,
  telemetryPointsTable,
} from "@workspace/db";
import { GetDashboardOverviewQueryParams } from "@workspace/api-zod";
import { ensureSeeded } from "../lib/netsentinelSeed";

const router: IRouter = Router();

function serializeAlert(a: typeof alertsTable.$inferSelect) {
  return {
    id: a.id,
    code: a.code,
    title: a.title,
    severity: a.severity as "critical" | "high" | "medium" | "low",
    status: a.status as "open" | "acknowledged" | "resolved",
    category: a.category,
    sourceIp: a.sourceIp,
    targetAsset: a.targetAsset,
    protocol: a.protocol,
    mitreTactic: a.mitreTactic,
    description: a.description,
    rawPayload: a.rawPayload,
    resolutionNote: a.resolutionNote ?? null,
    createdAt: a.createdAt.toISOString(),
    acknowledgedAt: a.acknowledgedAt ? a.acknowledgedAt.toISOString() : null,
    resolvedAt: a.resolvedAt ? a.resolvedAt.toISOString() : null,
  };
}

async function computeSummaryAndNodes() {
  const [alerts, decoys, incidents, actions, threats, latestPoints] = await Promise.all([
    db.select().from(alertsTable).orderBy(desc(alertsTable.createdAt)),
    db.select().from(decoysTable),
    db.select().from(incidentsTable),
    db.select().from(playbookActionsTable),
    db.select().from(threatsTable),
    db.select().from(telemetryPointsTable).orderBy(desc(telemetryPointsTable.timestamp)).limit(1),
  ]);

  const activeAlerts = alerts.filter((a) => a.status !== "resolved").length;
  const criticalAlerts = alerts.filter((a) => a.status !== "resolved" && a.severity === "critical").length;
  const activeDecoys = decoys.filter((d) => d.status === "active" || d.status === "engaged").length;
  const triggeredDecoys = decoys.filter((d) => d.status === "engaged").length;
  const openIncidents = incidents.filter((i) => i.status !== "resolved").length;
  const pendingActions = actions.filter((a) => a.status === "pending").length;
  const activeThreats = threats.filter((t) => t.status !== "mitigated").length;

  const latest = latestPoints[0];
  const anomalyPenalty = latest ? Math.round(latest.anomalyScore * 0.15) : 5;
  const healthScore = Math.max(
    52,
    Math.min(99.4, Number((99.2 - criticalAlerts * 6.5 - openIncidents * 2.5 - anomalyPenalty * 0.4).toFixed(1))),
  );

  const jitter = () => (Math.random() - 0.5) * 4;

  const summary = {
    activeAlerts,
    criticalAlerts,
    activeDecoys,
    triggeredDecoys,
    openIncidents,
    pendingActions,
    activeThreats,
    networkHealthScore: healthScore,
    packetsPerSec: Math.round((latest ? latest.throughputMbps * 185 : 118000) + jitter() * 900),
    blockedConnections: (latest ? latest.blockedRequests * 14 : 1240) + activeThreats * 32,
    meanTimeToDetectSec: Math.max(11, 24 - Math.min(8, triggeredDecoys * 3)),
    simulationMode: true,
    lastUpdated: new Date().toISOString(),
  };

  const nodes = [
    {
      id: "edge-eu-01",
      name: "EU-Central Auth Edge",
      region: "Frankfurt",
      status: criticalAlerts > 0 ? ("under_attack" as const) : ("healthy" as const),
      cpuPct: Number(Math.min(96, Math.max(22, (criticalAlerts > 0 ? 78 : 34) + jitter())).toFixed(1)),
      latencyMs: Number(Math.max(8, (latest?.latencyMs ?? 22) + (criticalAlerts > 0 ? 9 : 0) + jitter()).toFixed(1)),
      activeConnections: Math.round(4820 + jitter() * 120),
    },
    {
      id: "core-vlan-18",
      name: "Corp Core Switch VLAN-18",
      region: "London",
      status: triggeredDecoys > 0 ? ("degraded" as const) : ("healthy" as const),
      cpuPct: Number(Math.min(95, Math.max(18, (triggeredDecoys > 0 ? 64 : 29) + jitter())).toFixed(1)),
      latencyMs: Number(Math.max(4, 11.4 + (triggeredDecoys > 0 ? 6 : 0) + jitter() * 0.5).toFixed(1)),
      activeConnections: Math.round(2390 + jitter() * 60),
    },
    {
      id: "dns-edge-02",
      name: "DNS Resolver Cluster",
      region: "Virginia",
      status: activeThreats > 3 ? ("degraded" as const) : ("healthy" as const),
      cpuPct: Number(Math.min(92, Math.max(16, 48 + jitter())).toFixed(1)),
      latencyMs: Number(Math.max(5, 14.2 + jitter() * 0.8).toFixed(1)),
      activeConnections: Math.round(6140 + jitter() * 140),
    },
    {
      id: "dmz-fw-01",
      name: "DMZ Perimeter Firewall",
      region: "Singapore",
      status: "healthy" as const,
      cpuPct: Number(Math.min(88, Math.max(14, 31 + jitter())).toFixed(1)),
      latencyMs: Number(Math.max(6, 12.8 + jitter() * 0.6).toFixed(1)),
      activeConnections: Math.round(3210 + jitter() * 90),
    },
  ];

  return { summary, nodes, alerts };
}

router.get("/dashboard/overview", async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = GetDashboardOverviewQueryParams.safeParse(req.query);
    const range = parsed.success ? parsed.data.range ?? "1h" : "1h";

    const limitByRange: Record<string, number> = {
      "15m": 8,
      "1h": 14,
      "6h": 20,
      "24h": 24,
    };
    const pointLimit = limitByRange[range] ?? 14;

    const [{ summary, nodes, alerts }, pointsDesc] = await Promise.all([
      computeSummaryAndNodes(),
      db
        .select()
        .from(telemetryPointsTable)
        .orderBy(desc(telemetryPointsTable.timestamp))
        .limit(pointLimit),
    ]);

    const telemetry = [...pointsDesc].reverse().map((p) => ({
      timestamp: p.timestamp.toISOString(),
      throughputMbps: p.throughputMbps,
      blockedRequests: p.blockedRequests,
      anomalyScore: p.anomalyScore,
      latencyMs: p.latencyMs,
    }));

    const severityOrder = ["critical", "high", "medium", "low"];
    const severityBreakdown = severityOrder.map((severity) => ({
      severity,
      count: alerts.filter((a) => a.severity === severity).length,
    }));

    const categoryMap = new Map<string, number>();
    for (const a of alerts) {
      categoryMap.set(a.category, (categoryMap.get(a.category) ?? 0) + 1);
    }
    const categoryBreakdown = Array.from(categoryMap.entries()).map(([category, count]) => ({
      category,
      count,
    }));

    res.json({
      summary,
      telemetry,
      severityBreakdown,
      categoryBreakdown,
      nodes,
      recentAlerts: alerts.slice(0, 5).map(serializeAlert),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to load dashboard overview");
    res.status(500).json({ error: "Failed to load dashboard overview" });
  }
});

router.post("/diagnostics/tick", async (req, res) => {
  try {
    await ensureSeeded();
    const latestPoints = await db
      .select()
      .from(telemetryPointsTable)
      .orderBy(desc(telemetryPointsTable.timestamp))
      .limit(1);

    const prev = latestPoints[0];
    const nextThroughput = Number(
      Math.max(320, Math.min(980, (prev?.throughputMbps ?? 680) + (Math.random() - 0.48) * 65)).toFixed(1),
    );
    const nextBlocked = Math.max(
      18,
      Math.min(260, Math.round((prev?.blockedRequests ?? 95) + (Math.random() - 0.47) * 28)),
    );
    const nextAnomaly = Number(
      Math.max(15, Math.min(96, (prev?.anomalyScore ?? 58) + (Math.random() - 0.5) * 12)).toFixed(1),
    );
    const nextLatency = Number(
      Math.max(9.5, Math.min(58, (prev?.latencyMs ?? 24) + (Math.random() - 0.5) * 4.5)).toFixed(1),
    );

    const [inserted] = await db
      .insert(telemetryPointsTable)
      .values({
        timestamp: new Date(),
        throughputMbps: nextThroughput,
        blockedRequests: nextBlocked,
        anomalyScore: nextAnomaly,
        latencyMs: nextLatency,
      })
      .returning();

    const { summary, nodes } = await computeSummaryAndNodes();

    res.json({
      point: {
        timestamp: inserted.timestamp.toISOString(),
        throughputMbps: inserted.throughputMbps,
        blockedRequests: inserted.blockedRequests,
        anomalyScore: inserted.anomalyScore,
        latencyMs: inserted.latencyMs,
      },
      summary,
      nodes,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to simulate diagnostics tick");
    res.status(500).json({ error: "Failed to simulate diagnostics tick" });
  }
});

export default router;
