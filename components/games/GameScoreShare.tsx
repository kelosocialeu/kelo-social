"use client";

import { useState } from "react";
import { Download, LoaderCircle, Share2 } from "lucide-react";
import { createPost } from "@/lib/atproto/posts";

type GameScoreShareProps = {
  game: string;
  score: string | number;
  subtitle?: string;
  handle?: string;
  result?: string;
};

async function buildScoreImage({ game, score, subtitle, handle, result }: GameScoreShareProps): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Impossible de préparer l’image du score.");

  const gradient = ctx.createLinearGradient(0, 0, 1200, 630);
  gradient.addColorStop(0, "#2563FF");
  gradient.addColorStop(1, "#8B5CFF");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1200, 630);

  ctx.fillStyle = "rgba(255,255,255,.10)";
  ctx.beginPath(); ctx.arc(1080, 70, 230, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(80, 620, 190, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 34px Arial";
  ctx.fillText("KELO SOCIAL  /  KELO GAMES", 76, 88);
  ctx.font = "800 68px Arial";
  ctx.fillText(game.slice(0, 28), 76, 205);
  ctx.font = "700 26px Arial";
  ctx.fillStyle = "rgba(255,255,255,.82)";
  ctx.fillText((result || "PARTIE TERMINÉE").toUpperCase().slice(0, 48), 80, 270);

  ctx.font = "900 112px Arial";
  ctx.fillStyle = "#FFFFFF";
  const scoreText = String(score);
  ctx.fillText(scoreText.length > 15 ? scoreText.slice(0, 15) : scoreText, 76, 430);
  ctx.font = "700 28px Arial";
  ctx.fillStyle = "rgba(255,255,255,.88)";
  ctx.fillText((subtitle || "Mon résultat").slice(0, 60), 80, 490);

  ctx.font = "600 24px Arial";
  ctx.fillStyle = "rgba(255,255,255,.78)";
  ctx.fillText(handle ? `Joué par @${handle.replace(/^@/, "")}` : "Joué sur Kelo Social", 80, 570);
  ctx.font = "800 26px Arial";
  ctx.textAlign = "right";
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText("kelosocial.eu", 1120, 570);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => value ? resolve(value) : reject(new Error("La création de l’image a échoué.")), "image/png");
  });
  return new File([blob], "kelo-games-score.png", { type: "image/png" });
}

export default function GameScoreShare(props: GameScoreShareProps) {
  const [publishing, setPublishing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function publishScore() {
    if (publishing) return;
    setPublishing(true); setError(""); setMessage("");
    try {
      const file = await buildScoreImage(props);
      const caption = `🎮 Mon résultat sur ${props.game} : ${props.score}.${props.subtitle ? ` ${props.subtitle}.` : ""} #KeloGames`;
      const post = await createPost(caption.slice(0, 300), { files: [file], altText: `Résultat de ${props.game} : ${props.score}. ${props.subtitle || ""}` });
      window.dispatchEvent(new CustomEvent("kelo-post-created", { detail: post }));
      setMessage("Ton résultat a été publié sur Kelo Social !");
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : "Publication impossible. Réessaie.");
    } finally {
      setPublishing(false);
    }
  }

  async function downloadScore() {
    setDownloading(true); setError(""); setMessage("");
    try {
      const file = await buildScoreImage(props);
      const url = URL.createObjectURL(file);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = file.name; anchor.click();
      URL.revokeObjectURL(url);
      setMessage("Image du résultat enregistrée.");
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "Téléchargement impossible.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="mt-6 rounded-3xl border border-kelo-primary/15 bg-gradient-to-br from-kelo-primary/5 via-white to-violet-50 p-4 text-left sm:p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-kelo-gradient text-white"><Share2 className="h-5 w-5"/></div>
        <div className="min-w-0 flex-1">
          <h3 className="font-black text-kelo-text">Partage ton résultat</h3>
          <p className="mt-1 text-sm leading-5 text-kelo-muted">Crée une image aux couleurs de Kelo Games et publie-la directement dans ton fil Kelo Social.</p>
        </div>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]">
        <button type="button" onClick={publishScore} disabled={publishing || downloading} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-kelo-gradient px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:opacity-90 disabled:opacity-60">
          {publishing ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <Share2 className="h-4 w-4"/>}
          {publishing ? "Publication…" : "Partager sur Kelo Social"}
        </button>
        <button type="button" onClick={downloadScore} disabled={publishing || downloading} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-kelo-border bg-white px-4 py-3 text-sm font-bold text-kelo-text hover:bg-kelo-background disabled:opacity-60">
          {downloading ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <Download className="h-4 w-4"/>}
          Enregistrer l’image
        </button>
      </div>
      {message && <p role="status" className="mt-3 text-sm font-semibold text-emerald-700">{message}</p>}
      {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
    </div>
  );
}
