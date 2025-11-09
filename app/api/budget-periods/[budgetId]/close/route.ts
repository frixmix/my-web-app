import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { authOptions } from "@/lib/auth";

type Params = {
  params: Promise<{ budgetId: string }> | { budgetId: string };
};

export async function POST(_: Request, { params }: Params) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const resolvedParams = params instanceof Promise ? await params : params;
  const { budgetId } = resolvedParams;

  if (!budgetId) {
    return NextResponse.json({ error: "Brak identyfikatora" }, { status: 400 });
  }

  const period = await prisma.budgetPeriod.findFirst({
    where: { id: budgetId, userId: session.user.id },
  });

  if (!period) {
    return NextResponse.json({ error: "Nie znaleziono okresu budzetowego" }, { status: 404 });
  }

  if (period.status === "CLOSED") {
    return NextResponse.json(
      { error: "Okres budzetowy jest juz zamkniety" },
      { status: 400 }
    );
  }

  const expenses = await prisma.expense.aggregate({
    where: { budgetId, userId: session.user.id },
    _sum: { amount: true },
  });

  const totalSpent = expenses._sum.amount ?? new Prisma.Decimal(0);
  const closingBalance = period.openingBalance.minus(totalSpent);

  const updated = await prisma.budgetPeriod.update({
    where: { id: budgetId },
    data: {
      status: "CLOSED",
      endDate: new Date(),
      closingBalance,
    },
  });

  return NextResponse.json({
    period: {
      id: updated.id,
      name: updated.name,
      status: updated.status,
      startDate: updated.startDate,
      endDate: updated.endDate,
      openingBalance: Number(updated.openingBalance.toFixed(2)),
      closingBalance: updated.closingBalance
        ? Number(updated.closingBalance.toFixed(2))
        : null,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    },
    totalSpent: Number(totalSpent.toFixed(2)),
  });
}

