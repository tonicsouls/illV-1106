import React, { useState, DragEvent } from 'react';
import { Icon } from './Icon';

interface DropZoneProps {
  onFilesDrop: (files: FileList) => void;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
}

export const DropZone: React.FC<DropZoneProps> = ({ onFilesDrop, children, className = '', disabled = false }) => {
  const [isDragActive, setIsDragActive] = useState(false);

  const handleDrag = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragActive(true);
    } else if (e.type === "dragleave") {
      setIsDragActive(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    setIsDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesDrop(e.dataTransfer.files);
    }
  };

  return (
    <div
      onDragEnter={handleDrag}
      onDragOver={handleDrag}
      onDragLeave={handleDrag}
      onDrop={handleDrop}
      className={`relative ${className}`}
    >
      {isDragActive && (
        <div className="absolute inset-0 bg-yellow-400/20 border-2 border-dashed border-yellow-400 rounded-md flex flex-col items-center justify-center pointer-events-none z-10">
            <Icon name="upload" className="w-8 h-8 text-yellow-300" />
            <p className="text-sm font-semibold text-yellow-300 mt-2">Drop files to upload</p>
        </div>
      )}
      {children}
    </div>
  );
};
