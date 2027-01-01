"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useApiData } from "@/components/hooks";
import { Badge, Button, Card, Empty, Field, Notice, ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import type { Lead } from "@/lib/crm/lead-types";
import { formatDateTime } from "@/lib/format";
import type { SocialAttachment } from "@/lib/social/meta-messages";
import type {
  ConversationSummary,
  SocialMessage,
  SocialStatus,
  WhoSees,
} from "@/lib/social/service";
import styles from "./crm-messages.module.css";

/**
 * CRM › Messages (examples SM1-SM12): Instagram and Facebook Page
 * conversations, read only, through the Meta connection. Owners and admins
 * see how it's set up and who else may see messages.
 */

const PLATFORM = { instagram: "Instagram", facebook: "Facebook" } as const;
const ATTACHMENT = {
  photo: "Photo",
  video: "Video",
  audio: "Voice message",
  file: "File",
  share: "Shared post",
  other: "Attachment",
} as const;
const META_SOURCE = "/analytics/sources";

function who(conversation: ConversationSummary): string {
  return (
    conversation.name ??
    (conversation.username
      ? `@${conversation.username}`
      : `${PLATFORM[conversation.platform]} customer`)
  );
}

function Setup({
  organisationId,
  status,
  onChanged,
}: {
  organisationId: string;
  status: SocialStatus;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const meta = status.meta;
  const ready = meta.connected && meta.canReadMessages && !meta.needsReconnect;

  async function checkNow() {
    setBusy("sync");
    setMessage(null);
    try {
      const result = await api<{
        conversations: number;
        newMessages: number;
        subscribed: boolean;
      }>("/api/crm/messages/sync", {
        method: "POST",
        body: { organisationId },
      });
      setMessage({
        tone: "success",
        text: `Read ${result.conversations} conversation${result.conversations === 1 ? "" : "s"}: ${result.newMessages} new message${result.newMessages === 1 ? "" : "s"}.`,
      });
      onChanged();
    } catch (caught) {
      setMessage({ tone: "error", text: errorMessage(caught) });
      onChanged();
    } finally {
      setBusy(null);
    }
  }

  async function saveWhoSees(whoSees: WhoSees) {
    setBusy("who");
    setMessage(null);
    try {
      await api("/api/crm/messages/settings", {
        method: "PATCH",
        body: { organisationId, whoSees },
      });
      onChanged();
    } catch (caught) {
      setMessage({ tone: "error", text: errorMessage(caught) });
    } finally {
      setBusy(null);
    }
  }

  // Once it's working, the steps fold away behind one line.
  const working = ready && status.lastSyncAt !== null && !status.lastSyncError;
  return (
    <Card
      title={working ? "Messages are on" : "Setting up messages"}
      description="Owners and admins only."
    >
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <details className={styles.setup} open={!working}>
        <summary>
          {working
            ? `Last read ${formatDateTime(status.lastSyncAt)}. Setup and Check now`
            : "Three steps"}
        </summary>
        <ol className={styles.steps}>
          <li>
            {ready ? (
              <>
                <strong>Meta is connected</strong> to{" "}
                {meta.pageName ?? "your Page"}
                {meta.instagramUsername
                  ? ` and @${meta.instagramUsername}`
                  : ""}
                , with messages.
              </>
            ) : meta.needsReconnect ? (
              <>
                Meta needs connecting again:{" "}
                <Link href={META_SOURCE}>Analytics › Data sources › Meta</Link>.
              </>
            ) : meta.connected ? (
              <>
                Meta was connected without messages. In{" "}
                <Link href={META_SOURCE}>Analytics › Data sources › Meta</Link>,
                tick <strong>Also bring in messages</strong> and connect again.
              </>
            ) : (
              <>
                Connect Meta with <strong>Also bring in messages</strong>{" "}
                ticked, and choose your Page:{" "}
                <Link href={META_SOURCE}>Analytics › Data sources › Meta</Link>.
              </>
            )}
          </li>
          <li>
            In your Meta app (Meta for Developers), open{" "}
            <strong>Webhooks</strong>. For <strong>Page</strong> and for{" "}
            <strong>Instagram</strong>, choose{" "}
            <strong>Subscribe to this object</strong>, paste the address and
            verify token below, then subscribe to <strong>messages</strong>.
            {status.webhook?.address ? (
              <dl className={styles.copy}>
                <dt>Callback URL</dt>
                <dd>
                  <code>{status.webhook.address}</code>
                </dd>
                <dt>Verify token</dt>
                <dd>
                  <code>{status.webhook.verifyToken}</code>
                </dd>
              </dl>
            ) : (
              <Notice tone="warning">
                This server has no public https address (Settings › Remote
                access), so Meta can&apos;t send messages as they arrive.
                They&apos;re still read every five minutes.
              </Notice>
            )}
          </li>
          <li>
            Press <strong>Check now</strong>. Tohyee asks Meta to send the
            Page&apos;s messages here and reads the last 90 days. After that it
            reads again every five minutes.
            <div className={styles.row}>
              <Button
                onClick={() => void checkNow()}
                disabled={!ready || busy !== null}
              >
                {busy === "sync" ? "Checking…" : "Check now"}
              </Button>
              {status.subscribed ? (
                <Badge tone="green">Meta sends new messages here</Badge>
              ) : null}
            </div>
            {status.subscribeError ? (
              <Notice tone="warning">
                Asking Meta to send messages here didn&apos;t work:{" "}
                {status.subscribeError}
              </Notice>
            ) : null}
            {status.lastSyncError ? (
              <Notice tone="error">
                The last read didn&apos;t work: {status.lastSyncError}
              </Notice>
            ) : null}
            <p className={ui.muted}>
              Last read{" "}
              {status.lastSyncAt ? formatDateTime(status.lastSyncAt) : "never"}{" "}
              · last message from Meta{" "}
              {status.lastWebhookAt
                ? formatDateTime(status.lastWebhookAt)
                : "never"}
            </p>
          </li>
        </ol>
      </details>
      <Field label="Who sees messages">
        <select
          className={ui.input}
          value={status.whoSees}
          disabled={busy !== null}
          onChange={(event) => void saveWhoSees(event.target.value as WhoSees)}
        >
          <option value="admins">Owners and admins</option>
          <option value="crm">Everyone who can open the CRM</option>
        </select>
      </Field>
    </Card>
  );
}

function Attachments({ files }: { files: SocialAttachment[] }) {
  if (!files.length) return null;
  return (
    <ul className={styles.files}>
      {files.map((file, index) => (
        <li key={index}>
          {file.url ? (
            <a href={file.url} target="_blank" rel="noreferrer noopener">
              {ATTACHMENT[file.kind]}
            </a>
          ) : (
            ATTACHMENT[file.kind]
          )}
        </li>
      ))}
    </ul>
  );
}

type Choice = { kind: "person" | "lead"; id: string; name: string };

function LinkPicker({
  organisationId,
  onPick,
  onCancel,
}: {
  organisationId: string;
  onPick: (choice: Choice) => void;
  onCancel: () => void;
}) {
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<Choice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function find() {
    setError(null);
    try {
      const [people, leads] = await Promise.all([
        api<{
          people: Array<{
            id: string;
            fullName: string;
            contactName: string | null;
          }>;
        }>(
          `/api/crm/people?${new URLSearchParams({ organisationId, search })}`,
        ),
        api<{ leads: Lead[] }>(
          `/api/crm/leads?${new URLSearchParams({ organisationId, search, status: "open" })}`,
        ),
      ]);
      setFound([
        ...people.people
          .slice(0, 20)
          .map((person) => ({
            kind: "person" as const,
            id: person.id,
            name: person.contactName
              ? `${person.fullName} (${person.contactName})`
              : person.fullName,
          })),
        ...leads.leads
          .slice(0, 20)
          .map((lead) => ({
            kind: "lead" as const,
            id: lead.id,
            name: lead.name,
          })),
      ]);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }
  return (
    <div className={styles.picker}>
      <form
        className={styles.row}
        onSubmit={(event) => {
          event.preventDefault();
          void find();
        }}
      >
        <input
          className={ui.input}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Name or email"
          aria-label="Find a person or lead"
          autoFocus
        />
        <Button type="submit" size="small">
          Find
        </Button>
        <Button
          type="button"
          size="small"
          variant="secondary"
          onClick={onCancel}
        >
          Cancel
        </Button>
      </form>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {found && !found.length ? (
        <p className={ui.muted}>Nobody found.</p>
      ) : null}
      {found?.length ? (
        <ul className={styles.choices}>
          {found.map((choice) => (
            <li key={`${choice.kind}-${choice.id}`}>
              <button
                type="button"
                className={styles.choice}
                onClick={() => onPick(choice)}
              >
                {choice.name}{" "}
                <span className={ui.muted}>
                  {choice.kind === "person" ? "Person" : "Lead"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Conversation({
  organisationId,
  id,
  onChanged,
}: {
  organisationId: string;
  id: string;
  onChanged: () => void;
}) {
  const loaded = useApiData<{
    conversation: ConversationSummary;
    messages: SocialMessage[];
    more: boolean;
  }>(`/api/crm/messages/${id}`, { organisationId });
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (loaded.error) return <Notice tone="error">{loaded.error}</Notice>;
  if (!loaded.data) return <p className={ui.muted}>Loading…</p>;
  const { conversation, messages } = loaded.data;

  async function change(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      setPicking(false);
      loaded.reload();
      onChanged();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  const link = (body: Record<string, unknown>) =>
    change(() =>
      api(`/api/crm/messages/${id}`, {
        method: "PATCH",
        body: { organisationId, ...body },
      }),
    );

  return (
    <Card
      title={who(conversation)}
      description={`${PLATFORM[conversation.platform]}${conversation.username && conversation.name ? ` · @${conversation.username}` : ""}`}
    >
      <div className={styles.linkBar}>
        {conversation.link ? (
          <>
            <span>
              Linked to{" "}
              {conversation.link.kind === "person" ? "person" : "lead"}{" "}
              <Link
                href={
                  conversation.link.kind === "person"
                    ? `/crm/people/${conversation.link.id}`
                    : `/crm/leads/${conversation.link.id}`
                }
              >
                {conversation.link.name}
              </Link>
            </span>
            <Button
              size="small"
              variant="secondary"
              disabled={busy}
              onClick={() => void link({ personId: null, leadId: null })}
            >
              Unlink
            </Button>
          </>
        ) : (
          <>
            <span className={ui.muted}>Not linked to anyone in the CRM.</span>
            <Button
              size="small"
              variant="secondary"
              disabled={busy}
              onClick={() => setPicking(true)}
            >
              Link to a person or lead
            </Button>
            <Button
              size="small"
              variant="secondary"
              disabled={busy}
              onClick={() =>
                void change(() =>
                  api(`/api/crm/messages/${id}/lead`, {
                    method: "POST",
                    body: { organisationId },
                  }),
                )
              }
            >
              Start a lead
            </Button>
          </>
        )}
      </div>
      {picking ? (
        <LinkPicker
          organisationId={organisationId}
          onCancel={() => setPicking(false)}
          onPick={(choice) =>
            void link(
              choice.kind === "person"
                ? { personId: choice.id }
                : { leadId: choice.id },
            )
          }
        />
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {loaded.data.more ? (
        <p className={ui.muted}>Older messages aren&apos;t shown.</p>
      ) : null}
      <ol className={styles.thread} aria-label="Messages">
        {messages.map((message) => (
          <li
            key={message.id}
            className={message.fromBusiness ? styles.mine : styles.theirs}
          >
            <div className={styles.bubble}>
              {message.unsent ? (
                <em className={ui.muted}>They took this message back.</em>
              ) : message.body ? (
                <p>{message.body}</p>
              ) : null}
              <Attachments files={message.attachments} />
            </div>
            <time className={styles.time} dateTime={message.sentAt}>
              {message.fromBusiness ? "You · " : ""}
              {formatDateTime(message.sentAt)}
            </time>
          </li>
        ))}
      </ol>
      <p className={ui.muted}>Read only: reply in Instagram or Facebook.</p>
    </Card>
  );
}

export function MessagesPage({ organisationId }: { organisationId: string }) {
  const status = useApiData<SocialStatus>("/api/crm/messages/settings", {
    organisationId,
  });
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState("");
  // A link can name one; the server still decides who may read it.
  const [open, setOpen] = useState<string | null>(useSearchParams().get("conversation"));
  const list = useApiData<{
    conversations: ConversationSummary[];
    more: boolean;
  }>(status.data ? "/api/crm/messages" : null, {
    organisationId,
    ...(query ? { search: query } : {}),
    ...(platform ? { platform } : {}),
  });
  if (status.error) return <Notice tone="error">{status.error}</Notice>;
  if (!status.data) return <p className={ui.muted}>Loading…</p>;
  const conversations = list.data?.conversations ?? [];

  return (
    <div className={ui.stack}>
      {status.data.canChange ? (
        <Setup
          organisationId={organisationId}
          status={status.data}
          onChanged={() => {
            status.reload();
            list.reload();
          }}
        />
      ) : null}
      <div className={styles.layout}>
        <section className={styles.list} aria-label="Conversations">
          <form
            className={styles.row}
            onSubmit={(event) => {
              event.preventDefault();
              setQuery(search.trim());
            }}
          >
            <input
              className={ui.input}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search names and messages"
              aria-label="Search messages"
            />
            <select
              className={ui.input}
              value={platform}
              onChange={(event) => setPlatform(event.target.value)}
              aria-label="Instagram or Facebook"
            >
              <option value="">Both</option>
              <option value="instagram">Instagram</option>
              <option value="facebook">Facebook</option>
            </select>
          </form>
          {list.error ? <Notice tone="error">{list.error}</Notice> : null}
          {list.data && !conversations.length ? (
            <Empty picture="mail">
              {query ? "No conversations match." : "No messages yet."}
            </Empty>
          ) : null}
          <ul className={styles.conversations}>
            {conversations.map((conversation) => (
              <li key={conversation.id}>
                <button
                  type="button"
                  className={`${styles.conversation} ${open === conversation.id ? styles.open : ""}`}
                  aria-pressed={open === conversation.id}
                  onClick={() => setOpen(conversation.id)}
                >
                  <span className={styles.top}>
                    <strong>{who(conversation)}</strong>
                    <span className={ui.muted}>
                      {conversation.lastMessageAt
                        ? formatDateTime(conversation.lastMessageAt)
                        : ""}
                    </span>
                  </span>
                  <span className={styles.preview}>
                    <Badge
                      tone={
                        conversation.platform === "instagram"
                          ? "blue"
                          : "neutral"
                      }
                    >
                      {PLATFORM[conversation.platform]}
                    </Badge>{" "}
                    {conversation.last
                      ? `${conversation.last.fromBusiness ? "You: " : ""}${conversation.last.unsent ? "(taken back)" : (conversation.last.body ?? (conversation.last.attachments ? "Attachment" : ""))}`
                      : ""}
                  </span>
                  {conversation.link ? (
                    <span className={styles.linked}>
                      {conversation.link.name}
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className={styles.detail}>
          {open ? (
            <Conversation
              key={open}
              organisationId={organisationId}
              id={open}
              onChanged={list.reload}
            />
          ) : (
            <p className={ui.muted}>Choose a conversation.</p>
          )}
        </section>
      </div>
    </div>
  );
}
