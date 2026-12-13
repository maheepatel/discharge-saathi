"use client";

import { Icon } from "@/app/components/icons";
import { Button } from "@/app/components/ui";

export function PrintButton() {
  return (
    <Button onClick={() => window.print()} className="print:hidden">
      <Icon.File size={18} /> Print handover
    </Button>
  );
}
