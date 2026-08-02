interface AdaptiveLogoProps {
  size?: string;
  className?: string;
}

import mijeduLogo from '@/assets/mijedu-logo.webp';

const AdaptiveLogo = ({ size = 'w-10 h-10', className = '' }: AdaptiveLogoProps) => {
  return (
    <div className={`${size} rounded-full bg-background flex items-center justify-center overflow-hidden ${className}`}>
      <img
        src={mijeduLogo}
        alt="Mijedu logo"
        className="w-full h-full object-cover"
      />
    </div>
  );
};

export default AdaptiveLogo;
