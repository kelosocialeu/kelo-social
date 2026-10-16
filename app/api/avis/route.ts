import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const API = "https://api.github.com";
const REPO = process.env.GITHUB_FEEDBACK_REPO || "kelosocialeu/kelo-social";
const TOKEN = process.env.GITHUB_FEEDBACK_TOKEN;
const PUBLIC_REPLY_MARKER = "[REPONSE PUBLIQUE]";

type GitHubIssue = {
  number: number;
  title: string;
  body: string | null;
  created_at: string;
  comments: number;
  user?: { login?: string };
  pull_request?: unknown;
};

type GitHubComment = {
  id: number;
  body: string;
  created_at: string;
  user?: { login?: string };
};

function headers() {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${TOKEN}`,
    "X-GitHub-Api-Version": "2022-11-28",
    "Content-Type": "application/json",
  };
}

function configured() {
  return Boolean(TOKEN && /^[\w.-]+\/[\w.-]+$/.test(REPO));
}

function safeText(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function GET() {
  if (!configured()) {
    return NextResponse.json({ reviews: [], configured: false }, { status: 503 });
  }

  try {
    const response = await fetch(
      `${API}/repos/${REPO}/issues?state=all&per_page=100&sort=created&direction=desc`,
      { headers: headers(), cache: "no-store", signal: AbortSignal.timeout(10000) }
    );
    if (!response.ok) {
      console.error("[feedback] GitHub list failed:", response.status);
      return NextResponse.json({ error: "Les avis sont momentanément indisponibles." }, { status: 502 });
    }

    const issues = (await response.json()) as GitHubIssue[];
    const reviews = await Promise.all(
      issues.filter((issue) => !issue.pull_request && issue.title.startsWith("Avis Kelo Social —")).map(async (issue) => {
        const commentsResponse = await fetch(
          `${API}/repos/${REPO}/issues/${issue.number}/comments?per_page=100`,
          { headers: headers(), cache: "no-store", signal: AbortSignal.timeout(10000) }
        );
        let replies: { id: number; body: string; date: string; author: string }[] = [];
        if (commentsResponse.ok) {
          const comments = (await commentsResponse.json()) as GitHubComment[];
          replies = comments
            .filter((comment) => comment.body?.startsWith(PUBLIC_REPLY_MARKER))
            .map((comment) => ({
              id: comment.id,
              body: comment.body.slice(PUBLIC_REPLY_MARKER.length).trim(),
              date: comment.created_at,
              author: "Administration Kelo Social",
            }));
        }

        const body = issue.body || "";
        const match = body.match(/\*\*Avis public\*\*\s*\n([\s\S]*?)(?:\n---\n|$)/);
        return {
          id: issue.number,
          title: issue.title.replace(/^Avis Kelo Social\s*[-:—]\s*/i, ""),
          body: match?.[1]?.trim() || body,
          date: issue.created_at,
          replies,
        };
      })
    );

    return NextResponse.json({ reviews, configured: true }, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    console.error("[feedback] GitHub list error:", error);
    return NextResponse.json({ error: "Impossible de charger les avis pour le moment." }, { status: 502 });
  }
}

export async function POST(request: Request) {
  if (!configured()) {
    return NextResponse.json(
      { error: "Le service d’avis doit encore être configuré par l’administration." },
      { status: 503 }
    );
  }

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).host !== new URL(request.url).host) {
        return NextResponse.json({ error: "Origine non autorisée." }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "Origine non valide." }, { status: 403 });
    }
  }

  try {
    const data = (await request.json()) as Record<string, unknown>;
    // Honeypot field for simple automated spam; real users leave it empty.
    if (safeText(data.website, 200)) {
      return NextResponse.json({ ok: true });
    }

    const name = safeText(data.name, 60) || "Utilisateur anonyme";
    const category = safeText(data.category, 40);
    const rating = Number(data.rating);
    const message = safeText(data.message, 3000);

    if (!["Suggestion", "Bug", "Expérience", "Autre"].includes(category)) {
      return NextResponse.json({ error: "Choisissez une catégorie valide." }, { status: 400 });
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: "Choisissez une note entre 1 et 5." }, { status: 400 });
    }
    if (message.length < 10) {
      return NextResponse.json({ error: "Votre avis doit contenir au moins 10 caractères." }, { status: 400 });
    }

    const issue = await fetch(`${API}/repos/${REPO}/issues`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        title: `Avis Kelo Social — ${category} — ${rating}/5`,
        body: [
          "**Avis public**",
          message,
          "",
          "---",
          `**Pseudo affiché :** ${name.replace(/[\r\n]/g, " ")}`,
          `**Catégorie :** ${category}`,
          `**Note :** ${rating}/5`,
          "",
          "_Avis envoyé sans création de compte. Ne pas ajouter d'informations personnelles sensibles._",
        ].join("\n"),
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!issue.ok) {
      console.error("[feedback] GitHub create failed:", issue.status);
      return NextResponse.json({ error: "L’avis n’a pas pu être enregistré. Réessayez plus tard." }, { status: 502 });
    }

    const created = (await issue.json()) as { number: number };
    return NextResponse.json({ ok: true, id: created.number }, { status: 201 });
  } catch (error) {
    console.error("[feedback] Submission error:", error);
    return NextResponse.json({ error: "Impossible d’envoyer l’avis pour le moment." }, { status: 400 });
  }
}
