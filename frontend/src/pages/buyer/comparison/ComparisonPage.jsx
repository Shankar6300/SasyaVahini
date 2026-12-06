import React from 'react';
import { useSearchParams } from 'react-router-dom';
import CompareListingsModal from '@/components/buyer/comparison/CompareListingsModal';

/**
 * ComparisonPage (Version 2 — Phase 2)
 * Dedicated /buyer/compare route rendering the Two-Listing Logistics-Aware Comparison Engine inline.
 */
export default function ComparisonPage() {
  const [searchParams] = useSearchParams();
  const urlItems = searchParams.get('items')
    ? searchParams.get('items').split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  return <CompareListingsModal inline urlIds={urlItems} />;
}
