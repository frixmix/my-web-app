import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { Prisma } from "@prisma/client";

import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    redirect("/");
  }

  const budgets = await prisma.budgetPeriod.findMany({
    where: { userId: session.user.id },
    orderBy: { startDate: "desc" },
  });

  const [categories, allExpenses] = await Promise.all([
    prisma.category.findMany({
      where: { userId: session.user.id },
      orderBy: { name: "asc" },
      select: { id: true, name: true, description: true },
    }),
    prisma.expense.findMany({
      where: { userId: session.user.id },
      include: { category: { select: { id: true, name: true } } },
      orderBy: { occurredAt: "desc" },
    }),
  ]);

  const totalsMap = allExpenses.reduce((map, expense) => {
    const current = map.get(expense.budgetId) ?? new Prisma.Decimal(0);
    map.set(expense.budgetId, current.plus(expense.amount));
    return map;
  }, new Map<string, Prisma.Decimal>());

  const reportsMap = allExpenses.reduce((outer, expense) => {
    const budgetEntry = outer.get(expense.budgetId) ?? new Map<
      string,
      { categoryName: string; amount: Prisma.Decimal }
    >();
    const current = budgetEntry.get(expense.categoryId) ?? {
      categoryName: expense.category.name,
      amount: new Prisma.Decimal(0),
    };
    budgetEntry.set(expense.categoryId, {
      categoryName: current.categoryName,
      amount: current.amount.plus(expense.amount),
    });
    outer.set(expense.budgetId, budgetEntry);
    return outer;
  }, new Map<string, Map<string, { categoryName: string; amount: Prisma.Decimal }>>());

  const reportsByBudget: Record<string, { categoryId: string; categoryName: string; amount: number }[]> = {};

  budgets.forEach((budget) => {
    const categoryMap = reportsMap.get(budget.id);
    if (!categoryMap) {
      reportsByBudget[budget.id] = [];
      return;
    }

    reportsByBudget[budget.id] = Array.from(categoryMap.entries())
      .map(([categoryId, value]) => ({
        categoryId,
        categoryName: value.categoryName,
        amount: Number(value.amount.toFixed(2)),
      }))
      .sort((a, b) => b.amount - a.amount);
  });

  const serializedBudgets = budgets.map((budget) => {
    const spentDecimal = totalsMap.get(budget.id) ?? new Prisma.Decimal(0);
    const remainingDecimal = budget.openingBalance.minus(spentDecimal);

    return {
      id: budget.id,
      name: budget.name,
      status: budget.status,
      startDate: budget.startDate.toISOString(),
      endDate: budget.endDate ? budget.endDate.toISOString() : null,
      openingBalance: Number(budget.openingBalance.toFixed(2)),
      closingBalance: budget.closingBalance ? Number(budget.closingBalance.toFixed(2)) : null,
      durationDays: budget.durationDays,
      totalSpent: Number(spentDecimal.toFixed(2)),
      remaining: Number(remainingDecimal.toFixed(2)),
    };
  });

  const openBudget = serializedBudgets.find((budget) => budget.status === "OPEN");

  const serializedCategories = categories.map((category) => ({
    id: category.id,
    name: category.name,
    description: category.description,
  }));

  const serializedExpenses = openBudget
    ? allExpenses
        .filter((expense) => expense.budgetId === openBudget.id)
        .map((expense) => ({
          id: expense.id,
          amount: Number(expense.amount.toFixed(2)),
          occurredAt: expense.occurredAt.toISOString(),
          note: expense.note,
          categoryId: expense.categoryId,
          categoryName: expense.category.name,
          budgetId: expense.budgetId,
        }))
    : [];

  return (
    <section className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 px-6 py-12 text-white">
      <DashboardClient
        budgets={serializedBudgets}
        categories={serializedCategories}
        initialExpenses={serializedExpenses}
        reports={reportsByBudget}
      />
    </section>
  );
}

