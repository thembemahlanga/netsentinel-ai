import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, alertsTable, notificationsTable } from "@workspace/db";
import {
  ListAlertsQueryParams,
  CreateAlertBody,
  GetAlertParams,
  AcknowledgeAlertParams,
  ResolveAlertParams,
  ResolveAlertBody,
} from "@workspace/api-zod";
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

router.get("/alerts", async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = ListAlertsQueryParams.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid alert filter parameters" });
      return;
    }

    const { severity, status, search } = parsed.data;
    const conditions = [];
    if (severity) conditions.push(eq(alertsTable.severity, severity));
    if (status) conditions.push(eq(alertsTable.status, status));

    let rows = await db
      .select()
      .from(alertsTable)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(alertsTable.createdAt));

    if (search && search.trim()) {
      const term = search.trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          r.code.toLowerCase().includes(term) ||
          r.title.toLowerCase().includes(term) ||
          r.sourceIp.toLowerCase().includes(term) ||
          r.targetAsset.toLowerCase().includes(term) ||
          r.category.toLowerCase().includes(term),
      );
    }

    res.json(rows.map(serializeAlert));
  } catch (err) {
    req.log.error({ err }, "Failed to list alerts");
    res.status(500).json({ error: "Failed to list alerts" });
  }
});

router.post("/alerts", async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = CreateAlertBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid signal payload" });
      return;
    }

    const d = parsed.data;
    const randNum = Math.floor(9100 + Math.random() * 899);
    const code = `ALT-${randNum}`;

    const [created] = await db
      .insert(alertsTable)
      .values({
        code,
        title: d.title.trim(),
        severity: d.severity,
        status: "open",
        category: d.category.trim() || "NetOps Signal",
        sourceIp: d.sourceIp?.trim() || "10.24.0.1",
        targetAsset: d.targetAsset.trim(),
        protocol: d.protocol?.trim() || "HTTPS/443",
        mitreTactic: d.mitreTactic?.trim() || "TA0040 Impact",
        description: d.description.trim(),
        rawPayload: `MANUAL_SIGNAL code=${code} target=${d.targetAsset.trim()} severity=${d.severity} src=${d.sourceIp?.trim() || "10.24.0.1"}`,
      })
      .returning();

    await db.insert(notificationsTable).values({
      title: `New Signal ${created.code} Logged`,
      message: `${created.title} (${created.targetAsset}) logged to NetOps Board.`,
      severity: created.severity,
      category: "NetOps",
      targetRoute: "/",
      read: false,
    });

    res.status(201).json(serializeAlert(created));
  } catch (err) {
    req.log.error({ err }, "Failed to create alert");
    res.status(500).json({ error: "Failed to create alert" });
  }
});

router.get("/alerts/:id", async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = GetAlertParams.safeParse({ id: Number(req.params.id) });
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid alert id" });
      return;
    }
    const [row] = await db
      .select()
      .from(alertsTable)
      .where(eq(alertsTable.id, parsed.data.id));
    if (!row) {
      res.status(404).json({ error: "Alert not found" });
      return;
    }
    res.json(serializeAlert(row));
  } catch (err) {
    req.log.error({ err }, "Failed to get alert");
    res.status(500).json({ error: "Failed to get alert" });
  }
});

router.patch("/alerts/:id/acknowledge", async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = AcknowledgeAlertParams.safeParse({ id: Number(req.params.id) });
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid alert id" });
      return;
    }

    const [updated] = await db
      .update(alertsTable)
      .set({
        status: "acknowledged",
        acknowledgedAt: new Date(),
      })
      .where(eq(alertsTable.id, parsed.data.id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: "Alert not found" });
      return;
    }

    await db.insert(notificationsTable).values({
      title: `Alert ${updated.code} Acknowledged`,
      message: `${updated.title} moved to acknowledged status by analyst.`,
      severity: "info",
      category: "Alerts",
      targetRoute: "/threats",
      read: false,
    });

    res.json(serializeAlert(updated));
  } catch (err) {
    req.log.error({ err }, "Failed to acknowledge alert");
    res.status(500).json({ error: "Failed to acknowledge alert" });
  }
});

router.patch("/alerts/:id/resolve", async (req, res) => {
  try {
    await ensureSeeded();
    const parsedParams = ResolveAlertParams.safeParse({ id: Number(req.params.id) });
    if (!parsedParams.success) {
      res.status(400).json({ error: "Invalid alert id" });
      return;
    }
    const parsedBody = ResolveAlertBody.safeParse(req.body ?? {});
    const note = parsedBody.success && parsedBody.data.note ? parsedBody.data.note : "Resolved by security analyst.";

    const now = new Date();
    const [existing] = await db
      .select()
      .from(alertsTable)
      .where(eq(alertsTable.id, parsedParams.data.id));

    if (!existing) {
      res.status(404).json({ error: "Alert not found" });
      return;
    }

    const [updated] = await db
      .update(alertsTable)
      .set({
        status: "resolved",
        resolutionNote: note,
        acknowledgedAt: existing.acknowledgedAt ?? now,
        resolvedAt: now,
      })
      .where(eq(alertsTable.id, parsedParams.data.id))
      .returning();

    await db.insert(notificationsTable).values({
      title: `Alert ${updated.code} Resolved`,
      message: `${updated.title} marked resolved.`,
      severity: "info",
      category: "Alerts",
      targetRoute: "/threats",
      read: false,
    });

    res.json(serializeAlert(updated));
  } catch (err) {
    req.log.error({ err }, "Failed to resolve alert");
    res.status(500).json({ error: "Failed to resolve alert" });
  }
});

export default router;
