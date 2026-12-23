import type { Candidate, Interview, Role } from "./types";

export type Slot = Pick<Interview, "round" | "starts_at" | "duration" | "interviewer" | "meeting_link" | "resume_link" | "notes">;

export function inviteText(s: Slot, c: Pick<Candidate, "name" | "current_title" | "current_company" | "college">, r: Pick<Role, "title" | "must_have"> | undefined, when: string, company: string) {
  const title = `${s.round} interview: ${c.name}${r ? `, ${r.title}` : ""}${company ? ` (${company})` : ""}`;
  const now = [c.current_title, c.current_company].filter(Boolean).join(", ") || c.college;
  const description = [
    `Candidate: ${c.name}${now ? `, ${now}` : ""}`, r && `Role: ${r.title}`, `Round: ${s.round}`, `When: ${when} (${s.duration} minutes)`, s.interviewer && `Interviewer: ${s.interviewer}`,
    s.meeting_link && `Join: ${s.meeting_link}`, s.resume_link && `Resume: ${s.resume_link}`, r?.must_have.length ? `\nPlease cover: ${r.must_have.slice(0, 5).join(", ")}` : "", s.notes && `\nNotes: ${s.notes}`,
    "\nPlease share your scorecard within 24 hours of the interview.",
  ].filter(Boolean).join("\n");
  return { title, description };
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
const range = (s: Slot) => [new Date(s.starts_at), new Date(new Date(s.starts_at).getTime() + s.duration * 60_000)].map(stamp);

export const googleUrl = (s: Slot, title: string, description: string) =>
  `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: title, details: description, dates: range(s).join("/"), location: s.meeting_link })}`;

// The sequence grows with time, so importing the file again after a change updates the event.
export function icsFile(s: Slot, title: string, description: string, uid: string): string {
  const esc = (t: string) => t.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  // RFC 5545 limits a line to 75 bytes; continuation lines start with a space.
  const fold = (l: string) => { const out: string[] = []; let line = ""; for (const ch of l) { if (new TextEncoder().encode(line + ch).length > 73) { out.push(line); line = " "; } line += ch; } return [...out, line].join("\r\n"); };
  const [start, end] = range(s);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//TalentOS//Interviews//EN", "METHOD:PUBLISH", "BEGIN:VEVENT", `UID:${uid}@talentos`, `DTSTAMP:${stamp(new Date())}`, `SEQUENCE:${Math.floor(Date.now() / 60_000)}`, `DTSTART:${start}`, `DTEND:${end}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(description)}`, ...(s.meeting_link ? [`LOCATION:${esc(s.meeting_link)}`] : []), "END:VEVENT", "END:VCALENDAR", ""].map(fold).join("\r\n");
}
