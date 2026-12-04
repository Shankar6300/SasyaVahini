import React from 'react';
import { Leaf, ShieldCheck, TrendingUp, Truck, Users } from 'lucide-react';

export default function BrandPanel({ variant = 'buyer' }) {
  const isLogistics = variant === 'logistics';
  const features = isLogistics
    ? [
        { icon: <ShieldCheck size={18} />, text: 'Verified drivers and vehicles for trusted deliveries' },
        { icon: <TrendingUp size={18} />, text: 'Clear trip distance, ETA, and agreed driver payouts' },
        { icon: <Truck size={18} />, text: 'Live route tracking from farm pickup to buyer delivery' },
        { icon: <Users size={18} />, text: 'One portal for independent drivers and fleet operators' },
      ]
    : [
        { icon: <ShieldCheck size={18} />, text: 'Verified farmers and FPOs with quality-graded produce' },
        { icon: <TrendingUp size={18} />, text: 'Transparent, fair pricing without unnecessary intermediaries' },
        { icon: <Truck size={18} />, text: 'Route-optimized delivery with real-time tracking' },
        { icon: <Users size={18} />, text: 'Direct connections to Farmer Producer Organizations' },
      ];

  return (
    <div className="buyer-auth-left">
      <div className="buyer-brand-decoration" />
      <div className="buyer-brand-content">
        <div className="buyer-brand-logo">
          <div className="buyer-brand-logo-icon">
            <Leaf size={22} />
          </div>
          <span className="buyer-brand-logo-text">SasyaVahini</span>
        </div>
        
        <h1 className="buyer-brand-heading">
          {isLogistics ? <>Reliable routes.<br />Fresh deliveries.</> : <>Fresh produce.<br />Fair connections.</>}
        </h1>
        
        <p className="buyer-brand-tagline">
          {isLogistics
            ? 'Move produce from farm gate to buyer with dependable dispatch, clear trip details, and live tracking.'
            : 'Discover agricultural produce directly from farmers and FPOs, with transparent pricing and convenient delivery.'}
        </p>
        
        <ul className="buyer-brand-features">
          {features.map((feature) => (
            <li className="buyer-brand-feature" key={feature.text}>
              <span className="buyer-brand-feature-icon">{feature.icon}</span>
              <span>{feature.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
