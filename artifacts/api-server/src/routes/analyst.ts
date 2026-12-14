import { Router, type IRouter } from "express";
import { asc } from "drizzle-orm";
import { db, analystMessagesTable } from "@workspace/db";
import { SendAnalystMessageBody } from "@workspace/api-zod";
import { ensureSeeded } from "../lib/netsentinelSeed";
import { generateAnalystResponse } from "../lib/analystEngine";

const router: IRouter = Router();

function serializeMessage(m: typeof analystMessagesTable.$inferSelect) {
  return {
    id: m.id,
    role: m.role as "user" | "assistant",
    content: m.content,
    referencedEntities: m.referencedEntities ?? [],
    createdAt: m.createdAt.toISOString(),
  };
}

router.get("/analyst/messages", async (req, res) => {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(analystMessagesTable)
      .orderBy(asc(analystMessagesTable.createdAt));
    res.json(rows.map(serializeMessage));
  } catch (err) {
    req.log.error({ err }, "Failed to list analyst messages");
    res.status(500).json({ error: "Failed to list analyst messages" });
  }
});

router.post("/analyst/chat", async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = SendAnalystMessageBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Message is required" });
      return;
    }

    const [userMessage] = await db
      .insert(analystMessagesTable)
      .values({
        role: "user",
        content: parsed.data.message.trim(),
        referencedEntities: [],
      })
      .returning();

    const reply = await generateAnalystResponse(
      parsed.data.message,
      parsed.data.contextSection,
    );

    const [assistantMessage] = await db
      .insert(analystMessagesTable)
      .values({
        role: "assistant",
        content: reply.content,
        referencedEntities: reply.referencedEntities,
      })
      .returning();

    res.json({
      userMessage: serializeMessage(userMessage),
      assistantMessage: serializeMessage(assistantMessage),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to generate analyst response");
    res.status(500).json({ error: "Failed to generate analyst response" });
  }
});

router.delete("/analyst/messages", async (req, res) => {
  try {
    await ensureSeeded();
    await db.delete(analystMessagesTable);
    await db.insert(analystMessagesTable).values({
      role: "assistant",
      content:
        "Conversation cleared. Ask me anything about your live NetSentinel AI alerts, Decoy Grid events, Threat Radar indicators, or Incident Playbooks.",
      referencedEntities: [],
    });
    res.json({ cleared: true });
  } catch (err) {
    req.log.error({ err }, "Failed to clear analyst messages");
    res.status(500).json({ error: "Failed to clear analyst messages" });
  }
});

export default router;
