import type { Metadata } from 'next';
import CategoryLandingPage from '@/components/shop/CategoryLandingPage';

export const metadata: Metadata = {
  title: 'Accessories — Exousia & Co.',
  description: 'Shop fragrance accessories and everyday essentials from Exousia & Co.',
};

export default function AccessoriesPage() {
  return <CategoryLandingPage category="accessories" />;
}
