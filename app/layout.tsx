import "./style.css";
import type { ReactNode } from "react";
export const metadata = {
  title: "Folio Supply",
  robots: {index:false, follow:false},
  description:
    "Compare notebook editions, independent sellers and delivered prices.",
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
