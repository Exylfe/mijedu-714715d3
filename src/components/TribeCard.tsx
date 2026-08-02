import { motion } from 'framer-motion';
import { GraduationCap, Mic, Users, ChevronRight } from 'lucide-react';
import VerifiedBadge from '@/components/VerifiedBadge';
import { EASE } from '@/lib/motion';

export interface Tribe {
  id: string;
  name: string;
  type: 'college' | 'media';
  members?: number;
  description?: string;
  is_verified?: boolean;
}

interface TribeCardProps {
  tribe: Tribe;
  index: number;
  onClick: (tribe: Tribe) => void;
}

const TribeCard = ({ tribe, index, onClick }: TribeCardProps) => {
  const isCollege = tribe.type === 'college';
  const Icon = isCollege ? GraduationCap : Mic;

  return (
    <motion.button
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ delay: index * 0.06, duration: 0.4, ease: EASE }}
      whileHover={{ scale: 1.02, y: -4 }}
      whileTap={{ scale: 0.98 }}
      onClick={() => onClick(tribe)}
      className="group relative w-full p-4 gradient-border rounded-2xl overflow-hidden text-left transition-all duration-300 hover:glow-combined hover:shadow-xl hover:shadow-primary/10"
    >
      {/* Shimmer effect on hover */}
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 animate-shimmer" />

      {/* Content */}
      <div className="relative z-10 flex items-start gap-4">
        {/* Icon container */}
        <div className={`
          flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center border border-border/40
          ${isCollege 
            ? 'bg-gradient-to-br from-neon-purple/20 to-neon-purple/5' 
            : 'bg-gradient-to-br from-neon-pink/20 to-neon-pink/5'
          }
        `}>
          <Icon className={`w-6 h-6 ${isCollege ? 'text-neon-purple' : 'text-neon-pink'}`} />
        </div>

        {/* Text content */}
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-foreground text-base group-hover:gradient-text transition-all duration-300 flex items-start gap-1.5">
            <span className="menu-label flex-1">{tribe.name}</span>
            {tribe.is_verified && <VerifiedBadge size="sm" />}
          </h3>
          {tribe.description && (
            <p className="mt-1 text-sm text-muted-foreground line-clamp-1">
              {tribe.description}
            </p>
          )}
          {tribe.members && (
            <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Users className="w-3.5 h-3.5" />
              <span>{tribe.members.toLocaleString()} members</span>
            </div>
          )}
        </div>

        {/* Arrow indicator */}
        <div className="flex-shrink-0 self-center opacity-0 group-hover:opacity-100 transition-all duration-300 group-hover:translate-x-0.5">
          <ChevronRight className="w-5 h-5 text-primary" />
        </div>
      </div>

      {/* Type badge */}
      <div className={`
        absolute top-3 right-3 px-2 py-0.5 rounded-full text-[10px] font-medium uppercase tracking-wider
        ${isCollege 
          ? 'bg-neon-purple/10 text-neon-purple' 
          : 'bg-neon-pink/10 text-neon-pink'
        }
      `}>
        {isCollege ? 'College' : 'Hub'}
      </div>
    </motion.button>
  );
};

export default TribeCard;
