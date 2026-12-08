'use client';

import React, { useId, useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';

export interface FileDropzoneProps {
  onUploadFile: (file: File) => Promise<void>;
  disabled?: boolean;
  maxHint?: string;
  label?: string;
}

export function FileDropzone({
  onUploadFile,
  disabled = false,
  maxHint = 'PNG, JPG, or WebP',
  label = 'Upload image',
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || disabled) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        await onUploadFile(file);
      }
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void handleFiles(e.dataTransfer.files);
      }}
      className={`border border-dashed p-5 text-center transition-colors ${
        dragging
          ? 'border-[#0E0F12] bg-[#ECEAE4]'
          : 'border-[#C9C4B8] bg-[#F7F6F2]'
      } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
    >
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple
        disabled={disabled || uploading}
        onChange={(e) => void handleFiles(e.target.files)}
        className="sr-only"
      />
      <UploadCloud className="w-6 h-6 mx-auto text-[#575A63]" aria-hidden="true" />
      <p className="mt-2 text-xs font-semibold text-[#0E0F12]">
        {uploading ? 'Uploading media...' : label}
      </p>
      <p className="mt-1 text-[11px] text-[#575A63]">{maxHint}</p>
      <button
        type="button"
        disabled={disabled || uploading}
        onClick={() => inputRef.current?.click()}
        className="mt-3 min-h-9 px-3.5 bg-white border border-[#E2DFD7] text-xs font-semibold text-[#0E0F12] hover:bg-[#ECEAE4] disabled:cursor-not-allowed"
      >
        Choose File
      </button>
    </div>
  );
}
