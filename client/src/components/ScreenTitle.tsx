import { ReactNode } from "react";

export default function ScreenTitle({ children, detail }: { children: ReactNode; detail?: ReactNode }) {
  return (
    <div className="mb-6">
      <h2 className="ancha text-[1.75rem] leading-tight sm:text-4xl">{children}</h2>
      {detail && <div className="mt-2 max-w-prose text-suave">{detail}</div>}
    </div>
  );
}
