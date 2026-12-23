import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { sql } from "./db";
import { providerForKey, PROVIDERS, type AiSettings, type ProviderId } from "./providers";

type Saved = { mode: "live" | "builtin"; provider: ProviderId; base: string; model: string; key: string; hint: string };
export type AiConfig = { name: string; base: string; model: string; key: string; trusted: boolean };

const read = async (key: string) => (await sql<{ value: string }>("select value from settings where key = $1", [key]))[0]?.value;
const write = (key: string, value: string) => sql("insert into settings (key, value) values ($1, $2) on conflict (key) do update set value = $2", [key, value]);

/** APP_SECRET keeps the encryption key outside the database. Without it, a random one is made once and stored there. */
async function cipherKey(): Promise<Buffer> {
  const secret = process.env.APP_SECRET?.trim();
  if (secret) return createHash("sha256").update(secret).digest();
  await sql("insert into settings (key, value) values ('cipher', $1) on conflict (key) do nothing", [randomBytes(32).toString("base64")]);
  return Buffer.from((await read("cipher"))!, "base64");
}
async function encrypt(text: string): Promise<string> {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", await cipherKey(), iv);
  const data = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}
async function decrypt(text: string): Promise<string> {
  try {
    const [iv, tag, data] = text.split(".").map((p) => Buffer.from(p, "base64"));
    const d = createDecipheriv("aes-256-gcm", await cipherKey(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString("utf8");
  } catch {
    // APP_SECRET changed since the key was saved. The recruiter has to enter the key again.
    return "";
  }
}

const savedConfig = async (): Promise<Saved | null> => { const v = await read("ai"); return v ? (JSON.parse(v) as Saved) : null; };

function envConfig(): (AiConfig & { provider: ProviderId }) | null {
  const key = process.env.OPENAI_API_KEY?.trim() ?? "";
  if (!key) return null;
  const custom = process.env.OPENAI_BASE_URL?.trim().replace(/\/+$/, "");
  const provider = custom ? "custom" : providerForKey(key);
  const p = PROVIDERS[provider];
  return { provider, name: p.name, base: custom || p.base, model: process.env.OPENAI_MODEL?.trim() || p.model || PROVIDERS.openai.model, key, trusted: true };
}

/** The live model to use now, or null for the built-in engine. A key saved in Settings wins over the environment. */
export async function activeConfig(): Promise<AiConfig | null> {
  const saved = await savedConfig();
  if (saved?.mode === "builtin") return null;
  if (saved?.provider && (saved.key || saved.provider === "custom") && saved.base) {
    const key = saved.key ? await decrypt(saved.key) : "";
    if (key || !saved.key) return { name: PROVIDERS[saved.provider].name, base: saved.base, model: saved.model, key, trusted: false };
  }
  return envConfig();
}

export const dailyLimit = () => Number(process.env.AI_DAILY_LIMIT) || 500;

export async function readAiSettings(): Promise<AiSettings> {
  const [saved, active, usage] = await Promise.all([savedConfig(), activeConfig(), sql<{ calls: number }>("select calls from ai_usage where day = current_date")]);
  const env = envConfig();
  const own = !!saved?.base;
  const show = own ? saved : env ? { provider: env.provider, base: env.base, model: env.model, hint: "" } : { provider: "openai" as ProviderId, base: PROVIDERS.openai.base, model: PROVIDERS.openai.model, hint: "" };
  return {
    mode: active ? "live" : "builtin", source: active ? (active.trusted ? "env" : "app") : "none",
    provider: show.provider, base: show.base, model: show.model, keyHint: own ? saved.hint : "", envKey: !!env,
    callsToday: usage[0]?.calls ?? 0, dailyLimit: dailyLimit(),
  };
}

export type AiInput = { provider: ProviderId; base: string; model: string; key: string };
export class AiInputError extends Error {}

/** Fills in the preset address and the saved key. A saved key is only ever sent to the address it was saved for. */
export async function resolveInput(i: AiInput): Promise<AiConfig> {
  const base = i.provider === "custom" ? i.base.replace(/\/+$/, "").replace(/\/chat\/completions$/, "") : PROVIDERS[i.provider].base;
  if (!base) throw new AiInputError("Add the base URL");
  if (!i.model) throw new AiInputError("Add a model name");
  let key = i.key;
  if (!key) {
    const saved = await savedConfig();
    if (saved?.key && saved.base === base) key = await decrypt(saved.key);
  }
  if (!key && i.provider !== "custom") throw new AiInputError("Add your API key");
  return { name: PROVIDERS[i.provider].name, base, model: i.model, key, trusted: false };
}
export async function saveAi(i: AiInput) {
  const c = await resolveInput(i);
  await write("ai", JSON.stringify({ mode: "live", provider: i.provider, base: c.base, model: c.model, key: c.key ? await encrypt(c.key) : "", hint: c.key.slice(-4) } satisfies Saved));
}
export async function setAiMode(mode: "live" | "builtin") {
  const saved = await savedConfig();
  if (mode === "live" && !saved?.base && !envConfig()) throw new AiInputError("Save an AI provider first");
  await write("ai", JSON.stringify({ ...(saved ?? {}), mode }));
}
export async function removeAi() {
  await sql("delete from settings where key = 'ai'");
}
