"use client";

import { Check, Copy, ExternalLink, Link2, RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Ring } from "@/components/ui/ring";
import { createPaymentLink } from "@/lib/actions/payment-links";

/**
 * "Create payment link": makes (or shows) the invoice's link to the Pay Site,
 * where the customer pays by card. Opening it again shows the same link; "New
 * link" replaces it and the old one stops working.
 */
export function PaymentLinkButton({ invoiceId }: { invoiceId: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function load(replace: boolean) {
    setBusy(true);
    const result = await createPaymentLink(invoiceId, { replace });
    setBusy(false);
    if (!result.ok || !result.url) {
      toast.error("Couldn't create payment link", {
        description: result.ok ? "The pay site's address isn't set up yet." : result.error,
      });
      return false;
    }
    setUrl(result.url);
    setCopied(false);
    if (replace) toast.success("New link created. The old one no longer works.");
    return true;
  }

  async function openDialog() {
    if (await load(false)) setOpen(true);
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy. Select the link and copy it instead.");
    }
  }

  return (
    <>
      <Button size="sm" variant="outline" onClick={openDialog} disabled={busy} className="gap-1.5">
        {busy && !open ? <Ring size="sm" className="text-current" /> : <Link2 className="size-4" />}
        Create payment link
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Payment link</DialogTitle>
            <DialogDescription>
              Send this to your customer. It shows their invoice and lets them pay by card. No login
              needed.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input
              value={url ?? ""}
              readOnly
              onFocus={(e) => e.currentTarget.select()}
              className="font-mono text-xs"
            />
            <Button onClick={copy} className="shrink-0 gap-1.5">
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <div className="flex items-center justify-between gap-2">
            <Button asChild variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
              <a href={url ?? "#"} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-3.5" /> Open
              </a>
            </Button>
            <ConfirmDialog
              trigger={
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  className="gap-1.5 text-muted-foreground"
                >
                  {busy ? (
                    <Ring size="sm" className="text-current" />
                  ) : (
                    <RefreshCw className="size-3.5" />
                  )}
                  New link
                </Button>
              }
              title="Replace this link?"
              description="The current link will stop working. Anyone you already sent it to will need the new one."
              confirmLabel="Replace link"
              onConfirm={async () => {
                await load(true);
              }}
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
