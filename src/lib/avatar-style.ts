/** Pick the higher contrast text for a user-selected sRGB avatar colour. */
export function avatarStyle(value?: string | null) {
  const backgroundColor = value && /^#[0-9a-f]{6}$/i.test(value) ? value : "#73b7ff";
  const channel = (offset: number) => {
    const s = parseInt(backgroundColor.slice(offset, offset + 2), 16) / 255;
    return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
  };
  const luminance = .2126 * channel(1) + .7152 * channel(3) + .0722 * channel(5);
  const whiteContrast = 1.05 / (luminance + .05);
  const blackContrast = (luminance + .05) / .05;
  return { backgroundColor, color: blackContrast > whiteContrast ? "#000" : "#fff" };
}
