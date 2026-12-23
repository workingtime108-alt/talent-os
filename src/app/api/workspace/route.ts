import { engineInfo } from "@/lib/llm";
import { getSettings, listAll, route } from "@/lib/server";

export const GET = route(async (_request, viewer) => {
  const [roles, candidates, outreach, scorecards, interviews, settings, engine] = await Promise.all([
    listAll("roles"), listAll("candidates"), listAll("outreach"), listAll("scorecards"), listAll("interviews"), getSettings(viewer), engineInfo(),
  ]);
  return { roles, candidates, outreach, scorecards, interviews, settings, viewer: viewer.name, currentUser: viewer, engine };
});
