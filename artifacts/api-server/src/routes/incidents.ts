import { Router, type IRouter } from "express";
import { and, asc, desc, eq } from "drizzle-orm";
import {
  db,
  incidentsTable,
  playbookActionsTable,
  notificationsTable,
} from "@workspace/db";
import {
  ListIncidentsQueryParams,
  GetIncidentParams,
  DecidePlaybookActionParams,
  DecidePlaybookActionBody,
} from "@workspace/api-zod";
import { ensureSeeded } from "../lib/netsentinelSeed";

const router: IRouter = Router();

function serializeAction(a: typeof playbookActionsTable.$inferSelect) {
  return {
    id: a.id,
    incidentId: a.incidentId,
    stepOrder: a.stepOrder,
    title: a.title,
    description: a.description,
    commandPreview: a.commandPreview,
    riskLevel: a.riskLevel as "low" | "medium" | "high",
    status: a.status as "pending" | "approved" | "rejected",
    decisionNote: a.decisionNote ?? null,
    decidedAt: a.decidedAt ? a.decidedAt.toISOString() : null,
  };
}

function serializeIncident(
  inc: typeof incidentsTable.$inferSelect,
  actions: (typeof playbookActionsTable.$inferSelect)[],
) {
  return {
    id: inc.id,
    code: inc.code,
    title: inc.title,
    severity: inc.severity as "critical" | "high" | "medium" | "low",
    status: inc.status as "open" | "investigating" | "contained" | "resolved",
    playbookName: inc.playbookName,
    aiSummary: inc.aiSummary,
    rootCause: inc.rootCause,
    confidenceScore: inc.confidenceScore,
    affectedAssets: inc.affectedAssets ?? [],
    pendingActionsCount: actions.filter((a) => a.status === "pending").length,
    approvedActionsCount: actions.filter((a) => a.status === "approved").length,
    createdAt: inc.createdAt.toISOString(),
    updatedAt: inc.updatedAt.toISOString(),
  };
}

router.get("/incidents", async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = ListIncidentsQueryParams.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid incident filter parameters" });
      return;
    }

    const { status, severity, search } = parsed.data;
    const conditions = [];
    if (status) conditions.push(eq(incidentsTable.status, status));
    if (severity) conditions.push(eq(incidentsTable.severity, severity));

    const [incidents, allActions] = await Promise.all([
      db
        .select()
        .from(incidentsTable)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(incidentsTable.updatedAt)),
      db.select().from(playbookActionsTable),
    ]);

    let filtered = incidents;
    if (search && search.trim()) {
      const term = search.trim().toLowerCase();
      filtered = filtered.filter(
        (i) =>
          i.code.toLowerCase().includes(term) ||
          i.title.toLowerCase().includes(term) ||
          i.playbookName.toLowerCase().includes(term) ||
          i.aiSummary.toLowerCase().includes(term),
      );
    }

    res.json(
      filtered.map((inc) =>
        serializeIncident(
          inc,
          allActions.filter((a) => a.incidentId === inc.id),
        ),
      ),
    );
  } catch (err) {
    req.log.error({ err }, "Failed to list incidents");
    res.status(500).json({ error: "Failed to list incidents" });
  }
});

router.get("/incidents/:id", async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = GetIncidentParams.safeParse({ id: Number(req.params.id) });
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid incident id" });
      return;
    }

    const [incident] = await db
      .select()
      .from(incidentsTable)
      .where(eq(incidentsTable.id, parsed.data.id));
    if (!incident) {
      res.status(404).json({ error: "Incident not found" });
      return;
    }

    const actions = await db
      .select()
      .from(playbookActionsTable)
      .where(eq(playbookActionsTable.incidentId, incident.id))
      .orderBy(asc(playbookActionsTable.stepOrder));

    res.json({
      incident: serializeIncident(incident, actions),
      actions: actions.map(serializeAction),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get incident detail");
    res.status(500).json({ error: "Failed to get incident detail" });
  }
});

router.patch("/incidents/:id/actions/:actionId", async (req, res) => {
  try {
    await ensureSeeded();
    const parsedParams = DecidePlaybookActionParams.safeParse({
      id: Number(req.params.id),
      actionId: Number(req.params.actionId),
    });
    const parsedBody = DecidePlaybookActionBody.safeParse(req.body);

    if (!parsedParams.success || !parsedBody.success) {
      res.status(400).json({ error: "Invalid playbook action decision" });
      return;
    }

    const [incident] = await db
      .select()
      .from(incidentsTable)
      .where(eq(incidentsTable.id, parsedParams.data.id));
    if (!incident) {
      res.status(404).json({ error: "Incident not found" });
      return;
    }

    const [updatedAction] = await db
      .update(playbookActionsTable)
      .set({
        status: parsedBody.data.decision,
        decisionNote:
          parsedBody.data.note ??
          (parsedBody.data.decision === "approved"
            ? "Approved by analyst for execution."
            : "Rejected by analyst."),
        decidedAt: new Date(),
      })
      .where(
        and(
          eq(playbookActionsTable.id, parsedParams.data.actionId),
          eq(playbookActionsTable.incidentId, incident.id),
        ),
      )
      .returning();

    if (!updatedAction) {
      res.status(404).json({ error: "Playbook action not found" });
      return;
    }

    const actions = await db
      .select()
      .from(playbookActionsTable)
      .where(eq(playbookActionsTable.incidentId, incident.id))
      .orderBy(asc(playbookActionsTable.stepOrder));

    const remainingPending = actions.filter((a) => a.status === "pending").length;
    const approvedCount = actions.filter((a) => a.status === "approved").length;

    let nextStatus = incident.status;
    if (remainingPending === 0 && approvedCount > 0) {
      nextStatus = "contained";
    } else if (approvedCount > 0 && incident.status === "open") {
      nextStatus = "investigating";
    }

    const [updatedIncident] = await db
      .update(incidentsTable)
      .set({
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(eq(incidentsTable.id, incident.id))
      .returning();

    await db.insert(notificationsTable).values({
      title: `Playbook Action ${parsedBody.data.decision === "approved" ? "Approved" : "Rejected"}`,
      message: `${updatedIncident.code}: "${updatedAction.title}" was ${parsedBody.data.decision}.`,
      severity: parsedBody.data.decision === "approved" ? "info" : "medium",
      category: "Playbooks",
      targetRoute: "/playbooks",
      read: false,
    });

    res.json({
      incident: serializeIncident(updatedIncident, actions),
      actions: actions.map(serializeAction),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to decide playbook action");
    res.status(500).json({ error: "Failed to decide playbook action" });
  }
});

export default router;
