"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCheck,
  Copy,
  Forward,
  Loader2,
  MessageCircle,
  Mic,
  Paperclip,
  Send,
  Square,
  Trash2,
  Zap,
} from "lucide-react";
import {
  formatInstantDateBR,
  formatTimeBR,
  saoPauloDateKey,
} from "@/lib/datas";
import type {
  WhatsAppChat,
  WhatsAppMessage,
  WhatsAppQuickReply,
  WhatsAppStatus,
} from "@/lib/whatsapp/types";

const POLL_MS = 4000;

function clock(seconds: number): string {
  if (!seconds) return "";
  const date = new Date(seconds * 1000);
  if (Number.isNaN(date.getTime())) return "";
  return saoPauloDateKey(date) === saoPauloDateKey()
    ? formatTimeBR(date)
    : formatInstantDateBR(date);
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

function Receipt({ ack }: { ack?: number }) {
  if (ack == null || ack < 2) return null;
  const seen = ack >= 4;
  const title = seen ? "Visto" : ack >= 3 ? "Entregue" : "Enviada";
  const Icon = ack >= 3 ? CheckCheck : Check;
  return (
    <span title={title} className={seen ? "text-sky-200" : "text-white/70"}>
      <Icon className="inline h-3.5 w-3.5" aria-label={title} />
    </span>
  );
}

function MediaBody({
  message,
  openedUrl,
  onOpenOnce,
}: {
  message: WhatsAppMessage;
  openedUrl?: string;
  onOpenOnce: (id: string) => void;
}) {
  const persistent = `/api/painel/whatsapp/media?mid=${encodeURIComponent(message.id)}`;
  const src = message.viewOnce ? openedUrl : persistent;
  if (message.viewOnce && !src) {
    return (
      <button
        type="button"
        onClick={() => onOpenOnce(message.id)}
        className="rounded-lg border border-current/20 px-2 py-1 text-xs"
      >
        Visualização única
      </button>
    );
  }
  if (!src) return null;
  if (message.type === "image" || message.type === "sticker") {
    return (
      <img
        src={src}
        alt={message.fileName || "Imagem"}
        className="mb-1 max-h-64 rounded-lg"
      />
    );
  }
  if (message.type === "video") {
    return <video src={src} controls className="mb-1 max-h-64 rounded-lg" />;
  }
  if (message.type === "audio") {
    return <audio src={src} controls className="mb-1 w-56" />;
  }
  if (message.type === "document") {
    return (
      <a href={src} className="mb-1 block text-xs underline" download>
        {message.fileName || "Arquivo"}
      </a>
    );
  }
  return null;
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
  const [file, setFile] = useState<File | null>(null);
  const [viewOnce, setViewOnce] = useState(false);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [replies, setReplies] = useState<WhatsAppQuickReply[]>([]);
  const [repliesOpen, setRepliesOpen] = useState(false);
  const [replyTitle, setReplyTitle] = useState("");
  const [replyText, setReplyText] = useState("");
  const [forwardId, setForwardId] = useState<string | null>(null);
  const [openedOnce, setOpenedOnce] = useState<Record<string, string>>({});
  const threadRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);

  const loadStatus = useCallback(async () => {
    const response = await fetch("/api/painel/whatsapp/status");
    if (response.status === 403) {
      setForbidden(true);
      return;
    }
    const body = (await response.json().catch(() => null)) as
      | (WhatsAppStatus & { error?: string })
      | null;
    if (!response.ok || !body?.status) {
      setError(
        typeof body?.error === "string"
          ? body.error
          : "Não foi possível ler o WhatsApp.",
      );
      return;
    }
    setStatus(body);
    setError(null);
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

  const loadReplies = useCallback(async () => {
    const response = await fetch("/api/painel/whatsapp/respostas");
    if (!response.ok) return;
    const body = (await response.json()) as { replies: WhatsAppQuickReply[] };
    setReplies(body.replies ?? []);
  }, []);

  useEffect(() => {
    void loadStatus();
    void loadReplies();
  }, [loadStatus, loadReplies]);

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

  function pushMessage(message: WhatsAppMessage) {
    setMessages((current) =>
      current.some((item) => item.id === message.id)
        ? current
        : [...current, message],
    );
    void loadChats();
  }

  async function send() {
    if (!activeId || !canSend) return;
    const text = draft.trim();
    if (!text && !file) return;
    setSending(true);
    setError(null);
    try {
      if (file) {
        const form = new FormData();
        form.set("file", file);
        form.set("jid", activeId);
        if (text) form.set("caption", text);
        if (
          viewOnce &&
          (file.type.startsWith("image/") || file.type.startsWith("video/"))
        ) {
          form.set("viewOnce", "1");
        }
        const response = await fetch("/api/painel/whatsapp/media", {
          method: "POST",
          body: form,
        });
        const body = (await response.json()) as {
          error?: string;
          message?: WhatsAppMessage;
        };
        if (!response.ok || !body.message) {
          setError(body.error ?? "Não foi possível enviar o arquivo.");
          return;
        }
        pushMessage(body.message);
        setFile(null);
        setViewOnce(false);
      } else {
        const response = await fetch("/api/painel/whatsapp/send", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jid: activeId, text }),
        });
        const body = (await response.json()) as {
          error?: string;
          message?: WhatsAppMessage;
        };
        if (!response.ok || !body.message) {
          setError(body.error ?? "Não foi possível enviar.");
          return;
        }
        pushMessage(body.message);
      }
      setDraft("");
    } catch {
      setError("Não foi possível enviar.");
    } finally {
      setSending(false);
    }
  }

  async function openOnce(id: string) {
    const response = await fetch(
      `/api/painel/whatsapp/media?mid=${encodeURIComponent(id)}`,
    );
    if (!response.ok) {
      setError("Essa visualização única não está mais disponível.");
      return;
    }
    const blob = await response.blob();
    setOpenedOnce((current) => ({
      ...current,
      [id]: URL.createObjectURL(blob),
    }));
  }

  function onPaste(event: React.ClipboardEvent<HTMLTextAreaElement>) {
    const pasted = [...event.clipboardData.files].find(
      (item) =>
        item.type.startsWith("image/") || item.type.startsWith("video/"),
    );
    if (!pasted) return;
    event.preventDefault();
    setFile(pasted);
    setViewOnce(false);
  }

  async function toggleRecording() {
    if (!activeId) return;
    if (recorderRef.current && recording) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError("Este navegador não grava áudio.");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError("Não foi possível acessar o microfone.");
      return;
    }
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream);
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      setError("Este navegador não grava áudio.");
      return;
    }
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      const blob = new Blob(chunks, {
        type: recorder.mimeType || "audio/webm",
      });
      const form = new FormData();
      form.set("audio", blob, "nota.webm");
      form.set("jid", activeId);
      void fetch("/api/painel/whatsapp/voice", { method: "POST", body: form })
        .then(async (response) => {
          const body = (await response.json()) as {
            error?: string;
            message?: WhatsAppMessage;
          };
          if (!response.ok || !body.message) {
            setError(body.error ?? "Não foi possível enviar o áudio.");
            return;
          }
          pushMessage(body.message);
        })
        .catch(() => setError("Não foi possível enviar o áudio."));
    };
    recorderRef.current = recorder;
    recorder.start();
    setRecording(true);
  }

  async function forwardTo(toJid: string) {
    if (!forwardId) return;
    setError(null);
    const response = await fetch("/api/painel/whatsapp/forward", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mid: forwardId, toJid }),
    });
    const body = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(body.error ?? "Não foi possível encaminhar.");
      return;
    }
    setForwardId(null);
    if (toJid === activeId) void loadMessages(toJid);
    void loadChats();
  }

  async function addReply() {
    const response = await fetch("/api/painel/whatsapp/respostas", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: replyTitle, text: replyText }),
    });
    if (!response.ok) {
      setError("Não foi possível salvar a resposta rápida.");
      return;
    }
    setReplyTitle("");
    setReplyText("");
    void loadReplies();
  }

  async function removeReply(id: number) {
    await fetch(`/api/painel/whatsapp/respostas/${id}`, { method: "DELETE" });
    void loadReplies();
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
  const canViewOnce =
    file != null &&
    (file.type.startsWith("image/") || file.type.startsWith("video/"));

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
          {error ? (
            <p className="mx-auto mt-3 max-w-md text-sm text-red-600">
              {error}
            </p>
          ) : null}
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
                      onClick={() => {
                        setActiveId(chat.id);
                        setForwardId(null);
                      }}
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
                        <MediaBody
                          message={message}
                          openedUrl={openedOnce[message.id]}
                          onOpenOnce={(id) => void openOnce(id)}
                        />
                        {message.text.trim() || message.type === "text" ? (
                          <p className="whitespace-pre-wrap break-words">
                            {bodyOf(message)}
                          </p>
                        ) : null}
                        <div className="mt-1 flex items-center justify-end gap-2">
                          {canSend && message.text.trim() ? (
                            <button
                              type="button"
                              className="text-[10px] underline opacity-80"
                              onClick={() =>
                                setDraft((current) =>
                                  current.trim()
                                    ? `${current.trim()}\n${message.text}`
                                    : message.text,
                                )
                              }
                            >
                              Colar no campo
                            </button>
                          ) : null}
                          {message.text.trim() ? (
                            <button
                              type="button"
                              aria-label="Copiar mensagem"
                              onClick={() =>
                                void navigator.clipboard.writeText(message.text)
                              }
                            >
                              <Copy className="h-3.5 w-3.5 opacity-70" />
                            </button>
                          ) : null}
                          {canSend ? (
                            <button
                              type="button"
                              aria-label="Encaminhar mensagem"
                              onClick={() => setForwardId(message.id)}
                            >
                              <Forward className="h-3.5 w-3.5 opacity-70" />
                            </button>
                          ) : null}
                          <span
                            className={`text-[10px] ${
                              message.fromMe ? "text-white/70" : "text-gray-400"
                            }`}
                          >
                            {clock(message.timestamp)}
                          </span>
                          {message.fromMe ? (
                            <Receipt ack={message.ackStatus} />
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {forwardId ? (
                  <div className="border-t border-gray-100 px-3 py-2">
                    <p className="mb-1 text-xs text-gray-500">
                      Encaminhar para
                    </p>
                    <div className="flex max-h-28 flex-wrap gap-1 overflow-y-auto">
                      {chats
                        .filter((chat) => chat.id !== activeId)
                        .map((chat) => (
                          <button
                            key={chat.id}
                            type="button"
                            onClick={() => void forwardTo(chat.id)}
                            className="rounded-full border border-gray-200 px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
                          >
                            {chat.name}
                          </button>
                        ))}
                      <button
                        type="button"
                        onClick={() => setForwardId(null)}
                        className="rounded-full px-2 py-1 text-xs text-gray-400"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : null}
                {canSend ? (
                  <form
                    className="border-t border-gray-100 p-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void send();
                    }}
                  >
                    {file ? (
                      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-gray-600">
                        <span className="truncate">
                          {file.name || "Arquivo colado"}
                        </span>
                        {canViewOnce ? (
                          <label className="inline-flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={viewOnce}
                              onChange={(event) =>
                                setViewOnce(event.target.checked)
                              }
                            />
                            Visualização única
                          </label>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            setFile(null);
                            setViewOnce(false);
                          }}
                          className="text-gray-400"
                          aria-label="Remover arquivo"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : null}
                    {repliesOpen ? (
                      <div className="mb-2 max-h-40 overflow-y-auto rounded-xl border border-gray-200 p-2">
                        {replies.length === 0 ? (
                          <p className="px-1 py-1 text-xs text-gray-400">
                            Nenhuma resposta rápida.
                          </p>
                        ) : (
                          replies.map((reply) => (
                            <div
                              key={reply.id}
                              className="flex items-start gap-2 py-1"
                            >
                              <button
                                type="button"
                                className="min-w-0 flex-1 text-left"
                                onClick={() => {
                                  setDraft((current) =>
                                    current.trim()
                                      ? `${current.trim()}\n${reply.text}`
                                      : reply.text,
                                  );
                                  setRepliesOpen(false);
                                }}
                              >
                                <span className="block text-xs font-medium text-gray-800">
                                  {reply.title}
                                </span>
                                <span className="block truncate text-[11px] text-gray-500">
                                  {reply.text}
                                </span>
                              </button>
                              <button
                                type="button"
                                aria-label={`Remover ${reply.title}`}
                                onClick={() => void removeReply(reply.id)}
                                className="text-gray-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))
                        )}
                        <div className="mt-2 flex gap-1">
                          <input
                            value={replyTitle}
                            onChange={(event) =>
                              setReplyTitle(event.target.value)
                            }
                            placeholder="Título"
                            className="w-24 rounded border border-gray-200 px-2 py-1 text-xs"
                          />
                          <input
                            value={replyText}
                            onChange={(event) =>
                              setReplyText(event.target.value)
                            }
                            placeholder="Texto"
                            className="min-w-0 flex-1 rounded border border-gray-200 px-2 py-1 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => void addReply()}
                            className="rounded bg-gray-100 px-2 text-xs"
                          >
                            Salvar
                          </button>
                        </div>
                      </div>
                    ) : null}
                    <div className="flex items-end gap-2">
                      <button
                        type="button"
                        aria-label="Respostas rápidas"
                        onClick={() => setRepliesOpen((open) => !open)}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-gray-500 hover:bg-gray-50"
                      >
                        <Zap className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Anexar arquivo"
                        onClick={() => fileRef.current?.click()}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-gray-500 hover:bg-gray-50"
                      >
                        <Paperclip className="h-4 w-4" />
                      </button>
                      <input
                        ref={fileRef}
                        type="file"
                        className="hidden"
                        onChange={(event) => {
                          const next = event.target.files?.[0];
                          if (next) {
                            setFile(next);
                            setViewOnce(false);
                          }
                          event.target.value = "";
                        }}
                      />
                      <textarea
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        onPaste={onPaste}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && !event.shiftKey) {
                            event.preventDefault();
                            void send();
                          }
                        }}
                        rows={1}
                        placeholder="Escreva ou cole uma mensagem"
                        className="max-h-32 min-h-10 flex-1 resize-none rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label={
                          recording ? "Parar gravação" : "Gravar áudio"
                        }
                        onClick={() => void toggleRecording()}
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${
                          recording
                            ? "bg-red-600 text-white"
                            : "text-gray-500 hover:bg-gray-50"
                        }`}
                      >
                        {recording ? (
                          <Square className="h-4 w-4" />
                        ) : (
                          <Mic className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="submit"
                        disabled={sending || (!draft.trim() && !file)}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white disabled:opacity-40"
                        aria-label="Enviar mensagem"
                      >
                        {sending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="h-4 w-4" />
                        )}
                      </button>
                    </div>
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
