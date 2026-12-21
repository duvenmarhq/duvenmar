import { Zalando_Sans, Reddit_Mono, Noto_Sans_SC, Noto_Sans_KR, Noto_Sans_JP } from "next/font/google";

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

// CJK: loaded per locale only, never preloaded (large files, split by unicode-range).
export const notoSC = Noto_Sans_SC({ weight: ["300", "400", "500"], variable: "--f-cjk", display: "swap", preload: false });
export const notoKR = Noto_Sans_KR({ weight: ["300", "400", "500"], variable: "--f-cjk", display: "swap", preload: false });
export const notoJP = Noto_Sans_JP({ weight: ["300", "400", "500"], variable: "--f-cjk", display: "swap", preload: false });
