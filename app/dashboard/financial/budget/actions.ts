"use server";

import { revalidatePath } from "next/cache";
import { requireHouseholdFinancialAccess } from "../../../../lib/household-financial-access";
import { executeHouseholdFinancialOperation } from "../../../../lib/household-financial-service";
import { validHouseholdBudgetMonth } from "../../../../lib/household-financial-budget";
import { getHouseholdPool } from "../../../../lib/household-db";
import { parseReviewedBudgetRows, copyUuidPattern } from "../../../../lib/household-budget-copy";

type State = { success: boolean; message: string };
const path = "/dashboard/financial/budget";
const fail = (message: string): State => ({ success: false, message });
const value = (f: FormData, name: string) => {
  const v = f.get(name);
  return typeof v === "string" ? v.trim() : "";
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const money = /^[0-9]{1,15}(\.[0-9]{1,3})?$/;
const openingMoney = /^-?[0-9]{1,15}(\.[0-9]{1,3})?$/;
const types = ["income", "expense", "contribution", "saving", "liability_payment"];
const schedules = ["fixed_day", "date_range", "flexible", "liability_schedule"];

async function authorize() {
  if (process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED !== "true" ||
      process.env.HOUSEHOLD_BUDGET_WRITE_ENABLED !== "true") {
    throw new Error("Budget planning writes disabled");
  }
  await requireHouseholdFinancialAccess();
}

function operationError(error: unknown): State {
  const e = error as { code?: unknown; message?: unknown };
  // A business validation exception may be displayed if it contains only
  // ordinary Arabic text. Never expose SQL, IDs, signatures or request data.
  if (e && e.code === "P0001" && typeof e.message === "string" &&
      e.message.length <= 250 && /^[\u0600-\u06ff\s.،؛؟!:()0-9]+$/.test(e.message)) {
    return fail(e.message);
  }
  console.error("Budget planning operation failed", e && typeof e.code === "string" ? e.code : "unknown");
  return fail("تعذر حفظ العملية. تحقق من البيانات والصلاحيات ثم أعد المحاولة.");
}

export async function saveTemplate(_previous: State, form: FormData): Promise<State> {
  try {
    await authorize();
    const id = value(form, "id");
    const name = value(form, "item_name");
    const kind = value(form, "item_type");
    const schedule = value(form, "schedule_type");
    const monthly = value(form, "monthly_amount");
    const category = value(form, "category_id");
    const account = value(form, "account_id");
    const liability = value(form, "liability_id");
    const start = value(form, "start_month");
    const end = value(form, "end_month");
    const reason = value(form, "reason");
    const startDay = value(form, "start_day");
    const endDay = value(form, "end_day");
    const active = value(form, "active");
    if ((id && !uuid.test(id)) || !name || name.length > 200 ||
        !types.includes(kind) || !schedules.includes(schedule) ||
        !money.test(monthly) || Number(monthly) <= 0 ||
        !validHouseholdBudgetMonth(start) ||
        (end && (!validHouseholdBudgetMonth(end) || end < start)) ||
        [category, account, liability].some(v => v !== "" && !uuid.test(v)) ||
        !["true", "false"].includes(active) ||
        reason.length > 500 || (id && reason.length < 3)) {
      return fail("تحقق من اسم البند والمبلغ والفترة وسبب التعديل.");
    }
    if (kind === "liability_payment") {
      if (!liability || schedule !== "liability_schedule") return fail("حدد الالتزام وجدول أقساطه.");
    } else if (liability || schedule === "liability_schedule") {
      return fail("جدول الالتزام مخصص لبند سداد الالتزام.");
    }
    const day = (v: string) => /^(?:[1-9]|[12][0-9]|3[01])$/.test(v);
    if ((schedule === "fixed_day" || schedule === "date_range") && !day(startDay)) {
      return fail("حدد يوم الجدولة من 1 إلى 31.");
    }
    if (schedule === "date_range" && (!day(endDay) || Number(endDay) < Number(startDay))) {
      return fail("حدد فترة جدولة صحيحة.");
    }
    await executeHouseholdFinancialOperation("save_budget_template", {
      id: id || null, item_name: name, item_type: kind, monthly_amount: monthly,
      category_id: category || null, account_id: account || null, liability_id: liability || null,
      schedule_type: schedule,
      start_day: schedule === "fixed_day" || schedule === "date_range" ? Number(startDay) : null,
      end_day: schedule === "date_range" ? Number(endDay) : null,
      start_month: start + "-01", end_month: end ? end + "-01" : null,
      active: active === "true", reason: reason || null
    });
  } catch (error) {
    return operationError(error);
  }
  revalidatePath(path);
  return { success: true, message: "تم حفظ القالب بنجاح." };
}

export async function generateBudget(_previous: State, form: FormData): Promise<State> {
  try {
    await authorize();
    const month = value(form, "budget_month");
    const name = value(form, "budget_name");
    const opening = value(form, "opening_liquidity");
    if (!validHouseholdBudgetMonth(month) || name.length > 200 || !openingMoney.test(opening)) {
      return fail("حدد شهر الميزانية والسيولة الافتتاحية التخطيطية بشكل صحيح (ثلاث منازل عشرية كحد أقصى).");
    }
    await executeHouseholdFinancialOperation("generate_monthly_budget", {
      budget_month: month + "-01", budget_name: name || null, opening_liquidity: opening
    });
  } catch (error) {
    return operationError(error);
  }
  revalidatePath(path);
  return { success: true, message: "تم إنشاء مسودة الميزانية. لم تُنشأ حركة محاسبية." };
}

export async function copyPreviousBudget(_previous: State, form: FormData): Promise<State> {
  try {
    await authorize();
    const month = value(form, "budget_month");
    const name = value(form, "budget_name");
    const opening = value(form, "opening_liquidity");
    const sourceId = value(form, "source_budget_id");
    const raw = value(form, "reviewed_rows");
    if (!validHouseholdBudgetMonth(month) || !copyUuidPattern.test(sourceId) ||
        name.length > 200 || !openingMoney.test(opening) || value(form,"confirmed") !== "true" ||
        !raw || Buffer.byteLength(raw,"utf8") > 200000) {
      return fail("تحقق من الشهر والسيولة الافتتاحية وراجع البنود وأكد النسخ.");
    }
    let rows;
    try { rows = parseReviewedBudgetRows(JSON.parse(raw),month); } catch { return fail("بيانات المراجعة غير صالحة."); }
    if (!rows) return fail("تحقق من البنود والمبالغ والجدولة.");
    // Fail closed if the UI is deployed before its SQL revision. The old
    // function would otherwise ignore extra copy fields and generate templates.
    const readiness = await getHouseholdPool().query<{ ready: boolean }>(
      "SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_proc p WHERE p.oid = pg_catalog.to_regprocedure('household.generate_monthly_budget(uuid,uuid,text,bigint,bigint,text)') AND p.prosecdef AND pg_catalog.md5(pg_catalog.replace(p.prosrc, pg_catalog.chr(13), '')) = $1) AS ready",
      ["4b61787a4c943f74b03a734df4d15057"]
    );
    if (readiness.rows[0]?.ready !== true) return fail("لم تُثبّت نسخة قاعدة البيانات المخصصة للنسخ بعد.");
    await executeHouseholdFinancialOperation("generate_monthly_budget", {
      budget_month: month + "-01", budget_name: name || null, opening_liquidity: opening,
      copy_previous: true, source_budget_id: sourceId, reviewed_rows: rows
    });
  } catch (error) {
    return operationError(error);
  }
  revalidatePath(path);
  return { success: true, message: "تم نسخ البنود إلى مسودة الشهر الجديد. لم تُنشأ حركة محاسبية." };
}
