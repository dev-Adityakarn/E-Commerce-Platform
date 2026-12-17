export const PERMISSIONS = Object.freeze({
  MANAGE_CATEGORIES: "manage_categories",
  MANAGE_HOME_GROUPS: "manage_home_groups",
  MANAGE_ALL_PRODUCTS: "manage_all_products",
  MANAGE_OWN_PRODUCTS: "manage_own_products",
  APPROVE_PRODUCTS: "approve_products",
  MANAGE_BRANDS: "manage_brands",
  MANAGE_SEARCH_SETTINGS: "manage_search_settings",
  MANAGE_BANNERS_STRIP: "manage_banners_strip",
  MANAGE_USERS_ROLES: "manage_users_roles",
  VIEW_ACTIVITY_LOG: "view_activity_log",
});

export const ALL_PERMISSION_CODES = Object.values(PERMISSIONS);

export const PERMISSION_LABELS = Object.freeze({
  manage_categories: "Manage categories",
  manage_home_groups: "Manage home page groups",
  manage_all_products: "Manage all products",
  manage_own_products: "Manage own products",
  approve_products: "Approve or reject products",
  manage_brands: "Manage brands",
  manage_search_settings: "Manage search settings",
  manage_banners_strip: "Manage banners and category strip",
  manage_users_roles: "Manage users and roles",
  view_activity_log: "View activity log",
});
