"use client";

const DECORATIONS = [
  { emoji: "🕸️", className: "web web-left" },
  { emoji: "🕸️", className: "web web-right" },
  { emoji: "🦇", className: "bat bat-one" },
  { emoji: "🦇", className: "bat bat-two" },
  { emoji: "👻", className: "ghost ghost-one" },
  { emoji: "👻", className: "ghost ghost-two" },
  { emoji: "🎃", className: "pumpkin pumpkin-one" },
  { emoji: "🕷️", className: "spider spider-one" },
  { emoji: "🕷️", className: "spider spider-two" },
  { emoji: "🦇", className: "bat bat-three" },
  { emoji: "🍬", className: "candy candy-one" },
  { emoji: "🍬", className: "candy candy-two" },
  { emoji: "💀", className: "skull skull-one" },
  { emoji: "🌙", className: "moon moon-one" },
  { emoji: "🕯️", className: "candle candle-one" },
  { emoji: "🦴", className: "bone bone-one" },
];

export default function HalloweenDecorations() {
  return (
    <div className="kelo-halloween-decorations" aria-hidden="true">
      <div className="kelo-halloween-atmosphere">
        <span className="kelo-halloween-mist mist-one" />
        <span className="kelo-halloween-mist mist-two" />
        <span className="kelo-halloween-mist mist-three" />
        <span className="kelo-halloween-moonlight" />
        <span className="kelo-halloween-vignette" />
      </div>
      {DECORATIONS.map((decoration, index) => (
        <span key={decoration.className} className={`kelo-halloween-item ${decoration.className}`} style={{ "--decoration-index": index } as React.CSSProperties}>
          {decoration.emoji}
        </span>
      ))}
    </div>
  );
}
