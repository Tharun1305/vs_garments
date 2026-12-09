import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/hooks/useLanguage";
import { useToast } from "@/hooks/useToast";
import { gstInvoiceService } from "@/services/gstInvoiceService";
import type { InvoiceParty } from "@/types";

interface PartyModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  party?: InvoiceParty | null;
  onSaved: (party: InvoiceParty) => void;
}

export const PartyModal: React.FC<PartyModalProps> = ({
  open,
  onOpenChange,
  party,
  onSaved,
}) => {
  const { t } = useLanguage();
  const { showToast } = useToast();

  const [name, setName] = useState("");
  const [gstin, setGstin] = useState("");
  const [phone, setPhone] = useState("");
  const [stateName, setStateName] = useState("Tamil Nadu (33)");
  const [address, setAddress] = useState("");

  useEffect(() => {
    if (!open) return;
    if (party) {
      setName(party.name);
      setGstin(party.gstin);
      setPhone(party.phone);
      setStateName(party.state);
      setAddress(party.address);
    } else {
      setName("");
      setGstin("");
      setPhone("");
      setStateName("Tamil Nadu (33)");
      setAddress("");
    }
  }, [open, party]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim().toUpperCase();
    if (!cleanName) {
      showToast(t.app.required, "error");
      return;
    }
    const saved = gstInvoiceService.saveParty({
      id: party?.id,
      name: cleanName,
      gstin: gstin.trim().toUpperCase(),
      phone: phone.trim(),
      state: stateName.trim(),
      address: address.trim(),
    });
    showToast(t.gstInvoice.toast.partySaved, "success");
    onSaved(saved);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {party ? t.gstInvoice.master.editParty : t.gstInvoice.master.addParty}
          </DialogTitle>
          <DialogDescription>
            {t.gstInvoice.master.partySubtitle}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="party-name">{t.gstInvoice.master.partyName} *</Label>
            <Input
              id="party-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. SWATHI YARNS"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="party-gstin">{t.gstInvoice.master.gstin}</Label>
              <Input
                id="party-gstin"
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                placeholder="33AABCS1429B1Z5"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="party-phone">{t.gstInvoice.master.phone}</Label>
              <Input
                id="party-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9842254100"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="party-state">{t.gstInvoice.master.state}</Label>
            <Input
              id="party-state"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              placeholder="Tamil Nadu (33)"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="party-address">{t.gstInvoice.master.address}</Label>
            <Textarea
              id="party-address"
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Door No, Street, Tiruppur"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {t.app.cancel}
            </Button>
            <Button type="submit">{t.app.save}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
