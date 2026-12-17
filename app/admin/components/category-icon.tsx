"use client";

import React from "react";
import {
  Activity,
  Battery,
  BatteryCharging,
  BatteryFull,
  Bike,
  Bolt,
  BookOpen,
  Briefcase,
  Cable,
  Car,
  CircuitBoard,
  Coffee,
  Cog,
  Cpu,
  Factory,
  Folder,
  Gauge,
  Hammer,
  Headphones,
  Home,
  Lamp,
  LampDesk,
  Layers,
  LayoutGrid,
  Lightbulb,
  Package,
  PenTool,
  Plug,
  PlugZap,
  Power,
  Server,
  Shield,
  ShoppingBag,
  Smartphone,
  Sun,
  Tag,
  ToggleRight,
  Utensils,
  Watch,
  Wrench,
  Zap,
  Backpack,
} from "lucide-react";

const ICON_COMPONENTS: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number }>> = {
  Activity,
  Backpack,
  Battery,
  BatteryCharging,
  BatteryFull,
  Bike,
  Bolt,
  BookOpen,
  Briefcase,
  Cable,
  Car,
  CircuitBoard,
  Coffee,
  Cog,
  Cpu,
  Factory,
  Folder,
  Gauge,
  Hammer,
  Headphones,
  Home,
  Lamp,
  LampDesk,
  Layers,
  LayoutGrid,
  Lightbulb,
  Package,
  PenTool,
  Plug,
  PlugZap,
  Power,
  Server,
  Shield,
  ShoppingBag,
  Smartphone,
  Sun,
  Tag,
  ToggleRight,
  Utensils,
  Watch,
  Wrench,
  Zap,
};

export const LUCIDE_ICON_NAMES = Object.keys(ICON_COMPONENTS);

export function CategoryIconBadge({
  icon,
  alt = "",
  size = 22,
  imageBaseUrl = "",
}: {
  icon?: string | null;
  alt?: string;
  size?: number;
  imageBaseUrl?: string;
}) {
  if (icon && (icon.startsWith("categories/") || icon.startsWith("http") || icon.startsWith("/"))) {
    const src =
      icon.startsWith("http") || icon.startsWith("/")
        ? icon
        : imageBaseUrl
          ? `${imageBaseUrl.replace(/\/+$/, "")}/${icon.replace(/^\/+/, "")}`
          : `/${icon.replace(/^\/+/, "")}`;
    return (
      <img
        src={src}
        alt={alt}
        width={size}
        height={size}
        style={{ width: size, height: size, objectFit: "contain", borderRadius: 4 }}
      />
    );
  }

  const IconComp = (icon && ICON_COMPONENTS[icon]) || Package;
  return <IconComp size={size} strokeWidth={1.75} aria-hidden="true" />;
}
