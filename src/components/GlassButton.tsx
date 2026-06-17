import { ReactNode } from "react";

interface GlassButtonProps {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit" | "reset";
  className?: string;
  variant?: "primary" | "secondary" | "danger" | "success" | "warning";
  disabled?: boolean;
}

export default function GlassButton({
  children,
  onClick,
  type = "button",
  className = "",
  variant = "primary",
  disabled = false,
}: GlassButtonProps) {
  const baseStyle = "relative px-5 py-3 rounded-2xl font-semibold text-sm transition-all duration-300 active:scale-95 flex items-center justify-center gap-2 select-none cursor-pointer overflow-hidden";
  
  const variants = {
    primary: "bg-gray-900 hover:bg-gray-800 text-white shadow-sm border border-transparent focus:ring-2 focus:ring-gray-900 focus:ring-offset-1",
    secondary: "bg-white/60 hover:bg-white/85 text-gray-700 border border-white/50 backdrop-blur-md shadow-sm",
    danger: "bg-rose-50/70 hover:bg-rose-100/80 text-rose-600 border border-rose-200/50 backdrop-blur-md",
    success: "bg-emerald-50/75 hover:bg-emerald-100/80 text-emerald-600 border border-emerald-200/50 backdrop-blur-md",
    warning: "bg-amber-50/75 hover:bg-amber-100/80 text-amber-600 border border-amber-200/50 backdrop-blur-sm",
  };

  const isDisabled = disabled ? "opacity-50 cursor-not-allowed scale-100 pointer-events-none" : "";

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`${baseStyle} ${variants[variant]} ${isDisabled} ${className}`}
    >
      {/* Glossy linear overlay reflection */}
      <span className="absolute inset-0 w-full h-[50%] bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
      {children}
    </button>
  );
}
