import {
  pgTable,
  serial,
  text,
  integer,
  doublePrecision,
  boolean,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";

export const alertsTable = pgTable("ns_alerts", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  title: text("title").notNull(),
  severity: text("severity").notNull(), // critical | high | medium | low
  status: text("status").notNull().default("open"), // open | acknowledged | resolved
  category: text("category").notNull(),
  sourceIp: text("source_ip").notNull(),
  targetAsset: text("target_asset").notNull(),
  protocol: text("protocol").notNull(),
  mitreTactic: text("mitre_tactic").notNull(),
  description: text("description").notNull(),
  rawPayload: text("raw_payload").notNull(),
  resolutionNote: text("resolution_note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
});

export const decoysTable = pgTable("ns_decoys", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  decoyType: text("decoy_type").notNull(),
  ipAddress: text("ip_address").notNull(),
  segment: text("segment").notNull(),
  status: text("status").notNull().default("active"), // active | engaged | isolated | standby
  interactionsCount: integer("interactions_count").notNull().default(0),
  lastActivityAt: timestamp("last_activity_at", { withTimezone: true }).notNull().defaultNow(),
  cpuLoad: doublePrecision("cpu_load").notNull().default(12.5),
  uptimeHours: integer("uptime_hours").notNull().default(120),
  description: text("description").notNull(),
});

export const decoyEventsTable = pgTable("ns_decoy_events", {
  id: serial("id").primaryKey(),
  decoyId: integer("decoy_id")
    .notNull()
    .references(() => decoysTable.id, { onDelete: "cascade" }),
  attackerIp: text("attacker_ip").notNull(),
  action: text("action").notNull(),
  severity: text("severity").notNull(), // critical | high | medium | low
  payload: text("payload").notNull(),
  timestamp: timestamp("timestamp", { withTimezone: true }).notNull().defaultNow(),
});

export const incidentsTable = pgTable("ns_incidents", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  title: text("title").notNull(),
  severity: text("severity").notNull(), // critical | high | medium | low
  status: text("status").notNull().default("open"), // open | investigating | contained | resolved
  playbookName: text("playbook_name").notNull(),
  aiSummary: text("ai_summary").notNull(),
  rootCause: text("root_cause").notNull(),
  confidenceScore: integer("confidence_score").notNull().default(90),
  affectedAssets: jsonb("affected_assets").$type<string[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const playbookActionsTable = pgTable("ns_playbook_actions", {
  id: serial("id").primaryKey(),
  incidentId: integer("incident_id")
    .notNull()
    .references(() => incidentsTable.id, { onDelete: "cascade" }),
  stepOrder: integer("step_order").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  commandPreview: text("command_preview").notNull(),
  riskLevel: text("risk_level").notNull(), // low | medium | high
  status: text("status").notNull().default("pending"), // pending | approved | rejected
  decisionNote: text("decision_note"),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
});

export const threatsTable = pgTable("ns_threats", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  indicator: text("indicator").notNull(),
  indicatorType: text("indicator_type").notNull(), // ip | domain | hash | cidr | signature
  severity: text("severity").notNull(), // critical | high | medium | low
  status: text("status").notNull().default("active"), // active | monitoring | mitigated
  category: text("category").notNull(),
  originCountry: text("origin_country").notNull(),
  confidence: integer("confidence").notNull().default(88),
  hitsCount: integer("hits_count").notNull().default(1),
  mitreTechnique: text("mitre_technique").notNull(),
  description: text("description").notNull(),
  recommendedMitigation: text("recommended_mitigation").notNull(),
  firstSeen: timestamp("first_seen", { withTimezone: true }).notNull().defaultNow(),
  lastSeen: timestamp("last_seen", { withTimezone: true }).notNull().defaultNow(),
});

export const analystMessagesTable = pgTable("ns_analyst_messages", {
  id: serial("id").primaryKey(),
  role: text("role").notNull(), // user | assistant
  content: text("content").notNull(),
  referencedEntities: jsonb("referenced_entities").$type<string[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const notificationsTable = pgTable("ns_notifications", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  message: text("message").notNull(),
  severity: text("severity").notNull(), // critical | high | medium | low | info
  category: text("category").notNull(),
  targetRoute: text("target_route").notNull(),
  read: boolean("read").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const telemetryPointsTable = pgTable("ns_telemetry_points", {
  id: serial("id").primaryKey(),
  timestamp: timestamp("timestamp", { withTimezone: true }).notNull().defaultNow(),
  throughputMbps: doublePrecision("throughput_mbps").notNull(),
  blockedRequests: integer("blocked_requests").notNull(),
  anomalyScore: doublePrecision("anomaly_score").notNull(),
  latencyMs: doublePrecision("latency_ms").notNull(),
});
