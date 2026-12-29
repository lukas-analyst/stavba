import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { db } from "@/lib/db";
import { revalidateTag } from "next/cache";
import { requireUser } from "@/lib/authz";

export async function POST() {
  const t = await getTranslations("api.errors");
  const { user, response } = await requireUser();
  if (response) return response;
  if (!user?.isAdmin) {
    return NextResponse.json(
      { error: t("admin.adminOnly") },
      { status: 403 },
    );
  }

  try {
    // 1. Backfill payments: amountConverted = amount (no foreign currency)
    // Note: Prisma's `updateMany` does not type-support FieldRef copies
    // (`db.payment.fields.amount`), so this uses raw SQL. The statements
    // contain no user input — injection-safe.
    const paymentsUpdated = await db.$executeRaw`
      UPDATE "payments"
      SET "amountConverted" = "amount"
      WHERE "amountConverted" = 0
        AND ("currency" IS NULL OR "currency" = '')`;

    // 2. Backfill budget items: planCostConverted = planCost
    const budgetItemsUpdated = await db.$executeRaw`
      UPDATE "budget_items"
      SET "planCostConverted" = "planCost"
      WHERE "planCostConverted" IS NULL
        AND ("planCostCurrency" IS NULL OR "planCostCurrency" = '')`;

    // 3. Bust ALL server-side caches
    revalidateTag("spending-trends", "max");
    revalidateTag("dashboards", "max");
    revalidateTag("payments", "max");
    revalidateTag("budgets", "max");
    revalidateTag("contact-stats", "max");

    return NextResponse.json({
      success: true,
      paymentsUpdated,
      budgetItemsUpdated,
      cacheBusted: ["spending-trends", "dashboards", "payments", "budgets", "contact-stats"],
    });
  } catch (error) {
    console.error("Backfill error:", error);
    return NextResponse.json(
      { error: t("admin.backfillFailed") },
      { status: 500 },
    );
  }
}
