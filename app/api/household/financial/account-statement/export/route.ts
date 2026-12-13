import "server-only";
import ExcelJS from "exceljs";

import {
  requireHouseholdFinancialAccess
} from "../../../../../../lib/household-financial-access";

import {
  getHouseholdAccountStatement,
  validStatementParameters
} from "../../../../../../lib/household-financial-account-statement";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff"
};

function amount(value: string): string | number {
  if (!/^-?\d+\.\d{3}$/.test(value)) {
    throw new Error("Invalid amount");
  }

  const digits = value.replace(/[-.]/g, "").replace(/^0+/, "");

  return digits.length <= 15 ? Number(value) : value;
}

export async function GET(request: Request) {
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    return Response.json(
      { success: false },
      { status: 403, headers }
    );
  }

  const params = new URL(request.url).searchParams;

  const account = params.get("account") ?? "";
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";

  if (!validStatementParameters(account, from, to)) {
    return Response.json(
      { success: false },
      { status: 400, headers }
    );
  }

  try {
    const s = await getHouseholdAccountStatement(
      account, from, to
    );

    const workbook = new ExcelJS.Workbook();

    workbook.creator = "Household Financial Management";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("كشف الحساب", {
      views: [{
        rightToLeft: true,
        state: "frozen",
        ySplit: 9
      }]
    });

    sheet.columns = [
      { width: 15 },
      { width: 44 },
      { width: 23 },
      { width: 50 },
      { width: 25 },
      { width: 20 },
      { width: 20 },
      { width: 23 }
    ];

    sheet.mergeCells("A1:H1");
    sheet.getCell("A1").value = "كشف الحساب المالي";
    sheet.getCell("A1").font = { bold: true, size: 18 };
    sheet.getRow(1).height = 32;

    sheet.addRow(["رمز الحساب", s.account_code]);
    sheet.addRow(["اسم الحساب", s.account_name]);
    sheet.addRow(["من تاريخ", s.from_date, "إلى تاريخ", s.to_date]);
    sheet.addRow([
      "طبيعة الحساب",
      s.normal_balance === "debit" ? "مدين" : "دائن"
    ]);
    sheet.addRow(["العملة", "BHD"]);
    sheet.addRow(["الرصيد السابق", amount(s.opening_balance)]);
    sheet.getCell("B7").numFmt = "#,##0.000;[Red]-#,##0.000";

    sheet.mergeCells("A8:H8");
    sheet.getCell("A8").value =
      "الحركات المرحلة فقط؛ تشمل القيود العكسية. الرصيد الموجب يوافق طبيعة الحساب.";

    const header = sheet.addRow([
      "التاريخ", "رقم الحركة", "النوع", "البيان",
      "المرجع", "مدين", "دائن", "الرصيد التراكمي"
    ]);

    header.font = { bold: true, color: { argb: "FFFFFFFF" } };
    header.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1E293B" }
    };

    const types: Record<string, string> = {
      opening_balance: "رصيد افتتاحي",
      income: "إيراد",
      expense: "مصروف",
      transfer: "تحويل",
      liability: "إثبات التزام",
      liability_payment: "سداد التزام",
      adjustment: "تسوية",
      reversal: "قيد عكسي"
    };

    for (const row of s.transactions) {
      sheet.addRow([
        row.transaction_date,
        row.transaction_no,
        types[row.transaction_type] ?? row.transaction_type,
        row.description,
        row.reference_no ?? "",
        amount(row.debit),
        amount(row.credit),
        amount(row.running_balance)
      ]);
    }

    if (s.transactions.length > 0) {
      sheet.autoFilter = {
        from: "A9",
        to: `H${9 + s.transactions.length}`
      };
    }

    const total = sheet.addRow([
      "الإجماليات", "", "", "", "",
      amount(s.total_debit),
      amount(s.total_credit),
      amount(s.closing_balance)
    ]);

    total.font = { bold: true };
    total.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE2E8F0" }
    };

    for (let i = 10; i <= sheet.rowCount; i++) {
      for (const col of [6, 7, 8]) {
        sheet.getRow(i).getCell(col).numFmt =
          "#,##0.000;[Red]-#,##0.000";
      }
    }

    sheet.eachRow(row => {
      row.alignment = {
        vertical: "middle",
        wrapText: true
      };
    });

    const buffer = await workbook.xlsx.writeBuffer();

    const filename =
      `account-statement-${s.account_code}-${from}-${to}.xlsx`;

    return new Response(new Uint8Array(buffer), {
      headers: {
        ...headers,
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":
          `attachment; filename="${filename}"`
      }
    });
  } catch {
    return Response.json(
      { success: false },
      { status: 500, headers }
    );
  }
}
