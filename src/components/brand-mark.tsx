import Image from "next/image";

/** Decorative beside the product name. Keep the same mark on sign-in and in the shell. */
export function BrandMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <Image className={className} src="/icons/tohyee-192.png" alt="" aria-hidden="true"
      width={size} height={size} unoptimized />
  );
}

