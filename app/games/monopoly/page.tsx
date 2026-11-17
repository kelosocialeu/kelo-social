"use client";

import Link from "next/link";
import GameScoreShare from "@/components/games/GameScoreShare";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Bot, Copy, Dice5, Globe2, RefreshCw, Users, Wallet } from "lucide-react";
import Sidebar from "@/components/layout/Sidebar";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { useTranslation } from "@/components/providers/TranslationProvider";

type Region = { countryCode: string; continent: string; currency: string; countryLocale: string; rateFromEUR: number };
type Player = { id: string; handle: string; region: Region; money: number; position: number; properties: number[]; bot: boolean; bankrupt: boolean };
type Space = { name: string; type: string; price?: number; rent?: number; color?: string };
type Room = { id: string; mode: "friend" | "online" | "robot"; players: Player[]; turn: number; lastRoll: number[] | null; message: string; spaces: Space[]; started: boolean; finished: boolean };
type Mode = "robot" | "friend" | "online";
type Screen = "lobby" | "waiting" | "playing";
const WORDS: Record<string, Record<string, string>> = {
  fr: { title: "Kelo Capital", subtitle: "Achète des rues, construis ton empire et fais fortune !", robot: "Contre des robots", friend: "Avec des amis", online: "En ligne", create: "Créer une partie", join: "Rejoindre", code: "Code de la partie", start: "Lancer les dés", buy: "Acheter", end: "Terminer mon tour", waiting: "En attente d'autres joueurs…", players: "Joueurs", balance: "Solde", rent: "Loyer", price: "Prix", roll: "Dés", back: "Retour aux jeux", copy: "Copier le code", copied: "Code copié", full: "La partie est complète.", mismatch: "Cette partie est réservée aux joueurs de ton continent.", onlineInfo: "Jusqu'à 6 joueurs du même continent", error: "Impossible de rejoindre la partie.", region: "Zone détectée", property: "Propriété", chance: "Chance", tax: "Taxe", startSpace: "Départ", jail: "Prison / visite", free: "Parc gratuit", yourTurn: "C'est ton tour !", turn: "Tour de", loading: "Chargement…" },
  en: { title: "Kelo Monopoly", subtitle: "Buy streets, build your empire and make a fortune!", robot: "Play robots", friend: "Play with friends", online: "Online", create: "Create game", join: "Join", code: "Game code", start: "Roll dice", buy: "Buy", end: "End my turn", waiting: "Waiting for more players…", players: "Players", balance: "Balance", rent: "Rent", price: "Price", roll: "Dice", back: "Back to games", copy: "Copy code", copied: "Code copied", full: "This game is full.", mismatch: "This game is for players on your continent.", onlineInfo: "Up to 6 players from the same continent", error: "Could not join the game.", region: "Detected region", property: "Property", chance: "Chance", tax: "Tax", startSpace: "Start", jail: "Jail / visit", free: "Free parking", yourTurn: "Your turn!", turn: "Turn:", loading: "Loading…" },
  nl: { title: "Kelo Monopoly", subtitle: "Koop straten, bouw je imperium en word rijk!", robot: "Tegen robots", friend: "Met vrienden", online: "Online", create: "Spel maken", join: "Deelnemen", code: "Spelcode", start: "Dobbelstenen gooien", buy: "Kopen", end: "Beurt beëindigen", waiting: "Wachten op andere spelers…", players: "Spelers", balance: "Saldo", rent: "Huur", price: "Prijs", roll: "Dobbelstenen", back: "Terug naar spellen", copy: "Code kopiëren", copied: "Code gekopieerd", full: "Dit spel is vol.", mismatch: "Dit spel is voor spelers op hetzelfde continent.", onlineInfo: "Maximaal 6 spelers van hetzelfde continent", error: "Deelnemen is mislukt.", region: "Gedetecteerde regio", property: "Eigendom", chance: "Kans", tax: "Belasting", startSpace: "Start", jail: "Gevangenis / bezoek", free: "Gratis parkeren", yourTurn: "Jij bent aan de beurt!", turn: "Beurt van", loading: "Laden…" },
  de: { title: "Kelo Monopoly", subtitle: "Kaufe Straßen, baue dein Imperium und werde reich!", robot: "Gegen Roboter", friend: "Mit Freunden", online: "Online", create: "Spiel erstellen", join: "Beitreten", code: "Spielcode", start: "Würfeln", buy: "Kaufen", end: "Zug beenden", waiting: "Warte auf weitere Spieler…", players: "Spieler", balance: "Kontostand", rent: "Miete", price: "Preis", roll: "Würfel", back: "Zurück zu den Spielen", copy: "Code kopieren", copied: "Code kopiert", full: "Das Spiel ist voll.", mismatch: "Dieses Spiel ist für Spieler desselben Kontinents.", onlineInfo: "Bis zu 6 Spieler desselben Kontinents", error: "Beitritt fehlgeschlagen.", region: "Erkannte Region", property: "Besitz", chance: "Chance", tax: "Steuer", startSpace: "Start", jail: "Gefängnis / Besuch", free: "Frei Parken", yourTurn: "Du bist dran!", turn: "Zug von", loading: "Laden…" },
  es: { title: "Kelo Capital", subtitle: "Compra calles, construye tu imperio y haz fortuna.", robot: "Contra robots", friend: "Con amigos", online: "En línea", create: "Crear partida", join: "Unirse", code: "Código de partida", start: "Lanzar dados", buy: "Comprar", end: "Terminar turno", waiting: "Esperando a más jugadores…", players: "Jugadores", balance: "Saldo", rent: "Alquiler", price: "Precio", roll: "Dados", back: "Volver a juegos", copy: "Copiar código", copied: "Código copiado", full: "La partida está llena.", mismatch: "Esta partida es para jugadores del mismo continente.", onlineInfo: "Hasta 6 jugadores del mismo continente", error: "No se pudo entrar.", region: "Región detectada", property: "Propiedad", chance: "Suerte", tax: "Impuesto", startSpace: "Salida", jail: "Cárcel / visita", free: "Parking gratuito", yourTurn: "¡Tu turno!", turn: "Turno de", loading: "Cargando…" },
  it: { title: "Kelo Capital", subtitle: "Compra strade, costruisci il tuo impero e fai fortuna!", robot: "Contro i robot", friend: "Con amici", online: "Online", create: "Crea partita", join: "Unisciti", code: "Codice partita", start: "Lancia i dadi", buy: "Compra", end: "Termina turno", waiting: "In attesa di altri giocatori…", players: "Giocatori", balance: "Saldo", rent: "Affitto", price: "Prezzo", roll: "Dadi", back: "Torna ai giochi", copy: "Copia codice", copied: "Codice copiato", full: "La partita è piena.", mismatch: "Questa partita è per giocatori dello stesso continente.", onlineInfo: "Fino a 6 giocatori dello stesso continente", error: "Impossibile entrare.", region: "Regione rilevata", property: "Proprietà", chance: "Imprevisti", tax: "Tassa", startSpace: "Partenza", jail: "Prigione / visita", free: "Parcheggio gratuito", yourTurn: "Tocca a te!", turn: "Turno di", loading: "Caricamento…" },
  pt: { title: "Kelo Capital", subtitle: "Compra ruas, constrói o teu império e faz fortuna!", robot: "Contra robôs", friend: "Com amigos", online: "Online", create: "Criar jogo", join: "Entrar", code: "Código do jogo", start: "Lançar dados", buy: "Comprar", end: "Terminar turno", waiting: "À espera de mais jogadores…", players: "Jogadores", balance: "Saldo", rent: "Renda", price: "Preço", roll: "Dados", back: "Voltar aos jogos", copy: "Copiar código", copied: "Código copiado", full: "O jogo está cheio.", mismatch: "Este jogo é para jogadores do mesmo continente.", onlineInfo: "Até 6 jogadores do mesmo continente", error: "Não foi possível entrar.", region: "Região detetada", property: "Propriedade", chance: "Sorte", tax: "Imposto", startSpace: "Partida", jail: "Prisão / visita", free: "Estacionamento grátis", yourTurn: "É a tua vez!", turn: "Vez de", loading: "A carregar…" },
  ja: { title: "Kelo Capital", subtitle: "土地を買い、帝国を築いて大富豪になろう！", robot: "ロボットと対戦", friend: "友達と遊ぶ", online: "オンライン", create: "ゲームを作成", join: "参加", code: "ゲームコード", start: "サイコロを振る", buy: "購入", end: "ターン終了", waiting: "他のプレイヤーを待っています…", players: "プレイヤー", balance: "残高", rent: "家賃", price: "価格", roll: "サイコロ", back: "ゲーム一覧へ", copy: "コードをコピー", copied: "コードをコピーしました", full: "ゲームは満員です。", mismatch: "同じ大陸のプレイヤーのみ参加できます。", onlineInfo: "同じ大陸から最大6人", error: "参加できませんでした。", region: "検出された地域", property: "土地", chance: "チャンス", tax: "税金", startSpace: "スタート", jail: "刑務所", free: "無料駐車場", yourTurn: "あなたの番です！", turn: "ターン：", loading: "読み込み中…" },
  zh: { title: "Kelo Capital", subtitle: "购买街道，建立你的商业帝国！", robot: "与机器人玩", friend: "与朋友玩", online: "在线", create: "创建游戏", join: "加入", code: "游戏代码", start: "掷骰子", buy: "购买", end: "结束回合", waiting: "等待其他玩家…", players: "玩家", balance: "余额", rent: "租金", price: "价格", roll: "骰子", back: "返回游戏", copy: "复制代码", copied: "代码已复制", full: "游戏已满。", mismatch: "仅限同一大洲的玩家。", onlineInfo: "同一大洲最多6名玩家", error: "无法加入游戏。", region: "检测到的地区", property: "地产", chance: "机会", tax: "税费", startSpace: "起点", jail: "监狱 / 探访", free: "免费停车", yourTurn: "轮到你了！", turn: "回合：", loading: "加载中…" },
};
function tr(locale: string, key: string) { const base = locale.toLowerCase().startsWith("zh") ? "zh" : locale.split("-")[0].toLowerCase(); return WORDS[base]?.[key] || WORDS.en[key] || WORDS.fr[key] || key; }
const spaceNames: Record<string, string> = { "Départ":"startSpace", "Chance":"chance", "Taxe":"tax", "Taxe de luxe":"tax", "Prison / visite":"jail", "Visite de prison":"jail", "Parc gratuit":"free" };

export default function MonopolyKeloPage() {
  const { checked, handle } = useRequireAuth();
  const { locale } = useTranslation();
  const [region, setRegion] = useState<Region>({ countryCode:"BE", continent:"EU", currency:"EUR", countryLocale:"fr-BE", rateFromEUR:1 });
  const [mode, setMode] = useState<Mode>("robot");
  const [screen, setScreen] = useState<Screen>("lobby");
  const [room, setRoom] = useState<Room | null>(null);
  const [playerId, setPlayerId] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const txt = useCallback((key: string) => tr(locale, key), [locale]);

  useEffect(() => { void fetch("/api/games/monopoly/locale", { cache: "no-store" }).then(r => r.json()).then(setRegion).catch(() => {}); }, []);
  useEffect(() => {
    if (!room || screen === "lobby") return;
    const poll = window.setInterval(async () => {
      try {
        const r = await fetch(`/api/games/monopoly/match?room=${encodeURIComponent(room.id)}`, { cache:"no-store" });
        if (r.ok) {
          const nextRoom = await r.json();
          setRoom(nextRoom);
          if (nextRoom.started) setScreen("playing");
        }
      } catch {}
    }, 2200);
    return () => window.clearInterval(poll);
  }, [room?.id, screen]);

  const money = useCallback((amount: number, currency = region.currency, rate = region.rateFromEUR, loc = locale) => {
    const converted = amount * (rate || 1);
    try { return new Intl.NumberFormat(loc, { style:"currency", currency, maximumFractionDigits: currency === "JPY" || currency === "KRW" ? 0 : 2 }).format(converted); }
    catch { return `${converted.toFixed(0)} ${currency}`; }
  }, [locale, region]);
  const current = room?.players.find(p => p.id === playerId);
  const canAct = !!room && !!current && room.turn === room.players.findIndex(p => p.id === playerId) && !room.finished && !current.bankrupt;
  const currentSpace = current && room ? room.spaces[current.position] : null;
  const isBuyable = !!currentSpace && currentSpace.type === "property" && !room?.players.some(p => p.properties.includes(current!.position)) && !!room?.lastRoll;

  const request = async (action: string, extra: Record<string, unknown> = {}) => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/games/monopoly/match", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ action, handle:handle || "Joueur", playerId:playerId || crypto.randomUUID(), region, room:room?.id, mode, ...extra }) });
      const data = await r.json();
      if (!r.ok) { setError(data.error === "continent_mismatch" ? txt("mismatch") : data.error === "room_full" ? txt("full") : txt("error")); return; }
      if (data.playerId) setPlayerId(data.playerId);
      if (data.room) { setRoom(data.room); setScreen(data.room.started ? "playing" : "waiting"); }
    } catch { setError(txt("error")); } finally { setBusy(false); }
  };

  const create = async () => { const id = crypto.randomUUID(); setPlayerId(id); await request("create", { playerId:id, mode }); };
  const join = async () => { const id = crypto.randomUUID(); setPlayerId(id); await request("join", { playerId:id, room:joinCode }); };
  const act = async (action: string) => request(action);

  const boardSpaces = useMemo(() => room?.spaces || [], [room]);
  const logout = () => { localStorage.clear(); window.location.href="/login"; };

  if (!checked) return <div className="flex min-h-screen items-center justify-center">{txt("loading")}</div>;

  return <div className="min-h-screen bg-kelo-background text-kelo-text"><div className="flex min-h-screen"><Sidebar handle={handle} onLogout={logout}/><main className="min-w-0 flex-1 pb-24 md:pb-8">
    <header className="sticky top-0 z-20 flex items-center justify-between border-b border-kelo-border bg-white/90 px-4 py-4 backdrop-blur-xl md:px-8"><div className="flex items-center gap-3"><Link href="/games" className="rounded-xl border border-kelo-border p-2" aria-label={txt("back")}><ArrowLeft className="h-5 w-5"/></Link><div><h1 className="text-xl font-black md:text-2xl">{txt("title")}</h1><p className="text-xs text-kelo-muted">{txt("subtitle")}</p></div></div><div className="flex items-center gap-2 rounded-full bg-kelo-primary/10 px-3 py-2 text-xs font-bold"><Globe2 className="h-4 w-4"/>{region.continent} · {region.currency}</div></header>
    <div className="mx-auto max-w-7xl p-4 md:p-8">
    {screen === "lobby" ? <div className="grid gap-6 lg:grid-cols-[1fr_340px]"><section className="rounded-3xl border border-kelo-border bg-white p-5 md:p-8"><p className="text-xs font-black uppercase tracking-[.2em] text-kelo-primary">KELO GAMES</p><h2 className="mt-2 text-3xl font-black">{txt("title")}</h2><p className="mt-2 text-kelo-muted">{txt("subtitle")}</p><div className="mt-6 grid gap-3 sm:grid-cols-3">{(["robot","friend","online"] as Mode[]).map(m=><button key={m} onClick={()=>setMode(m)} className={`rounded-2xl border p-4 text-left font-extrabold ${mode===m?"border-kelo-primary bg-kelo-primary/10":"border-kelo-border"}`}>{m==="robot"?<Bot className="mb-3 h-6 w-6"/>:m==="friend"?<Users className="mb-3 h-6 w-6"/>:<Globe2 className="mb-3 h-6 w-6"/>}{txt(m)}</button>)}</div><div className="mt-5 flex flex-wrap gap-3"><button disabled={busy} onClick={()=>void create()} className="rounded-full bg-kelo-primary px-5 py-3 font-bold text-white disabled:opacity-50">{txt("create")}</button>{mode==="friend"&&<div className="flex flex-wrap gap-2"><input value={joinCode} onChange={e=>setJoinCode(e.target.value.toUpperCase())} maxLength={8} placeholder={txt("code")} className="min-w-0 rounded-xl border border-kelo-border px-3 py-2"/><button disabled={busy||!joinCode.trim()} onClick={()=>void join()} className="rounded-full border border-kelo-border px-4 py-2 font-bold">{txt("join")}</button></div>}</div><p className="mt-4 text-sm text-kelo-muted">{txt("onlineInfo")}</p>{error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}</section><aside className="rounded-3xl border border-kelo-border bg-white p-5"><Wallet className="h-7 w-7 text-kelo-primary"/><h3 className="mt-3 font-black">{txt("region")}</h3><p className="mt-1 text-sm text-kelo-muted">{region.countryCode} · {region.continent}</p><p className="mt-3 text-sm">{txt("balance")}: {money(1500)}</p><p className="mt-3 text-xs leading-5 text-kelo-muted">La localisation est estimée par adresse IP. Aucune adresse IP n'est conservée dans les salons.</p></aside></div> :
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]"><section className="rounded-3xl border border-kelo-border bg-white p-3 md:p-5"><div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-2"><div><p className="text-xs font-bold uppercase tracking-widest text-kelo-muted">{txt("code")}</p><p className="text-2xl font-black tracking-widest">{room?.id}</p></div><button onClick={()=>void navigator.clipboard?.writeText(room?.id||"").then(()=>setCopied(true))} className="flex items-center gap-2 rounded-full border border-kelo-border px-3 py-2 text-sm font-bold"><Copy className="h-4 w-4"/>{copied?txt("copied"):txt("copy")}</button></div>
      {screen==="waiting"&&<div className="mb-4 rounded-2xl bg-amber-50 p-3 text-sm text-amber-800">{txt("waiting")} ({room?.players.length}/6)</div>}
      <div className="grid grid-cols-4 gap-1 sm:grid-cols-6">{boardSpaces.map((space,i)=>{const owner=room?.players.find(p=>p.properties.includes(i));const occupants=room?.players.filter(p=>p.position===i)||[];return <div key={i} className={`relative flex min-h-[95px] flex-col justify-between rounded-xl border border-kelo-border bg-white p-2 text-[10px] sm:min-h-[112px] sm:text-xs ${current?.position===i?"ring-2 ring-kelo-primary":""}`}><div className="h-1.5 rounded-full" style={{background:space.color||"#e5e7eb"}}/><p className="font-bold leading-tight">{spaceNames[space.name]?txt(spaceNames[space.name]):space.name}</p>{space.price&&<p className="text-kelo-muted">{txt("price")}: {money(space.price)}</p>}{space.rent&&<p className="text-kelo-muted">{txt("rent")}: {money(space.rent)}</p>}{owner&&<p className="truncate font-bold text-kelo-primary">⌂ {owner.handle}</p>}<div className="flex flex-wrap gap-1">{occupants.map(p=><span key={p.id} title={p.handle} className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-black text-white ${p.bot?"bg-gray-500":"bg-kelo-primary"}`}>{p.handle.slice(0,1).toUpperCase()}</span>)}</div></div>})}</div>
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-kelo-background p-4"><Dice5 className="h-7 w-7 text-kelo-primary"/><div className="min-w-0 flex-1"><p className="font-bold">{room?.lastRoll?room.lastRoll.join(" + "):txt("roll")}</p><p className="text-sm text-kelo-muted">{room?.message}</p></div>{canAct&&!room?.lastRoll&&<button disabled={busy} onClick={()=>void act("roll")} className="rounded-full bg-kelo-primary px-4 py-2 font-bold text-white">{txt("start")}</button>}{canAct&&isBuyable&&<button disabled={busy} onClick={()=>void act("buy")} className="rounded-full bg-emerald-600 px-4 py-2 font-bold text-white">{txt("buy")}</button>}{canAct&&room?.lastRoll&&<button disabled={busy} onClick={()=>void act("end_turn")} className="rounded-full border border-kelo-border px-4 py-2 font-bold">{txt("end")}</button>}</div>
    </section><aside className="space-y-4"><div className="rounded-3xl border border-kelo-border bg-white p-5"><h3 className="font-black">{txt("players")} ({room?.players.length}/6)</h3><div className="mt-3 space-y-3">{room?.players.map((p,i)=><div key={p.id} className={`rounded-2xl border p-3 ${room.turn===i?"border-kelo-primary bg-kelo-primary/5":"border-kelo-border"}`}><div className="flex items-center justify-between gap-2"><p className="truncate font-bold">{p.bot&&<Bot className="mr-1 inline h-4 w-4"/>}{p.handle}</p><span className="text-xs text-kelo-muted">{p.bankrupt?"—":money(p.money,p.region.currency,p.region.rateFromEUR,p.region.countryLocale)}</span></div><p className="mt-1 text-xs text-kelo-muted">{p.region.countryCode} · {p.region.currency} · {p.properties.length} {txt("property")}</p></div>)}</div></div>{room?.finished&&<div className="rounded-2xl bg-emerald-50 p-4 font-black">🏆 {room.players.filter(p=>!p.bankrupt).map(p=>p.handle).join(", ")}</div>}{room?.finished&&<GameScoreShare game="Kelo Capital" score={room.players.filter(p=>!p.bankrupt).map(p=>p.handle).join(", ")} subtitle="Classement final de la partie" handle={handle}/>}<button onClick={()=>{setRoom(null);setScreen("lobby");setError("");}} className="flex w-full items-center justify-center gap-2 rounded-full border border-kelo-border px-4 py-3 font-bold"><RefreshCw className="h-4 w-4"/>Nouvelle partie</button></aside></div>}
    </div></main></div></div>;
}
