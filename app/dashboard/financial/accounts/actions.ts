"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  requireHouseholdFinancialAccess
} from "../../../../lib/household-financial-access";
import {
  executeHouseholdFinancialOperation
} from "../../../../lib/household-financial-service";

const path = "/dashboard/financial/accounts";

export async function createFinancialAccount(formData: FormData) {
  await requireHouseholdFinancialAccess();

  const parentId = String(formData.get("parent_id") ?? "");
  const code = String(formData.get("account_code") ?? "").trim();
  const name = String(formData.get("account_name") ?? "").trim();

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(parentId) ||
    !/^[0-9]{5,12}$/.test(code) ||
    name.length < 1 ||
    name.length > 200
  ) {
    redirect(path + "?result=invalid");
  }

  let result = "created";

  try {
    await executeHouseholdFinancialOperation(
      "create_financial_account",
      {
        parent_id: parentId,
        account_code: code,
        account_name: name
      }
    );
  } catch {
    result = "failed";
  }

  revalidatePath(path);
  redirect(path + "?result=" + result);
}

export async function initializeFinancialCategories(formData: FormData) {
  await requireHouseholdFinancialAccess();

  if (
    process.env.HOUSEHOLD_FINANCIAL_OPERATIONS_ENABLED !== "true" ||
    process.env.HOUSEHOLD_ACCOUNT_CREATION_ENABLED !== "true" ||
    process.env.HOUSEHOLD_CATEGORY_CREATION_ENABLED !== "true" ||
    process.env.HOUSEHOLD_CATEGORY_INITIALIZATION_ENABLED !== "true" ||
    formData.get("confirm") !== "yes"
  ) {
    redirect(path + "?result=initialization_locked");
  }

  const { getHouseholdPool } = await import(
    "../../../../lib/household-db"
  );

  const { listHouseholdFinancialAccounts } = await import(
    "../../../../lib/household-financial-accounts"
  );

  const { getHouseholdFinancialReadiness } = await import(
    "../../../../lib/household-financial-service"
  );

  const definitions = [
    ["40001", "الرواتب والأجور"],
    ["40002", "المكافآت والبدلات"],
    ["40003", "إيرادات الاستثمارات"],
    ["40004", "الإيجارات المستلمة"],
    ["40005", "الهبات والمساعدات"],
    ["40006", "الإيرادات الأخرى"],

    ["50001", "المواد الغذائية والتموين"],
    ["50002", "الإيجارات المدفوعة"],
    ["50003", "الكهرباء والماء"],
    ["50004", "الاتصالات والإنترنت"],
    ["50005", "السيارات والوقود والمواصلات"],
    ["50006", "الصحة والعلاج"],
    ["50007", "التعليم"],
    ["50008", "الملابس والمستلزمات الشخصية"],
    ["50009", "صيانة المنزل"],
    ["50010", "العمالة المنزلية"],
    ["50011", "المطاعم والترفيه"],
    ["50012", "السفر والسياحة"],
    ["50013", "الهبات والتبرعات"],
    ["50014", "التأمين"],
    ["50015", "الرسوم والمصاريف البنكية"],
    ["50016", "المصروفات الأخرى"],
    ["50017", "مصروفات الأولاد الشهرية"]
  ];

  let result = "initialized";

  try {
    const { readiness } = await getHouseholdFinancialReadiness();

    if (readiness.financial_execution_enabled !== false) {
      throw new Error("Financial execution must remain locked");
    }

    const pool = getHouseholdPool();

    const accounts = await listHouseholdFinancialAccounts();

    const categories = (
      await pool.query(
        "SELECT * FROM household.list_financial_categories()"
      )
    ).rows;

    const plans = definitions.map(([code, name]) => {
      const type = code.startsWith("4") ? "income" : "expense";

      const parent = accounts.find(
        a => a.account_code === (type === "income" ? "4000" : "5000")
      );

      if (
        !parent ||
        !parent.active ||
        !parent.is_system ||
        parent.account_type !== type
      ) {
        throw new Error("Invalid parent account: " + code);
      }

      const existing = accounts.find(
        a => a.account_code === code
      );

      if (
        existing &&
        (
          existing.account_name !== name ||
          existing.account_type !== type ||
          existing.account_subtype !== parent.account_subtype ||
          existing.parent_id !== parent.id ||
          !existing.active ||
          existing.is_system ||
          accounts.some(a => a.parent_id === existing.id)
        )
      ) {
        throw new Error("Account conflict: " + code);
      }

      const category = categories.find(
        c => c.category_code === code
      );

      if (
        category &&
        (
          !existing ||
          category.account_id !== existing.id ||
          category.category_name !== name ||
          category.category_type !== type ||
          category.parent_id !== null ||
          !category.active
        )
      ) {
        throw new Error("Category conflict: " + code);
      }

      return { code, name, type, parent, existing, category };
    });

    for (const plan of plans) {
      let accountId = plan.existing?.id;

      if (!accountId) {
        await executeHouseholdFinancialOperation(
          "create_financial_account",
          {
            parent_id: plan.parent.id,
            account_code: plan.code,
            account_name: plan.name
          }
        );

        const refreshed = await listHouseholdFinancialAccounts();

        const created = refreshed.find(
          a => a.account_code === plan.code &&
               a.account_name === plan.name &&
               a.parent_id === plan.parent.id &&
               a.account_type === plan.type &&
               a.active &&
               !a.is_system
        );

        if (!created) {
          throw new Error("Account creation verification failed");
        }

        accountId = created.id;
      }

      if (!plan.category) {
        await executeHouseholdFinancialOperation(
          "create_financial_category",
          {
            category_code: plan.code,
            category_name: plan.name,
            category_type: plan.type,
            account_id: accountId
          }
        );
      }
    }

    const finalAccounts = await listHouseholdFinancialAccounts();

    const finalCategories = (
      await pool.query(
        "SELECT * FROM household.list_financial_categories()"
      )
    ).rows;

    for (const plan of plans) {
      const account = finalAccounts.find(
        a => a.account_code === plan.code
      );

      const category = finalCategories.find(
        c => c.category_code === plan.code
      );

      if (
        !account ||
        !category ||
        !account.active ||
        account.is_system ||
        account.account_name !== plan.name ||
        account.account_type !== plan.type ||
        account.parent_id !== plan.parent.id ||
        !category.active ||
        category.category_name !== plan.name ||
        category.category_type !== plan.type ||
        category.account_id !== account.id
      ) {
        throw new Error("Final initialization verification failed");
      }
    }

  } catch { result = "initialization_failed";
  }

  revalidatePath(path);
  revalidatePath("/dashboard/financial");

  redirect(path + "?result=" + result);
}