/** A company's first letter on a colour that is always the same for that company. */
export function Avatar({ name, large }: { name: string; large?: boolean }) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.codePointAt(0)!) % 360;
  const initial = [...name.trim()][0]?.toUpperCase() ?? "";
  return (
    <span
      className={large ? "avatar large" : "avatar"}
      style={{ "--hue": hash } as React.CSSProperties}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}
