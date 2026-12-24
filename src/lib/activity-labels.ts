const ACTIONS: Record<string, string> = {
  restaurant_created: "Restaurant created",
  restaurant_updated: "Restaurant updated",
  restaurant_activated: "Restaurant activated",
  restaurant_deactivated: "Restaurant deactivated",
  restaurant_deleted: "Restaurant deleted",
  subscription_changed: "Subscription changed",
  plan_changed: "Plan changed",
  star_assigned: "Star status assigned",
  star_removed: "Star status removed",
  feature_changed: "Feature access changed",
  limit_changed: "Limits changed",
  bookings_enabled: "Bookings enabled",
  bookings_disabled: "Bookings disabled",
  password_reset: "Password reset",
  change_password: "Owner password changed",
  plan_updated: "Plan configuration updated",
  settings_updated: "Platform settings updated",
  subscription_auto_off: "Subscription auto-off",
  star_auto_off: "Star subscription auto-off",
};

export function actionLabel(action: string): string {
  return ACTIONS[action] ?? action;
}
