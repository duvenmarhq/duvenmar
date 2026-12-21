import { Zalando_Sans, Reddit_Mono } from "next/font/google";

export const zalando = Zalando_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  variable: "--f-zalando",
  display: "swap",
});

export const redditMono = Reddit_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--f-reddit-mono",
  display: "swap",
});

// CJK uses the system's own CJK faces (globals.css, by :lang). Web CJK fonts put ~1,000 @font-face
// rules into every page's CSS, English included, for text most visitors never render.
