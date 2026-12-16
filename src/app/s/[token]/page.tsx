import type { Metadata } from "next";
import { AppRoot } from "@/components/layout/AppRoot";

// A read-only link: the app reads the token from the address itself.
export const metadata: Metadata = {
  title: "Shared home · Room Designer",
  robots: { index: false, follow: false },
};

export default function SharedPage() {
  return <AppRoot />;
}
