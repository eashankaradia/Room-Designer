import type { Metadata } from "next";
import { AppRoot } from "@/components/layout/AppRoot";

// One of every kind of piece, to judge how things look (lib/testRoom). Nothing on this page is saved.
export const metadata: Metadata = { title: "Test room · Room Designer", robots: { index: false, follow: false } };

export default function TestRoomPage() {
  return <AppRoot />;
}
