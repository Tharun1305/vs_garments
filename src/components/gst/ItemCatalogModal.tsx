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
import { Select } from "@/components/ui/select";
import {
  INVOICE_GROUP_OPTIONS,
  INVOICE_UOM_OPTIONS,
} from "@/data/gstInvoices";
import { useLanguage } from "@/hooks/useLanguage";
import { useToast } from "@/hooks/useToast";
import { gstInvoiceService } from "@/services/gstInvoiceService";
import type { InvoiceCatalogItem } from "@/types";

interface ItemCatalogModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item?: InvoiceCatalogItem | null;
  onSaved: (item: InvoiceCatalogItem) => void;
}

export const ItemCatalogModal: React.FC<ItemCatalogModalProps> = ({
  open,
  onOpenChange,
  item,
  onSaved,
}) => {
  const { t } = useLanguage();
  const { showToast } = useToast();

  const [description, setDescription] = useState("");
  const [hsnCode, setHsnCode] = useState("");
  const [uom, setUom] = useState("KGS");
  const [defaultRate, setDefaultRate] = useState("0");
  const [groupName, setGroupName] = useState("YARN");

  useEffect(() => {
    if (!open) return;
    if (item) {
      setDescription(item.description);
      setHsnCode(item.hsnCode);
      setUom(item.uom);
      setDefaultRate(String(item.defaultRate));
      setGroupName(item.groupName);
    } else {
      setDescription("");
      setHsnCode("");
      setUom("KGS");
      setDefaultRate("0");
      setGroupName("YARN");
    }
  }, [open, item]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDesc = description.trim().toUpperCase();
    if (!cleanDesc) {
      showToast(t.app.required, "error");
      return;
    }
    const saved = gstInvoiceService.saveItem({
      id: item?.id,
      description: cleanDesc,
      hsnCode: hsnCode.trim(),
      uom,
      defaultRate: Math.max(0, Number(defaultRate) || 0),
      groupName,
    });
    showToast(t.gstInvoice.toast.itemSaved, "success");
    onSaved(saved);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {item ? t.gstInvoice.master.editItem : t.gstInvoice.master.addItem}
          </DialogTitle>
          <DialogDescription>
            {t.gstInvoice.master.itemSubtitle}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="cat-desc">
              {t.gstInvoice.items.description} *
            </Label>
            <Input
              id="cat-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. 30S COTTON YARN COMBED"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cat-hsn">{t.gstInvoice.fields.hsnCode}</Label>
              <Input
                id="cat-hsn"
                value={hsnCode}
                onChange={(e) => setHsnCode(e.target.value)}
                placeholder="520511"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-group">{t.gstInvoice.fields.groupName}</Label>
              <Select
                id="cat-group"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
              >
                {INVOICE_GROUP_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-uom">{t.gstInvoice.items.uom}</Label>
              <Select
                id="cat-uom"
                value={uom}
                onChange={(e) => setUom(e.target.value)}
              >
                {INVOICE_UOM_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-rate">{t.gstInvoice.items.rate}</Label>
              <Input
                id="cat-rate"
                type="number"
                min={0}
                step="0.0001"
                value={defaultRate}
                onChange={(e) => setDefaultRate(e.target.value)}
              />
            </div>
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
