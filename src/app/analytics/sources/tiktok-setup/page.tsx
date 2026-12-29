"use client";

import Link from "next/link";
import { Suspense, useSyncExternalStore } from "react";
import { TikTokAppForm, TikTokCheckSetup } from "@/components/analytics-tiktok";
import { RequireOrganisation } from "@/components/books";
import { Card, Notice, Page, PageHeader } from "@/components/ui";
import { TIKTOK_CALLBACK_PATH } from "@/lib/analytics/tiktok-reports";

const code = { wordBreak: "break-all" as const, overflowWrap: "anywhere" as const };
const list = { paddingLeft: 20, display: "grid", gap: 8, margin: 0 };

/** The return address to paste into TikTok: this server's own address, as the browser sees it. */
function ReturnAddress() {
  const origin = useSyncExternalStore(
    () => () => undefined,
    () => window.location.origin,
    () => "",
  );
  return <code style={code}>{origin ? `${origin}${TIKTOK_CALLBACK_PATH}` : TIKTOK_CALLBACK_PATH}</code>;
}

/**
 * Guided setup for TikTok ads: registering as a TikTok developer, making the
 * app with only the two reading permissions, the return address to paste,
 * waiting for TikTok's review, then saving the app and connecting. The names
 * are TikTok's as at December 2026; it changes them.
 */
export default function TikTokSetupPage() {
  return (
    <Page>
      <PageHeader title="Setting up TikTok ads" />
      <Notice>TikTok reviews you and then your app before this works. Each takes about 3 working days, and can take longer. Not tried with a real TikTok account yet.</Notice>
      <div style={{ display: "grid", gap: 16, maxWidth: 860 }}>
        <Card title="1. Register as a TikTok developer">
          <ol style={list}>
            <li>
              Go to <a href="https://business-api.tiktok.com/portal" target="_blank" rel="noreferrer">business-api.tiktok.com/portal</a> and log in with the TikTok for
              Business login that manages your ads.
            </li>
            <li>
              Choose to become a developer and fill in the form. If it asks what you are, choose <strong>Direct Advertiser</strong>. Use an email at your own website&apos;s
              address if you have one: TikTok may turn down a free email address.
            </li>
            <li>
              For what you&apos;ll use it for, you could write: &quot;Reading our own ad account&apos;s daily results into our own reporting system. We won&apos;t create or
              change ads.&quot;
            </li>
            <li>Wait for TikTok to approve you.</li>
          </ol>
        </Card>

        <Card title="2. Make the app">
          <ol style={list}>
            <li>
              In <strong>My Apps</strong>, create an app. Give it a name such as &quot;Our ad reports&quot; and the same description.
            </li>
            <li>
              Under <strong>Advertiser redirect URL</strong>, paste exactly: <ReturnAddress />
            </li>
            <li>
              Under <strong>Scope of permission</strong>, tick only these two:
              <ul style={{ paddingLeft: 20, marginTop: 6 }}>
                <li>
                  <strong>Reporting</strong>: read your ads&apos; results
                </li>
                <li>
                  <strong>Ad Account Management › Ad Account Information › Read Ad Account Information</strong>: read the ad account&apos;s name, currency and time zone
                </li>
              </ul>
            </li>
            <li>
              Leave <strong>Ads Management</strong> and everything else unticked. Those can create or change ads, and Tohyee doesn&apos;t need them.
            </li>
            <li>Submit it, and wait for TikTok to approve the app.</li>
          </ol>
        </Card>

        <Card title="3. Copy the App ID and Secret into Tohyee">
          <p>
            Open the app in <strong>My Apps</strong>. Both are under <strong>Basic Information</strong>.
          </p>
          <Suspense fallback={null}>
            <RequireOrganisation>{(organisationId) => <TikTokAppForm key={organisationId} organisationId={organisationId} />}</RequireOrganisation>
          </Suspense>
        </Card>

        <Card title="4. Connect">
          <ol style={list}>
            <li>
              Go to <Link href="/analytics/sources">Data sources</Link> › Add data source › TikTok ads, and choose <strong>Connect TikTok</strong>.
            </li>
            <li>Log in at TikTok, tick your ad account and approve. TikTok may email you a code to type in.</li>
            <li>Back in Tohyee, choose the ad account.</li>
          </ol>
          <p style={{ marginTop: 12 }}>The sign-in has no end date. It stops if you withdraw the app&apos;s access at TikTok.</p>
        </Card>

        <Card title="Check setup">
          <Suspense fallback={null}>
            <RequireOrganisation>{(organisationId) => <TikTokCheckSetup key={organisationId} organisationId={organisationId} />}</RequireOrganisation>
          </Suspense>
        </Card>

        <Card title="Your own videos">
          <p>
            Views and likes on videos you post without paying aren&apos;t loaded. TikTok needs a separate application for those. Videos you pay to promote show with your ads.
          </p>
        </Card>
      </div>
    </Page>
  );
}
