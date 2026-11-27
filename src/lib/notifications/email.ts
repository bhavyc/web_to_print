import { createAdminSupabase } from "@/lib/supabase/server";

export type NotificationEventType =
  | "order_confirmed"
  | "proof_ready"
  | "proof_approved"
  | "changes_requested"
  | "status_updated"
  | "order_completed";

export async function dispatchOrderNotification(params: {
  orderId: string;
  orderNumber: string;
  recipientEmail: string;
  eventType: NotificationEventType;
  subject: string;
  bodyPreview: string;
}) {
  const { orderId, recipientEmail, eventType, subject, bodyPreview } = params;

  let deliveryStatus: "sent" | "logged_local" | "failed" = "logged_local";
  let providerId: string | null = null;

  const resendKey = process.env.RESEND_API_KEY;
  const fromEmail =
    process.env.EMAIL_FROM || "Digital Heroes Press <orders@digitalheroes.co.in>";

  if (resendKey && recipientEmail) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [recipientEmail],
          subject,
          html: `<div style="font-family:sans-serif;max-width:560px;padding:24px;background:#FAF8F5;color:#111315;border:1px solid #E5E0D8;">
            <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#2D6A4F;margin:0 0 8px;">DIGITAL HEROES PRESS</p>
            <h2 style="margin:0 0 12px;font-size:20px;">${subject}</h2>
            <p style="line-height:1.6;color:#333;">${bodyPreview}</p>
            <hr style="border:none;border-top:1px solid #E5E0D8;margin:20px 0;"/>
            <p style="font-size:12px;color:#666;">Order Reference: ${params.orderNumber}</p>
          </div>`,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { id?: string };
        deliveryStatus = "sent";
        providerId = json.id ?? null;
      } else {
        deliveryStatus = "failed";
      }
    } catch {
      deliveryStatus = "failed";
    }
  }

  const admin = createAdminSupabase();
  if (admin) {
    await admin.from("email_notifications").insert({
      order_id: orderId,
      recipient_email: recipientEmail,
      event_type: eventType,
      subject,
      body_preview: bodyPreview,
      delivery_status: deliveryStatus,
      provider_id: providerId,
    });
  }

  return { deliveryStatus, providerId };
}
