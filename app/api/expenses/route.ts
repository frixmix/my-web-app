import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { authOptions } from "@/lib/auth";

function serializeExpense(expense: {
  id: string;
  amount: Prisma.Decimal;
  occurredAt: Date;
  note: string | null;
  budgetId: string;
  categoryId: string;
  createdAt: Date;
  updatedAt: Date;
  category: { id: string; name: string };
}) {
  return {
    id: expense.id,
    amount: Number(expense.amount.toFixed(2)),
    occurredAt: expense.occurredAt,
    note: expense.note,
    budgetId: expense.budgetId,
    categoryId: expense.categoryId,
    createdAt: expense.createdAt,
    updatedAt: expense.updatedAt,
    category: expense.category,
  };
}

export async function GET(request: Request) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const budgetId = searchParams.get("budgetId");

  const expenses = await prisma.expense.findMany({
    where: {
      userId: session.user.id,
      ...(budgetId ? { budgetId } : {}),
    },
    include: { category: { select: { id: true, name: true } } },
    orderBy: { occurredAt: "desc" },
  });

  return NextResponse.json({ expenses: expenses.map(serializeExpense) });
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const budgetId = typeof body.budgetId === "string" ? body.budgetId : "";
  const categoryId = typeof body.categoryId === "string" ? body.categoryId : "";
  const amountValue = Number(body.amount);
  const note = typeof body.note === "string" ? body.note.trim() : undefined;
  const occurredAtInput = body.occurredAt ? new Date(body.occurredAt) : new Date();

  if (!budgetId || !categoryId) {
    return NextResponse.json(
      { error: "Budzet i kategoria sa wymagane" },
      { status: 400 }
    );
  }

  if (!Number.isFinite(amountValue) || amountValue <= 0) {
    return NextResponse.json(
      { error: "Kwota wydatku musi byc dodatnia" },
      { status: 400 }
    );
  }

  if (Number.isNaN(occurredAtInput.getTime())) {
    return NextResponse.json(
      { error: "Niepoprawna data" },
      { status: 400 }
    );
  }

  const [budget, category] = await Promise.all([
    prisma.budgetPeriod.findFirst({
      where: { id: budgetId, userId: session.user.id },
    }),
    prisma.category.findFirst({
      where: { id: categoryId, userId: session.user.id },
    }),
  ]);

  if (!budget) {
    return NextResponse.json(
      { error: "Nie znaleziono okresu budzetowego" },
      { status: 404 }
    );
  }

  if (budget.status !== "OPEN") {
    return NextResponse.json(
      { error: "Nie mozna dodac wydatku do zamknietego okresu" },
      { status: 400 }
    );
  }

  if (!category) {
    return NextResponse.json(
      { error: "Nie znaleziono kategorii" },
      { status: 404 }
    );
  }

  const expense = await prisma.expense.create({
    data: {
      budgetId,
      categoryId,
      userId: session.user.id,
      amount: new Prisma.Decimal(amountValue.toFixed(2)),
      note,
      occurredAt: occurredAtInput,
    },
    include: { category: { select: { id: true, name: true } } },
  });

  return NextResponse.json({ expense: serializeExpense(expense) }, { status: 201 });
}

