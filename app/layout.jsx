import { Playfair_Display, DM_Sans } from "next/font/google";
import "./globals.css";
import NavBar from "@/components/layout/NavBar";

const display = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const body = DM_Sans({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

export const metadata = {
  title: "LearnBridge — Expert IB Tutoring",
  description: "Find expert IB tutors for every subject and level.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        <NavBar />
        <main className="site-main">{children}</main>
        <footer className="site-footer">
          <div className="footer-inner">
            <span className="footer-logo">LearnBridge</span>
            <span className="footer-copy">© {new Date().getFullYear()} — Expert IB tutoring</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
