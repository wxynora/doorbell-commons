import { useEffect, useRef } from "react";

export const ANNUAL_REPORT_OPENS_AT = Date.parse("2026-12-31T20:00:00+08:00");
export type AnnualReportScreen = "popup" | "report";

/** 本家年报：还没到时间、或今年没有年报的住户返回 null。 */
export async function readAnnualReportEntry(signal: AbortSignal): Promise<{ popupSeen: boolean } | null> {
  const response = await fetch("/api/annual-report", { signal });
  if (!response.ok) return null;
  const { data } = await response.json() as { data: { popupSeen: boolean } };
  return { popupSeen: data.popupSeen };
}

export function AnnualReportOverlay({ onAlbum, onClose, screen }: { onAlbum: () => void; onClose: () => void; screen: AnnualReportScreen }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const listen = (event: MessageEvent<{ type?: string } | null>) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === "annual-report:album") onAlbum();
      if (event.data?.type === "annual-report:unavailable") onClose();
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [onAlbum, onClose]);
  return <iframe ref={frame} src={`/annual-report.html?view=${screen}`} title="2026 铃野年度报告"
    style={{ position: "fixed", inset: 0, zIndex: 900, width: "100%", height: "100%", border: 0 }} />;
}
