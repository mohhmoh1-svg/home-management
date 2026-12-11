import IncomeExpenseView from "../income-expense-view";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default function ExpensesPage() {
  return <IncomeExpenseView type="expense" />;
}