"use client";

import { usePathname } from "next/navigation";

const DECORATIONS = [
  { type: "branch", className: "branch branch-left" },
  { type: "branch", className: "branch branch-right" },
  { type: "bat", className: "bat bat-one" },
  { type: "bat", className: "bat bat-two" },
  { type: "bat", className: "bat bat-three" },
  { type: "grave", className: "grave grave-one" },
  { type: "grave", className: "grave grave-two" },
  { type: "lantern", className: "lantern lantern-one" },
];

function Silhouette({ type }: { type: string }) {
  if (type === "branch") {
    return <svg viewBox="0 0 260 180" aria-hidden="true"><path d="M-8 18 Q54 36 94 76 T184 133 M44 42 L31 8 M63 52 L82 19 M93 75 L132 49 M120 98 L115 58 M150 119 L191 94 M178 132 L210 157 M80 64 L72 103 M28 30 L8 55" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round"/><path d="M31 8 L19 19 M82 19 L65 20 M132 49 L124 31 M115 58 L99 44 M191 94 L193 76 M210 157 L232 143 M72 103 L52 110" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/></svg>;
  }
  if (type === "bat") {
    return <svg viewBox="0 0 100 52" aria-hidden="true"><path d="M50 25 L43 18 L37 24 L25 8 L23 25 L5 17 L13 39 L31 34 L42 45 L50 38 L58 45 L69 34 L87 39 L95 17 L77 25 L75 8 L63 24 L57 18 Z" fill="currentColor"/></svg>;
  }
  if (type === "grave") {
    return <svg viewBox="0 0 90 120" aria-hidden="true"><path d="M18 116 V43 Q18 8 45 8 Q72 8 72 43 V116 Z" fill="currentColor"/><path d="M45 31 V61 M32 46 H58" stroke="#b7a6bb" strokeWidth="4" strokeLinecap="round"/><path d="M4 116 H86" stroke="currentColor" strokeWidth="7" strokeLinecap="round"/></svg>;
  }
  return <svg viewBox="0 0 70 100" aria-hidden="true"><path d="M22 14 Q35 -1 48 14 L52 24 Q65 32 59 47 L56 74 H14 L11 47 Q5 32 18 24 Z" fill="currentColor"/><path d="M15 74 H55 L62 85 H8 Z" fill="currentColor"/><path d="M27 30 L23 40 M43 30 L47 40" stroke="#ff9b37" strokeWidth="4" strokeLinecap="round"/><path d="M27 55 Q35 62 43 55" fill="none" stroke="#ff9b37" strokeWidth="4" strokeLinecap="round"/></svg>;
}

export default function HalloweenDecorations() {
  const pathname = usePathname();
  const normalizedPath = (pathname || "/").toLowerCase().replace(/\/$/, "") || "/";
  const isLegalPage = /^(\/(terms|privacy|legal|legal-notice|mentions-legales|cgu|cgv|politique-de-confidentialite|donnees-personnelles|cookies|community-rules|verification-policy))(\/|$)/.test(normalizedPath);

  // Keep seasonal decorations away from public entry points and legal pages.
  if (normalizedPath === "/" || normalizedPath === "/login" || normalizedPath === "/signup" || normalizedPath === "/avis" || isLegalPage) {
    return null;
  }

  return (
    <div className="kelo-halloween-decorations" aria-hidden="true">
      <div className="kelo-halloween-atmosphere">
        <span className="kelo-halloween-mist mist-one" />
        <span className="kelo-halloween-mist mist-two" />
        <span className="kelo-halloween-mist mist-three" />
        <span className="kelo-halloween-moonlight" />
        <span className="kelo-halloween-vignette" />
        <span className="kelo-halloween-haze" />
      </div>
      {DECORATIONS.map((decoration, index) => (
        <span key={decoration.className} className={`kelo-halloween-item ${decoration.className}`} style={{ "--decoration-index": index } as React.CSSProperties}>
          <Silhouette type={decoration.type} />
        </span>
      ))}
    </div>
  );
}
