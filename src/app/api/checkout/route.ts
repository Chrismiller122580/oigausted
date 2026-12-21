import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
 import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { devLog } from '@/lib/utils';
import { notifyAdminsNewOrder } from '@/lib/admin-notifications';
import { createPendingOrder, ensureBuyerForOrder } from '@/lib/order-queries';
import { computeOrderPrice } from '@/lib/order-price';
import { getWelcomeBonus, WELCOME_BONUS_ACTION } from '@/lib/welcome-bonus';
import { logAuditEvent } from '@/lib/audit';

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { gigId, customFields } = body || {};
    const gig = await prisma.gig.findUnique({
      where: { id: gigId },
      select: {
        id: true,
        title: true,
        price: true,
        fields: true,
        sellerId: true,
        isActive: true,
        seller: { select: { name: true, businessName: true } },
      },
    });

    if (!gig) {
      return NextResponse.json({ error: "Gig not found" }, { status: 404 });
    }

    if (gig.sellerId === userId) {
      return NextResponse.json({ error: "No puedes comprar tu propio servicio" }, { status: 403 });
    }

    if (gig.isActive === false) {
      return NextResponse.json({ error: "Este servicio está pausado y no se puede comprar" }, { status: 400 });
    }

    await ensureBuyerForOrder(session?.user)

    const selections =
      customFields && typeof customFields === 'object' && !Array.isArray(customFields)
        ? customFields
        : {};
    const subtotal = computeOrderPrice(gig.price, gig.fields, selections);
    const bonus = await getWelcomeBonus(userId, subtotal);
    const price = Math.max(0, subtotal - bonus.amount);
    const fieldsWithBonus = {
      ...selections,
      ...(bonus.amount > 0
        ? { welcomeBonusCop: bonus.amount, welcomeBonusOriginalPrice: subtotal }
        : {}),
    };

    const order = await createPendingOrder({
      buyerId: userId,
      sellerId: gig.sellerId,
      gigId: gig.id,
      price,
      customFields: Object.keys(fieldsWithBonus).length ? fieldsWithBonus : null,
    });

    if (bonus.amount > 0) {
      await logAuditEvent({
        performedById: userId,
        action: WELCOME_BONUS_ACTION,
        targetType: 'Order',
        targetId: order.id,
        details: { amount: bonus.amount, originalPrice: subtotal, charged: price },
      }).catch(() => {});
    }

    devLog("✅ Order created:", order.id);

    const buyer = await prisma.user.findUnique({
      where: { id: userId },
      select: { name: true },
    })

    notifyAdminsNewOrder({
      orderId: order.id,
      gigTitle: gig.title,
      amount: price,
      buyerName: buyer?.name || session?.user?.name,
      sellerName: gig.seller?.businessName || gig.seller?.name,
    }).catch(() => {})

    return NextResponse.json({
      success: true,
      order
    });

  } catch (error: unknown) {
    console.error("Checkout error:", error);
    const details = error instanceof Error ? error.message : String(error);
    return NextResponse.json({
      error: "Failed to create order",
      details
    }, { status: 500 });
  }
}
