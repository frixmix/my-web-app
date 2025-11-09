import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { authOptions } from "@/lib/auth";

export async function GET() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [periods, expensesByBudget] = await Promise.all([
    prisma.budgetPeriod.findMany({
      where: { userId: session.user.id },
      orderBy: { startDate: "desc" },
    }),
    prisma.expense.groupBy({
      by: ["budgetId"],
      where: { userId: session.user.id },
      _sum: { amount: true },
    }),
  ]);

  const totals = new Map(
    expensesByBudget.map((item) => [item.budgetId, item._sum.amount ?? new Prisma.Decimal(0)])
  );

  const payload = periods.map((period) => {
    const spent = totals.get(period.id) ?? new Prisma.Decimal(0);
    const remaining = period.openingBalance.minus(spent);

    return {
      id: period.id,
      name: period.name,
      status: period.status,
      startDate: period.startDate.toISOString(),
      endDate: period.endDate ? period.endDate.toISOString() : null,
      openingBalance: Number(period.openingBalance.toFixed(2)),
      closingBalance: period.closingBalance
        ? Number(period.closingBalance.toFixed(2))
        : null,
      durationDays: period.durationDays,
      createdAt: period.createdAt.toISOString(),
      updatedAt: period.updatedAt.toISOString(),
      totalSpent: Number(spent.toFixed(2)),
      remaining: Number(remaining.toFixed(2)),
    };
  });

  return NextResponse.json({ periods: payload });
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body;
    try {
      body = await request.json();
    } catch (error) {
      console.error("Error parsing request body:", error);
      return NextResponse.json(
        { error: "Niepoprawny format danych" },
        { status: 400 }
      );
    }

    const name = typeof body.name === "string" ? body.name.trim() : undefined;
    const openingBalanceValue = Number(body.openingBalance);
    const durationDaysValue = Number(body.durationDays);

    console.log("Creating budget period with:", { name, openingBalanceValue, durationDaysValue });

    if (!Number.isFinite(openingBalanceValue) || openingBalanceValue <= 0) {
      return NextResponse.json(
        { error: "Podaj dodatnia kwote poczatkowa" },
        { status: 400 }
      );
    }

    if (!Number.isFinite(durationDaysValue) || durationDaysValue <= 0) {
      return NextResponse.json(
        { error: "Podaj dodatnia liczbe dni" },
        { status: 400 }
      );
    }

    const existingOpen = await prisma.budgetPeriod.findFirst({
      where: { userId: session.user.id, status: "OPEN" },
    });

    if (existingOpen) {
      return NextResponse.json(
        { error: "Najpierw zamknij aktualny okres budzetowy" },
        { status: 409 }
      );
    }

    const openingBalance = new Prisma.Decimal(openingBalanceValue.toFixed(2));

    const period = await prisma.budgetPeriod.create({
      data: {
        name,
        openingBalance,
        durationDays: durationDaysValue,
        userId: session.user.id,
      },
    });

    return NextResponse.json(
      {
        period: {
          id: period.id,
          name: period.name,
          status: period.status,
          startDate: period.startDate.toISOString(),
          endDate: period.endDate ? period.endDate.toISOString() : null,
          openingBalance: Number(period.openingBalance.toFixed(2)),
          closingBalance: null,
          durationDays: period.durationDays,
          createdAt: period.createdAt.toISOString(),
          updatedAt: period.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error creating budget period:", error);
    console.error("Error details:", {
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      name: error instanceof Error ? error.name : undefined,
    });
    const errorMessage = error instanceof Error ? error.message : "Nie udalo sie utworzyc okresu";
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 }
    );
  }
}

