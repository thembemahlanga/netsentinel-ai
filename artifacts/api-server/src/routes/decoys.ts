import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, decoysTable, decoyEventsTable, notificationsTable } from "@workspace/db";
import {
  ListDecoysQueryParams,
  GetDecoyParams,
  UpdateDecoyStatusParams,
  UpdateDecoyStatusBody,
  SimulateDecoyProbeParams,
} from "@workspace/api-zod";
import { ensureSeeded } from "../lib/netsentinelSeed";

const router: IRouter = Router();

function serializeDecoy(d: typeof decoysTable.$inferSelect) {
  return {
    id: d.id,
    name: d.name,
    decoyType: d.decoyType,
    ipAddress: d.ipAddress,
    segment: d.segment,
    status: d.status as "active" | "engaged" | "isolated" | "standby",
    interactionsCount: d.interactionsCount,
    lastActivityAt: d.lastActivityAt.toISOString(),
    cpuLoad: d.cpuLoad,
    uptimeHours: d.uptimeHours,
    description: d.description,
  };
}

function serializeDecoyEvent(e: typeof decoyEventsTable.$inferSelect) {
  return {
    id: e.id,
    decoyId: e.decoyId,
    attackerIp: e.attackerIp,
    action: e.action,
    severity: e.severity as "critical" | "high" | "medium" | "low",
    payload: e.payload,
    timestamp: e.timestamp.toISOString(),
  };
}

const SIMULATED_PROBES = [
  {
    attackerIp: "185.220.101.47",
    action: "Simulated Credential Replay Probe",
    severity: "high",
    payload: "AUTH_ATTEMPT user=admin_backup key=sha256:canary91f0 (trapped in sandbox)",
  },
  {
    attackerIp: "10.24.18.92",
    action: "Simulated Honeytoken File Access",
    severity: "critical",
    payload: "OPEN \\\\Decoy\\Secrets\\aws_root_keys_canary.csv -> alert emitted",
  },
  {
    attackerIp: "91.214.124.88",
    action: "Simulated Port & Banner Fingerprint",
    severity: "medium",
    payload: "TCP SYN-ACK fingerprint scan across emulated service ports (22, 445, 5432)",
  },
];

router.get("/decoys", async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = ListDecoysQueryParams.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid decoy query parameters" });
      return;
    }

    const { status, type } = parsed.data;
    const conditions = [];
    if (status) conditions.push(eq(decoysTable.status, status));

    let rows = await db
      .select()
      .from(decoysTable)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(decoysTable.interactionsCount));

    if (type && type.trim()) {
      const term = type.trim().toLowerCase();
      rows = rows.filter((d) => d.decoyType.toLowerCase().includes(term));
    }

    res.json(rows.map(serializeDecoy));
  } catch (err) {
    req.log.error({ err }, "Failed to list decoys");
    res.status(500).json({ error: "Failed to list decoys" });
  }
});

router.get("/decoys/:id", async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = GetDecoyParams.safeParse({ id: Number(req.params.id) });
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid decoy id" });
      return;
    }

    const [decoy] = await db
      .select()
      .from(decoysTable)
      .where(eq(decoysTable.id, parsed.data.id));
    if (!decoy) {
      res.status(404).json({ error: "Decoy not found" });
      return;
    }

    const events = await db
      .select()
      .from(decoyEventsTable)
      .where(eq(decoyEventsTable.decoyId, decoy.id))
      .orderBy(desc(decoyEventsTable.timestamp));

    res.json({
      decoy: serializeDecoy(decoy),
      events: events.map(serializeDecoyEvent),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get decoy detail");
    res.status(500).json({ error: "Failed to get decoy detail" });
  }
});

router.patch("/decoys/:id/status", async (req, res) => {
  try {
    await ensureSeeded();
    const parsedParams = UpdateDecoyStatusParams.safeParse({ id: Number(req.params.id) });
    const parsedBody = UpdateDecoyStatusBody.safeParse(req.body);
    if (!parsedParams.success || !parsedBody.success) {
      res.status(400).json({ error: "Invalid decoy status update" });
      return;
    }

    const [updated] = await db
      .update(decoysTable)
      .set({
        status: parsedBody.data.status,
        lastActivityAt: new Date(),
      })
      .where(eq(decoysTable.id, parsedParams.data.id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: "Decoy not found" });
      return;
    }

    await db.insert(notificationsTable).values({
      title: `${updated.name} Status Updated`,
      message: `Decoy environment switched to ${updated.status.toUpperCase()} mode.`,
      severity: "info",
      category: "Decoy Grid",
      targetRoute: "/decoys",
      read: false,
    });

    const events = await db
      .select()
      .from(decoyEventsTable)
      .where(eq(decoyEventsTable.decoyId, updated.id))
      .orderBy(desc(decoyEventsTable.timestamp));

    res.json({
      decoy: serializeDecoy(updated),
      events: events.map(serializeDecoyEvent),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to update decoy status");
    res.status(500).json({ error: "Failed to update decoy status" });
  }
});

router.post("/decoys/:id/simulate-probe", async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = SimulateDecoyProbeParams.safeParse({ id: Number(req.params.id) });
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid decoy id" });
      return;
    }

    const [decoy] = await db
      .select()
      .from(decoysTable)
      .where(eq(decoysTable.id, parsed.data.id));
    if (!decoy) {
      res.status(404).json({ error: "Decoy not found" });
      return;
    }

    const probe = SIMULATED_PROBES[Math.floor(Math.random() * SIMULATED_PROBES.length)];
    const now = new Date();

    await db.insert(decoyEventsTable).values({
      decoyId: decoy.id,
      attackerIp: probe.attackerIp,
      action: probe.action,
      severity: probe.severity,
      payload: probe.payload,
      timestamp: now,
    });

    const [updated] = await db
      .update(decoysTable)
      .set({
        status: "engaged",
        interactionsCount: decoy.interactionsCount + 1,
        lastActivityAt: now,
        cpuLoad: Number(Math.min(92, decoy.cpuLoad + 4.5).toFixed(1)),
      })
      .where(eq(decoysTable.id, decoy.id))
      .returning();

    await db.insert(notificationsTable).values({
      title: `Simulated Probe Captured on ${updated.name}`,
      message: `${probe.action} from ${probe.attackerIp} logged on ${updated.segment}.`,
      severity: probe.severity,
      category: "Decoy Grid",
      targetRoute: "/decoys",
      read: false,
    });

    const events = await db
      .select()
      .from(decoyEventsTable)
      .where(eq(decoyEventsTable.decoyId, updated.id))
      .orderBy(desc(decoyEventsTable.timestamp));

    res.json({
      decoy: serializeDecoy(updated),
      events: events.map(serializeDecoyEvent),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to simulate decoy probe");
    res.status(500).json({ error: "Failed to simulate decoy probe" });
  }
});

export default router;
