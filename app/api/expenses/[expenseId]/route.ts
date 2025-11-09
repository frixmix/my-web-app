import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";

import { prisma } from "@/lib/prisma";
import { authOptions } from "@/lib/auth";

type Params = {
  params: Promise<{ expenseId: string }> | { expenseId: string };
};

export async function DELETE(_: Request, { params }: Params) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const resolvedParams = params instanceof Promise ? await params : params;
  const { expenseId } = resolvedParams;

  if (!expenseId) {
    return NextResponse.json({ error: "Brak identyfikatora" }, { status: 400 });
  }

  const expense = await prisma.expense.findFirst({
    where: { id: expenseId, userId: session.user.id },
    include: { budget: true },
  });

  if (!expense) {
    return NextResponse.json({ error: "Nie znaleziono wydatku" }, { status: 404 });
  }

  if (expense.budget.status !== "OPEN") {
    return NextResponse.json(
      { error: "Nie mozna usunac wydatku z zamknietego okresu" },
      { status: 400 }
    );
  }

  await prisma.expense.delete({ where: { id: expenseId } });

  return NextResponse.json({ success: true });
}

