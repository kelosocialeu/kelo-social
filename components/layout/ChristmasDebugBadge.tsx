"use client";

import { useEffect, useState } from "react";

export default function ChristmasDebugBadge() {
  const [info, setInfo] = useState("chargement…");

  useEffect(() => {
    const el = document.querySelector(".kelo-christmas-effects");
    const style = el ? getComputedStyle(el as Element) : null;
    const flakes = el ? el.querySelectorAll(".kelo-snowball").length : 0;
    const bulbs = el ? el.querySelectorAll(".kelo-garland-bulb").length : 0;
    const text = [
      `found=${!!el}`,
      `flakes=${flakes}`,
      `bulbs=${bulbs}`,
      `display=${style?.display ?? "-"}`,
      `visibility=${style?.visibility ?? "-"}`,
      `opacity=${style?.opacity ?? "-"}`,
      `z=${style?.zIndex ?? "-"}`,
      `pos=${style?.position ?? "-"}`,
      `w=${window.innerWidth}x${window.innerHeight}`,
      `dpr=${window.devicePixelRatio}`,
      `ua=${navigator.userAgent}`,
    ].join(" | ");
    setInfo(text);
  }, []);

  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        bottom: 4,
        left: 4,
        right: 4,
        zIndex: 2147483647,
        fontSize: 9,
        lineHeight: 1.35,
        fontFamily: "monospace",
        color: "#d00000",
        background: "rgba(255,255,255,0.92)",
        padding: "3px 5px",
        pointerEvents: "none",
        wordBreak: "break-all",
        border: "1px solid #d00000",
      }}
    >
      {info}
    </div>
  );
}