import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";

import { prisma } from "@/lib/prisma";
import { authOptions } from "@/lib/auth";

export async function GET() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const categories = await prisma.category.findMany({
    where: { userId: session.user.id },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ categories });
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const description =
    typeof body.description === "string" ? body.description.trim() : undefined;

  if (!name) {
    return NextResponse.json(
      { error: "Nazwa kategorii jest wymagana" },
      { status: 400 }
    );
  }

  const existing = await prisma.category.findFirst({
    where: {
      userId: session.user.id,
      name: { equals: name, mode: "insensitive" },
    },
  });

  if (existing) {
    return NextResponse.json(
      { error: "Taka kategoria juz istnieje" },
      { status: 409 }
    );
  }

  const category = await prisma.category.create({
    data: {
      name,
      description,
      userId: session.user.id,
    },
  });

  return NextResponse.json({ category }, { status: 201 });
}

