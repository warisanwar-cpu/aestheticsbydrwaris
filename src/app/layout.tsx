import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const vinSans = localFont({
  variable: "--font-vin-sans",
  src: [
    { path: "../fonts/VinSansPro-Regular.woff2", weight: "400" },
    { path: "../fonts/VinSansPro-Medium.woff2", weight: "500" },
    { path: "../fonts/VinSansPro-SemiBold.woff2", weight: "600" },
    { path: "../fonts/VinSansPro-Bold.woff2", weight: "700" },
  ],
});

export const metadata: Metadata = {
  title: { default: "Dr. Waris Anwar Aesthetics CRM", template: "%s | Dr. Waris Anwar CRM" },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${vinSans.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
