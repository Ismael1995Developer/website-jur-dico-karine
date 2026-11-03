"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, MessageCircle, Send } from "lucide-react";
import type {
  WhatsAppChat,
  WhatsAppMessage,
  WhatsAppStatus,
} from "@/lib/whatsapp/types";

const POLL_MS = 4000;

function clock(seconds: number): string {
  if (!seconds) return "";
  const date = new Date(seconds * 1000);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function bodyOf(message: { type: string; text: string }): string {
  if (message.text.trim()) return message.text;
  const labels: Record<string, string> = {
    image: "Imagem",
    video: "Vídeo",
    audio: "Áudio",
    document: "Documento",
    sticker: "Figurinha",
    location: "Localização",
    contact: "Contato",
  };
  return labels[message.type] ?? "Mensagem";
}

export default function ChatHome({
  canConnect,
  canSend,
}: {
  canConnect: boolean;
  canSend: boolean;
}) {
  const [status, setStatus] = useState<WhatsAppStatus | null>(null);
  const [chats, setChats] = useState<WhatsAppChat[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<WhatsAppMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);

  const loadStatus = useCallback(async () => {
    const response = await fetch("/api/painel/whatsapp/status");
    if (response.status === 403) {
      setForbidden(true);
      return;
    }
    if (!response.ok) return;
    setStatus((await response.json()) as WhatsAppStatus);
  }, []);

  const loadChats = useCallback(async () => {
    const response = await fetch("/api/painel/whatsapp/chats");
    if (!response.ok) return;
    const body = (await response.json()) as { chats: WhatsAppChat[] };
    setChats(body.chats ?? []);
  }, []);

  const loadMessages = useCallback(async (jid: string) => {
    const response = await fetch(
      `/api/painel/whatsapp/messages?jid=${encodeURIComponent(jid)}`,
    );
    if (!response.ok) return;
    const body = (await response.json()) as { messages: WhatsAppMessage[] };
    setMessages(body.messages ?? []);
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (status?.status !== "connected") return;
    void loadChats();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadChats();
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [status?.status, loadChats]);

  useEffect(() => {
    if (!activeId || status?.status !== "connected") return;
    void loadMessages(activeId);
    void fetch("/api/painel/whatsapp/read", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jid: activeId }),
    });
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadMessages(activeId);
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [activeId, status?.status, loadMessages]);

  useEffect(() => {
    const node = threadRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, activeId]);

  async function send() {
    const text = draft.trim();
    if (!text || !activeId || !canSend) return;
    setSending(true);
    setError(null);
    try {
      const response = await fetch("/api/painel/whatsapp/send", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jid: activeId, text }),
      });
      const body = (await response.json()) as {
        error?: string;
        message?: WhatsAppMessage;
      };
      if (!response.ok) {
        setError(body.error ?? "Não foi possível enviar.");
        return;
      }
      setDraft("");
      if (body.message) {
        setMessages((current) => [...current, body.message as WhatsAppMessage]);
      }
      void loadChats();
    } catch {
      setError("Não foi possível enviar.");
    } finally {
      setSending(false);
    }
  }

  if (forbidden) {
    return (
      <p className="text-sm text-gray-500">
        Você não tem acesso ao chat deste escritório.
      </p>
    );
  }

  const active = chats.find((chat) => chat.id === activeId) ?? null;
  const connected = status?.status === "connected";

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">
          Chat
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Conversas do WhatsApp do escritório.
        </p>
      </header>

      {!connected ? (
        <section className="rounded-2xl border border-gray-200 bg-white px-6 py-12 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <MessageCircle className="h-6 w-6" aria-hidden />
          </span>
          <p className="mt-4 text-sm font-medium text-gray-900">
            WhatsApp desconectado
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm text-gray-500">
            {canConnect
              ? "Conecte o número do escritório em Configurações para ver as conversas."
              : "Peça a um administrador para conectar o WhatsApp em Configurações."}
          </p>
          {canConnect ? (
            <Link
              href="/painel/configuracoes"
              className="mt-4 inline-flex rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white"
            >
              Abrir Configurações
            </Link>
          ) : null}
        </section>
      ) : (
        <div className="flex h-[calc(100dvh-11rem)] overflow-hidden rounded-2xl border border-gray-200 bg-white">
          <aside
            className={`w-full flex-col border-r border-gray-200 md:flex md:w-80 ${
              activeId ? "hidden" : "flex"
            }`}
          >
            <p className="border-b border-gray-100 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
              Conversas
            </p>
            <ul className="min-h-0 flex-1 overflow-y-auto">
              {chats.length === 0 ? (
                <li className="px-4 py-6 text-sm text-gray-400">
                  Nenhuma conversa ainda.
                </li>
              ) : (
                chats.map((chat) => (
                  <li key={chat.id}>
                    <button
                      type="button"
                      onClick={() => setActiveId(chat.id)}
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-gray-50 ${
                        chat.id === activeId ? "bg-primary/5" : ""
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-medium text-gray-900">
                            {chat.name}
                          </span>
                          <span className="shrink-0 text-[11px] text-gray-400">
                            {clock(chat.timestamp)}
                          </span>
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-gray-500">
                          {chat.lastFromMe ? "Você: " : ""}
                          {chat.lastText || (chat.isGroup ? "Grupo" : "")}
                        </span>
                      </span>
                      {chat.unread > 0 ? (
                        <span className="mt-1 inline-flex min-w-5 justify-center rounded-full bg-emerald-600 px-1.5 text-[11px] font-semibold text-white">
                          {chat.unread}
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))
              )}
            </ul>
          </aside>

          <section
            className={`min-w-0 flex-1 flex-col ${activeId ? "flex" : "hidden md:flex"}`}
          >
            {active ? (
              <>
                <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setActiveId(null)}
                    className="text-sm text-gray-500 md:hidden"
                  >
                    Voltar
                  </button>
                  <h2 className="truncate text-sm font-semibold text-gray-900">
                    {active.name}
                  </h2>
                </div>
                <div
                  ref={threadRef}
                  className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-gray-50 px-4 py-4"
                >
                  {messages.map((message) => (
                    <div
                      key={message.id}
                      className={`flex ${message.fromMe ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${
                          message.fromMe
                            ? "bg-primary text-white"
                            : "border border-gray-200 bg-white text-gray-800"
                        }`}
                      >
                        {message.fromMe && message.senderName ? (
                          <p className="mb-0.5 text-[11px] text-white/80">
                            {message.senderName}
                          </p>
                        ) : null}
                        <p className="whitespace-pre-wrap break-words">
                          {bodyOf(message)}
                        </p>
                        <p
                          className={`mt-1 text-right text-[10px] ${
                            message.fromMe ? "text-white/70" : "text-gray-400"
                          }`}
                        >
                          {clock(message.timestamp)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
                {canSend ? (
                  <form
                    className="flex items-end gap-2 border-t border-gray-100 p-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void send();
                    }}
                  >
                    <textarea
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && !event.shiftKey) {
                          event.preventDefault();
                          void send();
                        }
                      }}
                      rows={1}
                      placeholder="Escreva uma mensagem"
                      className="max-h-32 min-h-10 flex-1 resize-none rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={sending || !draft.trim()}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white disabled:opacity-40"
                      aria-label="Enviar mensagem"
                    >
                      {sending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                    </button>
                  </form>
                ) : (
                  <p className="border-t border-gray-100 px-4 py-3 text-xs text-gray-400">
                    Você pode ler as conversas. Enviar exige permissão de chat.
                  </p>
                )}
                {error ? (
                  <p className="px-4 pb-3 text-xs text-red-600">{error}</p>
                ) : null}
              </>
            ) : (
              <div className="hidden flex-1 items-center justify-center text-sm text-gray-400 md:flex">
                Escolha uma conversa.
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
