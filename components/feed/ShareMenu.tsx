"use client";

import { useState } from "react";
import {
  Link2, Facebook, Instagram, Twitter, Mail, MessageCircle,
  Globe, AtSign, Music2, Ghost, Check,
} from "lucide-react";

interface ShareMenuProps {
  postUrl: string;
  postText: string;
  onCopyLink: () => void;
  onClose: () => void;
}

const services = [
  { name: "X", icon: Twitter, url: (u: string, t: string) => `https://twitter.com/intent/tweet?url=${encodeURIComponent(u)}&text=${encodeURIComponent(t)}` },
  { name: "Snapchat", icon: Ghost, url: (u: string, _t: string) => `https://www.snapchat.com/scan?attachmentUrl=${encodeURIComponent(u)}` },
  { name: "Facebook", icon: Facebook, url: (u: string, _t: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u)}` },
  { name: "Instagram", icon: Instagram },
  { name: "Messenger", icon: MessageCircle, url: (u: string, _t: string) => `https://www.facebook.com/dialog/send?link=${encodeURIComponent(u)}` },
  { name: "Mastodon", icon: Globe, url: (u: string, t: string) => `https://mastodon.social/share?text=${encodeURIComponent(t + " " + u)}` },
  { name: "Bluesky", icon: AtSign, url: (u: string, t: string) => `https://bsky.app/intent/compose?text=${encodeURIComponent(t + " " + u)}` },
  { name: "Threads", icon: AtSign, url: (u: string, t: string) => `https://www.threads.net/intent/post?text=${encodeURIComponent(t + " " + u)}` },
  { name: "Discord", icon: MessageCircle },
  { name: "TikTok", icon: Music2 },
];

export default function ShareMenu({ postUrl, postText, onCopyLink, onClose }: ShareMenuProps) {
  const [copiedService, setCopiedService] = useState<string | null>(null);

  const copyForService = async (name: string) => {
    try {
      await navigator.clipboard.writeText(`${postText}\n${postUrl}`);
      setCopiedService(name);
      if (name === "Instagram" || name === "Discord" || name === "TikTok") {
        window.open(
          name === "Instagram" ? "https://www.instagram.com/" :
          name === "Discord" ? "https://discord.com/channels/@me" :
          "https://www.tiktok.com/",
          "_blank",
          "noopener,noreferrer"
        );
      }
    } catch {
      onCopyLink();
    }
    window.setTimeout(() => setCopiedService(null), 2200);
  };

  return (
    <div className="absolute right-0 top-full z-20 mt-2 max-h-[min(70vh,520px)] w-64 overflow-y-auto rounded-2xl border border-kelo-border bg-white shadow-kelo">
      <button
        type="button"
        onClick={() => { onCopyLink(); onClose(); }}
        className="flex w-full items-center gap-3 border-b border-kelo-border px-4 py-3 text-left text-sm text-kelo-text transition-colors hover:bg-kelo-background"
      >
        <Link2 className="h-4 w-4" />
        Copier le lien
      </button>

      {services.map(({ name, icon: Icon, url }) => (
        <button
          type="button"
          key={name}
          onClick={() => {
            if (url) window.open(url(postUrl, postText), "_blank", "noopener,noreferrer");
            void copyForService(name);
            if (url) onClose();
          }}
          className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-kelo-text transition-colors hover:bg-kelo-background"
        >
          {copiedService === name ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
          <span className="flex-1">{name}</span>
          {copiedService === name && <span className="text-xs text-kelo-muted">Lien copié</span>}
        </button>
      ))}

      <button
        type="button"
        onClick={() => {
          window.open(`mailto:?subject=${encodeURIComponent("Publication sur Kelo Social")}&body=${encodeURIComponent(postText + "\n\n" + postUrl)}`, "_self");
          onClose();
        }}
        className="flex w-full items-center gap-3 border-t border-kelo-border px-4 py-3 text-left text-sm text-kelo-text transition-colors hover:bg-kelo-background"
      >
        <Mail className="h-4 w-4" />
        Envoyer par email
      </button>
    </div>
  );
}
