import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createAdminSupabase } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    return NextResponse.json({ ok: true, mode: "demo" });
  }

  try {
    const { sessionId } = (await req.json()) as { sessionId?: string };
    if (!sessionId) {
      return NextResponse.json({ error: "Missing sessionId" }, { status: 400 });
    }

    const stripe = new Stripe(stripeKey);
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (session.payment_status === "paid" && session.metadata?.orderId) {
      const adminDb = createAdminSupabase();
      if (adminDb) {
        await adminDb
          .from("orders")
          .update({
            payment_status: "paid",
            payment_reference: String(session.payment_intent ?? session.id),
          })
          .eq("id", session.metadata.orderId);
      }
      return NextResponse.json({ ok: true, status: "paid" });
    }

    return NextResponse.json({ ok: false, status: session.payment_status });
  } catch {
    return NextResponse.json(
      { error: "Unable to verify Stripe session" },
      { status: 500 }
    );
  }
}
