"use client";

import type { FieldCopy } from "../lib/packing/field-notice";
import { renderFieldNotice } from "../lib/packing/ui-field-notice-render";
import { useLanguage } from "./language";

export function FieldNoticeText({ message }: { message: FieldCopy }) {
  const language = useLanguage();
  return <>{renderFieldNotice(message, language)}</>;
}
