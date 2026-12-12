import IncomeExpenseView from "../income-expense-view";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function ExpensesPage({
  searchParams
}: {
  searchParams: Promise<{ result?: string }>
}) {
  const params = await searchParams;
  return <IncomeExpenseView type="expense" result={params.result} />;
}