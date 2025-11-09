import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";

import { prisma } from "@/lib/prisma";
import { authOptions } from "@/lib/auth";

type Params = {
  params: Promise<{ categoryId: string }> | { categoryId: string };
};

export async function PATCH(request: Request, { params }: Params) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const resolvedParams = params instanceof Promise ? await params : params;
  const { categoryId } = resolvedParams;

  if (!categoryId) {
    return NextResponse.json({ error: "Brak identyfikatora" }, { status: 400 });
  }

  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId: session.user.id },
  });

  if (!category) {
    return NextResponse.json({ error: "Nie znaleziono kategorii" }, { status: 404 });
  }

  const body = await request.json();
  const name = typeof body.name === "string" ? body.name.trim() : null;
  const description =
    typeof body.description === "string" ? body.description.trim() : undefined;

  if (name === "") {
    return NextResponse.json(
      { error: "Nazwa kategorii nie moze byc pusta" },
      { status: 400 }
    );
  }

  if (name) {
    const duplicate = await prisma.category.findFirst({
      where: {
        userId: session.user.id,
        id: { not: categoryId },
        name: { equals: name, mode: "insensitive" },
      },
    });

    if (duplicate) {
      return NextResponse.json(
        { error: "Taka kategoria juz istnieje" },
        { status: 409 }
      );
    }
  }

  const updated = await prisma.category.update({
    where: { id: categoryId },
    data: {
      name: name ?? undefined,
      description,
    },
  });

  return NextResponse.json({ category: updated });
}

export async function DELETE(_: Request, { params }: Params) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const resolvedParams = params instanceof Promise ? await params : params;
  const { categoryId } = resolvedParams;

  if (!categoryId) {
    return NextResponse.json({ error: "Brak identyfikatora" }, { status: 400 });
  }

  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId: session.user.id },
    include: { _count: { select: { expenses: true } } },
  });

  if (!category) {
    return NextResponse.json({ error: "Nie znaleziono kategorii" }, { status: 404 });
  }

  if (category._count.expenses > 0) {
    return NextResponse.json(
      { error: "Nie mozna usunac kategorii z przypisanymi wydatkami" },
      { status: 400 }
    );
  }

  await prisma.category.delete({ where: { id: categoryId } });

  return NextResponse.json({ success: true });
}

