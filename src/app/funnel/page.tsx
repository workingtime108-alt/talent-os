import type { Metadata } from "next";
import { Funnel } from "@/components/views/funnel";

export const metadata: Metadata = { title: "Hiring funnel" };
export default function Page() {
  return <Funnel />;
}
