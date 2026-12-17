"use server";

import { revalidatePath } from "next/cache";
import { requireHouseholdFinancialAccess } from "../../../../lib/household-financial-access";
import { executeHouseholdFinancialOperation } from "../../../../lib/household-financial-service";
import { validHouseholdBudgetMonth } from "../../../../lib/household-financial-budget";

type State = { success: boolean; message: string };
const path = "/dashboard/financial/budget";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const money = /^[0-9]{1,15}(\.[0-9]{1,3})?$/;
const itemTypes = ["income", "expense", "saving", "contribution"];
const value = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v.trim() : "";
};
const fail = (message: string): State => ({ success: false, message });
const validReason = (s: string) => s.length >= 3 && s.length <= 500;

async function authorize() {
  if (process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED !== "true" ||
      process.env.HOUSEHOLD_BUDGET_WRITE_ENABLED !== "true") {
    throw new Error("Budget management disabled");
  }
  await requireHouseholdFinancialAccess();
}
function operationError(error: unknown): State {
  const e = error as { code?: unknown; message?: unknown };
  if (e && e.code === "P0001" && typeof e.message === "string" &&
      e.message.length <= 250 && /^[\u0600-\u06ff\s.،؛؟!:()0-9]+$/.test(e.message)) {
    return fail(e.message);
  }
  console.error("Budget draft operation failed", e && typeof e.code === "string" ? e.code : "unknown");
  return fail("تعذر تنفيذ العملية. تحقق من حالة الميزانية والبيانات والصلاحيات.");
}

export async function saveDraftItem(_previous: State, form: FormData): Promise<State> {
  const operation = value(form, "operation");
  try {
    await authorize();
    const budgetId = value(form, "budget_id");
    const itemId = value(form, "item_id");
    const reason = value(form, "reason");
    if (!uuid.test(budgetId) || !["create", "update", "delete"].includes(operation) ||
        (operation === "create" ? !!itemId : !uuid.test(itemId) || !validReason(reason)) ||
        reason.length > 500) {
      return fail("بيانات البند أو سبب العملية غير صالح.");
    }
    if (operation === "delete") {
      if (value(form, "confirmed") !== "true") return fail("يجب تأكيد حذف البند وجدولته.");
      await executeHouseholdFinancialOperation("save_budget_item", {
        operation, budget_id: budgetId, item_id: itemId, reason
      });
    } else {
      const name = value(form, "item_name");
      const kind = value(form, "item_type");
      const amount = value(form, "planned_amount");
      const category = value(form, "category_id");
      const account = value(form, "account_id");
      const notes = value(form, "notes");
      if (!name || name.length > 200 || !itemTypes.includes(kind) || !money.test(amount) ||
          (category && !uuid.test(category)) || (account && !uuid.test(account)) || notes.length > 2000) {
        return fail("تحقق من اسم البند ونوعه ومبلغه وتصنيفه.");
      }
      await executeHouseholdFinancialOperation("save_budget_item", {
        operation, budget_id: budgetId, item_id: itemId || null,
        item_name: name, item_type: kind, planned_amount: amount,
        category_id: category || null, account_id: account || null,
        notes: notes || null, reason: reason || null
      });
    }
  } catch (error) {
    return operationError(error);
  }
  revalidatePath(path);
  return { success: true, message: operation === "delete" ? "تم حذف البند من المسودة." : "تم حفظ بند المسودة." };
}

export async function saveDraftSchedule(_previous: State, form: FormData): Promise<State> {
  try {
    await authorize();
    const budgetId = value(form, "budget_id");
    const itemId = value(form, "item_id");
    const month = value(form, "budget_month");
    const reason = value(form, "reason");
    const dates = form.getAll("expected_date");
    const amounts = form.getAll("expected_amount");
    if (!uuid.test(budgetId) || !uuid.test(itemId) || !validHouseholdBudgetMonth(month) ||
        !validReason(reason) || value(form, "confirmed") !== "true" ||
        dates.length !== amounts.length || dates.length > 366) {
      return fail("تحقق من الجدولة وسبب التعديل والتأكيد.");
    }
    const schedule: { expected_date: string; expected_amount: string }[] = [];
    for (let i = 0; i < dates.length; i++) {
      const date = dates[i];
      const amount = amounts[i];
      if (typeof date !== "string" || typeof amount !== "string" ||
          !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.slice(0, 7) !== month ||
          !money.test(amount) || Number(amount) <= 0) {
        return fail("حدد تاريخاً داخل شهر الميزانية ومبلغاً موجباً لكل دفعة.");
      }
      schedule.push({ expected_date: date, expected_amount: amount });
    }
    await executeHouseholdFinancialOperation("save_budget_schedule", {
      budget_id: budgetId, item_id: itemId, schedule, reason
    });
  } catch (error) {
    return operationError(error);
  }
  revalidatePath(path);
  return { success: true, message: "تم حفظ جدول التدفقات المخططة." };
}

export async function changeDraftStatus(_previous: State, form: FormData): Promise<State> {
  const operation = value(form, "operation");
  try {
    await authorize();
    const budgetId = value(form, "budget_id");
    const reason = value(form, "reason");
    if (!uuid.test(budgetId) || !["approve", "reopen"].includes(operation) ||
        !validReason(reason) || value(form, "confirmed") !== "true") {
      return fail("حدد السبب وأكد العملية.");
    }
    // Closing is deliberately unavailable while actual matching is locked.
    await executeHouseholdFinancialOperation("change_budget_status", {
      budget_id: budgetId, operation, reason, confirmed: true
    });
  } catch (error) {
    return operationError(error);
  }
  revalidatePath(path);
  return { success: true, message: operation === "approve" ? "تم اعتماد الميزانية." : "تمت إعادة الميزانية إلى مسودة." };
}
