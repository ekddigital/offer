import { NextRequest, NextResponse } from "next/server";
import { db, Prisma } from "@/lib/db";
import { productUpdateSchema } from "@/lib/validation/products";
import { isStaff, requireStaff } from "@/lib/auth/guard";

type Ctx = { params: Promise<{ id: string }> };

// ============================================================================
// GET /api/products/[id] - Get single product
// ============================================================================
export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;

    // The public sees published products only, without supplier or stock data.
    const staff = await isStaff();
    const product = await db.product.findUnique({
      where: staff ? { id } : { id, status: "ACTIVE" },
      include: {
        category: true,
        supplier: staff,
        inventory: staff,
        assets: {
          orderBy: { sortOrder: "asc" },
          include: { asset: true },
        },
      },
    });

    if (!product) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json(product);
  } catch (err) {
    console.error("[GET /api/products/[id]]", err);
    return NextResponse.json(
      { error: "Failed to fetch product" },
      { status: 500 },
    );
  }
}

// ============================================================================
// PATCH /api/products/[id] - Update product
// ============================================================================
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const denied = await requireStaff();
  if (denied) return denied;

  try {
    const { id } = await params;
    const body = await req.json();
    const data = productUpdateSchema.parse(body);

    // Extract imageIds if present
    const { imageIds, ...productData } = body;

    const product = await db.product.update({
      where: { id },
      data: {
        ...productData,
        price:
          productData.price !== undefined
            ? new Prisma.Decimal(productData.price)
            : undefined,
      },
    });

    // If imageIds provided, update associations
    if (imageIds && Array.isArray(imageIds)) {
      // Delete existing associations
      await db.prodAsset.deleteMany({
        where: { productId: id },
      });

      // Create new associations
      if (imageIds.length > 0) {
        await db.prodAsset.createMany({
          data: imageIds.map((assetId: string, index: number) => ({
            productId: id,
            assetId,
            sortOrder: index,
          })),
        });
      }
    }

    return NextResponse.json(product);
  } catch (err) {
    const prismaErr = err as Prisma.PrismaClientKnownRequestError | null;
    if (prismaErr?.code === "P2025") {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    console.error("[PATCH /api/products/[id]]", err);
    return NextResponse.json(
      { error: "Failed to update product" },
      { status: 500 },
    );
  }
}

// ============================================================================
// DELETE /api/products/[id] - Delete product
// ============================================================================
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const denied = await requireStaff();
  if (denied) return denied;

  try {
    const { id } = await params;

    await db.product.delete({ where: { id } });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const prismaErr = err as Prisma.PrismaClientKnownRequestError | null;
    if (prismaErr?.code === "P2025") {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    console.error("[DELETE /api/products/[id]]", err);
    return NextResponse.json(
      { error: "Failed to delete product" },
      { status: 500 },
    );
  }
}
