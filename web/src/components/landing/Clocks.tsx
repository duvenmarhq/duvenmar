"use client";

import { useNow } from "@/lib/hooks";
import s from "./Landing.module.css";

const ZONES = ["UTC", "America/New_York", "Asia/Seoul", "Asia/Tokyo"];

export function Clocks({ labels }: { labels: string[] }) {
  const now = useNow();
  return (
    <div className={s.clocks}>
      {ZONES.map((z, i) => (
        <p key={z}>
          <span className="mono">{labels[i]}</span>
          <b className="num">
            {now ? new Intl.DateTimeFormat("en-GB", { timeZone: z, hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(now) : "--:--:--"}
          </b>
        </p>
      ))}
    </div>
  );
}
