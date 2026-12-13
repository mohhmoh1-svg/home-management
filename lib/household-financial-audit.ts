import "server-only";

import { getHouseholdPool } from "./household-db";
import {
  requireHouseholdFinancialAccess
} from "./household-financial-access";

export type AuditRecord = {
  id: string;
  actor_id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  request_id: string | null;
  created_at: string;
};

export type AuditList = {
  success: boolean;
  read_only: boolean;
  total_records: number;
  total_pages: number;
  page: number;
  page_size: number;
  actions: string[];
  entity_types: string[];
  records: AuditRecord[];
};

export type AuditDetail = AuditRecord & {
  success: boolean;
  read_only: boolean;
  filtered_details: boolean;
  old_data: unknown;
  new_data: unknown;
};

export type AuditFilters = {
  from: string;
  to: string;
  action: string;
  entity: string;
  actor: string;
  q: string;
  page: number;
};

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validDate(value: string) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(value + "T00:00:00Z");

  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

export async function listHouseholdFinancialAudit(
  filters: AuditFilters
): Promise<AuditList> {
  await requireHouseholdFinancialAccess();

  if (
    !validDate(filters.from) ||
    !validDate(filters.to) ||
    (filters.from && filters.to && filters.from > filters.to) ||
    (filters.actor && !uuid.test(filters.actor)) ||
    filters.q.length > 200 ||
    filters.action.length > 100 ||
    filters.entity.length > 100 ||
    !Number.isInteger(filters.page) ||
    filters.page < 1 ||
    filters.page > 100000
  ) {
    throw new Error("Invalid audit filters");
  }

  const result = await getHouseholdPool().query<{
    data: AuditList;
  }>(
    `SELECT household.list_financial_audit_logs(
      $1::date, $2::date, $3::text, $4::text,
      $5::uuid, $6::text, $7::integer, $8::integer
    ) AS data`,
    [
      filters.from || null,
      filters.to || null,
      filters.action || null,
      filters.entity || null,
      filters.actor || null,
      filters.q || null,
      filters.page,
      25
    ]
  );

  const data = result.rows[0]?.data;

  if (
    data?.success !== true ||
    data.read_only !== true ||
    !Array.isArray(data.records) ||
    !Array.isArray(data.actions) ||
    !Array.isArray(data.entity_types)
  ) {
    throw new Error("Audit listing unavailable");
  }

  return data;
}

const auditContainers = new Set([
  "transaction", "entries", "accounts",
  "transactions", "installments", "allocations",
  "snapshot", "liability"
]);

const auditIdentifiers = new Set([
  "id", "account_id", "category_id", "parent_id",
  "period_id", "transaction_id", "request_id",
  "reversal_of_id", "liability_id", "installment_id",
  "approval_id", "created_by", "closed_by",
  "posted_by", "cancelled_by", "approved_by",
  "revoked_by"
]);

const auditAmounts = new Set([
  "amount", "debit_amount", "credit_amount",
  "original_amount", "previously_paid_principal",
  "initial_outstanding_principal",
  "principal_amount", "interest_amount", "fee_amount"
]);

const auditBooleans = new Set([
  "active", "is_system", "zero_confirmed",
  "financial_execution_enabled",
  "old_enabled", "new_enabled"
]);

const auditIntegers = new Set([
  "account_count", "line_no", "installment_no"
]);

const auditDates = new Set([
  "start_date", "end_date", "transaction_date",
  "due_date", "opening_date"
]);

const auditTimestamps = new Set([
  "created_at", "updated_at", "closed_at",
  "posted_at", "cancelled_at",
  "approved_at", "revoked_at"
]);

const auditEnums: Record<string, readonly string[]> = {
  status: [
    "draft", "posted", "cancelled", "active",
    "settled", "open", "closed"
  ],
  account_type: [
    "asset", "liability", "equity", "income", "expense"
  ],
  category_type: ["income", "expense"],
  transaction_type: [
    "opening_balance", "income", "expense",
    "transfer", "adjustment", "liability",
    "liability_payment", "reversal"
  ],
  payment_method: [
    "cash", "benefitpay", "bank_transfer",
    "bank_card", "cheque", "other"
  ],
  repayment_type: ["single", "installments"],
  origin_type: ["opening_balance", "new_liability"],
  liability_disposition: ["draft", "cancelled"],
  operation: ["activate", "stop", "reactivate"]
};

function protectDetails(
  value: unknown,
  depth = 0
): unknown {
  if (depth > 20 || value === null) return null;

  if (Array.isArray(value)) {
    return value
      .filter(item =>
        item !== null &&
        typeof item === "object" &&
        !Array.isArray(item)
      )
      .map(item => protectDetails(item, depth + 1));
  }

  if (typeof value !== "object") return null;

  const result: Record<string, unknown> = {};

  for (const [key, item] of Object.entries(value)) {
    if (auditContainers.has(key)) {
      if (item !== null && typeof item === "object") {
        result[key] = protectDetails(item, depth + 1);
      }
    } else if (auditIdentifiers.has(key)) {
      if (item === null ||
          (typeof item === "string" && uuid.test(item))) {
        result[key] = item;
      }
    } else if (auditAmounts.has(key)) {
      if (typeof item === "string" &&
          /^[0-9]{1,15}\.[0-9]{3}$/.test(item)) {
        result[key] = item;
      }
    } else if (auditBooleans.has(key)) {
      if (typeof item === "boolean") {
        result[key] = item;
      }
    } else if (auditIntegers.has(key)) {
      if (typeof item === "number" &&
          Number.isSafeInteger(item) &&
          item >= 0 && item <= 999999999) {
        result[key] = item;
      }
    } else if (
      key === "account_code" || key === "category_code"
    ) {
      if (typeof item === "string" &&
          /^[0-9]{4,12}$/.test(item)) {
        result[key] = item;
      }
    } else if (auditDates.has(key)) {
      if (typeof item === "string" &&
          item.length === 10 && validDate(item)) {
        result[key] = item;
      }
    } else if (auditTimestamps.has(key)) {
      if (item === null ||
          (typeof item === "string" &&
           /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:\d{2})?)$/.test(item))) {
        result[key] = item;
      }
    } else if (
      Object.prototype.hasOwnProperty.call(auditEnums, key)
    ) {
      if (typeof item === "string" &&
          auditEnums[key].includes(item)) {
        result[key] = item;
      }
    }
  }

  return result;
}

export async function getHouseholdFinancialAuditDetail(
  id: string
): Promise<AuditDetail | null> {
  await requireHouseholdFinancialAccess();

  if (!uuid.test(id)) {
    throw new Error("Invalid audit identifier");
  }

  const result = await getHouseholdPool().query<{
    data: AuditDetail;
  }>(
    "SELECT household.get_financial_audit_detail($1::uuid) AS data",
    [id]
  );

  const data = result.rows[0]?.data;

  if (
    data?.success !== true ||
    data.read_only !== true ||
    data.filtered_details !== true ||
    data.id !== id
  ) {
    return null;
  }

  return {
    id: data.id,
    actor_id: data.actor_id,
    action: data.action,
    entity_type: data.entity_type,
    entity_id: data.entity_id,
    request_id: data.request_id,
    created_at: data.created_at,
    success: true,
    read_only: true,
    filtered_details: true,
    old_data: protectDetails(data.old_data),
    new_data: protectDetails(data.new_data)
  };
}
