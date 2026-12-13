import ExcelJS from "exceljs";
import {
  requireHouseholdFinancialAccess
} from "../../../../../../lib/household-financial-access";
import {
  getHouseholdFinancialReports
} from "../../../../../../lib/household-financial-reports";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const labels: Record<string, string> = {
  asset: "الأصول",
  liability: "الالتزامات",
  equity: "حقوق الملكية",
  income: "الإيرادات",
  expense: "المصروفات",
};

function amount(value: string): number | string {
  if (!/^-?\d+(\.\d{1,3})?$/.test(value)) {
    throw new Error("Invalid financial amount");
  }

  const digits = value.replace(/[-.]/g, "")
    .replace(/^0+/, "");

  if (digits.length > 15) return value;

  const numeric = Number(value);

  if (!Number.isFinite(numeric)) {
    throw new Error("Invalid financial amount");
  }

  return numeric.toFixed(3) === Number(value).toFixed(3)
    ? numeric : value;
}

function prepareSheet(
  sheet: ExcelJS.Worksheet,
  headers: string[],
  widths: number[]
) {
  sheet.views = [{
    rightToLeft: true,
    state: "frozen",
    ySplit: 1,
  }];

  sheet.columns = headers.map((header, index) => ({
    header,
    width: widths[index],
  }));

  const row = sheet.getRow(1);

  row.height = 28;
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };

  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1E293B" },
  };

  row.alignment = {
    horizontal: "center",
    vertical: "middle",
  };

  sheet.pageSetup = {
    paperSize: 9,
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: "1:1",
  };
}

export async function GET() {
  const headers = {
    "Cache-Control": "private, no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
  };

  try {
    await requireHouseholdFinancialAccess();
  } catch {
    return new Response("Access denied", {
      status: 403,
      headers,
    });
  }

  try {
    const report = await getHouseholdFinancialReports();

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Household Financial Management";
    workbook.created = new Date();

    const date = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bahrain",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    const summary = workbook.addWorksheet("المركز المالي");

    prepareSheet(summary, ["البيان", "القيمة"], [48, 28]);

    summary.addRows([
      ["تاريخ إعداد التقرير", date],
      ["العملة", "BHD"],
      ["نطاق التقرير", "جميع القيود المرحلة"],
      ["عدد الحسابات", report.accounts.length],
      ["الحركات المرحلة", report.posted_transactions],
      ["إجمالي الأصول", amount(report.summary.assets)],
      ["إجمالي الالتزامات", amount(report.summary.liabilities)],
      ["حقوق الملكية", amount(report.summary.equity)],
      ["صافي الأصول", amount(report.summary.net_assets)],
      ["الإيرادات", amount(report.summary.income)],
      ["المصروفات", amount(report.summary.expenses)],
      ["الفائض أو العجز", amount(report.summary.surplus_or_deficit)],
      ["فرق المعادلة المحاسبية", amount(report.summary.accounting_difference)],
    ]);

    for (let i = 7; i <= summary.rowCount; i++) {
      summary.getCell(i, 2).numFmt = "#,##0.000";
    }

    const trial = workbook.addWorksheet("ميزان المراجعة");

    prepareSheet(trial, ["البيان", "القيمة"], [48, 28]);

    trial.addRows([
      ["إجمالي الحركات المدينة", amount(report.trial_balance.total_debit)],
      ["إجمالي الحركات الدائنة", amount(report.trial_balance.total_credit)],
      ["إجمالي الأرصدة المدينة", amount(report.trial_balance.debit_balances)],
      ["إجمالي الأرصدة الدائنة", amount(report.trial_balance.credit_balances)],
      ["فرق ميزان المراجعة", amount(report.trial_balance.difference)],
      ["حالة التوازن", report.trial_balance.is_balanced
        ? "متوازن" : "غير متوازن"],
    ]);

    for (let i = 2; i <= 6; i++) {
      trial.getCell(i, 2).numFmt = "#,##0.000";
    }

    const accounts = workbook.addWorksheet("أرصدة الحسابات");

    prepareSheet(accounts, [
      "رمز الحساب",
      "اسم الحساب",
      "نوع الحساب",
      "الحركات المدينة",
      "الحركات الدائنة",
      "الرصيد المدين",
      "الرصيد الدائن",
      "الحالة",
      "المصدر",
    ], [16, 42, 18, 22, 22, 22, 22, 14, 14]);

    for (const account of report.accounts) {
      accounts.addRow([
        account.account_code,
        account.account_name,
        labels[account.account_type] ?? account.account_type,
        amount(account.debit),
        amount(account.credit),
        amount(account.debit_balance),
        amount(account.credit_balance),
        account.active ? "نشط" : "غير نشط",
        account.is_system ? "النظام" : "مخصص",
      ]);
    }

    accounts.autoFilter = {
      from: "A1",
      to: `I${accounts.rowCount}`,
    };

    const total = accounts.addRow([
      "",
      "الإجمالي",
      "",
      amount(report.trial_balance.total_debit),
      amount(report.trial_balance.total_credit),
      amount(report.trial_balance.debit_balances),
      amount(report.trial_balance.credit_balances),
      "",
      "",
    ]);

    total.font = { bold: true };

    total.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE2E8F0" },
    };

    for (let col = 4; col <= 7; col++) {
      accounts.getColumn(col).numFmt = "#,##0.000";
    }

    for (const sheet of workbook.worksheets) {
      sheet.eachRow((row, index) => {
        if (index > 1) {
          row.height = 23;
          row.alignment = { vertical: "middle" };
        }
      });
    }

    const buffer = await workbook.xlsx.writeBuffer();

    return new Response(new Uint8Array(buffer), {
      headers: {
        ...headers,
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":
          `attachment; filename="financial-report-${date}.xlsx"`,
      },
    });
  } catch {
    return new Response("Financial export unavailable", {
      status: 500,
      headers,
    });
  }
}
