"use client";

import ConditionalLayout from "@/components/ConditionalLayout";

interface ConditionalLayoutWrapperProps {
  children: React.ReactNode;
}

export default function ConditionalLayoutWrapper({
  children,
}: ConditionalLayoutWrapperProps) {
  return <ConditionalLayout>{children}</ConditionalLayout>;
}
