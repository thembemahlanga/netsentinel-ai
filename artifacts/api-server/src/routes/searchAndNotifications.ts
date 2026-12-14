import { Router, type IRouter } from "express";
import { desc, eq } from "drizzle-orm";
import {
  db,
  alertsTable,
  decoysTable,
  incidentsTable,
  playbookActionsTable,
  threatsTable,
  notificationsTable,
} from "@workspace/db";
import {
  GlobalSearchQueryParams,
  MarkNotificationReadParams,
} from "@workspace/api-zod";
import { ensureSeeded } from "../lib/netsentinelSeed";

const router: IRouter = Router();

function serializeNotification(n: typeof notificationsTable.$inferSelect) {
  return {
    id: n.id,
    title: n.title,
    message: n.message,
    severity: n.severity as "critical" | "high" | "medium" | "low" | "info",
    category: n.category,
    targetRoute: n.targetRoute,
    read: n.read,
    createdAt: n.createdAt.toISOString(),
  };
}

router.get("/search", async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = GlobalSearchQueryParams.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Search query parameter q is required" });
      return;
    }

    const q = parsed.data.q.trim().toLowerCase();
    const [alerts, incidents, actions, threats, decoys] = await Promise.all([
      db.select().from(alertsTable).orderBy(desc(alertsTable.createdAt)),
      db.select().from(incidentsTable).orderBy(desc(incidentsTable.updatedAt)),
      db.select().from(playbookActionsTable),
      db.select().from(threatsTable).orderBy(desc(threatsTable.hitsCount)),
      db.select().from(decoysTable).orderBy(desc(decoysTable.interactionsCount)),
    ]);

    const matchedAlerts = q
      ? alerts.filter(
          (a) =>
            a.code.toLowerCase().includes(q) ||
            a.title.toLowerCase().includes(q) ||
            a.sourceIp.toLowerCase().includes(q) ||
            a.targetAsset.toLowerCase().includes(q) ||
            a.category.toLowerCase().includes(q) ||
            a.severity.toLowerCase().includes(q),
        )
      : [];

    const matchedIncidents = q
      ? incidents.filter(
          (i) =>
            i.code.toLowerCase().includes(q) ||
            i.title.toLowerCase().includes(q) ||
            i.playbookName.toLowerCase().includes(q) ||
            i.aiSummary.toLowerCase().includes(q),
        )
      : [];

    const matchedThreats = q
      ? threats.filter(
          (t) =>
            t.code.toLowerCase().includes(q) ||
            t.name.toLowerCase().includes(q) ||
            t.indicator.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q) ||
            t.mitreTechnique.toLowerCase().includes(q),
        )
      : [];

    const matchedDecoys = q
      ? decoys.filter(
          (d) =>
            d.name.toLowerCase().includes(q) ||
            d.decoyType.toLowerCase().includes(q) ||
            d.ipAddress.toLowerCase().includes(q) ||
            d.segment.toLowerCase().includes(q),
        )
      : [];

    res.json({
      query: parsed.data.q,
      alerts: matchedAlerts.slice(0, 6).map((a) => ({
        id: a.id,
        code: a.code,
        title: a.title,
        severity: a.severity,
        status: a.status,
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
      })),
      incidents: matchedIncidents.slice(0, 6).map((inc) => {
        const incActions = actions.filter((a) => a.incidentId === inc.id);
        return {
          id: inc.id,
          code: inc.code,
          title: inc.title,
          severity: inc.severity,
          status: inc.status,
          playbookName: inc.playbookName,
          aiSummary: inc.aiSummary,
          rootCause: inc.rootCause,
          confidenceScore: inc.confidenceScore,
          affectedAssets: inc.affectedAssets ?? [],
          pendingActionsCount: incActions.filter((a) => a.status === "pending").length,
          approvedActionsCount: incActions.filter((a) => a.status === "approved").length,
          createdAt: inc.createdAt.toISOString(),
          updatedAt: inc.updatedAt.toISOString(),
        };
      }),
      threats: matchedThreats.slice(0, 6).map((t) => ({
        id: t.id,
        code: t.code,
        name: t.name,
        indicator: t.indicator,
        indicatorType: t.indicatorType,
        severity: t.severity,
        status: t.status,
        category: t.category,
        originCountry: t.originCountry,
        confidence: t.confidence,
        hitsCount: t.hitsCount,
        mitreTechnique: t.mitreTechnique,
        description: t.description,
        recommendedMitigation: t.recommendedMitigation,
        firstSeen: t.firstSeen.toISOString(),
        lastSeen: t.lastSeen.toISOString(),
      })),
      decoys: matchedDecoys.slice(0, 6).map((d) => ({
        id: d.id,
        name: d.name,
        decoyType: d.decoyType,
        ipAddress: d.ipAddress,
        segment: d.segment,
        status: d.status,
        interactionsCount: d.interactionsCount,
        lastActivityAt: d.lastActivityAt.toISOString(),
        cpuLoad: d.cpuLoad,
        uptimeHours: d.uptimeHours,
        description: d.description,
      })),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to execute global search");
    res.status(500).json({ error: "Failed to execute global search" });
  }
});

router.get("/notifications", async (req, res) => {
  try {
    await ensureSeeded();
    const items = await db
      .select()
      .from(notificationsTable)
      .orderBy(desc(notificationsTable.createdAt))
      .limit(25);
    const unreadCount = items.filter((n) => !n.read).length;
    res.json({
      unreadCount,
      items: items.map(serializeNotification),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to list notifications");
    res.status(500).json({ error: "Failed to list notifications" });
  }
});

router.patch("/notifications/:id/read", async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = MarkNotificationReadParams.safeParse({ id: Number(req.params.id) });
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid notification id" });
      return;
    }

    const [updated] = await db
      .update(notificationsTable)
      .set({ read: true })
      .where(eq(notificationsTable.id, parsed.data.id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: "Notification not found" });
      return;
    }

    res.json(serializeNotification(updated));
  } catch (err) {
    req.log.error({ err }, "Failed to mark notification read");
    res.status(500).json({ error: "Failed to mark notification read" });
  }
});

router.post("/notifications/read-all", async (req, res) => {
  try {
    await ensureSeeded();
    await db.update(notificationsTable).set({ read: true });
    const items = await db
      .select()
      .from(notificationsTable)
      .orderBy(desc(notificationsTable.createdAt))
      .limit(25);
    res.json({
      unreadCount: 0,
      items: items.map(serializeNotification),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to mark all notifications read");
    res.status(500).json({ error: "Failed to mark all notifications read" });
  }
});

export default router;
