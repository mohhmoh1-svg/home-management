import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import {
  requireHouseholdFinancialAccess
} from "../../../lib/household-financial-access";
import FinancialNavigation from "./financial-navigation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function FinancialLayout({
  children,
}: {
  children: ReactNode;
}) {
  try {
    await requireHouseholdFinancialAccess();
  } catch {
    redirect("/dashboard");
  }

  return (
    <>
      <FinancialNavigation />
      {children}
    </>
  );
}
