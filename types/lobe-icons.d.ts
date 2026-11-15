declare module "@lobehub/icons/es/*" {
  import type { ComponentType, CSSProperties } from "react";

  type Icon = ComponentType<{ size?: number | string; style?: CSSProperties }> & {
    Color?: ComponentType<{ size?: number | string; style?: CSSProperties }>;
    colorPrimary?: string;
  };

  const icon: Icon;
  export default icon;
}
