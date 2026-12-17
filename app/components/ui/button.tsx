"use client";

import React from "react";
import Link from "next/link";

export type ButtonVariant = "primary" | "secondary" | "text";
export type ButtonSize = 32 | 40 | 48;

type BaseProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children: React.ReactNode;
};

type ActionButtonProps = BaseProps &
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    href?: undefined;
  };

type LinkButtonProps = BaseProps & {
  href: string;
  "aria-label"?: string;
  title?: string;
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
};

export function Button(props: ActionButtonProps | LinkButtonProps) {
  const { variant = "primary", size = 40, className = "", children } = props;
  const cls = `fs-btn fs-btn-${variant} fs-btn-${size} ${className}`.trim();

  if ("href" in props && typeof props.href === "string") {
    return (
      <Link
        href={props.href}
        className={cls}
        aria-label={props["aria-label"]}
        title={props.title}
        onClick={props.onClick}
      >
        {children}
      </Link>
    );
  }

  const { variant: _v, size: _s, className: _c, children: _ch, type = "button", ...rest } =
    props as ActionButtonProps;
  void _v;
  void _s;
  void _c;
  void _ch;

  return (
    <button type={type} className={cls} {...rest}>
      {children}
    </button>
  );
}
