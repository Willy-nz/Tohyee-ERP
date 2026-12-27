import { json, readJson, route } from "@/lib/api/http";
import { withCrm } from "@/lib/crm/http";
import { stopEnrolment } from "@/lib/crm/sequences";

type Context = { params: Promise<{ enrolmentId: string }> };

/** Stops a lead, person or deal's sequence: no more tasks are made. */
export const POST = route<Context>(async (request, context) => {
  const { enrolmentId } = await context.params;
  const body = await readJson(request);
  const enrolment = await withCrm(request, body.organisationId, "write", (tx, { scope }) => stopEnrolment(tx, enrolmentId, scope));
  return json({ enrolment });
});
