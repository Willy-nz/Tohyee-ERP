import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import * as confirmRoute from "@/app/api/auth/email-confirmation/route";
import * as forgottenRoute from "@/app/api/auth/forgotten-password/route";
import * as loginRoute from "@/app/api/auth/login/route";
import * as resetPasswordRoute from "@/app/api/auth/reset-password/route";
import * as setupAccountRoute from "@/app/api/auth/setup-account/route";
import * as twoStepRoute from "@/app/api/auth/two-step/route";
import * as emailResetRoute from "@/app/api/auth/two-step/email-reset/route";
import * as twoStepResetRoute from "@/app/api/auth/two-step/reset/route";
import * as verifyRoute from "@/app/api/auth/two-step/verify/route";
import * as invitationRoute from "@/app/api/organisations/[organisationId]/members/[userId]/invitation/route";
import * as membersRoute from "@/app/api/organisations/[organisationId]/members/route";
import { requestPasswordReset } from "@/lib/auth/account-recovery";
import type { SessionUser } from "@/lib/auth/sessions";
import { currentStep, generateTotpSecret, totpCode } from "@/lib/auth/totp";
import { coreQuery } from "@/lib/db/transactions";
import { type OutgoingEmail, setEmailSenderForTests, updateEmailSettings } from "@/lib/email/mailer";
import { encryptSecret } from "@/lib/secrets";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, params, sessionCookieFor, startTestServer, TEST_PASSWORD, type TestServer } from "../helpers/test-server";

vi.mock("@/lib/auth/origin", async (original) => ({ ...(await original<object>()), configuredOrigin: async () => "https://books.example.nz" }));

const ORG = "recovery-org";
const OTHER = "recovery-other";
const NEW_PASSWORD = "a-brand-new-password-1";
type Json = Record<string, unknown>;
const json = async (response: Response) => (await response.json()) as Json;
const none = undefined as never;
const cookieFrom = (response: Response) => (response.headers.get("set-cookie") ?? "").split(";")[0];

/** Forgotten passwords, confirming an address and waiting invitations. Email is captured; every person is made up. */
describeWithDatabase("account recovery", () => {
  let server: TestServer;
  const originalKey = process.env.TOHYEE_SECRET_KEY;
  const sent: OutgoingEmail[] = [];
  let emailWorks = true;
  let admin: SessionUser;
  let owner: SessionUser;
  let count = 0;

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY = "account-recovery-test-key-0123456789abcdef";
    server = await startTestServer();
    setEmailSenderForTests(async (message) => {
      if (!emailWorks) throw new Error("mail server unreachable");
      sent.push(message);
    });
    admin = await createTestUser("rec-admin@example.com", { serverAdmin: true, displayName: "Server Admin" });
    owner = await createTestUser("rec-owner@example.com", { displayName: "Other Owner" });
    await updateEmailSettings({ user: { id: admin.id, email: admin.email, isServerAdmin: true } }, { host: "smtp.example.com", port: 465, username: "books@example.com", password: "app-password" });
    await createTestOrganisation(admin, ORG);
    await createTestOrganisation(admin, OTHER);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'owner')", [OTHER, owner.id]);
  });
  beforeEach(() => {
    sent.length = 0;
    emailWorks = true;
  });
  afterAll(async () => {
    setEmailSenderForTests(null);
    process.env.TOHYEE_SECRET_KEY = originalKey;
    await server?.teardown();
  });

  /** Someone with a working password and authenticator app. */
  async function person(options: { confirmed?: boolean } = {}) {
    count += 1;
    const user = await createTestUser(`rec-person-${count}@example.com`, { displayName: `Person ${count}` });
    const secret = generateTotpSecret();
    await coreQuery("update users set totp_secret_ciphertext = $2, totp_enabled_at = now(), email_confirmed_at = case when $3 then now() else null end where id = $1", [user.id, encryptSecret(secret), options.confirmed ?? true]);
    return { ...user, secret };
  }
  const post = (route: { POST: (request: Request, context: never) => Promise<Response> }, path: string, body: Json = {}, cookie?: string) => route.POST(apiRequest(path, { method: "POST", cookie, body }), none);
  const login = (email: string, password: string) => post(loginRoute, "/api/auth/login", { email, password });
  const verify = (cookie: string, secret: string) => post(verifyRoute, "/api/auth/two-step/verify", { code: totpCode(secret, currentStep()) }, cookie);
  const reset = (token: string, password = NEW_PASSWORD) => post(resetPasswordRoute, "/api/auth/reset-password", { token, password });
  const queryToken = (text: string, page: string) => decodeURIComponent(new RegExp(`/login/${page}\\?token=([^\\s&]+)`).exec(text)![1]);
  const confirmToken = (text: string) => /\/login\/confirm-email\/([A-Za-z0-9_-]{43})/.exec(text)![1];
  const row = async (id: string) =>
    (await coreQuery<Json>("select password_hash, totp_secret_ciphertext, totp_enabled_at, email_confirmed_at, password_reset_by_email_at from users where id = $1", [id])).rows[0];
  const confirm = async (user: SessionUser, token: string) =>
    confirmRoute.PUT(apiRequest("/api/auth/email-confirmation", { method: "PUT", cookie: await sessionCookieFor(user), body: { token } }), none);
  const members = async () => json(await membersRoute.GET(apiRequest(`/api/organisations/${OTHER}/members`, { cookie: await sessionCookieFor(owner) }), params({ organisationId: OTHER })));
  const invite = async (email: string, role = "viewer") =>
    json(await membersRoute.POST(apiRequest(`/api/organisations/${OTHER}/members`, { method: "POST", cookie: await sessionCookieFor(owner), body: { email, displayName: "Someone", role } }), params({ organisationId: OTHER })));

  it("a forgotten password is replaced by email, keeps the authenticator, and still needs its code", async () => {
    const kiri = await person();
    const old = await sessionCookieFor(kiri);
    const before = await row(kiri.id);
    await requestPasswordReset(kiri.email.toUpperCase());
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(kiri.email);
    expect(sent[0].text).toContain("https://books.example.nz/login/reset-password?token=");
    // Asking changes nothing.
    expect(await row(kiri.id)).toEqual(before);

    const token = queryToken(sent[0].text, "reset-password");
    expect((await reset(token, "short")).status).toBe(400);
    const done = await reset(token);
    expect(await json(done)).toEqual({ email: kiri.email, twoStep: true });
    // It signs nobody in.
    expect(done.headers.get("set-cookie")).toBeNull();
    expect((await row(kiri.id)).totp_secret_ciphertext).toBe(before.totp_secret_ciphertext);
    expect((await reset(token)).status).toBe(401);
    expect((await twoStepRoute.GET(apiRequest("/api/auth/two-step", { cookie: old }), none)).status).toBe(401);

    expect((await login(kiri.email, TEST_PASSWORD)).status).toBe(401);
    const signedIn = await login(kiri.email, NEW_PASSWORD);
    expect(await json(signedIn.clone())).toMatchObject({ stage: "verify" });
    expect((await verify(cookieFrom(signedIn), kiri.secret)).status).toBe(200);
    expect((await row(kiri.id)).password_reset_by_email_at).toBeNull();
  });

  it("the mailbox alone never opens a login: two-step can't be reset by email straight after the password was", async () => {
    const mere = await person();
    // An emailed two-step reset asked for earlier, then the password reset.
    const pending = cookieFrom(await login(mere.email, TEST_PASSWORD));
    expect((await post(emailResetRoute, "/api/auth/two-step/email-reset", {}, pending)).status).toBe(200);
    const earlier = queryToken(sent[0].text, "reset-two-step");
    await requestPasswordReset(mere.email);
    expect((await reset(queryToken(sent[1].text, "reset-password"))).status).toBe(200);
    expect((await post(twoStepResetRoute, "/api/auth/two-step/reset", { token: earlier, password: NEW_PASSWORD })).status).toBe(401);

    await coreQuery("update two_step_reset_tokens set created_at = now() - interval '1 hour' where user_id = $1", [mere.id]);
    const again = cookieFrom(await login(mere.email, NEW_PASSWORD));
    expect(await json(await twoStepRoute.GET(apiRequest("/api/auth/two-step", { cookie: again }), none))).toMatchObject({ emailResetAvailable: false });
    const refused = await post(emailResetRoute, "/api/auth/two-step/email-reset", {}, again);
    expect(refused.status).toBe(409);
    expect(JSON.stringify(await json(refused))).toContain("backup code");
    expect((await row(mere.id)).totp_enabled_at).not.toBeNull();

    // Once they've signed in with a code, a lost phone can be reset by email again.
    expect((await verify(again, mere.secret)).status).toBe(200);
    const later = cookieFrom(await login(mere.email, NEW_PASSWORD));
    expect((await post(emailResetRoute, "/api/auth/two-step/email-reset", {}, later)).status).toBe(200);
  });

  it("the answer never says whether there's a login, and emails are limited", async () => {
    const tama = await person();
    const known = await post(forgottenRoute, "/api/auth/forgotten-password", { email: tama.email });
    const unknown = await post(forgottenRoute, "/api/auth/forgotten-password", { email: "nobody@example.com" });
    expect([known.status, await json(known)]).toEqual([unknown.status, await json(unknown)]);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    await requestPasswordReset(tama.email);
    expect(sent).toHaveLength(1);
    await coreQuery("update users set is_active = false where id = $1", [tama.id]);
    await coreQuery("delete from user_email_links where user_id = $1", [tama.id]);
    await requestPasswordReset(tama.email);
    expect(sent).toHaveLength(1);
  });

  it("an expired link does nothing; a login that was never finished gets its setup link, a server admin's doesn't", async () => {
    const hemi = await person();
    await requestPasswordReset(hemi.email);
    await coreQuery("update user_email_links set expires_at = now() - interval '1 minute' where user_id = $1", [hemi.id]);
    expect((await reset(queryToken(sent[0].text, "reset-password"))).status).toBe(401);
    expect((await login(hemi.email, TEST_PASSWORD)).status).toBe(200);

    await coreQuery("update users set totp_enabled_at = null, totp_secret_ciphertext = null where id = any($1)", [[owner.id, admin.id]]);
    await requestPasswordReset(owner.email);
    expect(sent[1].text).toContain("/login/setup-account?token=");
    await requestPasswordReset(admin.email);
    expect(sent[2].text).not.toContain("token=");
    await coreQuery("update users set totp_enabled_at = now(), totp_secret_ciphertext = $2 where id = any($1)", [[owner.id, admin.id], encryptSecret(generateTotpSecret())]);
  });

  it("confirming an address keeps the password and authenticator, and only works for the login it's for", async () => {
    const aroha = await person({ confirmed: false });
    const other = await person();
    const before = await row(aroha.id);
    expect((await post(confirmRoute, "/api/auth/email-confirmation", {}, await sessionCookieFor(aroha))).status).toBe(200);
    const token = confirmToken(sent[0].text);
    expect((await confirm(other, token)).status).toBe(409);
    expect((await row(aroha.id)).email_confirmed_at).toBeNull();
    expect((await confirm(aroha, token)).status).toBe(200);
    expect({ ...(await row(aroha.id)), email_confirmed_at: null }).toEqual(before);
    expect((await row(aroha.id)).email_confirmed_at).not.toBeNull();
    expect((await confirm(aroha, token)).status).toBe(409);
    expect((await post(confirmRoute, "/api/auth/email-confirmation", {}, await sessionCookieFor(aroha))).status).toBe(409);
  });

  it("an invitation that waits is shown, can be resent and cancelled, and is joined without setting up again", async () => {
    const rua = await person({ confirmed: false });
    emailWorks = false;
    expect(await invite(rua.email, "bookkeeper")).toMatchObject({ member: null, waiting: { emailed: false } });
    expect((await members()).waiting).toMatchObject([{ email: rua.email, role: "bookkeeper", emailedAt: null }]);

    emailWorks = true;
    const at = `/api/organisations/${OTHER}/members/${rua.id}/invitation`;
    const context = params({ organisationId: OTHER, userId: rua.id });
    const resent = await json(await invitationRoute.POST(apiRequest(at, { method: "POST", cookie: await sessionCookieFor(owner) }), context));
    expect(resent).toEqual({ invitation: null, waiting: { emailed: true } });
    expect((await members()).waiting).toMatchObject([{ emailedAt: expect.any(String) }]);

    // Another organisation's admin can't touch it.
    const outsider = await person();
    expect((await invitationRoute.DELETE(apiRequest(at, { method: "DELETE", cookie: await sessionCookieFor(outsider) }), context)).status).toBeGreaterThanOrEqual(403);

    const before = await row(rua.id);
    expect(await json(await confirm(rua, confirmToken(sent[0].text)))).toEqual({ joined: 1 });
    expect((await row(rua.id)).totp_secret_ciphertext).toBe(before.totp_secret_ciphertext);
    expect((await row(rua.id)).password_hash).toBe(before.password_hash);
    const after = await members();
    expect(after.waiting).toEqual([]);
    expect((after.members as Json[]).find((member) => member.userId === rua.id)).toMatchObject({ role: "bookkeeper" });
  });

  it("a cancelled waiting invitation isn't joined later, and the login is left alone", async () => {
    const nika = await person({ confirmed: false });
    await invite(nika.email);
    const context = params({ organisationId: OTHER, userId: nika.id });
    const cancelled = await invitationRoute.DELETE(apiRequest(`/api/organisations/${OTHER}/members/${nika.id}/invitation`, { method: "DELETE", cookie: await sessionCookieFor(owner) }), context);
    expect(await json(cancelled)).toEqual({ loginRemoved: false });
    expect(await json(await confirm(nika, confirmToken(sent[0].text)))).toEqual({ joined: 0 });
    expect(await row(nika.id)).toBeDefined();
  });

  it("the same email still lets the person whose address it is take over a login someone else holds", async () => {
    const held = await person({ confirmed: false });
    await invite(held.email);
    expect((await setupAccountRoute.POST(apiRequest("/api/auth/setup-account", { method: "POST", body: { token: queryToken(sent[0].text, "setup-account"), password: NEW_PASSWORD } }), none)).status).toBe(200);
    expect(await row(held.id)).toMatchObject({ totp_enabled_at: null, email_confirmed_at: expect.anything() });
  });

  it("a new person's invitation says whether its link was emailed and when it stops", async () => {
    await invite("rec-new@example.com");
    const find = async () => ((await members()).members as Json[]).find((member) => member.email === "rec-new@example.com");
    expect(await find()).toMatchObject({ invited: true, invitationLink: { emailed: true, expiresAt: expect.any(String) } });
    await coreQuery("update user_setup_links set expires_at = now() - interval '1 minute' where user_id = $1", [(await find())!.userId]);
    expect(await find()).toMatchObject({ invited: true, invitationLink: null });
  });
});
