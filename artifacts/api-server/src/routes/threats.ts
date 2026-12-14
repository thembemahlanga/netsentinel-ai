import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, threatsTable, notificationsTable } from "@workspace/db";
import {
  ListThreatsQueryParams,
  GetThreatParams,
  MitigateThreatParams,
} from "@workspace/api-zod";
import { ensureSeeded } from "../lib/netsentinelSeed";

const router: IRouter = Router();

function serializeThreat(t: typeof threatsTable.$inferSelect) {
  return {
    id: t.id,
    code: t.code,
    name: t.name,
    indicator: t.indicator,
    indicatorType: t.indicatorType as "ip" | "domain" | "hash" | "cidr" | "signature",
    severity: t.severity as "critical" | "high" | "medium" | "low",
    status: t.status as "active" | "monitoring" | "mitigated",
    category: t.category,
    originCountry: t.originCountry,
    confidence: t.confidence,
    hitsCount: t.hitsCount,
    mitreTechnique: t.mitreTechnique,
    description: t.description,
    recommendedMitigation: t.recommendedMitigation,
    firstSeen: t.firstSeen.toISOString(),
    lastSeen: t.lastSeen.toISOString(),
  };
}

router.get("/threats", async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = ListThreatsQueryParams.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid threat filter parameters" });
      return;
    }

    const { severity, status, search } = parsed.data;
    const conditions = [];
    if (severity) conditions.push(eq(threatsTable.severity, severity));
    if (status) conditions.push(eq(threatsTable.status, status));

    let rows = await db
      .select()
      .from(threatsTable)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(threatsTable.hitsCount));

    if (search && search.trim()) {
      const term = search.trim().toLowerCase();
      rows = rows.filter(
        (t) =>
          t.code.toLowerCase().includes(term) ||
          t.name.toLowerCase().includes(term) ||
          t.indicator.toLowerCase().includes(term) ||
          t.category.toLowerCase().includes(term) ||
          t.mitreTechnique.toLowerCase().includes(term),
      );
    }

    res.json(rows.map(serializeThreat));
  } catch (err) {
    req.log.error({ err }, "Failed to list threats");
    res.status(500).json({ error: "Failed to list threats" });
  }
});

router.get("/threats/:id", async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = GetThreatParams.safeParse({ id: Number(req.params.id) });
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid threat id" });
      return;
    }
    const [row] = await db
      .select()
      .from(threatsTable)
      .where(eq(threatsTable.id, parsed.data.id));
    if (!row) {
      res.status(404).json({ error: "Threat not found" });
      return;
    }
    res.json(serializeThreat(row));
  } catch (err) {
    req.log.error({ err }, "Failed to get threat");
    res.status(500).json({ error: "Failed to get threat" });
  }
});

router.patch("/threats/:id/mitigate", async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = MitigateThreatParams.safeParse({ id: Number(req.params.id) });
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid threat id" });
      return;
    }

    const [updated] = await db
      .update(threatsTable)
      .set({
        status: "mitigated",
        lastSeen: new Date(),
      })
      .where(eq(threatsTable.id, parsed.data.id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: "Threat not found" });
      return;
    }

    await db.insert(notificationsTable).values({
      title: `Threat ${updated.code} Mitigated`,
      message: `Perimeter block applied to indicator ${updated.indicator}.`,
      severity: "info",
      category: "Threat Radar",
      targetRoute: "/threats",
      read: false,
    });

    res.json(serializeThreat(updated));
  } catch (err) {
    req.log.error({ err }, "Failed to mitigate threat");
    res.status(500).json({ error: "Failed to mitigate threat" });
  }
});

export default router;
