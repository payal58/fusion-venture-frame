import { FounderLayoutClient } from '@/components/FounderLayoutClient';

export default function FounderLayout({ children }: { children: React.ReactNode }) {
  return <FounderLayoutClient>{children}</FounderLayoutClient>;
}
