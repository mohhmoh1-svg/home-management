import "server-only";

import {
  getHouseholdActivationStatus
} from "./household-financial-activation";

export async function getPeriodControlStatus() {
  const state = await getHouseholdActivationStatus();

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bahrain",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const part = (type: string) =>
    parts.find(p => p.type === type)?.value ?? "";

  const today =
    `${part("year")}-${part("month")}-${part("day")}`;

  const ready =
    process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED === "true" &&
    state.financial_execution_enabled === true &&
    state.opening_posting_completed === true &&
    today >= "2026-12-13";

  return {
    today,
    ready,
    closureEnabled:
      ready &&
      process.env.HOUSEHOLD_PERIOD_CLOSURE_ENABLED === "true",
    reopeningEnabled:
      ready &&
      process.env.HOUSEHOLD_PERIOD_REOPENING_ENABLED === "true"
  };
}