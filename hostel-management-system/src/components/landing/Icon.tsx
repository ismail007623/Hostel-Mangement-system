type IconProps = {
  /** File name in public/images/icons without extension, e.g. "dashboard" */
  name: string;
  size?: number;
  label?: string;
  className?: string;
  /** Render the icon in white (for dark backgrounds) */
  invert?: boolean;
};

/** Reusable landing-page icon. Icons live in public/images/icons/*.png */
export default function Icon({ name, size = 20, label, className = "", invert = false }: IconProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/images/icons/${name}.png`}
      alt={label ?? ""}
      aria-hidden={label ? undefined : true}
      width={size}
      height={size}
      className={className}
      style={{
        width: size,
        height: size,
        objectFit: "contain",
        flex: "none",
        ...(invert ? { filter: "brightness(0) invert(1)" } : {}),
      }}
    />
  );
}
