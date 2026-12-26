import type { ProductAudience } from '@/data/products';

const audienceNames: Record<ProductAudience, string> = {
  men: 'For Men',
  women: 'For Women',
  unisex: 'Unisex',
};

export default function AudienceBadge({ audience, className = '' }: { audience: ProductAudience; className?: string }) {
  const label = audienceNames[audience];
  return (
    <span
      className={`audience-symbol-badge audience-symbol-badge-${audience} inline-flex h-10 min-w-10 items-center justify-center rounded-full px-2 text-2xl font-black leading-none shadow-sm ${className}`}
      role="img"
      aria-label={label}
      title={label}
    >
      {audience === 'men' ? '♂' : audience === 'women' ? '♀' : <><span className="audience-symbol-men">♂</span><span aria-hidden="true" className="mx-0.5 text-sm">·</span><span className="audience-symbol-women">♀</span></>}
    </span>
  );
}
