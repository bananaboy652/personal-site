import type { Metadata, Viewport } from "next";
import { JetBrains_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/react"
import { SpeedInsights } from "@vercel/speed-insights/next"
import "./globals.css";
import "./materials.css";
import Navbar from "./components/Navbar";
import World from "./world/World";

// Display and body faces (Clash Grotesk, Supreme) load from Fontshare in globals.css.
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  title: "Will Donnelly",
  description: "Personal website and portfolio of Will Donnelly.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#04050a",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={mono.variable}>
        {/* Runs before first paint: marks boot/entrance state and locks --svh/--lvh to pixels on
            touch devices so browsers that resize WKWebView on toolbar hide/show (e.g. Firefox iOS)
            never reflow hero heights and snap foreground content while scrolling. */}
        <script dangerouslySetInnerHTML={{ __html: "(function(){var d=document.documentElement;d.dataset.world='boot';d.dataset.enter='first';var w=0,mh=0;function s(){var cw=window.innerWidth,ch=window.innerHeight;if(!cw||!ch)return;var c=window.matchMedia&&window.matchMedia('(pointer: coarse)').matches;if(!c){d.style.removeProperty('--svh');d.style.removeProperty('--lvh');w=cw;mh=ch;return;}if(cw!==w){w=cw;mh=ch;d.style.setProperty('--svh',ch+'px');d.style.setProperty('--lvh',ch+'px');}else if(ch>mh){mh=ch;d.style.setProperty('--lvh',ch+'px');}}s();window.addEventListener('resize',s,{passive:true});window.addEventListener('orientationchange',s,{passive:true});})();" }} />
        <World />
        <Analytics/>
        <SpeedInsights/>
        <Navbar />
        {children}
      </body>
    </html>
  );
}
