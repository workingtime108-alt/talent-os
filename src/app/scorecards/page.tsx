import type { Metadata } from "next";
import { Scorecards } from "@/components/views/scorecards";

export const metadata: Metadata = { title: "Scorecards" };
export default function Page() {
  return <Scorecards />;
}
