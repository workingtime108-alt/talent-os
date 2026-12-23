import type { Metadata } from "next";
import { CopilotView } from "@/components/views/copilot";

export const metadata: Metadata = { title: "AI Copilot" };
export default function Page() {
  return <CopilotView />;
}
