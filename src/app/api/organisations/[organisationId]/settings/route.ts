import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { getOrganisationSettings, syncOrganisationRegistry } from "@/lib/organisations/settings";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";

type Context = { params: Promise<{ organisationId: string }> };

export const GET = route<Context>(async (request, context) => {
  const { organisationId } = await context.params;
  const settings = await withOrganisation(request, organisationId, "viewer", (tx) =>
    getOrganisationSettings(tx),
  );
  return json({ settings });
});

export const PATCH = route<Context>(async (request, context) => {
  const { organisationId } = await context.params;
  const body = await readJson(request);
  const settings = await withOrganisation(request, organisationId, "admin", (tx) =>
    updateOrganisationSettings(tx, {
      displayName: body.displayName,
      baseCurrency: body.baseCurrency,
      financialYearEndMonth: body.financialYearEndMonth,
      gstBasis: body.gstBasis,
      gstPeriodMonths: body.gstPeriodMonths,
      gstPeriodEndMonth: body.gstPeriodEndMonth,
      advancedFeatures: body.advancedFeatures,
        accountingEnabled: body.accountingEnabled,
        payrollEnabled: body.payrollEnabled,
        crmEnabled: body.crmEnabled,
      analyticsEnabled: body.analyticsEnabled,
      notForProfitEnabled: body.notForProfitEnabled,
      allowNegativeStock: body.allowNegativeStock,
      foreignTrade: body.foreignTrade,
      exportTaxCode: body.exportTaxCode,
      postalAddress: body.postalAddress,
      gstNumber: body.gstNumber,
      gstRegistered: body.gstRegistered,
      gstRegisteredFrom: body.gstRegisteredFrom,
      gstRegisteredUntil: body.gstRegisteredUntil,
      gstRegistrationConfirmed: body.gstRegistrationConfirmed,
      acknowledgeAffectedPeriods: body.acknowledgeAffectedPeriods,
      paymentDetails: body.paymentDetails,
    }),
  );
  await syncOrganisationRegistry(settings);
  return json({ settings });
});
