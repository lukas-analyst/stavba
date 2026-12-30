"use client";

import {
  ExternalLink as ExternalLinkIcon,
  MapPin,
  FileText,
  Compass,
  UtensilsCrossed,
  Bath,
  Zap,
  Pipette,
  Droplets,
  Network,
  Thermometer,
  Paperclip,
  Building2,
  FileCheck,
  Gauge,
  Flame,
  ShieldCheck,
  Camera,
  FileSignature,
  Receipt,
  Layers,
  SquareStack,
  BrickWall,
  Shield,
  CornerDownRight,
  Sun,
  Home,
  Wind,
  CircleDot,
  RectangleHorizontal,
  DoorOpen,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";

// ============================================================
// ExternalLinkButton — unified "pretty link" component
// ------------------------------------------------------------
// Renders an icon + label as a clickable external link.
// Used for:
//   - Project studyUrl / documentationUrl / mapUrl (Správa projektu)
//   - Dashboard quick-link buttons
//
// The `type` prop controls which icon + i18n label is used.
// If `label` is provided explicitly, it overrides the i18n label.
// ============================================================

type LinkType =
  | "study" | "documentation" | "map" | "custom"
  | "kitchen_layout" | "bathroom_layout" | "electrical_layout"
  | "plumbing_waste" | "plumbing_water" | "data_layout"
  | "heating_layout" | "other"
  | "structural_report" | "survey" | "permit" | "energy_audit"
  | "fire_safety" | "warranty" | "photos" | "contracts"
  | "invoices" | "floor_composition" | "ceiling_composition"
  | "wall_composition" | "insulation" | "corners" | "terrace"
  | "roof" | "chimney" | "roof_penetrations" | "windows" | "doors";

const ICON_MAP: Record<string, typeof ExternalLinkIcon> = {
  study: Compass,
  documentation: FileText,
  map: MapPin,
  kitchen_layout: UtensilsCrossed,
  bathroom_layout: Bath,
  electrical_layout: Zap,
  plumbing_waste: Pipette,
  plumbing_water: Droplets,
  data_layout: Network,
  heating_layout: Thermometer,
  other: Paperclip,
  custom: ExternalLinkIcon,
  structural_report: Building2,
  survey: MapPin,
  permit: FileCheck,
  energy_audit: Gauge,
  fire_safety: Flame,
  warranty: ShieldCheck,
  photos: Camera,
  contracts: FileSignature,
  invoices: Receipt,
  floor_composition: Layers,
  ceiling_composition: SquareStack,
  wall_composition: BrickWall,
  insulation: Shield,
  corners: CornerDownRight,
  terrace: Sun,
  roof: Home,
  chimney: Wind,
  roof_penetrations: CircleDot,
  windows: RectangleHorizontal,
  doors: DoorOpen,
};

// Maps LinkType → i18n key. Attachment categories use identity keys
// (`common.attachments.categories.<type>` exists for every non-custom type);
// `custom` has no i18n label (explicit `label` prop is required).
const I18N_KEY_MAP: Record<LinkType, string | null> = {
  study: "studyUrl",
  documentation: "documentationUrl",
  map: "mapUrl",
  kitchen_layout: "kitchen_layout",
  bathroom_layout: "bathroom_layout",
  electrical_layout: "electrical_layout",
  plumbing_waste: "plumbing_waste",
  plumbing_water: "plumbing_water",
  data_layout: "data_layout",
  heating_layout: "heating_layout",
  other: "other",
  custom: null,
  structural_report: "structural_report",
  survey: "survey",
  permit: "permit",
  energy_audit: "energy_audit",
  fire_safety: "fire_safety",
  warranty: "warranty",
  photos: "photos",
  contracts: "contracts",
  invoices: "invoices",
  floor_composition: "floor_composition",
  ceiling_composition: "ceiling_composition",
  wall_composition: "wall_composition",
  insulation: "insulation",
  corners: "corners",
  terrace: "terrace",
  roof: "roof",
  chimney: "chimney",
  roof_penetrations: "roof_penetrations",
  windows: "windows",
  doors: "doors",
};

export function ExternalLinkButton({
  href,
  type = "custom",
  label,
  className,
  size = "sm",
}: {
  href: string;
  type?: LinkType;
  label?: string;
  className?: string;
  size?: "xs" | "sm" | "md";
}) {
  const t = useTranslations("common.links");
  const tAttachments = useTranslations("common.attachments.categories");

  // Fallback to Paperclip for any unknown/custom category — prevents
  // React error #130 (element type is invalid: got undefined) when
  // the attachment has a custom category not in ICON_MAP.
  const Icon = ICON_MAP[type] ?? Paperclip;
  const i18nKey = I18N_KEY_MAP[type];

  // For study/documentation/map, use common.links.*
  // For attachment categories, use common.attachments.categories.*
  const displayLabel = label ?? (i18nKey === null
    ? undefined
    : type === "study" || type === "documentation" || type === "map"
      ? t(i18nKey as "studyUrl" | "documentationUrl" | "mapUrl")
      : tAttachments(type as "kitchen_layout" | "bathroom_layout" | "electrical_layout" | "plumbing_waste" | "plumbing_water" | "data_layout" | "heating_layout" | "other"));

  const sizeClasses = {
    xs: "h-7 px-2 type-label gap-1",
    sm: "h-8 px-2.5 type-label gap-1.5",
    md: "h-9 px-3 type-body gap-1.5",
  }[size];

  const iconSize = size === "xs" ? "h-3 w-3" : "h-3.5 w-3.5";

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex items-center rounded-full border border-outline-variant bg-surface-container-low font-medium text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface",
        sizeClasses,
        className,
      )}
    >
      <Icon className={iconSize} />
      {displayLabel && <span className="truncate max-w-[180px]">{displayLabel}</span>}
    </a>
  );
}

// ============================================================
// Helper: build map URL with priority
// ------------------------------------------------------------
// Priority:
//   1. mapUrl (custom URL) — if set, use as-is
//   2. fullAddress — Google Maps search URL
//   3. address — Google Maps search URL
// Returns null if none are available.
// ============================================================

export function buildMapUrl(opts: {
  mapUrl?: string | null;
  fullAddress?: string | null;
  address?: string | null;
}): string | null {
  const { mapUrl, fullAddress, address } = opts;
  // 1. Custom mapUrl takes priority
  if (mapUrl && mapUrl.trim()) return mapUrl.trim();
  // 2. fullAddress → Google Maps search
  const query = fullAddress?.trim() || address?.trim();
  if (!query) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
