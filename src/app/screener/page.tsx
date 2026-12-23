import type { Metadata } from "next";
import { Screener } from "@/components/views/screener";

export const metadata: Metadata = { title: "Resume screener" };
export default function Page() {
  return <Screener />;
}
