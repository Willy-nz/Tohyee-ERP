import { afterAll, beforeAll, expect, it } from "vitest";
import * as keys from "@/app/api/ai-workspace/photo-key/route";
import * as photos from "@/app/api/ai-workspace/photos/route";
import * as preview from "@/app/api/ai-workspace/files/[fileId]/route";
import { aiFilePicture, listAiFiles } from "@/lib/ai-workspace/files";
import { coreQuery } from "@/lib/db/transactions";
import type { SessionUser } from "@/lib/auth/sessions";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

describeWithDatabase("iPhone photo inbox", () => {
  let server: TestServer;
  let owner: SessionUser;
  let cookie: string;
  const org = "photo-one";
  const path = "/api/ai-workspace/photo-key";
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
  const manage = (method: string) => apiRequest(path, { method, cookie, body: { organisationId: org } });
  const send = (key: string) => photos.POST(new Request("https://tohyee.test/api/ai-workspace/photos?organisationId=photo-two", {
    method: "POST", headers: { authorization: "Bearer " + key }, body: new Uint8Array(png),
  }), undefined);

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("photos@example.com", { serverAdmin: true });
    await createTestOrganisation(owner, org);
    await createTestOrganisation(owner, "photo-two");
    cookie = await sessionCookieFor(owner);
  });
  afterAll(async () => { await server?.teardown(); });

  it("binds the upload and preview to the issuing organisation and honours rotation and revocation", async () => {
    const issue = async () => {
      const response = await keys.POST(manage("POST"), undefined);
      expect(response.status).toBe(201);
      return (await response.json()).key;
    };
    const old = await issue();
    const key = await issue();
    expect((await send(old)).status).toBe(401);
    const response = await send(key);
    expect(response.status).toBe(201);
    const { uploadId } = await response.json();
    const picture = await inOrganisation(org, { userId: owner.id, email: owner.email }, (tx) => aiFilePicture(tx, uploadId));
    expect(picture?.content).toEqual(png);
    expect(await inOrganisation("photo-two", { userId: owner.id, email: owner.email }, listAiFiles)).toHaveLength(0);
    const view = (id: string) => preview.GET(apiRequest(`/api/ai-workspace/files/${uploadId}?organisationId=${id}`, { cookie }), { params: Promise.resolve({ fileId: uploadId }) });
    expect((await view("photo-two")).status).toBe(404);
    expect(Buffer.from(await (await view(org)).arrayBuffer())).toEqual(png);
    await coreQuery("update phone_photo_keys set expires_at = now() where user_id = $1", [owner.id]);
    expect((await send(key)).status).toBe(401);
    const replacement = await issue();
    expect((await keys.DELETE(manage("DELETE"), undefined)).status).toBe(200);
    expect((await send(replacement)).status).toBe(401);
  });
});
