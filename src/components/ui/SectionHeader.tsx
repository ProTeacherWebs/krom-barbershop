import { cn } from "@/lib/utils";

interface SectionHeaderProps {
  index: string;
  eyebrow: string;
  title: React.ReactNode;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function SectionHeader({
  index,
  eyebrow,
  title,
  description,
  action,
  className,
}: SectionHeaderProps) {
  return (
    <div
      className={cn(
        "border-b border-white/[0.1] pb-8 md:pb-10 mb-10 md:mb-14",
        className
      )}
    >
      <div className="flex items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.22em] text-[#9A968E]">
          <span className="text-[#C9A96E]">{index}</span>
          <span className="h-px w-8 bg-white/15" />
          <span>{eyebrow}</span>
        </div>
        <span className="hidden sm:inline-block font-mono text-[10px] uppercase tracking-[0.2em] text-white/30">
          KROM · STOLESHNIKOV
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
        <div className="lg:col-span-7">
          <h2 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-normal tracking-[-0.02em] leading-[1.02] text-[#F3EFE6]">
            {title}
          </h2>
        </div>

        <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col items-start lg:items-end justify-between gap-5">
          {description ? (
            <p className="text-sm sm:text-[15px] leading-relaxed text-[#9A968E] lg:text-right max-w-md">
              {description}
            </p>
          ) : null}
          {action ? <div>{action}</div> : null}
        </div>
      </div>
    </div>
  );
}
