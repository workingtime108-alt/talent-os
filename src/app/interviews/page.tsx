import type { Metadata } from "next";
import { Interviews } from "@/components/views/interviews";

export const metadata: Metadata = { title: "Interview prep" };
export default function Page() {
  return <Interviews />;
}
