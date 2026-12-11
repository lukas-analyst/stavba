// ============================================================
// Shared types for the Project Management tab sub-components.
// ------------------------------------------------------------
// Extracted from `project-management-tab.tsx` so that each
// sub-component (ProjectInfoCard, PropertyMetadataCard,
// SharingSection, EnhancedAuditLog, DeleteProjectButton, QrCode)
// can import a single source-of-truth for cross-component types.
// Component-local constants (e.g. `INVITATION_STATUS_META`)
// stay inside their component files because they are only
// referenced there.
// ============================================================

import type { ProjectRole } from "@/lib/roles";

// ------------------------------------------------------------
// Attachments
// ------------------------------------------------------------

export type AttachmentCategory =
  | "study"
  | "documentation"
  | "map"
  | "kitchen_layout"
  | "bathroom_layout"
  | "electrical_layout"
  | "plumbing_waste"
  | "plumbing_water"
  | "data_layout"
  | "heating_layout"
  | "structural_report"
  | "survey"
  | "permit"
  | "energy_audit"
  | "fire_safety"
  | "warranty"
  | "photos"
  | "contracts"
  | "invoices"
  | "floor_composition"
  | "ceiling_composition"
  | "wall_composition"
  | "insulation"
  | "corners"
  | "terrace"
  | "roof"
  | "chimney"
  | "roof_penetrations"
  | "windows"
  | "doors"
  | "other";

export const ATTACHMENT_CATEGORIES: AttachmentCategory[] = [
  "study",
  "documentation",
  "map",
  "kitchen_layout",
  "bathroom_layout",
  "electrical_layout",
  "plumbing_waste",
  "plumbing_water",
  "data_layout",
  "heating_layout",
  "structural_report",
  "survey",
  "permit",
  "energy_audit",
  "fire_safety",
  "warranty",
  "photos",
  "contracts",
  "invoices",
  "floor_composition",
  "ceiling_composition",
  "wall_composition",
  "insulation",
  "corners",
  "terrace",
  "roof",
  "chimney",
  "roof_penetrations",
  "windows",
  "doors",
  "other",
];

// ------------------------------------------------------------
// Attachment types (classification above category)
// ------------------------------------------------------------
// A `type` is a higher-level grouping of attachments — e.g. all
// structural details fall under "technical", all photos under
// "visual", all contracts under "contractual". The type is auto-
// filled when the user picks a category (see CATEGORY_TYPE_MAP)
// but can still be changed manually in the dialog.

export type AttachmentType =
  | "technical"
  | "visual"
  | "project"
  | "contractual"
  | "organizational"
  | "other";

export const ATTACHMENT_TYPES: AttachmentType[] = [
  "technical",
  "visual",
  "project",
  "contractual",
  "organizational",
  "other",
];

// Category → default type mapping. Used by the attachment dialog to
// auto-fill the type when the user picks (or types) a category. Any
// custom / unknown category falls back to "other".
export const CATEGORY_TYPE_MAP: Record<string, AttachmentType> = {
  structural_report: "project",
  survey: "project",
  permit: "project",
  energy_audit: "project",
  fire_safety: "project",
  documentation: "project",
  study: "visual",
  map: "organizational",
  photos: "visual",
  kitchen_layout: "visual",
  bathroom_layout: "visual",
  contracts: "contractual",
  invoices: "contractual",
  warranty: "contractual",
  floor_composition: "technical",
  ceiling_composition: "technical",
  wall_composition: "technical",
  insulation: "technical",
  corners: "technical",
  terrace: "technical",
  roof: "technical",
  chimney: "technical",
  roof_penetrations: "technical",
  windows: "technical",
  doors: "technical",
  electrical_layout: "technical",
  plumbing_waste: "technical",
  plumbing_water: "technical",
  data_layout: "technical",
  heating_layout: "technical",
  other: "other",
};

// Tailwind classes for the colored type badge. Picked so that the
// badge matches the project's MD3 soft/strong color tokens — used by
// both the attachment dialog select option and the documents table.
export const ATTACHMENT_TYPE_COLORS: Record<string, string> = {
  technical: "bg-info-soft text-info-strong",
  visual: "bg-success-soft text-success-strong",
  project: "bg-primary/10 text-primary",
  contractual: "bg-warning-soft text-warning-strong",
  organizational: "bg-secondary text-secondary-foreground",
  other: "bg-muted text-muted-foreground",
};

// ------------------------------------------------------------
// Sharing & invitations
// ------------------------------------------------------------

// A single project member row returned by GET /api/projects/[id]/members.
// `Member` mirrors the API shape (not the same as ProjectMember from
// `@/lib/api` because the sidebar code currently expects the camelCase
// variant — kept here to preserve the existing runtime contract).
export type Member = {
  id: string;
  role: string;
  createdAt: string;
  updatedAt: string;
  user: { id: string; name: string | null; email: string; image: string | null };
};

// Full members endpoint payload — owner + members list.
export type MembersResponse = {
  owner: { id: string; name: string | null; email: string; image: string | null };
  members: Member[];
};

// Status of an invitation row. Drives both the badge color (looked up
// from `INVITATION_STATUS_META` in `sharing-section.tsx`) and the
// `invitationStatus.{status}` translation key.
export type InvitationStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "revoked"
  | "expired";

// Invitation row returned by GET /api/projects/[id]/invitations.
// Pending invitations can be revoked by the owner; accepted/rejected/
// expired/revoked ones are kept for history.
export type InvitationRow = {
  id: string;
  inviteeEmail: string;
  role: string;
  status: InvitationStatus;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
  updatedAt: string;
  invitedBy: { id: string; name: string | null; email: string };
};

// ------------------------------------------------------------
// Audit log
// ------------------------------------------------------------

// A single audit-log entry returned by GET /api/projects/[id]/audit.
// Used by `EnhancedAuditLog` (rendered in the audit section) and by
// `describeChange` (which converts it to a human-readable string).
export type AuditEntry = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  entityLabel: string | null;
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
  user: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  } | null;
};

// Helpers carried into `describeChange` so the function doesn't need
// to instantiate its own `useTranslations` (which is a hook and can
// only run inside a component). The parent `EnhancedAuditLog` builds
// these once per render and passes them down.
export type DescribeHelpers = {
  tDescribe: (key: string, params?: Record<string, string | number>) => string;
  tRoles: (key: string) => string;
  fieldLabel: (field: string) => string;
  entityLabel: (entityType: string) => string;
};

// ------------------------------------------------------------
// Project info / metadata
// ------------------------------------------------------------

// Owner/admin can edit project info + metadata; editors get a
// read-only view. This flag is passed down to `ProjectInfoCard`
// and `PropertyMetadataCard` from the parent `ProjectManagementTab`
// (which derives it from `userRole`).
export type EditableProps = {
  /** When true the component renders a read-only display (no inputs). */
  readOnly?: boolean;
};

// The `userRole` is needed so the read-only mode can render a
// correct role badge (Editor / Admin / Viewer) — it doesn't gate
// any permission, just drives the badge label.
export type RoleAwareProps = {
  userRole: ProjectRole;
};
