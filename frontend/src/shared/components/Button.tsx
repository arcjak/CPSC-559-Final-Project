import type { ButtonHTMLAttributes } from "react";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary";
}
export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonProps) {
  return <button className={`button ${variant} ${className}`} {...props} />;
}
