import { crc32 } from "node:zlib";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as tokensRoute from "@/app/api/ai/tokens/route";
import * as mcpRoute from "@/app/api/mcp/route";
import * as aiKeysRoute from "@/app/api/my-mail/ai-keys/route";
import * as memberRoute from "@/app/api/organisations/[organisationId]/members/[userId]/route";
import type { SessionUser } from "@/lib/auth/sessions";
import { setMailFetchForTests } from "@/lib/email/oauth-providers";
import { saveMailSettings } from "@/lib/crm/mail/service";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { claimFarmMailState, fetchFarmMailConnection } from "@/lib/farming/calendar";
import { recordDairyAssessment } from "@/lib/farming/dairy-assessments";
import { saveFarm, setFarmingEnabled } from "@/lib/farming/paddocks";
import { getRecordExtras } from "@/lib/records/extras";
import { getOrganisation } from "@/lib/organisations/registry";
import { MailOwner } from "@/lib/private-mail/access";
import { chooseMyFolders, myFolderChoices, savePrivateMailbox, startMyMailConnect } from "@/lib/private-mail/store";
import { syncPrivateCopy } from "@/lib/private-mail/sync";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, params, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

/**
 * The AI's private-mail scope (PM15-PM19, Claude's rules, not yet reviewed). Gmail is a canned fake with made-up mail.
 */
const ORG = "private-mail-ai";
const noContext = undefined as unknown;
type Json = Record<string, unknown>;

type Attachment = { id: string; name: string; type: string; content: string | Buffer };
/** A zip with its files stored as they are (not squeezed), enough for a test. */
function storedZip(files: Array<{ name: string; content: Buffer }>): Buffer {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name);
    const crc = crc32(file.content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(file.content.length, 18);
    local.writeUInt32LE(file.content.length, 22);
    local.writeUInt16LE(name.length, 26);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt32LE(crc, 16);
    header.writeUInt32LE(file.content.length, 20);
    header.writeUInt32LE(file.content.length, 24);
    header.writeUInt16LE(name.length, 28);
    header.writeUInt32LE(offset, 42);
    parts.push(local, name, file.content);
    central.push(header, name);
    offset += 30 + name.length + file.content.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, end]);
}

const HERD_CSV = ["Tag,Litres,Fat %,Protein %,SCC", "101,22.4,4.85,3.92,85", "102,18.0,5.10,4.01,412"].join("\n");
const MAIL: Array<{ id: string; threadId: string; at: string; from: string; subject: string; text: string; labels: string[]; attachments?: Attachment[] }> = [
  { id: "g1", threadId: "t1", at: "2026-10-10T21:00:00Z", from: "Soil Lab <results@soillab.example>", subject: "Soil test results paddock twelve", text: "The Olsen P for paddock twelve is 32.", labels: ["Label_1"] },
  { id: "g2", threadId: "t2", at: "2026-10-12T03:00:00Z", from: "Board <secretary@boardexample.example>", subject: "Board papers", text: "Directorship papers.", labels: ["Label_3"] },
  {
    id: "g3",
    threadId: "t3",
    at: "2026-10-15T02:00:00Z",
    from: "Herd Testing <herdtest@herdco.example>",
    subject: "Herd test results 14 October",
    text: "Results attached.",
    labels: ["Label_1"],
    attachments: [
      { id: "a1", name: "Herd test 14 Oct.csv", type: "text/csv", content: HERD_CSV },
      { id: "a2", name: "Herd test summary.pdf", type: "application/pdf", content: "%PDF-1.4 made-up herd test summary" },
      { id: "a3", name: "Backup.zip", type: "application/zip", content: "PK made-up" },
    ],
  },
];

let rpcId = 0;
async function rpc(token: string, method: string, rpcParams?: unknown) {
  rpcId += 1;
  const response = await mcpRoute.POST(
    new Request("http://tohyee.test/api/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: rpcId, method, params: rpcParams }),
    }),
    noContext,
  );
  return (await response.json()) as Json;
}
const toolNames = async (token: string) => ((await rpc(token, "tools/list")).result as { tools: { name: string }[] }).tools.map((tool) => tool.name);
const instructions = async (token: string) => ((await rpc(token, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } })).result as { instructions: string }).instructions;
async function call(token: string, name: string, args: Json = {}): Promise<{ text: string; isError: boolean }> {
  const body = await rpc(token, "tools/call", { name, arguments: args });
  if (body.error) return { text: String((body.error as Json).message), isError: true };
  const result = body.result as { content: { text: string }[]; isError?: boolean };
  return { text: result.content[0].text, isError: result.isError === true };
}

describeWithDatabase("the AI's private-mail scope", () => {
  let server: TestServer;
  let jade: SessionUser;
  let ana: SessionUser;
  let mere: SessionUser;
  const tokens: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const previousSecret = process.env.TOHYEE_SECRET_KEY;
  const enc = (text: string | Buffer) => Buffer.from(text).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

  async function makeKey(user: SessionUser, name: string, accessLevel = "read") {
    const response = await tokensRoute.POST(
      apiRequest("/api/ai/tokens", { method: "POST", cookie: await sessionCookieFor(user), body: { organisationId: ORG, name, accessLevel, confirmFullAccess: accessLevel === "full" } }),
      noContext,
    );
    const body = (await response.json()) as { token: string; key: { id: string } };
    ids[name] = body.key.id;
    return body.token;
  }
  const keysRoute = async (user: SessionUser, method: "GET" | "PUT", body?: Json) => {
    const cookie = await sessionCookieFor(user);
    const response =
      method === "GET"
        ? await aiKeysRoute.GET(apiRequest(`/api/my-mail/ai-keys?organisationId=${ORG}`, { cookie }), params({}))
        : await aiKeysRoute.PUT(apiRequest("/api/my-mail/ai-keys", { method: "PUT", cookie, body: { organisationId: ORG, ...body } }), params({}));
    return { status: response.status, body: (await response.json()) as Json };
  };

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY = "private-mail-ai-test-secret-key-0123456789abcdef";
    // A real three-page PDF, made up here, for reading as words and by its pages.
    const soilPdf = await PDFDocument.create();
    const font = await soilPdf.embedFont(StandardFonts.Helvetica);
    for (const words of ["Paddock twelve Olsen P 32", "Paddock nine pH 5.8", "Signed by the lab"]) soilPdf.addPage([400, 300]).drawText(words, { x: 30, y: 200, size: 14, font });
    MAIL[2].attachments!.push({ id: "a4", name: "Soil report.pdf", type: "application/pdf", content: Buffer.from(await soilPdf.save()) });
    // A real zip, made up here: a one-page PDF and a CSV in a folder.
    const reportPdf = await PDFDocument.create();
    reportPdf.addPage([400, 300]).drawText("Overall Satisfactory", { x: 30, y: 200, size: 14, font: await reportPdf.embedFont(StandardFonts.Helvetica) });
    MAIL[2].attachments!.push({ id: "a5", name: "Assessment report.zip", type: "application/octet-stream", content: storedZip([{ name: "Report.pdf", content: Buffer.from(await reportPdf.save()) }, { name: "notes/", content: Buffer.alloc(0) }, { name: "notes/Findings.csv", content: Buffer.from("Item,Rating\nAir System,Minor") }]) });
    server = await startTestServer();
    jade = await createTestUser("pma-jade@example.com", { displayName: "Jade" });
    ana = await createTestUser("pma-ana@example.com", { displayName: "Ana" });
    mere = await createTestUser("pma-mere@example.com", { displayName: "Mere" });
    await createTestOrganisation(jade, ORG);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'owner'), ($1, $3, 'admin')", [ORG, ana.id, mere.id]);
    setMailFetchForTests(async (input: string) => {
      const url = new URL(input);
      if (url.host === "oauth2.googleapis.com") return reply({ access_token: "a", refresh_token: "r", expires_in: 3600 });
      if (url.pathname.endsWith("/users/me/profile")) return reply({ emailAddress: "jade@kowhaidairies.example" });
      if (url.pathname.endsWith("/users/me/labels")) return reply({ labels: [{ id: "INBOX", name: "INBOX", type: "system" }, { id: "Label_1", name: "Farm", type: "user" }, { id: "Label_3", name: "Directorships", type: "user" }] });
      if (url.pathname.endsWith("/users/me/messages")) {
        const label = url.searchParams.get("labelIds");
        return reply({ messages: MAIL.filter((mail) => !label || mail.labels.includes(label)).map((mail) => ({ id: mail.id })) });
      }
      const attachment = /\/users\/me\/messages\/([^/]+)\/attachments\/([^/]+)$/.exec(url.pathname);
      if (attachment) {
        const file = MAIL.find((entry) => entry.id === attachment[1])!.attachments!.find((entry) => entry.id === attachment[2])!;
        return reply({ data: enc(file.content), size: file.content.length });
      }
      const mail = MAIL.find((entry) => entry.id === url.pathname.split("/").pop())!;
      const headers = [{ name: "From", value: mail.from }, { name: "Subject", value: mail.subject }];
      if (!mail.attachments) return reply({ id: mail.id, threadId: mail.threadId, internalDate: String(Date.parse(mail.at)), payload: { mimeType: "text/plain", headers, body: { data: enc(mail.text) } } });
      return reply({
        id: mail.id,
        threadId: mail.threadId,
        internalDate: String(Date.parse(mail.at)),
        payload: {
          mimeType: "multipart/mixed",
          headers,
          parts: [
            { partId: "0", mimeType: "text/plain", body: { data: enc(mail.text) } },
            ...mail.attachments.map((file, index) => ({ partId: String(index + 1), mimeType: file.type, filename: file.name, headers: [{ name: "Content-Disposition", value: `attachment; filename="${file.name}"` }], body: { attachmentId: file.id, size: file.content.length } })),
          ],
        },
      });
    });
    const as = <T>(user: SessionUser, work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: user.id, email: user.email }, work);
    await as(jade, (tx) => saveMailSettings(tx, { googleClientId: "g.apps.googleusercontent.com", googleClientSecret: "s", microsoftClientId: "m", microsoftClientSecret: "s" }));
    const { url } = await as(jade, async (tx) => startMyMailConnect(tx, await MailOwner.of(tx), { provider: "google", historyDays: 90 }, "https://tohyee.test"));
    const claimed = await as(jade, (tx) => claimFarmMailState(tx, new URL(url).searchParams.get("state")!));
    const saved = await as(jade, async (tx) => savePrivateMailbox(tx, claimed, await fetchFarmMailConnection(claimed, "c", "https://tohyee.test"), new Date("2026-10-19T09:00:00Z")));
    const organisation = (await getOrganisation(ORG))!;
    const available = await myFolderChoices(organisation, saved.id);
    await as(jade, async (tx) => chooseMyFolders(tx, await MailOwner.of(tx), saved.id, [{ id: "Label_1" }], available));
    const copyId = (await as(jade, (tx) => tx.query<{ id: string }>("select id::text from private_mail_copies"))).rows[0].id;
    await syncPrivateCopy(organisation, copyId, new Date("2026-10-19T09:15:00Z"));
    tokens.look = await makeKey(jade, "Claude for my mail");
    tokens.post = await makeKey(jade, "Claude for the books", "post");
    tokens.ana = await makeKey(ana, "Ana's Claude");
    tokens.mere = await makeKey(mere, "Mere's Claude");
  });

  afterAll(async () => {
    setMailFetchForTests(null);
    await server?.teardown();
    if (previousSecret === undefined) delete process.env.TOHYEE_SECRET_KEY;
    else process.env.TOHYEE_SECRET_KEY = previousSecret;
  });

  it("PM15, PM16 only the Owner gives the scope, only to their own keys", async () => {
    // No key reads mail until Jade says so.
    expect(await toolNames(tokens.look)).not.toContain("search_my_mail");
    const listed = await keysRoute(jade, "GET");
    expect(listed.body.keys).toEqual([
      { id: ids["Claude for the books"], name: "Claude for the books", startsWith: expect.any(String), lookOnly: false, canReadMail: false },
      { id: ids["Claude for my mail"], name: "Claude for my mail", startsWith: expect.any(String), lookOnly: true, canReadMail: false },
    ]);
    // Not someone else's key. A key that can write can have it (the owner's decision, 1 Dec 2026).
    expect((await keysRoute(jade, "PUT", { tokenId: ids["Claude for the books"], canReadMail: true })).status).toBe(200);
    expect((await keysRoute(jade, "PUT", { tokenId: ids["Claude for the books"], canReadMail: false })).status).toBe(200);
    expect((await keysRoute(jade, "PUT", { tokenId: ids["Ana's Claude"], canReadMail: true })).status).toBe(404);
    // Mere (an admin) can't give hers, or list anyone's.
    expect((await keysRoute(mere, "PUT", { tokenId: ids["Mere's Claude"], canReadMail: true })).status).toBe(404);
    expect((await keysRoute(mere, "GET")).status).toBe(404);
    // Ana, another Owner, can't give Jade's key the scope.
    expect((await keysRoute(ana, "PUT", { tokenId: ids["Claude for my mail"], canReadMail: true })).status).toBe(404);
    const given = await keysRoute(jade, "PUT", { tokenId: ids["Claude for my mail"], canReadMail: true });
    expect(given.status).toBe(200);
    expect((given.body.keys as Json[]).find((key) => key.id === ids["Claude for my mail"])).toMatchObject({ canReadMail: true });
    // Audited with no details.
    const audit = await inOrganisation(ORG, { userId: jade.id, email: jade.email }, (tx) => tx.query<{ details: unknown }>("select details from audit_events where event_type = 'private_mail.ai_key_allowed'"));
    // The books key was allowed and stopped above, then the mail key allowed.
    expect(audit.rows).toEqual([{ details: {} }, { details: {} }]);
  });

  it("PM17 the Owner's key searches and reads her mail, citing it; no other key can", async () => {
    expect(await toolNames(tokens.look)).toEqual(expect.arrayContaining(["search_my_mail", "read_my_mail"]));
    expect(await instructions(tokens.look)).toContain("private mail");
    for (const token of [tokens.post, tokens.ana, tokens.mere]) {
      expect(await toolNames(token)).not.toContain("search_my_mail");
      expect(await call(token, "search_my_mail", { query: "olsen" })).toEqual({ text: "Unknown tool: search_my_mail.", isError: true });
    }
    expect(await instructions(tokens.ana)).not.toContain("private mail");
    const found = await call(tokens.look, "search_my_mail", { query: "olsen paddock" });
    const answer = JSON.parse(found.text) as { emails: Array<{ messageId: string; subject: string; cite: string }> };
    expect(answer.emails).toMatchObject([{ subject: "Soil test results paddock twelve", cite: expect.stringContaining('Email "Soil test results paddock twelve" from Soil Lab <results@soillab.example>, 2026-10-10') }]);
    const read = JSON.parse((await call(tokens.look, "read_my_mail", { messageId: answer.emails[0].messageId })).text) as { emails: Array<{ text: string; cite: string }> };
    expect(read.emails[0].text).toBe("The Olsen P for paddock twelve is 32.");
    expect(read.emails[0].cite).toContain(`My mail message ${answer.emails[0].messageId}`);
    // The directorship label was never ticked: nothing of it to find.
    expect(JSON.parse((await call(tokens.look, "search_my_mail", { query: "directorship" })).text)).toEqual({ fromOutside: expect.objectContaining({ what: expect.any(String) }), emails: [], more: null });
    // Ana gives her own key the scope: it sees only her own (empty) mail, never Jade's.
    expect((await keysRoute(ana, "PUT", { tokenId: ids["Ana's Claude"], canReadMail: true })).status).toBe(200);
    expect(JSON.parse((await call(tokens.ana, "search_my_mail", { query: "olsen" })).text)).toEqual({ fromOutside: expect.objectContaining({ what: expect.any(String) }), emails: [], more: null });
    expect(await call(tokens.ana, "read_my_mail", { messageId: answer.emails[0].messageId })).toEqual({ text: "Not found.", isError: true });
  });

  it("PM17a the Owner's key reads an attachment: a CSV as text, a PDF as the file; no other key can", async () => {
    expect(await toolNames(tokens.look)).toContain("read_my_mail_attachment");
    const found = JSON.parse((await call(tokens.look, "search_my_mail", { query: "herd test results" })).text) as { emails: Array<{ messageId: string }> };
    const read = JSON.parse((await call(tokens.look, "read_my_mail", { messageId: found.emails[0].messageId })).text) as { emails: Array<{ attachments: Array<{ attachmentId: string; name: string; contentType: string; kept: boolean }> }> };
    const files = read.emails[0].attachments;
    expect(files.map((file) => [file.name, file.contentType, file.kept])).toEqual([["Herd test 14 Oct.csv", "text/csv", true], ["Herd test summary.pdf", "application/pdf", true], ["Backup.zip", "application/zip", true], ["Soil report.pdf", "application/pdf", true], ["Assessment report.zip", "application/octet-stream", true]]);
    const csv = JSON.parse((await call(tokens.look, "read_my_mail_attachment", { attachmentId: files[0].attachmentId })).text) as Json;
    expect(csv).toMatchObject({ attachment: { name: "Herd test 14 Oct.csv" }, offset: 0, length: HERD_CSV.length, text: HERD_CSV, nextOffset: null, fromOutside: { what: "the attachment's name and everything in it" } });
    const pdf = (await rpc(tokens.look, "tools/call", { name: "read_my_mail_attachment", arguments: { attachmentId: files[1].attachmentId } })).result as { content: Array<{ type: string; text?: string; resource?: { mimeType: string; blob: string } }> };
    expect(pdf.content.map((part) => part.type)).toEqual(["text", "resource"]);
    expect(pdf.content[1].resource).toMatchObject({ mimeType: "application/pdf" });
    expect(Buffer.from(pdf.content[1].resource!.blob, "base64").toString()).toBe("%PDF-1.4 made-up herd test summary");
    expect((await call(tokens.look, "read_my_mail_attachment", { attachmentId: files[2].attachmentId })).text).toContain("That zip file can't be opened.");
    // Ana's key has the scope for her own mail: Jade's attachment is "not found". A key without the scope has no such tool.
    expect(await call(tokens.ana, "read_my_mail_attachment", { attachmentId: files[0].attachmentId })).toEqual({ text: "Not found.", isError: true });
    expect(await call(tokens.mere, "read_my_mail_attachment", { attachmentId: files[0].attachmentId })).toEqual({ text: "Unknown tool: read_my_mail_attachment.", isError: true });
  });

  it("PM17b a PDF is also read as its words in parts, or a few pages at a time", async () => {
    const found = JSON.parse((await call(tokens.look, "search_my_mail", { query: "herd test results" })).text) as { emails: Array<{ messageId: string }> };
    const read = JSON.parse((await call(tokens.look, "read_my_mail", { messageId: found.emails[0].messageId })).text) as { emails: Array<{ attachments: Array<{ attachmentId: string; name: string }> }> };
    const files = read.emails[0].attachments;
    const soil = files.find((file) => file.name === "Soil report.pdf")!.attachmentId;
    const words = JSON.parse((await call(tokens.look, "read_my_mail_attachment", { attachmentId: soil, as: "text" })).text) as Json;
    expect(words).toMatchObject({ attachment: { name: "Soil report.pdf" }, pages: 3, offset: 0, text: "## Page 1\nPaddock twelve Olsen P 32\n\n## Page 2\nPaddock nine pH 5.8\n\n## Page 3\nSigned by the lab", nextOffset: null, fromOutside: { what: "the attachment's name and everything in it" } });
    const later = JSON.parse((await call(tokens.look, "read_my_mail_attachment", { attachmentId: soil, as: "text", offset: 37 })).text) as Json;
    expect(later).toMatchObject({ offset: 37, text: "## Page 2\nPaddock nine pH 5.8\n\n## Page 3\nSigned by the lab" });
    const cut = (await rpc(tokens.look, "tools/call", { name: "read_my_mail_attachment", arguments: { attachmentId: soil, pages: "2-3" } })).result as { content: Array<{ type: string; text?: string; resource?: { mimeType: string; blob: string } }> };
    expect(cut.content.map((part) => part.type)).toEqual(["text", "resource"]);
    expect(JSON.parse(cut.content[0].text!)).toMatchObject({ pages: 3, firstPage: 2, lastPage: 3 });
    expect((await PDFDocument.load(Buffer.from(cut.content[1].resource!.blob, "base64"))).getPageCount()).toBe(2);
    expect((await call(tokens.look, "read_my_mail_attachment", { attachmentId: soil, pages: "7" })).text).toContain("That PDF has 3 pages.");
    expect((await call(tokens.look, "read_my_mail_attachment", { attachmentId: soil, as: "text", pages: "1" })).text).toContain('Give as: "text" or pages, not both.');
    // A PDF that can't be opened says so; the whole file still comes when it's small.
    const broken = files.find((file) => file.name === "Herd test summary.pdf")!.attachmentId;
    expect((await call(tokens.look, "read_my_mail_attachment", { attachmentId: broken, as: "text" })).text).toContain("couldn't be read");
    // Text and pages are for PDFs: a CSV is already text.
    const csv = JSON.parse((await call(tokens.look, "read_my_mail_attachment", { attachmentId: files[0].attachmentId, as: "text" })).text) as Json;
    expect(csv).toMatchObject({ text: HERD_CSV });
  });

  it("PM17c a zip lists what's in it, and one file inside is read like any attachment", async () => {
    const found = JSON.parse((await call(tokens.look, "search_my_mail", { query: "herd test results" })).text) as { emails: Array<{ messageId: string }> };
    const read = JSON.parse((await call(tokens.look, "read_my_mail", { messageId: found.emails[0].messageId })).text) as { emails: Array<{ attachments: Array<{ attachmentId: string; name: string }> }> };
    const zip = read.emails[0].attachments.find((file) => file.name === "Assessment report.zip")!.attachmentId;
    const listed = JSON.parse((await call(tokens.look, "read_my_mail_attachment", { attachmentId: zip })).text) as Json;
    expect(listed).toMatchObject({ attachment: { name: "Assessment report.zip" }, files: [{ name: "Report.pdf", size: expect.any(Number) }, { name: "notes/Findings.csv", size: 28 }], fromOutside: { what: "the attachment's name and everything in it" } });
    const csv = JSON.parse((await call(tokens.look, "read_my_mail_attachment", { attachmentId: zip, file: "notes/Findings.csv" })).text) as Json;
    expect(csv).toMatchObject({ attachment: { name: "notes/Findings.csv", contentType: "text/csv", insideZip: "Assessment report.zip" }, text: "Item,Rating\nAir System,Minor" });
    const words = JSON.parse((await call(tokens.look, "read_my_mail_attachment", { attachmentId: zip, file: "Report.pdf", as: "text" })).text) as Json;
    expect(words).toMatchObject({ pages: 1, text: "## Page 1\nOverall Satisfactory" });
    const whole = (await rpc(tokens.look, "tools/call", { name: "read_my_mail_attachment", arguments: { attachmentId: zip, file: "Report.pdf" } })).result as { content: Array<{ type: string; resource?: { mimeType: string } }> };
    expect(whole.content.map((part) => part.type)).toEqual(["text", "resource"]);
    expect(whole.content[1].resource!.mimeType).toBe("application/pdf");
    expect((await call(tokens.look, "read_my_mail_attachment", { attachmentId: zip, file: "Missing.pdf" })).text).toContain("There's no file called Missing.pdf in that zip.");
    // `file` is for zips only.
    expect((await call(tokens.look, "read_my_mail_attachment", { attachmentId: read.emails[0].attachments[0].attachmentId, file: "x.csv" })).text).toContain("isn't a zip");
  });

  it("PM18 losing Owner or taking the scope away stops it at once", async () => {
    await memberRoute.PATCH(apiRequest(`/api/organisations/${ORG}/members/${jade.id}`, { method: "PATCH", cookie: await sessionCookieFor(ana), body: { role: "admin" } }), params({ organisationId: ORG, userId: jade.id }));
    expect(await toolNames(tokens.look)).not.toContain("search_my_mail");
    expect((await call(tokens.look, "search_my_mail", { query: "olsen" })).isError).toBe(true);
    await memberRoute.PATCH(apiRequest(`/api/organisations/${ORG}/members/${jade.id}`, { method: "PATCH", cookie: await sessionCookieFor(ana), body: { role: "owner" } }), params({ organisationId: ORG, userId: jade.id }));
    expect(await toolNames(tokens.look)).toContain("search_my_mail");
    expect((await keysRoute(jade, "PUT", { tokenId: ids["Claude for my mail"], canReadMail: false })).status).toBe(200);
    expect(await toolNames(tokens.look)).not.toContain("search_my_mail");
    expect((await call(tokens.look, "read_my_mail", { messageId: "1" })).isError).toBe(true);
  });

  it("PM19 a Look only key with the scope only looks; a key that can make changes keeps its tools", async () => {
    await keysRoute(jade, "PUT", { tokenId: ids["Claude for my mail"], canReadMail: true });
    const names = await toolNames(tokens.look);
    expect(names).toContain("search_my_mail");
    expect(names).not.toContain("create_contact");
    expect((await call(tokens.look, "create_contact", { name: "Soil Lab" })).isError).toBe(true);
    // A key that can make changes, given the scope, reads the mail and keeps its own tools.
    await keysRoute(jade, "PUT", { tokenId: ids["Claude for the books"], canReadMail: true });
    const both = await toolNames(tokens.post);
    expect(both).toEqual(expect.arrayContaining(["search_my_mail", "read_my_mail", "create_contact"]));
    const found = JSON.parse((await call(tokens.post, "search_my_mail", { query: "olsen paddock" })).text) as { emails: unknown[] };
    expect(found.emails).toHaveLength(1);
  });

  it("PM19a a key that can make drafts keeps an assessor's report from the mail with its dairy assessment; a Look only key can't", async () => {
    expect(await toolNames(tokens.post)).toContain("attach_dairy_assessment_report");
    expect(await toolNames(tokens.look)).not.toContain("attach_dairy_assessment_report");
    const asJade = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: jade.id, email: jade.email }, work);
    await asJade((tx) => setFarmingEnabled(tx, { enabled: true }));
    const farmId = (await asJade((tx) => saveFarm(tx, { name: "River Flat" })))[0].id;
    const assessment = (await asJade((tx) => recordDairyAssessment(tx, { farmId, assessedOn: "2026-11-26", overallResult: "Satisfactory" }))).assessment;
    const found = JSON.parse((await call(tokens.post, "search_my_mail", { query: "herd test results" })).text) as { emails: Array<{ messageId: string }> };
    const read = JSON.parse((await call(tokens.post, "read_my_mail", { messageId: found.emails[0].messageId })).text) as { emails: Array<{ attachments: Array<{ attachmentId: string; name: string }> }> };
    const zip = read.emails[0].attachments.find((file) => file.name === "Assessment report.zip")!.attachmentId;
    expect((await call(tokens.look, "attach_dairy_assessment_report", { assessmentId: assessment.id, attachmentId: zip, file: "Report.pdf" })).isError).toBe(true);
    expect((await call(tokens.post, "attach_dairy_assessment_report", { assessmentId: assessment.id, attachmentId: zip })).text).toContain("is a zip: say which file inside it to keep");
    const args = { assessmentId: assessment.id, attachmentId: zip, file: "Report.pdf", idempotencyKey: "report-2026-11-26" };
    const kept = JSON.parse((await call(tokens.post, "attach_dairy_assessment_report", args)).text) as Json;
    expect(kept).toMatchObject({ created: true, assessmentId: assessment.id, file: { fileName: "Report.pdf", contentType: "application/pdf" } });
    expect(JSON.parse((await call(tokens.post, "attach_dairy_assessment_report", args)).text)).toMatchObject({ created: false });
    // It's on the assessment, marked as filed from private mail; a CSV in a folder keeps only its own name.
    const csv = JSON.parse((await call(tokens.post, "attach_dairy_assessment_report", { assessmentId: assessment.id, attachmentId: zip, file: "notes/Findings.csv", idempotencyKey: "findings-2026-11-26" })).text) as Json;
    expect(csv).toMatchObject({ file: { fileName: "Findings.csv" } });
    const extras = await asJade((tx) => getRecordExtras(tx, "owner", "dairy-assessment", assessment.id));
    expect(extras.attachments.map((file) => [file.fileName, file.filedFromPrivateMail]).sort()).toEqual([["Findings.csv", true], ["Report.pdf", true]]);
    // A file that isn't one of the kinds a record keeps is refused, as on the screen.
    expect((await call(tokens.post, "attach_dairy_assessment_report", { assessmentId: assessment.id, attachmentId: read.emails[0].attachments.find((file) => file.name === "Backup.zip")!.attachmentId, file: "x.pdf" })).isError).toBe(true);
    expect((await call(tokens.post, "attach_dairy_assessment_report", { assessmentId: "999999", attachmentId: zip, file: "Report.pdf" })).text).toContain("Dairy assessment not found.");
  });

  it("AGT7 a key that works as an agent account reads its person's mail when they give it the scope, and nobody else's", async () => {
    const made = await tokensRoute.POST(
      apiRequest("/api/ai/tokens", { method: "POST", cookie: await sessionCookieFor(jade), body: { organisationId: ORG, name: "Agent for my mail", agent: { name: "Mail agent" } } }),
      noContext,
    );
    const body = (await made.json()) as { token: string; key: { id: string; agent: { id: string } } };
    expect(body.key.agent.id).toBeTruthy();
    // Nothing until Jade says so; the key is hers to give the scope to.
    expect(await toolNames(body.token)).not.toContain("search_my_mail");
    expect((await keysRoute(jade, "PUT", { tokenId: body.key.id, canReadMail: true })).status).toBe(200);
    expect(await toolNames(body.token)).toContain("search_my_mail");
    // The mail is Jade's, not the agent account's, and the instructions say whose.
    expect(await instructions(body.token)).toContain("Jade");
    const found = JSON.parse((await call(body.token, "search_my_mail", { query: "olsen paddock" })).text) as { emails: Array<{ subject: string }> };
    expect(found.emails).toMatchObject([{ subject: "Soil test results paddock twelve" }]);
    // Ana's agent account, with her scope, still sees only Ana's (empty) mail.
    const anas = await tokensRoute.POST(
      apiRequest("/api/ai/tokens", { method: "POST", cookie: await sessionCookieFor(ana), body: { organisationId: ORG, name: "Ana's agent", agent: { name: "Ana agent" } } }),
      noContext,
    );
    const anaKey = (await anas.json()) as { token: string; key: { id: string } };
    expect((await keysRoute(ana, "PUT", { tokenId: anaKey.key.id, canReadMail: true })).status).toBe(200);
    expect((JSON.parse((await call(anaKey.token, "search_my_mail", { query: "olsen" })).text) as { emails: unknown[] }).emails).toEqual([]);
    // Jade no longer an Owner: her agent account loses the mail too, even though it is still one.
    await memberRoute.PATCH(apiRequest(`/api/organisations/${ORG}/members/${jade.id}`, { method: "PATCH", cookie: await sessionCookieFor(ana), body: { role: "admin" } }), params({ organisationId: ORG, userId: jade.id }));
    expect(await toolNames(body.token)).not.toContain("search_my_mail");
    expect((await call(body.token, "search_my_mail", { query: "olsen" })).isError).toBe(true);
  });
});
