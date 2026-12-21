"use client";

import { useState } from "react";
import { formatCurrency } from "@/lib/utils";
import { t } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { X, Minus, Plus } from "lucide-react";
import type { CartItem } from "@/types";

interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: string;
  imageUrl: string | null;
  ingredients: string | null;
  specifications?: string | null;
  unitLabel?: string | null;
  priceOnRequest?: boolean;
  discountPercent: number;
  hasSpicyOption: boolean;
  hasNoteOption: boolean;
  variants?: { id: string; name: string; price: string; foodType?: string | null }[];
}

interface Props {
  item: MenuItem;
  currency: string;
  lang?: string | null;
  accountType?: string | null;
  onClose: () => void;
  onAddToCart: (item: CartItem) => void;
}

export default function MenuItemModal({ item, currency, lang = "EN", accountType, onClose, onAddToCart }: Props) {
  const [quantity, setQuantity] = useState(1);
  const [isSpicy, setIsSpicy] = useState(false);
  const [note, setNote] = useState("");
  const [variantId, setVariantId] = useState(item.variants?.[0]?.id ?? "");

  const basePrice = parseFloat(item.price);
  const variant = item.variants?.find((entry) => entry.id === variantId);
  const price = item.discountPercent > 0 
    ? parseFloat(variant?.price ?? item.price) * (1 - item.discountPercent / 100)
    : parseFloat(variant?.price ?? item.price);
  const total = price * quantity;

  const handleAdd = () => {
    onAddToCart({
      menuItemId: item.id,
      variantId: variant?.id,
      variantName: variant?.name,
      menuItemName: item.name,
      price,
      quantity,
      isSpicy: item.hasSpicyOption ? isSpicy : false,
      note: item.hasNoteOption ? note.trim() : "",
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      {/* Sheet */}
      <div className="relative w-full max-w-lg bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto overscroll-contain">
        {/* Image */}
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={item.name}
            className="w-full h-40 sm:h-48 object-cover"
          />
        ) : (
          <div className="w-full h-28 sm:h-32 bg-gradient-to-r from-orange-100 to-amber-50 flex items-center justify-center text-5xl">
            {accountType === "RESTAURANT" || !accountType ? "🍽️" : "📦"}
          </div>

        )}

        {/* Close */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 bg-card/90 backdrop-blur-sm rounded-full flex items-center justify-center shadow"
        >
          <X className="w-4 h-4 text-foreground" />
        </button>

        <div className="p-6 space-y-5">
          {/* Title + Price */}
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-foreground">{item.name}</h2>
              {item.description && (
                <p className="text-sm text-muted-foreground mt-1">{item.description}</p>
              )}
            </div>
            <div className="flex flex-col items-end">
              {item.discountPercent > 0 && !item.priceOnRequest && (
                <span className="text-sm text-muted-foreground line-through">
                  {formatCurrency(basePrice, currency)}
                </span>
              )}
              <p className="text-xl font-bold text-primary-text shrink-0">
                {item.priceOnRequest ? t(lang, "Contact for price", "मूल्यका लागि सम्पर्क गर्नुहोस्") : formatCurrency(price, currency)}
                {!item.priceOnRequest && item.unitLabel && <span className="ml-1 text-xs font-normal text-muted-foreground">{item.unitLabel}</span>}
              </p>
            </div>
          </div>

          {item.specifications && (
            <ul className="space-y-1 text-sm text-muted-foreground">
              {item.specifications.split(/\r?\n/).map((detail) => detail.trim()).filter(Boolean).map((detail, index) => (
                <li key={`${item.id}-detail-${index}`}>• {detail}</li>
              ))}
            </ul>
          )}

          {item.variants && item.variants.length > 0 && (
            <div>
              <p className="text-sm font-semibold text-foreground mb-2">{t(lang, "Choose Variant", "भेरियन्ट छान्नुहोस्")}</p>
              <div className="grid grid-cols-2 gap-2">
                {item.variants.map((entry) => (
                  <button
                    key={entry.id}
                    onClick={() => setVariantId(entry.id)}
                    className={`rounded-xl border-2 p-3 text-left transition-all ${
                      variantId === entry.id ? "border-orange-500 bg-muted" : "border-border hover:border-border"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <p className="font-medium text-sm text-foreground truncate">{entry.name}</p>
                      {entry.foodType === "NON_VEG" && (
                        <span className="text-xs" title="Non-Veg">🔴</span>
                      )}
                      {entry.foodType === "VEG" && (
                        <span className="text-xs" title="Veg">🟢</span>
                      )}
                      {(!entry.foodType || (entry.foodType !== "VEG" && entry.foodType !== "NON_VEG")) && (
                        <span className="text-xs text-muted-foreground" title="Other">⚪</span>
                      )}
                    </div>
                    {!item.priceOnRequest && <p className="text-xs font-semibold text-primary-text mt-1">{formatCurrency(entry.price, currency)}</p>}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quantity */}
          <div>
            <p className="text-sm font-semibold text-foreground mb-2">{t(lang, "Quantity", "परिमाण")}</p>
            <div className="flex items-center gap-4">
              <button
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-10 h-10 rounded-full border-2 border-border flex items-center justify-center hover:border-orange-400 transition-colors"
              >
                <Minus className="w-4 h-4 text-muted-foreground" />
              </button>
              <span className="text-xl font-bold w-8 text-center">{quantity}</span>
              <button
                onClick={() => setQuantity((q) => q + 1)}
                className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/90 transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Spice */}
          {item.hasSpicyOption && (
            <div>
              <p className="text-sm font-semibold text-foreground mb-2">{t(lang, "Spice Level", "पिरोको मात्रा")}</p>
              <div className="flex gap-3">
                {[
                  { value: false, label: t(lang, "🌿 Normal", "🌿 सामान्य") },
                  { value: true, label: t(lang, "🌶️ Spicy", "🌶️ पिरो") },
                ].map(({ value, label }) => (
                  <button
                    key={label}
                    onClick={() => setIsSpicy(value)}
                    className={`flex-1 py-2.5 rounded-xl border-2 text-sm font-medium transition-all ${
                      isSpicy === value
                        ? "border-orange-500 bg-muted text-primary-text"
                        : "border-border text-muted-foreground hover:border-border"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Notes */}
          {item.hasNoteOption && (
            <div>
              <p className="text-sm font-semibold text-foreground mb-2">{t(lang, "Special Instructions", "विशेष निर्देशन")}</p>
              <Textarea
                placeholder={t(lang, "e.g. Less spicy, extra chutney...", "जस्तै: कम पिरो, थप अचार...")}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                className="text-sm resize-none"
              />
            </div>
          )}

          {/* Add to Cart */}
          {!item.priceOnRequest && (
            <Button
              onClick={handleAdd}
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90 h-14 rounded-2xl text-base font-bold shadow-lg "
            >
              {t(lang, "Add to Cart", "कार्टमा थप्नुहोस्")} · {formatCurrency(total, currency)}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
