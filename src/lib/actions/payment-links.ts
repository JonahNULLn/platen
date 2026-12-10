"use server";

import { randomBytes } from "node:crypto";
import { z } from "zod";

import { getActiveContext } from "@/lib/auth/session";
import { env } from "@/lib/config/env";
import { createClient } from "@/lib/supabase/server";

/**
 * Payment links for the Pay Site (a separate app where customers pay an invoice
 * by card). Everything PrintDeck knows about it lives in this file and the
 * PaymentLinkButton, so it's easy to swap out when the full customer portal
 * replaces the Pay Site.
 *
 * Links live in the `payment_links` table (one active link per invoice). The
 * token in the URL is what grants access, so it's long and random.
 */

const MANAGE_ROLES = new Set(["owner", "admin"]);

export type PaymentLinkResult = { ok: true; url: string | null } | { ok: false; error: string };

const invoiceIdSchema = z.string().uuid();

function linkUrl(token: string): string | null {
  return env.PAY_APP_URL ? `${env.PAY_APP_URL.replace(/\/$/, "")}/p/${token}` : null;
}

/**
 * Create the invoice's payment link. With `replace`, the current link stops
 * working and a new one is made (e.g. if the old one went to the wrong person).
 * Owner/admin only.
 */
export async function createPaymentLink(
  invoiceId: string,
  options?: { replace?: boolean },
): Promise<PaymentLinkResult> {
  if (!invoiceIdSchema.safeParse(invoiceId).success) return { ok: false, error: "Invalid invoice" };
  const ctx = await getActiveContext();
  if (!ctx) return { ok: false, error: "No active organization" };
  if (!MANAGE_ROLES.has(ctx.role)) {
    return { ok: false, error: "Only an owner or admin can create payment links." };
  }
  if (!env.PAY_APP_URL) {
    return { ok: false, error: "The pay site's address isn't set up yet (PAY_APP_URL)." };
  }

  const supabase = await createClient();
  const { data: invoice } = await supabase
    .from("invoices")
    .select("id, status")
    .eq("id", invoiceId)
    .eq("tenant_id", ctx.orgId)
    .maybeSingle<{ id: string; status: string }>();
  if (!invoice) return { ok: false, error: "Invoice not found." };
  if (invoice.status === "void" || invoice.status === "refunded") {
    return { ok: false, error: "This invoice is closed, so it can't be paid online." };
  }

  const { data: existing } = await supabase
    .from("payment_links")
    .select("id, token")
    .eq("invoice_id", invoiceId)
    .eq("tenant_id", ctx.orgId)
    .is("revoked_at", null)
    .maybeSingle<{ id: string; token: string }>();

  if (existing && !options?.replace) return { ok: true, url: linkUrl(existing.token) };
  if (existing) {
    const { error } = await supabase
      .from("payment_links")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", existing.id)
      .eq("tenant_id", ctx.orgId);
    if (error) return { ok: false, error: error.message };
  }

  const token = randomBytes(32).toString("base64url");
  const { error } = await supabase.from("payment_links").insert({
    tenant_id: ctx.orgId,
    invoice_id: invoiceId,
    token,
    created_by: ctx.userId,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true, url: linkUrl(token) };
}
