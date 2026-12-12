import { NextResponse } from "next/server";
import {
  getHouseholdFinancialReadiness
} from "../../../../../lib/household-financial-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "no-store, private"
};

export async function GET() {
  try {
    const { readiness } =
      await getHouseholdFinancialReadiness();



    return NextResponse.json(
      {
        success: true,
        system: readiness.system,
        currency_code: readiness.currency_code,
        decimal_places: readiness.decimal_places,
        financial_execution_enabled: readiness.financial_execution_enabled
      },
      { status: 200, headers }
    );
  } catch (error) {

    const message =
      error instanceof Error ? error.message : "";

    const status =
      message === "Financial authentication required"
        ? 401
        : [
            "Financial authorization failed",
            "Household financial access denied",
            "Invalid financial actor identity"
          ].includes(message)
          ? 403
          : 503;

    return NextResponse.json(
      {
        success: false,
        error: "Financial readiness unavailable"
      },
      { status, headers }
    );
  }
}
