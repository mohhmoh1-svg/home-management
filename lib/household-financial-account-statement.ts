import "server-only";

import { getHouseholdPool } from "./household-db";
import {
  requireHouseholdFinancialAccess
} from "./household-financial-access";

export type StatementMovement = {
  transaction_id: string;
  transaction_no: string;
  transaction_date: string;
  transaction_type: string;
  description: string;
  reference_no: string | null;
  reversal_of_id: string | null;
  debit: string;
  credit: string;
  running_balance: string;
};

export type AccountStatement = {
  success: boolean;
  currency_code: string;
  decimal_places: number;
  account_id: string;
  account_code: string;
  account_name: string;
  account_type: string;
  account_active: boolean;
  normal_balance: "debit" | "credit";
  from_date: string;
  to_date: string;
  opening_balance: string;
  total_debit: string;
  total_credit: string;
  closing_balance: string;
  transaction_count: number;
  scope: string;
  includes_reversals: boolean;
  transactions: StatementMovement[];
};

export function statementToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bahrain",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(value + "T00:00:00Z");

  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

export function validStatementParameters(
  accountId: string,
  from: string,
  to: string
) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    .test(accountId) &&
    validDate(from) &&
    validDate(to) &&
    from <= to &&
    to <= statementToday();
}

export async function getHouseholdAccountStatement(
  accountId: string,
  from: string,
  to: string
) {
  await requireHouseholdFinancialAccess();

  if (!validStatementParameters(accountId, from, to)) {
    throw new Error("Invalid statement parameters");
  }

  const result = await getHouseholdPool().query<{
    statement: AccountStatement;
  }>(
    `SELECT household.get_financial_account_statement(
      $1::uuid, $2::date, $3::date
    ) AS statement`,
    [accountId, from, to]
  );

  const statement = result.rows[0]?.statement;

  const validAmount = (value: unknown) =>
    typeof value === "string" &&
    /^-?\d+\.\d{3}$/.test(value);

  if (
    !statement ||
    statement.success !== true ||
    statement.currency_code !== "BHD" ||
    statement.decimal_places !== 3 ||
    statement.account_id !== accountId.toLowerCase() ||
    statement.from_date !== from ||
    statement.to_date !== to ||
    statement.scope !== "posted_only" ||
    statement.includes_reversals !== true ||
    !["debit", "credit"].includes(statement.normal_balance) ||
    !Array.isArray(statement.transactions) ||
    statement.transaction_count !== statement.transactions.length ||
    ![
      statement.opening_balance,
      statement.total_debit,
      statement.total_credit,
      statement.closing_balance
    ].every(validAmount) ||
    !statement.transactions.every(row =>
      [row.debit, row.credit, row.running_balance]
        .every(validAmount)
    )
  ) {
    throw new Error("Invalid account statement");
  }

  return statement;
}
