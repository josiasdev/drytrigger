import Image from "next/image";

type DryTriggerLogoProps = {
  variant?: "mark" | "lockup" | "full";
  size?: number;
  showNetworkTag?: boolean;
  networkLabel?: string;
  className?: string;
};

export default function DryTriggerLogo({
  variant = "lockup",
  size = 40,
  showNetworkTag = false,
  networkLabel = "Stellar Testnet",
  className = "",
}: DryTriggerLogoProps) {
  if (variant === "full") {
    return (
      <div className={`inline-flex items-center ${className}`}>
        <Image
          src="/images/drytrigger-logo.png"
          alt="DryTrigger"
          width={size}
          height={size}
          className="h-auto w-auto rounded-[18%]"
          style={{ width: size, height: "auto" }}
          priority
        />
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      <Image
        src="/images/drytrigger-mark.png"
        alt="DryTrigger"
        width={size}
        height={size}
        className="aspect-square shrink-0 rounded-[22%]"
        style={{ width: size, height: size }}
        priority
      />
      {variant === "lockup" && (
        <div className="flex items-center gap-3">
          <div className="leading-none">
            <span className="text-[1.55rem] font-semibold tracking-[-0.02em] text-[#F8FAFC]">
              Dry
            </span>
            <span className="text-[1.55rem] font-semibold tracking-[-0.02em] text-[#F39E10]">
              Trigger
            </span>
          </div>
          {showNetworkTag && (
            <span className="rounded-full border border-[#2A3A52] bg-[#111B2B] px-3 py-1 text-xs font-medium text-[#C7D2E0]">
              {networkLabel}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
