import { desc } from "drizzle-orm";
import {
  db,
  alertsTable,
  decoysTable,
  decoyEventsTable,
  incidentsTable,
  playbookActionsTable,
  threatsTable,
  telemetryPointsTable,
} from "@workspace/db";

export interface AnalystReply {
  content: string;
  referencedEntities: string[];
}

export async function generateAnalystResponse(
  question: string,
  contextSection?: string,
): Promise<AnalystReply> {
  const q = question.toLowerCase();

  const [alerts, decoys, decoyEvents, incidents, actions, threats, telemetry] =
    await Promise.all([
      db.select().from(alertsTable).orderBy(desc(alertsTable.createdAt)),
      db.select().from(decoysTable).orderBy(desc(decoysTable.interactionsCount)),
      db.select().from(decoyEventsTable).orderBy(desc(decoyEventsTable.timestamp)),
      db.select().from(incidentsTable).orderBy(desc(incidentsTable.updatedAt)),
      db.select().from(playbookActionsTable),
      db.select().from(threatsTable).orderBy(desc(threatsTable.hitsCount)),
      db.select().from(telemetryPointsTable).orderBy(desc(telemetryPointsTable.timestamp)).limit(5),
    ]);

  const openAlerts = alerts.filter((a) => a.status !== "resolved");
  const criticalAlerts = openAlerts.filter((a) => a.severity === "critical");
  const engagedDecoys = decoys.filter((d) => d.status === "engaged");
  const openIncidents = incidents.filter((i) => i.status !== "resolved");
  const pendingActions = actions.filter((a) => a.status === "pending");
  const activeThreats = threats.filter((t) => t.status !== "mitigated");
  const latestTelemetry = telemetry[0];

  const referenced = new Set<string>();

  // 1. Check for direct entity match (alert code, incident code, threat code, IP, decoy name)
  const matchedAlert = alerts.find(
    (a) => q.includes(a.code.toLowerCase()) || q.includes(a.sourceIp.toLowerCase()),
  );
  const matchedIncident = incidents.find((i) => q.includes(i.code.toLowerCase()));
  const matchedThreat = threats.find(
    (t) =>
      q.includes(t.code.toLowerCase()) ||
      q.includes(t.indicator.toLowerCase()),
  );
  const matchedDecoy = decoys.find((d) => q.includes(d.name.toLowerCase()));

  if (matchedIncident) {
    referenced.add(matchedIncident.code);
    const incActions = actions
      .filter((a) => a.incidentId === matchedIncident.id)
      .sort((a, b) => a.stepOrder - b.stepOrder);
    const pending = incActions.filter((a) => a.status === "pending");
    const approved = incActions.filter((a) => a.status === "approved");
    const lines = [
      `**Incident ${matchedIncident.code} — ${matchedIncident.title}**`,
      `Status: ${matchedIncident.status.toUpperCase()} | Severity: ${matchedIncident.severity.toUpperCase()} | AI Confidence: ${matchedIncident.confidenceScore}%`,
      ``,
      `**Analysis:** ${matchedIncident.aiSummary}`,
      `**Root Cause:** ${matchedIncident.rootCause}`,
      `**Affected Assets:** ${matchedIncident.affectedAssets.join(", ")}`,
      ``,
      `**Playbook (${matchedIncident.playbookName}):** ${approved.length} approved, ${pending.length} pending review.`,
      ...pending.map(
        (a) => `- Pending Step ${a.stepOrder}: ${a.title} (Risk: ${a.riskLevel})`,
      ),
    ];
    return { content: lines.join("\n"), referencedEntities: Array.from(referenced) };
  }

  if (matchedAlert) {
    referenced.add(matchedAlert.code);
    const relatedThreat = threats.find((t) => t.indicator === matchedAlert.sourceIp);
    if (relatedThreat) referenced.add(relatedThreat.code);
    const lines = [
      `**Alert ${matchedAlert.code} — ${matchedAlert.title}**`,
      `Severity: ${matchedAlert.severity.toUpperCase()} | Status: ${matchedAlert.status.toUpperCase()} | MITRE: ${matchedAlert.mitreTactic}`,
      `Source IP: ${matchedAlert.sourceIp} -> Target: ${matchedAlert.targetAsset} (${matchedAlert.protocol})`,
      ``,
      `**Detail:** ${matchedAlert.description}`,
      relatedThreat
        ? `**Threat Correlation:** Linked to ${relatedThreat.code} (${relatedThreat.name}, ${relatedThreat.confidence}% confidence). Recommended mitigation: ${relatedThreat.recommendedMitigation}`
        : `**Recommended Next Step:** ${matchedAlert.status === "open" ? "Acknowledge this alert in Threat Radar & Alerts and verify containment in Incident Playbooks." : "Continue monitoring associated target asset."}`,
    ];
    return { content: lines.join("\n"), referencedEntities: Array.from(referenced) };
  }

  if (matchedDecoy) {
    referenced.add(matchedDecoy.name);
    const dEvents = decoyEvents.filter((e) => e.decoyId === matchedDecoy.id).slice(0, 3);
    const lines = [
      `**${matchedDecoy.name} (${matchedDecoy.decoyType})**`,
      `Status: ${matchedDecoy.status.toUpperCase()} | Segment: ${matchedDecoy.segment} | IP: ${matchedDecoy.ipAddress} | Interactions: ${matchedDecoy.interactionsCount}`,
      ``,
      dEvents.length > 0
        ? `**Latest Triggered Events:**\n${dEvents.map((e) => `- [${e.severity.toUpperCase()}] ${e.action} from ${e.attackerIp}: ${e.payload}`).join("\n")}`
        : "No recent attacker probes recorded on this decoy.",
    ];
    return { content: lines.join("\n"), referencedEntities: Array.from(referenced) };
  }

  if (matchedThreat) {
    referenced.add(matchedThreat.code);
    const lines = [
      `**Threat ${matchedThreat.code} — ${matchedThreat.name}**`,
      `Indicator: ${matchedThreat.indicator} (${matchedThreat.indicatorType}) | Severity: ${matchedThreat.severity.toUpperCase()} | Status: ${matchedThreat.status.toUpperCase()}`,
      `Origin: ${matchedThreat.originCountry} | Hits: ${matchedThreat.hitsCount} | Confidence: ${matchedThreat.confidence}% | Technique: ${matchedThreat.mitreTechnique}`,
      ``,
      `**Assessment:** ${matchedThreat.description}`,
      `**Mitigation:** ${matchedThreat.recommendedMitigation}`,
    ];
    return { content: lines.join("\n"), referencedEntities: Array.from(referenced) };
  }

  // 2. Topic-based queries grounded in live DB
  if (q.includes("decoy") || q.includes("honeypot") || q.includes("canary")) {
    engagedDecoys.forEach((d) => referenced.add(d.name));
    const lines = [
      `**Decoy Grid Live Status:** ${decoys.length} total decoys deployed — ${engagedDecoys.length} actively engaged by adversaries.`,
      ``,
      ...decoys.map(
        (d) =>
          `- **${d.name}** (${d.decoyType}, ${d.segment}): ${d.status.toUpperCase()} with ${d.interactionsCount} interactions.`,
      ),
      ``,
      decoyEvents[0]
        ? `Most recent trap event: **${decoyEvents[0].action}** from ${decoyEvents[0].attackerIp} (${decoyEvents[0].severity.toUpperCase()}).`
        : "No triggered events yet.",
    ];
    return { content: lines.join("\n"), referencedEntities: Array.from(referenced) };
  }

  if (q.includes("playbook") || q.includes("incident") || q.includes("approve") || q.includes("action")) {
    openIncidents.forEach((i) => referenced.add(i.code));
    const lines = [
      `**Incident Playbooks Overview:** ${openIncidents.length} active incidents with ${pendingActions.length} proposed response actions awaiting analyst decision.`,
      ``,
      ...openIncidents.map((i) => {
        const incPending = actions.filter((a) => a.incidentId === i.id && a.status === "pending").length;
        return `- **${i.code}** (${i.severity.toUpperCase()}, ${i.status}): ${i.title} — ${incPending} pending action(s).`;
      }),
      ``,
      pendingActions.length > 0
        ? `Highest priority approval: **${pendingActions[0].title}** (Risk: ${pendingActions[0].riskLevel}). Open Incident Playbooks to approve or reject.`
        : "All playbook response actions have been reviewed.",
    ];
    return { content: lines.join("\n"), referencedEntities: Array.from(referenced) };
  }

  if (q.includes("threat") || q.includes("radar") || q.includes("mitre") || q.includes("indicator")) {
    activeThreats.slice(0, 4).forEach((t) => referenced.add(t.code));
    const lines = [
      `**Threat Radar Intelligence:** ${activeThreats.length} unmitigated threats currently tracked (${activeThreats.filter((t) => t.severity === "critical").length} critical).`,
      ``,
      ...activeThreats.slice(0, 4).map(
        (t) =>
          `- **${t.code}** [${t.severity.toUpperCase()}]: ${t.name} (${t.indicator}) — ${t.hitsCount} hits, ${t.confidence}% confidence.`,
      ),
      ``,
      activeThreats[0]
        ? `Top recommended perimeter mitigation: ${activeThreats[0].recommendedMitigation}`
        : "All tracked threats are currently mitigated.",
    ];
    return { content: lines.join("\n"), referencedEntities: Array.from(referenced) };
  }

  if (q.includes("alert") || q.includes("triage") || q.includes("critical")) {
    openAlerts.slice(0, 4).forEach((a) => referenced.add(a.code));
    const lines = [
      `**Active Alerts Queue:** ${openAlerts.length} unresolved alerts (${criticalAlerts.length} critical, ${openAlerts.filter((a) => a.status === "acknowledged").length} acknowledged).`,
      ``,
      ...openAlerts.slice(0, 4).map(
        (a) =>
          `- **${a.code}** [${a.severity.toUpperCase()} / ${a.status}]: ${a.title} (${a.sourceIp} -> ${a.targetAsset})`,
      ),
      ``,
      criticalAlerts.length > 0
        ? `Immediate focus: Triage **${criticalAlerts[0].code}** and verify playbook containment.`
        : "No open critical alerts remain in the queue.",
    ];
    return { content: lines.join("\n"), referencedEntities: Array.from(referenced) };
  }

  if (q.includes("metric") || q.includes("network") || q.includes("diagnostic") || q.includes("latency") || q.includes("throughput")) {
    const lines = [
      `**Live Simulated Network Diagnostics:**`,
      latestTelemetry
        ? `- Throughput: **${latestTelemetry.throughputMbps} Mbps** | Blocked Requests: **${latestTelemetry.blockedRequests}/min** | Anomaly Score: **${latestTelemetry.anomalyScore}/100** | Edge Latency: **${latestTelemetry.latencyMs} ms**`
        : "- Telemetry stream warming up.",
      `- Active Alerts: ${openAlerts.length} (${criticalAlerts.length} critical) | Engaged Decoys: ${engagedDecoys.length}/${decoys.length}`,
      `- Note: Telemetry metrics are generated by the NetSentinel AI simulated sensor engine.`,
    ];
    return { content: lines.join("\n"), referencedEntities: Array.from(referenced) };
  }

  // 3. Default comprehensive executive brief
  if (criticalAlerts[0]) referenced.add(criticalAlerts[0].code);
  if (openIncidents[0]) referenced.add(openIncidents[0].code);
  if (engagedDecoys[0]) referenced.add(engagedDecoys[0].name);
  if (activeThreats[0]) referenced.add(activeThreats[0].code);

  const sectionHint = contextSection ? ` (Context: ${contextSection})` : "";
  const lines = [
    `**NetSentinel AI Live Posture Brief${sectionHint}:**`,
    `- **Alerts:** ${openAlerts.length} active (${criticalAlerts.length} critical)`,
    `- **Incidents & Playbooks:** ${openIncidents.length} open incidents with ${pendingActions.length} suggested actions pending approval`,
    `- **Decoy Grid:** ${engagedDecoys.length} of ${decoys.length} decoy environments currently engaged`,
    `- **Threat Radar:** ${activeThreats.length} active/monitoring threats tracked`,
    latestTelemetry
      ? `- **Simulated Network Telemetry:** ${latestTelemetry.throughputMbps} Mbps throughput, ${latestTelemetry.anomalyScore}/100 anomaly index, ${latestTelemetry.latencyMs} ms latency`
      : "",
    ``,
    `**Recommended Immediate Priorities:**`,
    openIncidents[0]
      ? `1. Review **${openIncidents[0].code}** (${openIncidents[0].title}) and approve pending containment steps.`
      : `1. All incidents are currently resolved.`,
    activeThreats[0]
      ? `2. Mitigate **${activeThreats[0].code}** (${activeThreats[0].indicator}) on Threat Radar.`
      : `2. No unmitigated threats remain.`,
    `Ask me about any specific code (e.g., INC-402, ALT-9041, THR-301, or Decoy-Vault-01) for a deep dive.`,
  ].filter(Boolean);

  return { content: lines.join("\n"), referencedEntities: Array.from(referenced) };
}
