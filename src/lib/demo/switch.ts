/*
 * The demo farm's one switch: on unless the server's
 * environment has TOHYEE_DEMO_FARM=off. Turning it off takes "Add demo
 * farm" off the server settings and refuses adding one; demo farms
 * already made stay until deleted.
 * Kept apart from the rest so pages can ask without loading the build.
 */

export const DEMO_FARM_NAME = "Kōwhai Dairies Ltd";

export const DEMO_JOBS_PAUSED_REASON = "The demo farm: made-up data, so nothing is ever sent, imported or connected.";

export const DEMO_OFF_MESSAGE = "The demo farm is turned off on this server.";

export function demoFarmEnabled(): boolean {
  const value = process.env.TOHYEE_DEMO_FARM?.trim().toLowerCase();
  return !(value === "off" || value === "false" || value === "0" || value === "no");
}
