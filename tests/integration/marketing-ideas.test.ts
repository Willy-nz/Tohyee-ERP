import { afterAll, beforeAll, expect, it } from "vitest";
import * as ideaRoute from "@/app/api/marketing/ideas/[ideaId]/route";
import * as importRoute from "@/app/api/marketing/ideas/import/route";
import * as ideasRoute from "@/app/api/marketing/ideas/route";
import * as postRoute from "@/app/api/marketing/posts/[postId]/route";
import * as postsRoute from "@/app/api/marketing/posts/route";
import * as settingsRoute from "@/app/api/marketing/settings/route";
import { findAiTool } from "@/lib/ai/catalogue";
import { markOutsideText } from "@/lib/ai/outside-text";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { postFromIdea } from "@/lib/marketing/idea-rules";
import type { Idea, IdeaPage, ImportAnswer } from "@/lib/marketing/ideas";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, params, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "ideas";
const none = undefined as unknown;

describeWithDatabase("Marketing ideas (MKT25, MKT26)", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: owner.id, email: owner.email }, work);
  const send = async (who: SessionUser, method: string, where: string, body: Record<string, unknown>) => apiRequest(where, { method, cookie: await sessionCookieFor(who), body: { organisationId: ORG, ...body } });
  const list = async (filter: string, who = owner): Promise<IdeaPage> => {
    const answer = await ideasRoute.GET(await apiRequest(`/api/marketing/ideas?organisationId=${ORG}&${filter}`, { cookie: await sessionCookieFor(who) }), none);
    expect(answer.status).toBe(200);
    return answer.json();
  };
  const add = async (body: Record<string, unknown>) => ideasRoute.POST(await send(owner, "POST", "/api/marketing/ideas", body), none);
  const made = async (body: Record<string, unknown>) => ((await (await add(body)).json()) as { idea: Idea }).idea;
  const change = async (id: string, body: Record<string, unknown>) => ideaRoute.PATCH(await send(owner, "PATCH", `/api/marketing/ideas/${id}`, body), params({ ideaId: id }));
  const bring = async (body: Record<string, unknown>, who = owner) => importRoute.POST(await send(who, "POST", "/api/marketing/ideas/import", body), none);

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("owner@example.com", { serverAdmin: true });
    await createTestOrganisation(owner, ORG);
    viewer = await createTestUser("viewer@example.com");
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer')", [ORG, viewer.id]);
  });
  afterAll(async () => {
    await server?.teardown();
  });

  it("MKT25 is off with Marketing, and only bookkeepers and up change it", async () => {
    expect((await add({ kind: "hook", body: "Too soon" })).status).toBe(409);
    expect((await settingsRoute.PATCH(await send(owner, "PATCH", "/api/marketing/settings", { enabled: true }), none)).status).toBe(200);
    const idea = await made({ kind: "hook", body: "Viewer test" });
    expect((await ideasRoute.POST(await send(viewer, "POST", "/api/marketing/ideas", { kind: "hook", body: "No" }), none)).status).toBe(403);
    expect((await ideaRoute.PATCH(await send(viewer, "PATCH", `/api/marketing/ideas/${idea.id}`, { note: "No" }), params({ ideaId: idea.id }))).status).toBe(403);
    expect((await bring({ kind: "hook", ideas: [{ body: "No" }] }, viewer)).status).toBe(403);
    expect((await list("kind=hook", viewer)).total).toBe(1);
    const gone = async (who: SessionUser) => (await ideaRoute.DELETE(await apiRequest(`/api/marketing/ideas/${idea.id}?organisationId=${ORG}`, { method: "DELETE", cookie: await sessionCookieFor(who) }), params({ ideaId: idea.id }))).status;
    expect([await gone(viewer), await gone(owner), await gone(owner)]).toEqual([403, 200, 404]);
  });

  it("MKT25 a hook is used once a post made from it is scheduled", async () => {
    const hook = await made({ kind: "hook", body: "Three things we never rush", category: "Process", tags: ["bench"], suits: "Carousel", caption: "Good work takes time.", slides: "One\nTwo" });
    expect(hook).toMatchObject({ used: false, usedIn: null, version: 1 });
    const { post } = await (await postsRoute.POST(await send(owner, "POST", "/api/marketing/posts", { ideaId: hook.id, ...postFromIdea("hook", hook) }), none)).json();
    expect(post).toMatchObject({ ideaId: hook.id, type: "carousel", hook: hook.body, caption: hook.caption, slides: "One\nTwo", status: "idea" });
    expect((await list("kind=hook&unused=true")).total).toBe(1);
    await postRoute.PATCH(await send(owner, "PATCH", `/api/marketing/posts/${post.id}`, { status: "scheduled", plannedOn: "2027-05-04" }), params({ postId: post.id }));
    expect((await list("kind=hook")).ideas[0]).toMatchObject({ used: true, usedBefore: false, usedIn: { postId: post.id, status: "scheduled", on: "2027-05-04" } });
    expect(await list("kind=hook&unused=true")).toMatchObject({ total: 0, ideas: [], categories: [] });
    // One ticked as used before Tohyee goes too.
    const old = await made({ kind: "hook", body: "An old one", category: "Gifts" });
    expect((await list("kind=hook&unused=true")).total).toBe(1);
    expect((await change(old.id, { usedBefore: true, version: old.version })).status).toBe(200);
    expect((await list("kind=hook&unused=true")).total).toBe(0);
    expect((await change(old.id, { note: "Late", version: old.version })).status).toBe(409);
  });

  it("MKT25 finds them by every word, category and tag, with counts", async () => {
    await made({ kind: "hook", body: "100% by hand", category: "Process", tags: ["Bench"] });
    expect((await list("kind=hook&q=HAND%20process")).ideas.map((idea) => idea.body)).toEqual(["100% by hand"]);
    expect((await list("kind=hook&q=hand%20gifts")).total).toBe(0);
    expect((await list("kind=hook&q=%25")).total).toBe(1);
    const process = await list("kind=hook&category=Process");
    expect([process.total, process.categories]).toEqual([2, [{ name: "Process", count: 2 }, { name: "Gifts", count: 1 }]]);
    expect((await list("kind=hook&tag=bench")).total).toBe(1);
    expect((await list("kind=hook&noCategory=true")).total).toBe(0);
    expect((await ideasRoute.GET(await apiRequest(`/api/marketing/ideas?organisationId=${ORG}`, { cookie: await sessionCookieFor(owner) }), none)).status).toBe(400);
  });

  it("MKT25 keeps a customer's words as they are, and many from one page", async () => {
    const said = 'Worth  every cent!! 😍\n“best” gift’s… "wow"';
    const idea = await made({ kind: "words", body: ` ${said}\n`, saidBy: "Ada", source: "Shop review", link: "https://example.com/reviews" });
    expect(idea).toMatchObject({ body: said, permission: "unknown", link: "https://example.com/reviews" });
    expect(await made({ kind: "words", body: "Another from there", link: "https://example.com/reviews" })).toMatchObject({ link: "https://example.com/reviews", note: "" });
    expect((await (await change(idea.id, { permission: "no" })).json()).idea).toMatchObject({ body: said, permission: "no", link: "https://example.com/reviews" });
    expect((await add({ kind: "words", body: said.toUpperCase() })).status).toBe(409);
    expect((await change(idea.id, { body: "another FROM there" })).status).toBe(409);
    // Someone else can say the same, and answer differently about sharing it.
    expect(await made({ kind: "words", body: said, saidBy: "Bea", permission: "named" })).toMatchObject({ permission: "named" });
  });

  it("MKT25 a no that comes after the post was started stops it going up", async () => {
    const idea = await made({ kind: "words", body: "Best day ever", saidBy: "Cy" });
    const { post } = await (await postsRoute.POST(await send(owner, "POST", "/api/marketing/posts", { title: "Cy", type: "photo", ideaId: idea.id }), none)).json();
    const save = async (fields: Record<string, unknown>) => postRoute.PATCH(await send(owner, "PATCH", `/api/marketing/posts/${post.id}`, fields), params({ postId: post.id }));
    expect(post.ideaPermission).toBe("unknown");
    await change(idea.id, { permission: "no" });
    for (const status of ["ready", "scheduled", "posted"]) expect((await save({ status })).status).toBe(400);
    expect((await (await save({ note: "Still can be worked on" })).json()).post).toMatchObject({ ideaPermission: "no" });
    expect((await save({ ideaId: null })).status).toBe(200);
    expect((await save({ status: "ready" })).status).toBe(200);
  });

  it("MKT26 brings in a list, says first what would happen, and adds nothing twice", async () => {
    const before = (await list("kind=hook")).total;
    const ideas = [{ body: "First", category: "New" }, { body: "100% BY HAND" }, { body: " " }, { body: "Second", tags: ["a", "b"], usedBefore: true }];
    const checked = (await (await bring({ kind: "hook", ideas, check: true })).json()) as ImportAnswer;
    expect(checked).toEqual({ added: [], already: [1], problems: [{ at: 2, message: "The hook is empty." }] });
    expect((await bring({ kind: "hook", ideas })).status).toBe(400);
    expect((await list("kind=hook")).total).toBe(before);
    const good = ideas.filter((_, at) => at !== 2);
    expect(((await (await bring({ kind: "hook", ideas: good })).json()) as ImportAnswer).added).toHaveLength(2);
    // In the order they were given, on top.
    expect((await list("kind=hook")).ideas.slice(0, 2)).toMatchObject([{ body: "First", category: "New" }, { body: "Second", tags: ["a", "b"], used: true }]);
    expect(await (await bring({ kind: "hook", ideas: good })).json()).toEqual({ added: [], already: [0, 1, 2], problems: [] });
    expect((await list("kind=hook")).total).toBe(before + 2);
  });

  it("MKT26 knows a saved post by its link, takes 500 at once, and pages through them", async () => {
    const saves = Array.from({ length: 500 }, (_, at) => ({ body: "Same words", link: `https://www.instagram.com/reel/R${at}/`, category: at % 2 ? "Odd" : "Even" }));
    expect((await bring({ kind: "save", ideas: [...saves, saves[0]] })).status).toBe(400);
    expect(((await (await bring({ kind: "save", ideas: saves })).json()) as ImportAnswer).added).toHaveLength(500);
    expect(await (await bring({ kind: "save", ideas: [{ body: "Other words", link: "https://instagram.com/reels/R7/?igsh=abc" }] })).json()).toMatchObject({ added: [], already: [0] });
    const seen = new Set<string>();
    let page = await list("kind=save&category=Odd");
    expect(page.total).toBe(250);
    for (;;) {
      page.ideas.forEach((idea) => seen.add(idea.id));
      if (!page.nextCursor) break;
      page = await list(`kind=save&category=Odd&cursor=${page.nextCursor}`);
    }
    expect(seen.size).toBe(250);
  });

  it("MKT26 an AI lists, adds and changes ideas, but not a customer's words", async () => {
    const context = { role: "bookkeeper", source: "ai-7" } as never;
    const use = <T>(name: string, args: Record<string, unknown>, as2 = context) => as((tx) => findAiTool(name)!.run(tx, args, as2)) as Promise<T>;
    type Added = { added: number; ideaIds: string[]; alreadyThere: number[] };
    const words = { kind: "words", ideas: [{ body: "im so happy ,, 😍", source: "Email", saidBy: "Bo" }] };
    const { ideaIds } = await use<Added>("add_marketing_ideas", words);
    expect(await use<Added>("add_marketing_ideas", words)).toMatchObject({ added: 0, alreadyThere: [1] });
    await expect(use("add_marketing_ideas", { kind: "words", ideas: [{ body: "From nowhere" }] })).rejects.toThrow(/needs its source/);
    await expect(use("add_marketing_ideas", { kind: "hook", ideas: Array(51).fill({ body: "x" }) })).rejects.toThrow(/1 to 50/);
    await expect(use("add_marketing_ideas", words, { role: "viewer", source: "ai-7" } as never)).rejects.toThrow(/bookkeepers and up/);
    await expect(use("update_marketing_idea", { ideaId: ideaIds[0], body: "I'm so happy" })).rejects.toThrow(/for a person to change/);
    for (const field of [{ permission: "named" }, { saidBy: "Someone else" }, { source: "Shop" }]) await expect(use("update_marketing_idea", { ideaId: ideaIds[0], ...field })).rejects.toThrow(/for a person to change/);
    // Only a person says a customer agreed; a no can be passed on.
    const agreed = await use<Added>("add_marketing_ideas", { kind: "words", ideas: [{ body: "So lovely", source: "Email", permission: "named" }, { body: "Please don't share", source: "Email", permission: "no" }] });
    expect((await list("kind=words")).ideas.filter((idea) => agreed.ideaIds.includes(idea.id)).map((idea) => idea.permission).sort()).toEqual(["no", "unknown"]);
    await use("update_marketing_idea", { ideaId: ideaIds[0], category: "Relief" });
    const found = await use<{ ideas: unknown[] }>("list_marketing_ideas", { kind: "words", q: "happy" });
    expect(found.ideas).toEqual([expect.objectContaining({ ideaId: ideaIds[0], body: "im so happy ,, 😍", category: "Relief", permission: "unknown" })]);
    expect(markOutsideText("list_marketing_ideas", found)).toMatchObject({ fromOutside: { what: expect.stringContaining("customers' own words") } });
  });
});
