import { AppIcon, type IconName } from "./app-icon";

export type IllustratedIconName = IconName;

/** Decorative, always paired with a text label. */
export function IllustratedIcon({ name, size = 40 }: { name: IllustratedIconName; size?: 28 | 32 | 40 | 48 | 56 }) {
  return <AppIcon name={name} size={size} />;
}
