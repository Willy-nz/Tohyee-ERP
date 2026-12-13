import { expect, it } from "vitest";
import { GET, PUT } from "@/app/api/organisations/[organisationId]/brand/route";
import { coreQuery } from "@/lib/db/transactions";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, params, sessionCookieFor, startTestServer } from "../helpers/test-server";

describeWithDatabase("Organisation brand", () => {
  it("isolates colours, allows members to read, and limits writes to admins", async () => {
    const server = await startTestServer();
    try {
      const owner = await createTestUser("owner@example.com", { serverAdmin: true });
      const member = await createTestUser("member@example.com");
      const admin = await sessionCookieFor(owner);
      const viewer = await sessionCookieFor(member);
      await createTestOrganisation(owner, "brand-one");
      await createTestOrganisation(owner, "brand-two");
      await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ('brand-one', $1, 'report_viewer')", [member.id]);
      const read = (organisationId: string, cookie = admin) =>
        GET(apiRequest(`/api/organisations/${organisationId}/brand`, { cookie }), params({ organisationId }));
      const save = (colour: unknown, cookie = admin) =>
        PUT(apiRequest("/api/organisations/brand-one/brand", { cookie, method: "PUT", body: { colour } }), params({ organisationId: "brand-one" }));
      expect((await save("#143fa0", viewer)).status).toBe(403);
      expect((await save("#143FA0")).status).toBe(200);
      expect((await save("#123456;background:red")).status).toBe(400);
      expect(await (await read("brand-one", viewer)).json()).toEqual({ colour: "#143fa0" });
      expect(await (await read("brand-two")).json()).toEqual({ colour: null });
      expect((await save(null)).status).toBe(200);
      expect(await (await read("brand-one")).json()).toEqual({ colour: null });
    } finally {
      await server.teardown();
    }
  });
});
