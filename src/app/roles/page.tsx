import type { Metadata } from "next";
import { Roles } from "@/components/views/roles";

export const metadata: Metadata = { title: "Roles and JD builder" };
export default function Page() {
  return <Roles />;
}
