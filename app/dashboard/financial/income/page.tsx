import IncomeExpenseView, { type IncomeExpenseFilters } from "../income-expense-view";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function IncomePage({
  searchParams
}: {
  searchParams: Promise<IncomeExpenseFilters & { result?: string }>
}) {
  const params = await searchParams;
  return <IncomeExpenseView type="income" result={params.result} filters={params} />;
}
