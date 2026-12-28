"use client";

import { useState } from "react";
import { BrandMark } from "@/components/brand-mark";
import { Button, Field, Notice } from "@/components/ui";
import { AI_ACCESS_LEVEL_HELP, AI_ACCESS_LEVEL_LABELS, AI_ACCESS_LEVELS, type AiAccessLevel, FULL_ACCESS_CONNECTION_WARNING } from "@/lib/ai/access-levels";
import { APP_NAME_WARNING, LOOPBACK_WARNING, REPORTS_APP_WARNING } from "@/lib/ai/oauth/messages";
import { FARM_STAFF_LEVEL_HELP, FARM_STAFF_LEVEL_LABELS } from "@/lib/ai/farm-staff";
import { AI_TOOL_SCOPE_HELP, AI_TOOL_SCOPE_LABELS, AI_TOOL_SCOPES, type AiToolScope } from "@/lib/ai/tool-scopes";
import type { ConsentDetails } from "@/lib/ai/oauth/authorize";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { api, errorMessage } from "@/lib/client/api";
import styles from "./auth.module.css";

const RANK: Record<AiAccessLevel, number> = { read: 0, draft: 1, post: 2, full: 3 };

/** The levels a person can give in an organisation: up to their role's ceiling, Full access only for Owners. */
export function consentLevels(ceiling: AiAccessLevel): AiAccessLevel[] {
  return AI_ACCESS_LEVELS.filter((level) => RANK[level] <= RANK[ceiling]);
}

/**
 * The consent screen for an AI app signing in.
 * The app's name and where it sends you back to are its own claims and are
 * shown as such; nothing is connected until the person presses Allow.
 */
export function ConnectConsent({ handle, details }: { handle: string; details: ConsentDetails }) {
  if (details.kind === "office") return <OfficeConsent handle={handle} details={details} />;
  return <AiAppConsent handle={handle} details={details} />;
}

/**
 * An app that only reads reports signing in. Nothing to
 * choose: it reads Analytics as you, in every organisation you can open
 * Analytics in, and can't change anything. Tohyee's own PowerPoint add-in
 * is known to this server, so it has no name warning; any other app's name
 * is its own claim and is shown as such. The address it sends you back to
 * is always shown.
 */
function OfficeConsent({ handle, details }: { handle: string; details: ConsentDetails }) {
  const addIn = details.detailsFrom.kind === "built_in";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function decide(decision: "allow" | "deny") {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ redirectTo: string }>(`/api/oauth/requests/${handle}`, { method: "POST", body: { decision } });
      window.location.assign(result.redirectTo);
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }
  return (
    <div className={styles.screen}>
      <main className={`${styles.panel} ${styles.panelWide}`}>
        <div className={styles.brand}>
          <BrandMark size={30} className={styles.brandMark} />
          Tohyee
        </div>
        <div>
          <h1 className={styles.title}>{addIn ? "Sign in to the PowerPoint add-in" : "Let an app show your reports"}</h1>
          <p className={styles.text}>
            {addIn ? "Tohyee's PowerPoint add-in wants to show your Analytics reports on slides, as you." : "An app wants to read your Analytics reports, as you. Check it's the one you're connecting."}
          </p>
        </div>
        <dl className={styles.facts}>
          <dt>{addIn ? "App" : "The app calls itself"}</dt>
          <dd>{addIn ? `${details.appName} (this Tohyee's own add-in)` : `“${details.appName}”`}</dd>
          <dt>After you choose, you&apos;ll go back to</dt>
          <dd>
            <span className={styles.host}>{details.redirectHost}</span>
          </dd>
          <dt>Signed in as</dt>
          <dd>{details.signedInAs}</dd>
          <dt>It can read Analytics in</dt>
          <dd>{details.organisations.length ? details.organisations.map((entry) => entry.displayName).join(", ") : "none of your organisations yet"}</dd>
        </dl>
        <p className={styles.text}>
          It only reads the Analytics reports you can see (a report viewer only the ones shared with them). It can&apos;t change anything in Tohyee, and can&apos;t see your books
          outside Analytics. You can sign it out at any time {addIn ? "on the slide, or " : ""}under Your account › Connected apps.
        </p>
        {addIn ? null : <Notice tone="warning">{REPORTS_APP_WARNING}</Notice>}
        {!addIn && details.loopbackOnly ? <Notice tone="warning">{LOOPBACK_WARNING}</Notice> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className={styles.row}>
          <Button type="button" disabled={busy} onClick={() => void decide("allow")}>
            Allow
          </Button>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => void decide("deny")}>
            Don&apos;t allow
          </Button>
        </div>
      </main>
    </div>
  );
}

/** How a level reads for someone in that role: farm staff see their field-work words. */
function levelLabel(level: AiAccessLevel, farmStaff: boolean): string {
  return farmStaff && (level === "read" || level === "draft") ? FARM_STAFF_LEVEL_LABELS[level] : AI_ACCESS_LEVEL_LABELS[level];
}

function AiAppConsent({ handle, details }: { handle: string; details: ConsentDetails }) {
  // Tick the organisations the app may use, each at its own level. One organisation: ticked already.
  const [ticked, setTicked] = useState<Record<string, boolean>>(() => (details.organisations.length === 1 ? { [details.organisations[0].id]: true } : {}));
  const [levelsChosen, setLevelsChosen] = useState<Record<string, AiAccessLevel>>({});
  const [toolScope, setToolScope] = useState<AiToolScope | "all">("all");
  // The agent account the app works as: the person's one of the same name when they have it, else a new one named after the app.
  const [worksAs, setWorksAs] = useState(() => details.agents.find((agent) => agent.name.toLowerCase() === details.newAgentName.toLowerCase())?.id ?? "new");
  const newAgentTaken = details.agents.some((agent) => agent.name.toLowerCase() === details.newAgentName.toLowerCase());
  const [fullConfirmed, setFullConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chosen = details.organisations.filter((entry) => ticked[entry.id]);
  const levelOf = (id: string): AiAccessLevel => levelsChosen[id] ?? "read";
  const anyFull = chosen.some((entry) => levelOf(entry.id) === "full");
  const onlyFarmStaff = chosen.length > 0 && chosen.every((entry) => entry.role === "farm_worker");
  const anyOwner = chosen.some((entry) => entry.role === "owner");

  async function decide(decision: "allow" | "deny") {
    setBusy(true);
    setError(null);
    try {
      const organisations = chosen.map((entry) => ({
        organisationId: entry.id,
        accessLevel: levelOf(entry.id),
        ...(levelOf(entry.id) === "full" ? { confirmFullAccess: fullConfirmed } : {}),
      }));
      const result = await api<{ redirectTo: string }>(`/api/oauth/requests/${handle}`, {
        method: "POST",
        body: decision === "deny" ? { decision } : { decision, organisations, toolScope, agent: worksAs === "new" ? { name: details.newAgentName } : { id: worksAs } },
      });
      window.location.assign(result.redirectTo);
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }

  return (
    <div className={styles.screen}>
      <main className={`${styles.panel} ${styles.panelWide}`}>
        <div className={styles.brand}>
          <BrandMark size={30} className={styles.brandMark} />
          Tohyee
        </div>
        <div>
          <h1 className={styles.title}>Connect an AI app</h1>
          <p className={styles.text}>An app wants to use your Tohyee books. It gets an agent account of its own: what it does is recorded under that, not as you. Check it&apos;s the one you&apos;re connecting.</p>
        </div>
        <dl className={styles.facts}>
          <dt>The app calls itself</dt>
          <dd>“{details.appName}”</dd>
          <dt>After you choose, you&apos;ll go back to</dt>
          <dd>
            <span className={styles.host}>{details.redirectHost}</span>
          </dd>
          <dt>Its details came from</dt>
          <dd>{details.detailsFrom.kind === "metadata_document" ? details.detailsFrom.host : "the app itself, when it registered with this Tohyee"}</dd>
          <dt>Signed in as</dt>
          <dd>{details.signedInAs}</dd>
        </dl>
        <Notice tone="warning">{APP_NAME_WARNING}</Notice>
        {details.loopbackOnly ? <Notice tone="warning">{LOOPBACK_WARNING}</Notice> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        {details.organisations.length === 0 ? (
          <>
            <Notice tone="info">You aren&apos;t a member of any organisation an AI app can use. Ask an admin to add you.</Notice>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => void decide("deny")}>
              Go back to the app
            </Button>
          </>
        ) : (
          <form
            className={styles.form}
            onSubmit={(event) => {
              event.preventDefault();
              void decide("allow");
            }}
          >
            <fieldset className={styles.form}>
              <legend className={styles.text}>Organisations it may use</legend>
              {details.organisations.map((entry) => {
                const farmStaff = entry.role === "farm_worker";
                const level = levelOf(entry.id);
                return (
                  <div key={entry.id} className={styles.row}>
                    <label className={styles.check}>
                      <input
                        type="checkbox"
                        checked={Boolean(ticked[entry.id])}
                        onChange={(event) => {
                          setTicked((now) => ({ ...now, [entry.id]: event.target.checked }));
                          setFullConfirmed(false);
                        }}
                      />{" "}
                      {entry.displayName} ({ROLE_LABELS[entry.role]})
                    </label>
                    {ticked[entry.id] ? (
                      <select
                        aria-label={`What it may do in ${entry.displayName}`}
                        title={farmStaff && (level === "read" || level === "draft") ? FARM_STAFF_LEVEL_HELP[level] : AI_ACCESS_LEVEL_HELP[level]}
                        value={level}
                        onChange={(event) => {
                          setLevelsChosen((now) => ({ ...now, [entry.id]: event.target.value as AiAccessLevel }));
                          setFullConfirmed(false);
                        }}
                      >
                        {consentLevels(entry.ceiling).map((choice) => (
                          <option key={choice} value={choice}>
                            {levelLabel(choice, farmStaff)}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>
                );
              })}
              {chosen.length > 1 ? <p className={styles.text}>In each chat the app picks one of these to work in, and says which.</p> : null}
            </fieldset>
            <Field label="Works as" hint="The agent account its work is recorded under. You can turn it off on the AI page.">
              <select value={worksAs} onChange={(event) => setWorksAs(event.target.value)}>
                {newAgentTaken ? null : <option value="new">A new agent account: {details.newAgentName}</option>}
                {details.agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name}
                  </option>
                ))}
              </select>
            </Field>
            {/* Farm staff get the field-work tools and nothing else, so there's nothing to choose. */}
            {onlyFarmStaff ? null : (
              <Field label="Which tools" hint={AI_TOOL_SCOPE_HELP[toolScope]}>
                <select value={toolScope} onChange={(event) => setToolScope(event.target.value as AiToolScope | "all")}>
                  {(["all", ...AI_TOOL_SCOPES] as const).map((choice) => (
                    <option key={choice} value={choice}>
                      {AI_TOOL_SCOPE_LABELS[choice]}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {anyFull ? (
              <Notice tone="warning">
                <p>
                  <strong>Full access posts into your books.</strong> {FULL_ACCESS_CONNECTION_WARNING}
                </p>
                <label className={styles.check}>
                  <input type="checkbox" checked={fullConfirmed} onChange={(event) => setFullConfirmed(event.target.checked)} /> I understand. Give this app Full access.
                </label>
              </Notice>
            ) : null}
            <p className={styles.text}>
              It never deletes anything, and it can&apos;t reach payroll, users, roles, keys, lock dates or server settings.
              {anyOwner ? " It can't read your own mail unless you turn that on for it in My mail." : ""} You can take an organisation out, or add one, at any time
              on that organisation&apos;s AI page.
            </p>
            <div className={styles.row}>
              <Button type="submit" disabled={busy || chosen.length === 0 || (anyFull && !fullConfirmed)}>
                Allow
              </Button>
              <Button type="button" variant="secondary" disabled={busy} onClick={() => void decide("deny")}>
                Don&apos;t allow
              </Button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
