"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { useParams, useRouter } from "next/navigation";
import { Laugh } from "lucide-react";

import Sidebar from "@/components/layout/Sidebar";
import Avatar from "@/components/feed/Avatar";
import AccountBadges from "@/components/ui/AccountBadges";
import KeloEmojiPicker from "@/components/ui/KeloEmojiPicker";
import MessageActionMenu from "@/components/messages/MessageActionMenu";
import MessageReportDialog from "@/components/messages/MessageReportDialog";
import VerificationRequiredDialog from "@/components/verification/VerificationRequiredDialog";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { useIdentityVerification } from "@/hooks/useIdentityVerification";
import { useVisibleInterval } from "@/hooks/useVisibleInterval";
import { addConversationReaction, getConversation, getConversationMessages, removeConversationReaction, sendConversationMessage, markConversationRead } from "@/lib/atproto/chat";
import { getStoredSession } from "@/services/auth.service";

const MESSAGE_REFRESH_MS = 5_000;

function mergeMessages(previous: any[], incoming: any[]): any[] {
  const map = new Map<string, any>();
  for (const message of previous) map.set(String(message.id || `${message.sentAt}-${message.text || (message.$type?.includes("deletedMessageView") ? "Message supprimé" : message.$type?.includes("systemMessageView") ? "Événement de conversation" : " ")}`), message);
  for (const message of incoming) map.set(String(message.id || `${message.sentAt}-${message.text}`), message);
  return Array.from(map.values()).sort((a, b) => new Date(a.sentAt || a.createdAt || 0).getTime() - new Date(b.sentAt || b.createdAt || 0).getTime());
}

export default function ConversationPage() {
  const { checked, handle } = useRequireAuth();
  const router = useRouter();
  const params = useParams();
  const convoId = params?.convoId as string;
  const [myDid, setMyDid] = useState<string | null>(null);
  const [conversationMember, setConversationMember] = useState<any | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ memberDid: string; messageText: string } | null>(null);
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const { checked: verificationChecked, verified, dialogOpen, requireVerification, closeDialog } = useIdentityVerification();
  const bottomRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const hasLoadedRef = useRef(false);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const composerBarRef = useRef<HTMLFormElement>(null);
  const [composerHeight, setComposerHeight] = useState(92);
  const [portalReady, setPortalReady] = useState(false);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    const updateComposerMetrics = () => {
      const barHeight = composerBarRef.current?.getBoundingClientRect().height;
      if (barHeight) setComposerHeight(Math.ceil(barHeight));
      if (typeof window === "undefined" || !window.visualViewport) return;
      const viewport = window.visualViewport;
      const keyboardVisible = window.innerHeight - viewport.height > 120;
      document.documentElement.style.setProperty(
        "--kelo-keyboard-offset",
        keyboardVisible ? `${Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)}px` : "0px"
      );
    };

    updateComposerMetrics();
    window.addEventListener("resize", updateComposerMetrics);
    window.visualViewport?.addEventListener("resize", updateComposerMetrics);
    window.visualViewport?.addEventListener("scroll", updateComposerMetrics);
    return () => {
      window.removeEventListener("resize", updateComposerMetrics);
      window.visualViewport?.removeEventListener("resize", updateComposerMetrics);
      window.visualViewport?.removeEventListener("scroll", updateComposerMetrics);
      document.documentElement.style.removeProperty("--kelo-keyboard-offset");
    };
  }, []);

  const loadConversation = useCallback(async (silent = false) => {
    if (!checked || !convoId) return;
    if (silent) setRefreshing(true); else setLoading(true);
    if (!silent) setError(null);
    try {
      const response = await getConversationMessages(convoId, 50);
      const received = Array.isArray(response?.items)
        ? response.items
        : Array.isArray((response as any)?.messages)
          ? (response as any).messages
          : [];
      const ordered = [...received].reverse();
      setMessages((previous) => silent ? mergeMessages(previous, ordered) : ordered);
      setError(null);

      // La lecture des messages ne doit pas échouer simplement parce que
      // l'accusé de lecture est momentanément indisponible.
      if (!hasLoadedRef.current) {
        hasLoadedRef.current = true;
        try {
          await markConversationRead(convoId);
        } catch (readError) {
          console.warn("Impossible de marquer la conversation comme lue :", readError);
        }
      }
    } catch (loadError) {
      console.error("Impossible de charger la conversation :", loadError);
      if (!silent) setError("Impossible de charger les messages. Vérifiez votre connexion puis réessayez.");
    } finally { setLoading(false); setRefreshing(false); }
  }, [checked, convoId]);

  useEffect(() => {
    if (!checked || !convoId) return;
    // Une même instance de page peut être réutilisée lors du passage
    // d'une conversation à une autre : repartir d'un état propre.
    hasLoadedRef.current = false;
    setMessages([]);
    setError(null);
    setLoading(true);
    const session = getStoredSession();
    if (session) setMyDid(session.did);
    void loadConversation(false);
  }, [checked, convoId, loadConversation]);

  useEffect(() => {
    if (!checked || !convoId) return;
    let cancelled = false;
    getConversation(convoId).then((conversation: any) => {
      if (cancelled) return;
      const session = getStoredSession();
      const currentDid = session?.did || myDid;
      setConversationMember(conversation.members?.find((candidate: any) => candidate.did !== currentDid) || conversation.members?.[0] || null);
    }).catch((metadataError) => console.warn("Impossible de charger les informations du correspondant :", metadataError));
    return () => { cancelled = true; };
  }, [checked, convoId, myDid]);

  useVisibleInterval(() => loadConversation(true), MESSAGE_REFRESH_MS, checked && !!convoId);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: loading ? "auto" : "smooth", block: "end" });
  }, [messages, loading]);

  useEffect(() => {
    const textarea = composerRef.current;
    if (!textarea) return;
    textarea.style.height = "0px";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`;
  }, [text]);

  const otherUser = useMemo(() => {
    if (conversationMember) return { ...conversationMember, displayName: conversationMember.displayName || conversationMember.handle || "Utilisateur" };
    const receivedMessage = messages.find((message: any) => message.sender?.did && message.sender.did !== myDid);
    if (!receivedMessage?.sender) return null;
    return { ...receivedMessage.sender, displayName: receivedMessage.sender.displayName || receivedMessage.sender.handle || "Utilisateur" };
  }, [conversationMember, messages, myDid]);

  const insertEmoji = (emoji: string) => {
    if (!requireVerification()) return;
    const textarea = composerRef.current;
    const start = textarea?.selectionStart ?? text.length;
    const end = textarea?.selectionEnd ?? text.length;
    const nextText = `${text.slice(0, start)}${emoji}${text.slice(end)}`;
    setText(nextText);
    window.setTimeout(() => {
      textarea?.focus();
      const cursor = start + emoji.length;
      textarea?.setSelectionRange(cursor, cursor);
    }, 0);
  };

  const handleComposerFocus = () => {
    if (!verified) requireVerification();
  };

  const sendCurrentMessage = async () => {
    if (!requireVerification()) return;
    const trimmedText = text.trim();
    if (!trimmedText || sending) return;
    setSending(true);
    try {
      const sentMessage = await sendConversationMessage(convoId, trimmedText);
      setMessages((previous) => mergeMessages(previous, [sentMessage]));
      setText(""); setEmojiOpen(false);
    } catch (sendError) {
      console.error("Impossible d’envoyer le message :", sendError);
      alert("Impossible d'envoyer ce message.");
    } finally { setSending(false); }
  };

  const handleSend = async (event: React.FormEvent<HTMLFormElement>) => { event.preventDefault(); await sendCurrentMessage(); };
  const handleComposerKeyDown = async (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") { event.preventDefault(); await sendCurrentMessage(); }
  };
  const handleLogout = () => { localStorage.clear(); window.location.href = "/login"; };

  const clearMessageLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const startMessageLongPress = (messageId: string, pointerType: string) => {
    clearMessageLongPress();
    if (pointerType !== "touch") return;
    longPressTimerRef.current = setTimeout(() => {
      setActiveMessageId(messageId);
      longPressTimerRef.current = null;
    }, 500);
  };

  const toggleMessageReaction = async (message: any, value: string) => {
    if (!message?.id || !value || !myDid) return;
    const reactions = Array.isArray(message.reactions) ? message.reactions : [];
    const mine = reactions.find(
      (reaction: any) =>
        reaction?.value === value && reaction?.sender?.did === myDid
    );
    try {
      const updated = mine
        ? await removeConversationReaction(convoId, message.id, value)
        : await addConversationReaction(convoId, message.id, value);
      updateMessage(updated);
    } catch (reactionError) {
      console.error("Impossible de synchroniser la réaction AT Protocol :", reactionError);
    }
  };

  const updateMessage = (updatedMessage: any) => {
    if (!updatedMessage?.id) return;
    setMessages((previous) => previous.map((message) =>
      String(message.id) === String(updatedMessage.id) ? updatedMessage : message
    ));
  };

  if (!checked) return <div className="flex min-h-screen items-center justify-center bg-kelo-background font-sans text-kelo-muted">Vérification de votre session...</div>;

  const conversationView = (
    <div
      className="flex h-screen h-[100dvh] max-h-[100dvh] w-full overflow-hidden bg-kelo-background font-sans text-kelo-text"
      style={{ position: "fixed", inset: 0, zIndex: 10000, width: "100%", height: "100dvh", minHeight: 0, overflow: "hidden", backgroundColor: "#ffffff" }}
    >
      <Sidebar handle={handle} onLogout={handleLogout} />
      <main
        className="flex h-screen h-[100dvh] min-h-0 min-w-0 flex-1 flex-col overflow-hidden border-x border-kelo-border bg-white shadow-kelo"
        style={{ "--kelo-composer-height": `${composerHeight}px` } as CSSProperties}
      >
        <header className="sticky top-0 z-30 mt-[13px] flex min-h-[70px] items-center gap-2 border-b border-kelo-border bg-white/95 px-3 py-2.5 backdrop-blur-md sm:mt-0 sm:min-h-[76px] sm:gap-3 sm:px-5 sm:py-3 lg:px-6">
          <button type="button" onClick={() => router.push("/messages")} aria-label="Retour aux discussions" className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-xl text-kelo-muted transition-colors hover:bg-kelo-background hover:text-kelo-text">
            ←
          </button>

          {otherUser?.handle ? (
            <Link href={`/profile/${otherUser.handle}`} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl transition-opacity hover:opacity-80 sm:gap-3">
              <Avatar src={otherUser.avatar} fallback={otherUser.handle?.[0]?.toUpperCase() || "U"} size="sm" />
              <div className="min-w-0">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
                  <h1 className="max-w-[calc(100vw-145px)] truncate text-[15px] font-extrabold text-kelo-text sm:max-w-full sm:text-lg">
                    {otherUser.displayName}
                  </h1>
                  <AccountBadges actor={otherUser} identitySize="sm" certificationSize={15} gap="xs" />
                </div>
                <p className="truncate text-[11px] text-kelo-muted sm:text-sm">@{otherUser.handle}</p>
                <p className="hidden text-[11px] text-kelo-muted sm:block sm:text-xs">Conversation privée</p>
              </div>
            </Link>
          ) : (
            <div className="min-w-0 flex-1">
              <h1 className="text-base font-extrabold text-kelo-text sm:text-lg">Discussion</h1>
              <p className="text-[11px] text-kelo-muted sm:text-xs">Conversation privée</p>
            </div>
          )}

          {refreshing && messages.length > 0 && <span className="hidden shrink-0 text-xs text-kelo-muted sm:inline">Actualisation…</span>}
        </header>

        <section className="flex min-h-0 flex-1 flex-col" style={{ minHeight: 0 }}>
          <div
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 pb-[calc(var(--kelo-composer-height)+5rem+var(--kelo-keyboard-offset,0px)+env(safe-area-inset-bottom))] sm:px-5 sm:py-4 sm:pb-6 lg:px-6"
            style={{ "--kelo-composer-height": `${composerHeight}px`, minHeight: 0, WebkitOverflowScrolling: "touch" } as CSSProperties}
          >
            {loading && messages.length === 0 && <p className="py-10 text-center text-sm text-kelo-muted">Chargement...</p>}
            {error && messages.length === 0 && <p className="py-10 text-center text-sm text-kelo-danger">{error}</p>}

            {messages.map((message: any, index: number) => {
              const isMine = message.sender?.did === myDid;
              const senderHandle = message.sender?.handle || otherUser?.handle;
              const senderAvatar = message.sender?.avatar || otherUser?.avatar;

              return (
                <div key={message.id || index} className={`mb-4 flex items-end gap-2 sm:mb-5 ${isMine ? "justify-end" : "justify-start"}`}>
                  {!isMine && senderHandle && (
                    <Link href={`/profile/${senderHandle}`} className="flex-shrink-0 transition-opacity hover:opacity-80">
                      <Avatar src={senderAvatar} fallback={senderHandle[0]?.toUpperCase() || "U"} size="sm" />
                    </Link>
                  )}

                  <div
                    className="relative min-w-0 max-w-[88%] sm:max-w-[78%] lg:max-w-[70%]"
                    onPointerDown={(event) => startMessageLongPress(String(message.id || index), event.pointerType)}
                    onPointerUp={clearMessageLongPress}
                    onPointerCancel={clearMessageLongPress}
                    onPointerLeave={clearMessageLongPress}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      setActiveMessageId(String(message.id || index));
                    }}
                  >
                    <div className={`flex flex-col gap-1 ${isMine ? "items-end" : "items-start"}`}>
                      <div className={`flex w-full items-center gap-1 ${isMine ? "justify-end" : "justify-start"}`}>
                        <div className={`min-w-0 whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed shadow-sm sm:px-4 sm:text-sm ${isMine ? "rounded-br-md bg-kelo-gradient text-white" : "rounded-bl-md bg-kelo-background text-kelo-text"}`}>
                          {message.text}
                        </div>

                        <MessageActionMenu
                          convoId={convoId}
                          message={message}
                          myDid={myDid}
                          align={isMine ? "left" : "right"}
                          open={activeMessageId === String(message.id || index)}
                          onOpenChange={(open) => setActiveMessageId(open ? String(message.id || index) : null)}
                          onMessageUpdated={updateMessage}
                          onReport={() =>
                            message.sender?.did &&
                            setReportTarget({
                              memberDid: message.sender.did,
                              messageText: message.text || "",
                            })
                          }
                        />
                      </div>

                      {Array.isArray(message.reactions) && message.reactions.length > 0 && (
                        <div className={`flex max-w-full flex-wrap gap-1.5 ${isMine ? "justify-end" : "justify-start"}`} aria-label="Réactions">
                          {Array.from(
                            new Set<string>(
                              message.reactions
                                .filter((reaction: any) => Boolean(reaction?.value))
                                .map((reaction: any) => String(reaction.value))
                            )
                          ).map((value: string) => {
                            const reactionValue = String(value);
                            const count = message.reactions.filter((reaction: any) => String(reaction?.value) === reactionValue).length;
                            const mine = message.reactions.some(
                              (reaction: any) =>
                                String(reaction?.value) === reactionValue && reaction?.sender?.did === myDid
                            );

                            return (
                              <button
                                key={reactionValue}
                                type="button"
                                onClick={() => void toggleMessageReaction(message, reactionValue)}
                                className={`inline-flex min-h-7 items-center gap-1 rounded-full border px-2.5 py-1 text-sm shadow-sm transition hover:scale-[1.02] ${mine ? "border-kelo-primary bg-kelo-primary/10" : "border-kelo-border bg-white"}`}
                                title={mine ? "Retirer ma réaction" : "Réagir"}
                              >
                                <span>{reactionValue}</span>
                                {count > 1 && <span className="text-xs font-bold text-kelo-muted">{count}</span>}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {!loading && !error && messages.length === 0 && (
              <div className="flex min-h-[50vh] items-center justify-center px-6">
                <div className="max-w-sm text-center">
                  <div className="text-4xl" aria-hidden="true">💬</div>
                  <h2 className="mt-4 text-lg font-bold text-kelo-text">Commencez la discussion</h2>
                  <p className="mt-2 text-sm text-kelo-muted">Envoyez votre premier message.</p>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {!verified && verificationChecked && (
            <button
              type="button"
              onClick={requireVerification}
              className="border-t border-kelo-border bg-kelo-background px-3 py-3 text-left text-sm text-kelo-muted sm:px-5 lg:px-6"
            >
              <span className="font-bold text-kelo-text">Vérification requise :</span>{" "}
              vous pouvez lire cette discussion, mais pas envoyer de message.
            </button>
          )}

          <form
            onSubmit={handleSend}
            className="fixed inset-x-0 bottom-[calc(4.5rem-29px+var(--kelo-keyboard-offset,0px))] z-50 border-t border-kelo-border bg-white px-3 pt-2.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgba(0,0,0,0.08)] sm:px-5 sm:pt-3 sm:pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:static lg:z-auto lg:border-t lg:bg-white lg:px-6 lg:py-3 lg:shadow-none"
          >
            <div className="mx-auto flex w-full max-w-4xl items-end gap-2">
              <div className="relative min-w-0 flex-1">
                <textarea
                  ref={composerRef}
                  value={text}
                  onChange={(event) => {
                    if (!requireVerification()) return;
                    setText(event.target.value);
                  }}
                  onKeyDown={handleComposerKeyDown}
                  onFocus={handleComposerFocus}
                  readOnly={!verified}
                  placeholder={verified ? "Écrire un message..." : "Vérifiez votre compte pour répondre..."}
                  rows={1}
                  className="max-h-32 min-h-[46px] w-full resize-none overflow-y-auto rounded-[22px] border border-kelo-border bg-kelo-background px-4 py-3 pr-12 text-[16px] leading-[1.35] focus:border-kelo-primary focus:outline-none focus:ring-2 focus:ring-kelo-primary/20 read-only:cursor-not-allowed read-only:opacity-60 sm:max-h-40 sm:text-sm"
                />

                <button
                  type="button"
                  onClick={() => {
                    if (!requireVerification()) return;
                    setEmojiOpen((value) => !value);
                  }}
                  disabled={!verified}
                  className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full text-kelo-primary transition hover:bg-white disabled:opacity-40"
                  title="Tous les émojis"
                  aria-label="Tous les émojis"
                >
                  <Laugh className="h-5 w-5" />
                </button>

                {emojiOpen && verified && (
                  <div className="absolute bottom-14 right-0 z-40 max-w-[calc(100vw-1.5rem)]">
                    <KeloEmojiPicker onSelect={insertEmoji} />
                  </div>
                )}

                {verified && (
                  <p className="mt-1 hidden px-1 text-[11px] text-kelo-muted sm:block">
                    Entrée : nouvelle ligne · Ctrl/⌘ + Entrée : envoyer
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={sending || !text.trim() || !verified}
                aria-label="Envoyer le message"
                className="flex h-[46px] w-[46px] flex-shrink-0 items-center justify-center rounded-full bg-kelo-gradient text-sm font-bold text-white shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:h-[46px] sm:w-auto sm:px-6"
              >
                {sending ? "…" : <><span className="sm:hidden">➤</span><span className="hidden sm:inline">Envoyer</span></>}
              </button>
            </div>
          </form>
        </section>
      </main>

      <MessageReportDialog
        open={!!reportTarget}
        memberDid={reportTarget?.memberDid}
        messageText={reportTarget?.messageText}
        onClose={() => setReportTarget(null)}
      />
      <VerificationRequiredDialog open={dialogOpen} onClose={closeDialog} />
    </div>
  );

  // Isoler la conversation du layout global : la WebView Android ne doit pas
  // pouvoir la masquer ou la rogner à cause des conteneurs/overlays parents.
  return portalReady ? createPortal(conversationView, document.body) : conversationView;
}
