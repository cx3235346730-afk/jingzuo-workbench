import Image from "next/image";

export function StudioBrandMark({ className }: { className?: string }) {
  return <Image className={className} src="/brand/internal-workbench-mark.svg" width={40} height={40} alt="" aria-hidden="true" priority />;
}
