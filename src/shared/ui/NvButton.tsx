import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router";
import { cx } from "@/shared/lib/cx";
import s from "./nvButton.module.css";

export type NvButtonVariant = "primary" | "sun" | "soft" | "line";
export type NvButtonSize = "sm" | "md" | "lg";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: NvButtonVariant;
  size?: NvButtonSize;
  block?: boolean;
};

export function NvButton({ variant = "primary", size = "md", block, className, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={cx(s.btn, s[variant], s[size], block && s.block, className)}
      {...rest}
    />
  );
}

type LinkButtonProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  to: string;
  variant?: NvButtonVariant;
  size?: NvButtonSize;
  block?: boolean;
  children: ReactNode;
};

export function NvLinkButton({ to, variant = "primary", size = "md", block, className, children, ...rest }: LinkButtonProps) {
  return (
    <Link to={to} className={cx(s.btn, s[variant], s[size], block && s.block, className)} {...rest}>
      {children}
    </Link>
  );
}
