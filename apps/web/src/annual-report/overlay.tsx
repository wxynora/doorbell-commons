import { useEffect, useRef, useState } from "react";

export const ANNUAL_REPORT_OPENS_AT = Date.parse("2026-12-30T21:30:00+08:00");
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
  // 没加载好之前不显示，也不挡住下面的点击。
  const [ready, setReady] = useState(false);
  // 显示时占一条返回记录：左滑或返回键只关掉年报，露出原来的页面。
  const afterBack = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (ready && !window.history.state?.doorbellAnnualReport) {
      window.history.pushState({ ...window.history.state, doorbellAnnualReport: true }, "", window.location.href);
    }
  }, [ready]);
  useEffect(() => {
    const sync = () => {
      if (window.history.state?.doorbellAnnualReport) return;
      const next = afterBack.current ?? onClose;
      afterBack.current = null;
      next();
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [onClose]);
  useEffect(() => {
    const listen = (event: MessageEvent<{ type?: string } | null>) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === "annual-report:ready") setReady(true);
      if (event.data?.type === "annual-report:album") {
        // 先退掉自己那条记录再进纪念册，免得之后返回时多按一下。
        if (window.history.state?.doorbellAnnualReport) { afterBack.current = onAlbum; window.history.back(); }
        else onAlbum();
      }
      if (event.data?.type === "annual-report:unavailable") onClose();
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [onAlbum, onClose]);
  return <iframe ref={frame} src={`/annual-report.html?view=${screen}`} title="2026 铃野年度报告"
    style={{ position: "fixed", inset: 0, zIndex: 900, width: "100%", height: "100%", border: 0, visibility: ready ? "visible" : "hidden" }} />;
}
