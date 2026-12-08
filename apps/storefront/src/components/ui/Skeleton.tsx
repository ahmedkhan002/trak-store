import React from 'react';

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`bg-[#ECEAE4] animate-pulse ${className}`}
    />
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="bg-white border border-black/10 p-4 space-y-3" aria-hidden="true">
      <Skeleton className="aspect-[4/3] w-full" />
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-3.5 w-full" />
      <Skeleton className="h-4 w-1/3" />
    </div>
  );
}
