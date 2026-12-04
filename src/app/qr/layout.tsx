import type { Metadata } from "next";

export const metadata: Metadata = { title: "Boathouse QR poster" };

export default function QrLayout({ children }: LayoutProps<"/qr">) {
  return children;
}
