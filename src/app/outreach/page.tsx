import type { Metadata } from "next";
import { OutreachStudio } from "@/components/views/outreach";

export const metadata: Metadata = { title: "Outreach studio" };
export default function Page() {
  return <OutreachStudio />;
}
