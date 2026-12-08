'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Dialog } from '@/components/ui/Dialog';

export function ProductImageZoom({
  open,
  onClose,
  images,
  activeIndex,
  onChangeIndex,
  title,
}: {
  open: boolean;
  onClose: () => void;
  images: string[];
  activeIndex: number;
  onChangeIndex: (idx: number) => void;
  title: string;
}) {
  const [origin, setOrigin] = useState({ x: 50, y: 50 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    setOrigin({ x, y });
  };

  const currentSrc = images[activeIndex] || images[0] || '/images/editorial/hero-kinetic-asphalt.jpg';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`${title} — High-Resolution Inspection`}
      maxWidthClass="max-w-4xl"
    >
      <div className="p-4 md:p-6 space-y-4 bg-[#F7F6F2]">
        <div
          onMouseMove={handleMouseMove}
          className="relative aspect-[4/3] w-full bg-[#ECEAE4] border border-black/10 overflow-hidden cursor-crosshair"
        >
          <Image
            src={currentSrc}
            alt={`${title} zoomed view ${activeIndex + 1}`}
            fill
            sizes="(max-width: 1024px) 100vw, 896px"
            className="object-cover transition-transform duration-150 hover:scale-150"
            style={{ transformOrigin: `${origin.x}% ${origin.y}%` }}
          />
          {images.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous angle"
                onClick={() => onChangeIndex((activeIndex - 1 + images.length) % images.length)}
                className="absolute left-3 top-1/2 -translate-y-1/2 min-w-11 min-h-11 bg-white/90 border border-black/15 inline-flex items-center justify-center hover:bg-white"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next angle"
                onClick={() => onChangeIndex((activeIndex + 1) % images.length)}
                className="absolute right-3 top-1/2 -translate-y-1/2 min-w-11 min-h-11 bg-white/90 border border-black/15 inline-flex items-center justify-center hover:bg-white"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center justify-between text-xs text-[#575A63]">
          <span>Hover or move pointer across image to inspect stitching & materials</span>
          <span className="font-mono tabular-nums">
            Angle {activeIndex + 1} / {images.length}
          </span>
        </div>
      </div>
    </Dialog>
  );
}
