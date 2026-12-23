import { route } from "@/lib/server";

export const GET = route(async (_request, viewer) => ({ user: viewer }));
