import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { metaAuthorisationUrl, canReadMetaMessages, META_MESSAGE_PERMISSIONS } from "@/lib/analytics/meta-reports";
import { metaTime, parseConversation, parseMetaWebhook, verifyMetaSignature } from "@/lib/social/meta-messages";
import { seesMessages, socialWebhookAddress } from "@/lib/social/service";

/** Examples SM1-SM8 in docs/ACCOUNTING-EXAMPLES.md (Instagram and Facebook messages, following common practice, not yet reviewed). */
const accounts = { pageId: "1111", instagramId: "17841400000000001", instagramUsername: "glimmersbyjess" };
const SECRET = "0123456789abcdef0123456789abcdef";
const sign = (body: string, secret = SECRET) => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

describe("Meta's message webhooks (SM5-SM7)", () => {
  it("only takes a delivery signed with the Meta app's secret", () => {
    const body = JSON.stringify({ object: "instagram", entry: [] });
    expect(verifyMetaSignature(Buffer.from(body), sign(body), SECRET)).toBe(true);
    expect(verifyMetaSignature(Buffer.from(body), sign(body, "ffffffffffffffffffffffffffffffff"), SECRET)).toBe(false);
    expect(verifyMetaSignature(Buffer.from(`${body} `), sign(body), SECRET)).toBe(false);
    expect(verifyMetaSignature(Buffer.from(body), null, SECRET)).toBe(false);
    expect(verifyMetaSignature(Buffer.from(body), "sha1=abc", SECRET)).toBe(false);
  });

  it("reads an Instagram message, the business's reply and one taken back", () => {
    const messages = parseMetaWebhook(
      {
        object: "instagram",
        entry: [
          {
            id: accounts.instagramId,
            time: 1764400000000,
            messaging: [
              {
                sender: { id: "5550001" },
                recipient: { id: accounts.instagramId },
                timestamp: 1764400000000,
                message: { mid: "ig-1", text: "Hi! How long does a paw print pendant take?", attachments: [{ type: "image", payload: { url: "https://cdn.example/p.jpg" } }] },
              },
              { sender: { id: accounts.instagramId }, recipient: { id: "5550001" }, timestamp: 1764400060000, message: { mid: "ig-2", text: "About three weeks", is_echo: true } },
              { sender: { id: "5550001" }, recipient: { id: accounts.instagramId }, timestamp: 1764400120000, message: { mid: "ig-1", is_deleted: true } },
              { sender: { id: "5550001" }, recipient: { id: accounts.instagramId }, timestamp: 1764400130000, read: { mid: "ig-2" } },
            ],
          },
        ],
      },
      accounts,
    );
    expect(messages).toEqual([
      {
        platform: "instagram",
        accountId: accounts.instagramId,
        participantId: "5550001",
        messageId: "ig-1",
        fromBusiness: false,
        sentAt: "2025-11-29T07:06:40.000Z",
        body: "Hi! How long does a paw print pendant take?",
        attachments: [{ kind: "photo", url: "https://cdn.example/p.jpg" }],
        unsent: false,
      },
      expect.objectContaining({ messageId: "ig-2", fromBusiness: true, participantId: "5550001", body: "About three weeks" }),
      expect.objectContaining({ messageId: "ig-1", unsent: true, body: null, attachments: [] }),
    ]);
  });

  it("reads a Page message, and leaves out other Pages and anything that isn't messages", () => {
    const delivery = {
      object: "page",
      entry: [
        { id: accounts.pageId, messaging: [{ sender: { id: "777" }, recipient: { id: accounts.pageId }, timestamp: 1764400000000, message: { mid: "m_1", text: "Do you ship to Australia?" } }] },
        { id: "9999", messaging: [{ sender: { id: "777" }, recipient: { id: "9999" }, timestamp: 1764400000000, message: { mid: "m_2", text: "someone else's Page" } }] },
      ],
    };
    expect(parseMetaWebhook(delivery, accounts).map((message) => [message.platform, message.messageId, message.body])).toEqual([["facebook", "m_1", "Do you ship to Australia?"]]);
    expect(parseMetaWebhook({ object: "user", entry: [] }, accounts)).toEqual([]);
    expect(parseMetaWebhook({ object: "instagram", entry: [] }, { pageId: "1111", instagramId: null })).toEqual([]);
    // An attachment that isn't https keeps its kind, not its link.
    const odd = parseMetaWebhook(
      { object: "page", entry: [{ id: "1111", messaging: [{ sender: { id: "777" }, recipient: { id: "1111" }, timestamp: 1, message: { mid: "m_3", attachments: [{ type: "file", payload: { url: "javascript:alert(1)" } }] } }] }] },
      accounts,
    );
    expect(odd[0].attachments).toEqual([{ kind: "file", url: null }]);
  });
});

describe("Reading conversations (SM6, SM8)", () => {
  it("finds the other person and their messages, whoever sent each", () => {
    const parsed = parseConversation(
      {
        id: "aWdfconv1",
        updated_time: "2026-11-29T09:00:00+0000",
        participants: { data: [{ username: "glimmersbyjess", id: accounts.instagramId }, { username: "kiri.dogmum", id: "5550001" }] },
        messages: {
          data: [
            { id: "ig-2", created_time: "2026-11-29T09:00:00+0000", from: { username: "glimmersbyjess", id: accounts.instagramId }, message: "About three weeks" },
            { id: "ig-1", created_time: "2026-11-29T08:59:00+0000", from: { username: "kiri.dogmum", id: "5550001" }, message: "How long?", attachments: { data: [{ image_data: { url: "https://cdn.example/x.jpg" } }] } },
          ],
        },
      },
      "instagram",
      accounts,
    );
    expect(parsed).toMatchObject({ metaConversationId: "aWdfconv1", participantId: "5550001", username: "kiri.dogmum", updatedAt: "2026-11-29T09:00:00.000Z" });
    expect(parsed!.messages.map((message) => [message.messageId, message.fromBusiness, message.attachments])).toEqual([
      ["ig-2", true, []],
      ["ig-1", false, [{ kind: "photo", url: "https://cdn.example/x.jpg" }]],
    ]);
    // The business told apart by its username when Meta gives it another id.
    const byName = parseConversation(
      { id: "c2", participants: { data: [{ username: "GlimmersByJess", id: "1789" }, { username: "sam", id: "5550002" }] }, messages: { data: [] } },
      "instagram",
      accounts,
    );
    expect(byName?.participantId).toBe("5550002");
    expect(parseConversation({ id: "c3", participants: { data: [{ id: "1111", name: "Glimmers" }] } }, "facebook", accounts)).toBeNull();
  });

  it("reads Meta's times", () => {
    expect(metaTime("2026-11-29T09:00:00+0000")).toBe("2026-11-29T09:00:00.000Z");
    expect(metaTime(1764400000000)).toBe("2025-11-29T07:06:40.000Z");
    expect(metaTime(1764400000)).toBe("2025-11-29T07:06:40.000Z");
    expect(metaTime("not a time")).toBeNull();
  });
});

describe("Connecting and who sees (SM1, SM3, SM4)", () => {
  it("asks for the messages permissions only when ticked", () => {
    const base = { appId: "123456", redirectUri: "https://x.example/cb", state: "s", configId: null, withAds: false };
    expect(new URL(metaAuthorisationUrl(base)).searchParams.get("scope")).not.toContain("instagram_manage_messages");
    const scope = new URL(metaAuthorisationUrl({ ...base, withMessages: true })).searchParams.get("scope")!.split(",");
    for (const permission of META_MESSAGE_PERMISSIONS) expect(scope).toContain(permission);
    expect(canReadMetaMessages([...META_MESSAGE_PERMISSIONS])).toBe(true);
    expect(canReadMetaMessages(["pages_messaging"])).toBe(false);
  });

  it("owners and admins always; others only when the organisation says everyone in the CRM", () => {
    expect(seesMessages("owner", "admins")).toBe(true);
    expect(seesMessages("admin", "admins")).toBe(true);
    expect(seesMessages("bookkeeper", "admins")).toBe(false);
    expect(seesMessages("sales_rep", "admins")).toBe(false);
    expect(seesMessages("bookkeeper", "crm")).toBe(true);
    expect(seesMessages("sales_rep", "crm")).toBe(true);
    expect(seesMessages("viewer", "crm")).toBe(true);
    expect(seesMessages("farm_worker", "crm")).toBe(false);
    expect(seesMessages("report_viewer", "crm")).toBe(false);
  });

  it("gives Meta an address only on a public https address", () => {
    const key = "a".repeat(64);
    expect(socialWebhookAddress("https://books.glimmers.nz", "glimmers", key)).toBe(`https://books.glimmers.nz/api/social/meta-webhook/glimmers/${key}`);
    expect(socialWebhookAddress("http://books.glimmers.nz", "glimmers", key)).toBeNull();
    expect(socialWebhookAddress("https://192.168.1.20", "glimmers", key)).toBeNull();
    expect(socialWebhookAddress(null, "glimmers", key)).toBeNull();
  });
});
