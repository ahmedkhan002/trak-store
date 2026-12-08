'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ShoppingBag } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { ProductDTO } from '@/lib/types';
import { useStore } from '@/components/StoreProvider';
import { Button } from '@/components/ui/Button';
import { ColorSwatch } from '@/components/ui/ColorSwatch';
import { Dialog } from '@/components/ui/Dialog';
import { Price } from '@/components/ui/Price';
import { SizeSelector } from '@/components/ui/SizeSelector';

export function QuickViewDialog({
  product,
  open,
  onClose,
}: {
  product: ProductDTO;
  open: boolean;
  onClose: () => void;
}) {
  const { addToCart } = useStore();
  const [detail, setDetail] = useState<ProductDTO>(product);
  const [loadingVariants, setLoadingVariants] = useState(false);

  useEffect(() => {
    setDetail(product);
    if (!open || (product.variants && product.variants.length > 0)) return;
    let active = true;
    setLoadingVariants(true);
    apiFetch<{ product: ProductDTO }>(`/products/${encodeURIComponent(product.slug)}`)
      .then((res) => {
        if (active && res.product) setDetail(res.product);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingVariants(false);
      });
    return () => {
      active = false;
    };
  }, [open, product]);

  const variants = useMemo(() => detail.variants || [], [detail.variants]);
  const colors = useMemo(() => {
    const map = new Map<string, { name: string; hex: string }>();
    for (const v of variants) {
      if (!map.has(v.colorName)) map.set(v.colorName, { name: v.colorName, hex: v.colorHex });
    }
    return Array.from(map.values());
  }, [variants]);

  const [selectedColor, setSelectedColor] = useState('');
  useEffect(() => {
    if (colors[0] && (!selectedColor || !colors.some((c) => c.name === selectedColor))) {
      setSelectedColor(colors[0].name);
    }
  }, [colors, selectedColor]);

  const colorVariants = useMemo(
    () => variants.filter((v) => v.colorName === selectedColor),
    [variants, selectedColor]
  );

  const [selectedSize, setSelectedSize] = useState<number | null>(null);
  useEffect(() => {
    const valid = colorVariants.find((v) => v.sizeEu === selectedSize && v.stock > 0);
    if (!valid) {
      const firstAvail = colorVariants.find((v) => v.stock > 0) || colorVariants[0];
      setSelectedSize(firstAvail?.sizeEu ?? null);
    }
  }, [colorVariants, selectedSize]);

  const activeVariant = colorVariants.find((v) => v.sizeEu === selectedSize) || null;
  const [adding, setAdding] = useState(false);

  const handleAdd = async () => {
    if (!activeVariant || activeVariant.stock <= 0 || adding) return;
    setAdding(true);
    try {
      await addToCart({
        productId: detail.id,
        slug: detail.slug,
        title: detail.title,
        image: detail.images[0] || '/images/editorial/hero-kinetic-asphalt.jpg',
        variantSku: activeVariant.sku,
        colorName: activeVariant.colorName,
        sizeEu: activeVariant.sizeEu,
        unitPricePaisa: detail.pricePaisa,
        quantity: 1,
        availableStock: activeVariant.stock,
      });
      onClose();
    } finally {
      setAdding(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={detail.title}
      maxWidthClass="max-w-2xl"
    >
      <div className="p-6 grid grid-cols-1 sm:grid-cols-12 gap-6">
        <div className="sm:col-span-5 relative aspect-[4/3] sm:aspect-square bg-[#ECEAE4] border border-black/10 overflow-hidden">
          <Image
            src={detail.images[0] || '/images/editorial/hero-kinetic-asphalt.jpg'}
            alt={detail.title}
            fill
            sizes="(max-width: 640px) 100vw, 260px"
            className="object-cover"
          />
        </div>

        <div className="sm:col-span-7 space-y-4">
          <div className="space-y-1">
            <p className="text-xs text-[#575A63]">{detail.subtitle}</p>
            <Price paisa={detail.pricePaisa} compareAtPaisa={detail.compareAtPricePaisa} size="lg" />
          </div>

          {loadingVariants ? (
            <div className="h-24 bg-[#ECEAE4] animate-pulse" />
          ) : (
            <>
              {colors.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#0E0F12]">Colorway: {selectedColor}</p>
                  <ColorSwatch
                    colors={colors}
                    selectedColor={selectedColor}
                    onSelect={setSelectedColor}
                  />
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#0E0F12]">Select Size (EU)</p>
                <SizeSelector
                  options={colorVariants}
                  selectedSize={selectedSize}
                  onSelect={setSelectedSize}
                />
              </div>
            </>
          )}

          <div className="pt-2 flex flex-col gap-2">
            <Button
              variant="primary"
              size="lg"
              fullWidth
              loading={adding}
              disabled={!activeVariant || activeVariant.stock <= 0}
              onClick={() => void handleAdd()}
            >
              <ShoppingBag className="w-4 h-4" />
              <span>
                {!activeVariant || activeVariant.stock <= 0 ? 'Out of Stock' : 'Add to Bag'}
              </span>
            </Button>
            <Link
              href={`/products/${detail.slug}`}
              onClick={onClose}
              className="min-h-10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#0E0F12] hover:underline"
            >
              <span>Inspect Full Exhibition Story & Specs</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
