import type { Metadata } from "next";
import { Sourcing } from "@/components/views/sourcing";

export const metadata: Metadata = { title: "Sourcing copilot" };
export default function Page() {
  return <Sourcing />;
}
