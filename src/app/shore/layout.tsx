import type { Metadata } from "next";

export const metadata: Metadata = { title: "Shore cover" };

export default function ShoreLayout({ children }: LayoutProps<"/shore">) {
  return children;
}
