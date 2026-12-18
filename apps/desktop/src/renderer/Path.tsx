/**
 * A path or file name, always left to right and isolated from the text around it, as Windows
 * Explorer shows it, even in Arabic (BR-UI-06).
 */
export function Path({ children, className = 'path' }: { children: string; className?: string }) {
  return (
    <bdi dir="ltr" className={className}>
      {children}
    </bdi>
  );
}
