import type { Workspace } from "./types";

/** Opening suggestions built from what is really in the workspace, so every chip gives a useful answer. */
export function starters({ roles, candidates, interviews }: Workspace, now = new Date()): string[] {
  if (!roles.length && !candidates.length) return ["Write a JD for a Senior Java Developer in Pune, 5-8 years, Kafka and AWS", "Boolean search for a DevOps engineer in Pune with Kubernetes", "What can you do?"];
  const busiest = roles.filter((r) => r.status === "Open").map((r) => ({ r, n: candidates.filter((c) => c.role_id === r.id && c.score !== null && c.decision !== "Rejected").length })).sort((a, b) => b.n - a.n);
  const next = interviews.filter((i) => ["Scheduled", "Rescheduled"].includes(i.status) && new Date(i.starts_at) > now).sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
  const meet = candidates.find((c) => c.id === next?.candidate_id);
  const offer = candidates.find((c) => c.in_pipeline && c.stage === "Offered" && c.decision !== "Rejected");
  const top = busiest.find((b) => b.r.track === "lateral" && b.n) ?? busiest[0];
  return ["What is pending today?", top && `Top 3 candidates for ${top.r.title}`, "Where are we losing people?", meet && `Brief me on ${meet.name}`, meet && `Draft an interview invite for ${meet.name}`, offer && `Draft a WhatsApp offer nudge to ${offer.name}`, top && `Boolean search for ${top.r.title}`]
    .filter((s): s is string => !!s);
}
export const aboutCandidate = (name: string) => [`Tell me about ${name}`, `Draft an email to ${name}`, `Interview questions for ${name}`, `Brief me on ${name}`];
