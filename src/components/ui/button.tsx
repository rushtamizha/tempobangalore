import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[var(--ctl-r)] [font-weight:var(--btn-fw)] transition-[background-color,border-color,box-shadow,transform,color] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-brand-500 text-white hover:bg-brand-600",
        secondary: "bg-brand-50 text-brand-700 hover:bg-brand-100",
        outline: "border border-line bg-white text-ink hover:border-brand-300 hover:bg-brand-50/50",
        ghost: "text-ink hover:bg-surface",
        danger: "bg-red-600 text-white hover:bg-red-700",
        // Delete, remove, cancel or decline on a page. The solid `danger` stays for the final "yes" in a confirm step.
        "danger-soft": "border border-red-200 bg-red-50 text-red-700 hover:border-red-300 hover:bg-red-100",
        "danger-ghost": "text-red-600 hover:bg-red-50 hover:text-red-700",
        // WhatsApp and other go-ahead actions that are not the main button on the screen.
        success: "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-300 hover:bg-emerald-100",
        link: "text-brand-600 underline-offset-4 hover:underline px-0",
      },
      size: { sm: "h-9 px-3 text-sm", md: "h-[var(--btn-h)] px-5 text-sm", lg: "h-13 px-6 text-base", icon: "size-10" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild, loading, children, disabled, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
        {asChild ? children : (
          <>
            {loading && <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />}
            {children}
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = "Button";
