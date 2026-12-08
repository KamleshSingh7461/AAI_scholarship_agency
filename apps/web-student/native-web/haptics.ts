/** expo-haptics: browsers have no haptics (the app already skips them on web). */
const none = async (..._args: unknown[]) => undefined;
export const impactAsync = none;
export const selectionAsync = none;
export const notificationAsync = none;
export const ImpactFeedbackStyle = { Light: 'light', Medium: 'medium', Heavy: 'heavy' } as const;
export const NotificationFeedbackType = { Success: 'success', Error: 'error', Warning: 'warning' } as const;
