import type { Role, RoleDraft } from "./types";

export const expRange = (r: Pick<Role, "track" | "min_exp" | "max_exp">) => (r.track === "campus" ? "Freshers" : r.max_exp > r.min_exp ? `${r.min_exp}–${r.max_exp} years` : `${r.min_exp}+ years`);

export function jdText(r: RoleDraft): string {
  const list = (a: string[]) => a.map((x) => `• ${x}`).join("\n");
  return [r.title, [r.team, r.location, expRange(r)].filter(Boolean).join(" | "), `ROLE OVERVIEW\n${r.overview}`, `KEY RESPONSIBILITIES\n${list(r.responsibilities)}`, `MUST-HAVE SKILLS\n${list(r.must_have)}`,
    r.good_to_have.length ? `GOOD-TO-HAVE SKILLS\n${list(r.good_to_have)}` : "", r.education ? `EDUCATION\n${r.education}` : "", `COMPENSATION AND LOCATION\n${[r.ctc && `CTC: ${r.ctc}`, r.location && `Location: ${r.location}`].filter(Boolean).join("\n")}`].filter(Boolean).join("\n\n");
}
