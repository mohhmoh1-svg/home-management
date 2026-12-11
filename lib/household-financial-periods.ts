import "server-only";
import { getHouseholdPool } from "./household-db";
import {
  requireHouseholdFinancialAccess
} from "./household-financial-access";

export type FinancialPeriod = {
  id: string;
  period_name: string;
  start_date: string;
  end_date: string;
  status: string;
  closed_at: string | null;
};

export async function listHouseholdFinancialPeriods() {
  await requireHouseholdFinancialAccess();

  const result =
    await getHouseholdPool().query<FinancialPeriod>(
      `SELECT
        id,
        period_name,
        start_date::text AS start_date,
        end_date::text AS end_date,
        status,
        closed_at::text AS closed_at
      FROM household.list_financial_periods()
      ORDER BY start_date DESC, id`
    );

  return result.rows;
}