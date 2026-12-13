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

const hiddenFields = new Set([
  "description",
  "reference_no",
  "cancellation_reason",
  "reason",
  "notes",
  "account_name",
  "category_name",
  "period_name",
  "liability_name",
  "creditor_name"
]);

function protectDetails(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(protectDetails);
  }

  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !hiddenFields.has(key))
        .map(([key, item]) => [key, protectDetails(item)])
    );
  }

  return value;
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