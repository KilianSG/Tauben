"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Image from "next/image";
import {
  CalendarDays,
  Check,
  ImagePlus,
  MessageCircle,
  MessageSquareText,
  Send,
  X,
  Trash2,
} from "lucide-react";
import type { AppState, ChatMessageRecord } from "@/lib/initial-data";
import { compressPhoto } from "@/lib/image-upload";
import { formatDate, formatShortDate, formatTime } from "@/lib/format";
import { buildHandoverTimeline } from "@/domain/communication";
import { getCurrentOrNextShift } from "@/domain/operations";

type CommunicationTab = "handovers" | "chat";

type Props = {
  state: AppState;
  currentUserId: string;
  onSendHandover: (
    shiftId: string,
    text: string,
    photoDataUrl?: string,
  ) => void;
  onSendChat: (text: string, photoDataUrl?: string) => void;
  onPhotoError: (message: string) => void;
  onRead: (kind: CommunicationTab) => void;
  isAdmin: boolean;
  onDeleteChat: (messageId: string) => void;
  onDeleteHandover: (noteId: string) => void;
};

function MessageBubble({
  author,
  authorId,
  currentUserId,
  text,
  photoDataUrl,
  createdAt,
  replyTo,
  canDelete,
  onDelete,
}: {
  author: string;
  authorId: string;
  currentUserId: string;
  text?: string;
  photoDataUrl?: string;
  createdAt: string;
  replyTo?: { author: string; text?: string; photoDataUrl?: string };
  canDelete?: boolean;
  onDelete?: () => void;
}) {
  const own = authorId === currentUserId;
  return (
    <article className={`chat-bubble-row ${own ? "chat-bubble-own" : ""}`}>
      <div className="chat-bubble">
        <strong className="chat-bubble-author">{author}</strong>
        {replyTo && (
          <blockquote className="chat-quoted-reply">
            <strong>{replyTo.author}</strong>
            <span>{replyTo.text || "Foto"}</span>
          </blockquote>
        )}
        {photoDataUrl && (
          <Image
            className="chat-photo"
            src={photoDataUrl}
            alt={`Foto von ${author}`}
            width={640}
            height={480}
            unoptimized
          />
        )}
        {text && <p>{text}</p>}
        <small>
          {formatTime(createdAt)}
          {own && <Check size={12} aria-label="Gesendet" />}
        </small>
        {canDelete && onDelete && (
          <button
            type="button"
            className="message-delete"
            aria-label="Nachricht löschen"
            onClick={onDelete}
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </article>
  );
}

function Composer({
  placeholder,
  onSend,
  onPhotoError,
  requireText = false,
}: {
  placeholder: string;
  onSend: (text: string, photoDataUrl?: string) => void;
  onPhotoError: (message: string) => void;
  requireText?: boolean;
}) {
  const [text, setText] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState<string>();
  const fileRef = useRef<HTMLInputElement>(null);

  async function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      setPhotoDataUrl(await compressPhoto(file));
    } catch (error) {
      onPhotoError(
        error instanceof Error
          ? error.message
          : "Foto konnte nicht geladen werden.",
      );
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      (requireText && text.trim().length < 2) ||
      (!text.trim() && !photoDataUrl)
    )
      return;
    onSend(text.trim(), photoDataUrl);
    setText("");
    setPhotoDataUrl(undefined);
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <form className="chat-composer" onSubmit={submit}>
      {photoDataUrl && (
        <div className="chat-photo-preview">
          <Image
            src={photoDataUrl}
            alt="Foto für Nachricht"
            width={320}
            height={240}
            unoptimized
          />
          <button
            type="button"
            className="icon-button"
            aria-label="Foto entfernen"
            onClick={() => setPhotoDataUrl(undefined)}
          >
            <X size={16} />
          </button>
        </div>
      )}
      <div className="chat-composer-row">
        <button
          type="button"
          className="icon-button"
          aria-label="Foto hinzufügen"
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus size={19} />
        </button>
        <input
          ref={fileRef}
          className="visually-hidden"
          tabIndex={-1}
          aria-hidden="true"
          type="file"
          accept="image/*"
          capture="environment"
          onChange={selectPhoto}
        />
        <textarea
          rows={1}
          maxLength={1000}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={placeholder}
        />
        <button
          type="submit"
          className="chat-send"
          aria-label="Nachricht senden"
          disabled={
            (requireText && text.trim().length < 2) ||
            (!text.trim() && !photoDataUrl)
          }
        >
          <Send size={18} />
        </button>
      </div>
    </form>
  );
}

function dayLabel(value: string) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const key = date.toDateString();
  if (key === today.toDateString()) return "Heute";
  if (key === yesterday.toDateString()) return "Gestern";
  return formatDate(value.slice(0, 10));
}

function TeamChat({
  messages,
  ...props
}: Props & { messages: ChatMessageRecord[] }) {
  const endRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const filteredMessages = messages.filter((message) => {
    const needle = query.trim().toLocaleLowerCase("de-DE");
    if (!needle) return true;
    return (
      message.author.toLocaleLowerCase("de-DE").includes(needle) ||
      message.text?.toLocaleLowerCase("de-DE").includes(needle)
    );
  });
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);
  return (
    <section className="team-chat">
      <div className="chat-search">
        <input
          type="search"
          aria-label="Teamchat durchsuchen"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Im Teamchat suchen"
        />
        {query && <span>{filteredMessages.length} Treffer</span>}
      </div>
      <div className="chat-stream" aria-live="polite">
        {filteredMessages.map((message, index) => {
          const day = message.createdAt.slice(0, 10);
          const showDay =
            index === 0 ||
            day !== filteredMessages[index - 1].createdAt.slice(0, 10);
          return (
            <div key={message.id}>
              {showDay && (
                <div className="chat-day-label">
                  {dayLabel(message.createdAt)}
                </div>
              )}
              <MessageBubble
                {...message}
                currentUserId={props.currentUserId}
                canDelete={
                  props.isAdmin || message.authorId === props.currentUserId
                }
                onDelete={() => props.onDeleteChat(message.id)}
              />
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      <Composer
        placeholder="Nachricht an das Team"
        onSend={props.onSendChat}
        onPhotoError={props.onPhotoError}
      />
    </section>
  );
}

function HandoverThreads(props: Props) {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const targetShift =
    getCurrentOrNextShift(props.state.shifts, today, currentTime) ??
    props.state.shifts[props.state.shifts.length - 1];
  const timeline = useMemo(
    () => buildHandoverTimeline(props.state.handovers, props.state.shifts),
    [props.state.handovers, props.state.shifts],
  );

  return (
    <section className="handover-timeline">
      <div className="handover-stream">
        {timeline.map(({ shift, note, previous }, index) => (
          <div key={note.id}>
            {(index === 0 || timeline[index - 1].shift.id !== shift.id) && (
              <div className="handover-shift-marker">
                <CalendarDays size={14} />
                <strong>
                  {formatShortDate(shift.date)} · {shift.typeName}
                </strong>
                <span>
                  {shift.startsAt}–{shift.endsAt}
                </span>
              </div>
            )}
            <MessageBubble
              {...note}
              currentUserId={props.currentUserId}
              replyTo={previous}
              canDelete={props.isAdmin || note.authorId === props.currentUserId}
              onDelete={() => props.onDeleteHandover(note.id)}
            />
          </div>
        ))}
      </div>
      <div className="handover-new handover-new-sticky">
        {targetShift && (
          <small>
            Übergabe an: {formatShortDate(targetShift.date)} ·{" "}
            {targetShift.typeName}
          </small>
        )}
        <Composer
          placeholder="Übergabe für die nächste Schicht"
          requireText
          onSend={(text, photoDataUrl) => {
            if (targetShift)
              props.onSendHandover(targetShift.id, text, photoDataUrl);
          }}
          onPhotoError={props.onPhotoError}
        />
      </div>
    </section>
  );
}

export default function CommunicationPage(props: Props) {
  const [tab, setTab] = useState<CommunicationTab>("handovers");
  const onRead = props.onRead;
  useEffect(() => {
    onRead(tab);
  }, [onRead, tab]);
  return (
    <div className="communication-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">TEAM</div>
          <h1>Kommunikation</h1>
        </div>
        <div className="communication-tabs">
          <button
            className={tab === "handovers" ? "active" : ""}
            onClick={() => {
              setTab("handovers");
              props.onRead("handovers");
            }}
          >
            <MessageSquareText size={16} />
            Übergaben
          </button>
          <button
            className={tab === "chat" ? "active" : ""}
            onClick={() => {
              setTab("chat");
              props.onRead("chat");
            }}
          >
            <MessageCircle size={16} />
            Teamchat
          </button>
        </div>
      </div>
      {tab === "handovers" ? (
        <HandoverThreads {...props} />
      ) : (
        <TeamChat {...props} messages={props.state.chatMessages} />
      )}
    </div>
  );
}
