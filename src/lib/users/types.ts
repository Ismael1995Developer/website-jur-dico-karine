export interface UserListItemDTO {
  id: number;
  kind: "HUMAN" | "AI";
  name: string;
  email: string;
  jobRoleId: number | null;
  jobRoleName: string | null;
  primaryDepartmentName: string | null;
  managerName: string | null;
  status: string;
  bookable: boolean;
  hasCustomPermissions: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface PendingItemsSummary {
  actions: number;
  processes: number;
  deadlines: number;
  hearings: number;
  agreements: number;
  attendances: number;
}

export interface UserDetailDTO {
  id: number;
  kind: "HUMAN" | "AI";
  name: string;
  email: string;
  phone: string | null;
  status: string;
  bookable: boolean;
  adminNotes: string | null;
  jobRoleId: number | null;
  jobRoleName: string | null;
  primaryDepartmentId: number | null;
  primaryDepartmentName: string | null;
  additionalDepartmentIds: number[];
  managerId: number | null;
  managerName: string | null;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  postCount: number;
  /** resource:action -> {granted, scope, isOverride} — já resolvido (template
   * + overrides), pronto para a matriz de permissões. */
  permissions: Record<
    string,
    { granted: boolean; scope: string; isOverride: boolean }
  >;
  pendingItems: PendingItemsSummary;
}

export interface DesiredPermissionGrant {
  resource: string;
  action: string;
  granted: boolean;
  scope: string;
}
