import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type Region = { countryCode: string; continent: string; currency: string; countryLocale: string; rateFromEUR: number };
type Player = { id: string; handle: string; region: Region; money: number; position: number; properties: number[]; bot: boolean; bankrupt: boolean };
type Space = { name: string; type: "start" | "property" | "tax" | "chance" | "jail" | "free"; price?: number; rent?: number; color?: string };
type Room = { id: string; createdAt: number; mode: "friend" | "online" | "robot"; players: Player[]; turn: number; lastRoll: number[] | null; message: string; spaces: Space[]; started: boolean; finished: boolean };
type Store = { rooms: Map<string, Room>; queue: string[] };
declare global { var __keloMonopolyStore: Store | undefined; }
const store: Store = globalThis.__keloMonopolyStore ?? { rooms: new Map(), queue: [] };
globalThis.__keloMonopolyStore = store;

const SPACES: Space[] = [
  { name: "Départ", type: "start" },
  { name: "Avenue des Lilas", type: "property", price: 60, rent: 10, color: "#a8d5e8" },
  { name: "Chance", type: "chance" },
  { name: "Rue des Fleurs", type: "property", price: 80, rent: 14, color: "#a8d5e8" },
  { name: "Taxe", type: "tax" },
  { name: "Gare centrale", type: "property", price: 200, rent: 25, color: "#777" },
  { name: "Boulevard Soleil", type: "property", price: 100, rent: 18, color: "#e85d75" },
  { name: "Chance", type: "chance" },
  { name: "Place Royale", type: "property", price: 120, rent: 22, color: "#e85d75" },
  { name: "Prison / visite", type: "jail" },
  { name: "Avenue des Arts", type: "property", price: 140, rent: 26, color: "#f59e0b" },
  { name: "Compagnie d'énergie", type: "property", price: 150, rent: 28, color: "#888" },
  { name: "Rue du Port", type: "property", price: 160, rent: 30, color: "#f59e0b" },
  { name: "Parc gratuit", type: "free" },
  { name: "Avenue Kelo", type: "property", price: 180, rent: 34, color: "#34a853" },
  { name: "Chance", type: "chance" },
  { name: "Place des Étoiles", type: "property", price: 200, rent: 38, color: "#34a853" },
  { name: "Taxe de luxe", type: "tax" },
  { name: "Gare du Nord", type: "property", price: 200, rent: 25, color: "#777" },
  { name: "Grand Boulevard", type: "property", price: 240, rent: 45, color: "#7c4dff" },
  { name: "Visite de prison", type: "jail" },
  { name: "Avenue des Nuages", type: "property", price: 260, rent: 50, color: "#42a5f5" },
  { name: "Chance", type: "chance" },
  { name: "Place du Soleil", type: "property", price: 300, rent: 60, color: "#42a5f5" },
];

function randomCode(length = 6) { const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; return Array.from({ length }, () => chars[Math.floor(Math.random() * chars.length)]).join(""); }
function cleanRooms() { const cutoff = Date.now() - 3 * 60 * 60 * 1000; store.rooms.forEach((r, id) => { if (r.createdAt < cutoff) store.rooms.delete(id); }); store.queue = store.queue.filter(id => store.rooms.has(id)); }
function safeRoom(room: Room) { return { ...room, players: room.players.map(p => ({ ...p, region: { countryCode: p.region.countryCode, continent: p.region.continent, currency: p.region.currency, countryLocale: p.region.countryLocale, rateFromEUR: p.region.rateFromEUR } })) }; }
async function regionFromRequest(request: NextRequest): Promise<Region> {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || request.headers.get("x-real-ip")?.trim() || "";
  let countryCode = "BE";
  let continent = "EU";
  let currency = "EUR";
  let countryLocale = "fr-BE";
  try {
    const url = ip && !["127.0.0.1", "::1", "unknown"].includes(ip)
      ? `https://ipapi.co/${encodeURIComponent(ip)}/json/`
      : "https://ipapi.co/json/";
    const response = await fetch(url, { signal: AbortSignal.timeout(2200), cache: "no-store" });
    if (response.ok) {
      const data = await response.json();
      if (typeof data.country_code === "string" && /^[A-Z]{2}$/.test(data.country_code)) countryCode = data.country_code;
      if (typeof data.continent_code === "string" && ["EU","AS","AF","NA","SA","OC","AN"].includes(data.continent_code)) continent = data.continent_code;
      if (typeof data.currency === "string" && /^[A-Z]{3}$/.test(data.currency)) currency = data.currency;
      countryLocale = ({ BE:"fr-BE", NL:"nl-NL", FR:"fr-FR", DE:"de-DE", GB:"en-GB", US:"en-US", ES:"es-ES", IT:"it-IT", PT:"pt-PT", JP:"ja-JP", CN:"zh-CN" } as Record<string,string>)[countryCode] || "en";
    }
  } catch {}
  let rateFromEUR = 1;
  try {
    const response = await fetch(`https://api.frankfurter.dev/v1/latest?base=EUR&symbols=${encodeURIComponent(currency)}`, { signal: AbortSignal.timeout(2200), next: { revalidate: 3600 } });
    if (response.ok) {
      const data = await response.json();
      const rate = data?.rates?.[currency];
      if (typeof rate === "number" && Number.isFinite(rate) && rate > 0) rateFromEUR = rate;
    }
  } catch {}
  return { countryCode, continent, currency, countryLocale, rateFromEUR };
}
function publicError(error: string, status = 400) { return NextResponse.json({ error }, { status }); }
function advanceTurn(room: Room) { for (let i = 0; i < room.players.length; i++) { room.turn = (room.turn + 1) % room.players.length; if (!room.players[room.turn].bankrupt) return; } room.finished = true; }

function playBotTurn(room: Room, player: Player) {
  const dice = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
  const old = player.position;
  player.position = (player.position + dice[0] + dice[1]) % room.spaces.length;
  if (player.position < old) player.money += 200;
  const space = room.spaces[player.position];
  if (space.type === "tax") player.money -= 100;
  else if (space.type === "chance") player.money += [50, 100, -50, -100, 150][Math.floor(Math.random() * 5)];
  else if (space.type === "property") {
    const owner = room.players.find(p => p.properties.includes(player.position));
    if (owner && owner.id !== player.id) {
      player.money -= space.rent || 0;
      owner.money += space.rent || 0;
    } else if (!owner && player.money >= (space.price || 0) && Math.random() > 0.3) {
      player.money -= space.price || 0;
      player.properties.push(player.position);
    }
  }
  if (player.money < 0) player.bankrupt = true;
  room.message = `${player.handle} joue automatiquement.`;
}

function runBotTurns(room: Room) {
  let safety = 0;
  while (!room.finished && room.players[room.turn]?.bot && safety < room.players.length) {
    playBotTurn(room, room.players[room.turn]);
    if (room.players.filter(p => !p.bankrupt).length <= 1) {
      room.finished = true;
      break;
    }
    advanceTurn(room);
    safety += 1;
  }
}

export async function GET(request: NextRequest) {
  cleanRoomsSafe();
  const roomId = request.nextUrl.searchParams.get("room")?.trim().toUpperCase();
  if (!roomId) return publicError("room_required");
  const room = store.rooms.get(roomId);
  if (!room) return publicError("room_not_found", 404);
  return NextResponse.json(safeRoom(room), { headers: { "Cache-Control": "no-store" } });
}
function cleanRoomsSafe() { cleanRooms(); }

export async function POST(request: NextRequest) {
  cleanRooms();
  const body = await request.json().catch(() => ({}));
  const action = String(body.action || "");
  const handle = String(body.handle || "Joueur").slice(0, 40);
  const playerId = String(body.playerId || crypto.randomUUID()).slice(0, 80);
  if (action === "create") {
    // Detect location only when joining/creating a room, not on every dice roll.
    const region = await regionFromRequest(request);
    const mode = body.mode === "robot" ? "robot" : body.mode === "online" ? "online" : "friend";
    if (mode === "online") {
      let room = store.queue.map(id => store.rooms.get(id)).find(r => r && r.mode === "online" && !r.lastRoll && r.players.length < 6 && r.players.some(p => p.region.continent === region.continent));
      if (room) {
        if (!room.players.some(p => p.id === playerId)) room.players.push({ id: playerId, handle, region, money: 1500, position: 0, properties: [], bot: false, bankrupt: false });
        room.started = room.players.length >= 2;
        if (room.players.length >= 6) store.queue = store.queue.filter(id => id !== room!.id);
        return NextResponse.json({ room: safeRoom(room), playerId });
      }
    }
    let id = randomCode(mode === "online" ? 8 : 6);
    while (store.rooms.has(id)) id = randomCode();
    const room: Room = { id, createdAt: Date.now(), mode, players: [{ id: playerId, handle, region, money: 1500, position: 0, properties: [], bot: false, bankrupt: false }], turn: 0, lastRoll: null, message: "La partie commence : lancez les dés !", spaces: SPACES, started: mode === "robot", finished: false };
    if (mode === "robot") {
      for (let i = 1; i <= 2; i++) room.players.push({ id: `bot-${i}-${id}`, handle: `Robot ${i}`, region, money: 1500, position: 0, properties: [], bot: true, bankrupt: false });
    }
    store.rooms.set(id, room);
    if (mode === "online") store.queue.push(id);
    return NextResponse.json({ room: safeRoom(room), playerId });
  }

  if (action === "join") {
    // The server determines the continent; client-supplied region data is ignored.
    const region = await regionFromRequest(request);
    const id = String(body.room || "").trim().toUpperCase();
    const room = store.rooms.get(id);
    if (!room || room.mode !== "friend") return publicError("room_not_found", 404);
    if (room.players.some(p => p.id === playerId)) return NextResponse.json({ room: safeRoom(room), playerId });
    if (room.players.length >= 6) return publicError("room_full", 409);
    if (!room.players.some(p => p.region.continent === region.continent)) return publicError("continent_mismatch", 403);
    room.players.push({ id: playerId, handle, region, money: 1500, position: 0, properties: [], bot: false, bankrupt: false });
    room.started = room.players.length >= 2;
    return NextResponse.json({ room: safeRoom(room), playerId });
  }

  const roomId = String(body.room || "").trim().toUpperCase();
  const room = store.rooms.get(roomId);
  if (!room) return publicError("room_not_found", 404);
  const playerIndex = room.players.findIndex(p => p.id === playerId && !p.bot);
  if (playerIndex < 0) return publicError("player_not_found", 403);
  const player = room.players[playerIndex];
  if (action === "roll") {
    if (room.finished || !room.started || room.turn !== playerIndex || player.bankrupt || room.lastRoll) return publicError("not_your_turn", 409);
    const dice = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
    room.lastRoll = dice;
    const old = player.position;
    player.position = (player.position + dice[0] + dice[1]) % room.spaces.length;
    if (player.position < old) { player.money += 200; room.message = `${player.handle} passe par Départ et reçoit 200 € de jeu.`; }
    const space = room.spaces[player.position];
    if (space.type === "tax") { player.money -= 100; room.message = `${player.handle} paie une taxe de 100.`; }
    else if (space.type === "chance") { const amount = [50, 100, -50, -100, 150][Math.floor(Math.random() * 5)]; player.money += amount; room.message = `${player.handle} tire une carte Chance : ${amount >= 0 ? "+" : ""}${amount}.`; }
    else if (space.type === "property") {
      const owner = room.players.find(p => p.properties.includes(player.position));
      if (owner && owner.id !== player.id) { player.money -= space.rent || 0; owner.money += space.rent || 0; room.message = `${player.handle} paie un loyer à ${owner.handle}.`; }
      else if (!owner) room.message = `${player.handle} peut acheter ${space.name} pour ${space.price}.`;
      else room.message = `${player.handle} arrive sur sa propriété.`;
    } else room.message = `${player.handle} arrive sur ${space.name}.`;
    if (player.money < 0) {
      player.bankrupt = true;
      room.message = `${player.handle} est en faillite.`;
      if (room.players.filter(p => !p.bankrupt).length <= 1) room.finished = true;
      else {
        advanceTurn(room);
        room.lastRoll = null;
        runBotTurns(room);
        room.lastRoll = null;
      }
    }
    return NextResponse.json({ room: safeRoom(room), playerId });
  }
  if (action === "buy") {
    if (room.turn !== playerIndex || !room.lastRoll) return publicError("not_your_turn", 409);
    const space = room.spaces[player.position];
    if (space.type !== "property" || room.players.some(p => p.properties.includes(player.position))) return publicError("not_available", 409);
    if (player.money < (space.price || 0)) return publicError("not_enough_money", 409);
    player.money -= space.price || 0; player.properties.push(player.position);
    room.message = `${player.handle} achète ${space.name}.`;
    return NextResponse.json({ room: safeRoom(room), playerId });
  }
  if (action === "end_turn") {
    if (room.turn !== playerIndex) return publicError("not_your_turn", 409);
    advanceTurn(room);
    room.lastRoll = null;
    if (room.players.filter(p => !p.bankrupt).length <= 1) room.finished = true;
    runBotTurns(room);
    room.lastRoll = null;
    return NextResponse.json({ room: safeRoom(room), playerId });
  }
  return publicError("unknown_action");
}
