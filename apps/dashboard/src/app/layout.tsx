import type { Metadata } from "next";
import { Navigation } from "@/components/navigation";
import "./globals.css";

export const metadata: Metadata = {
  title: "FlexiGrid-FR · Research workspace",
  description: "Archived energy flexibility, forecasting and grid simulation experiments.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <div className="shell">
          <Navigation />
          <main id="main" className="main">{children}</main>
        </div>
      </body>
    </html>
  );
}
