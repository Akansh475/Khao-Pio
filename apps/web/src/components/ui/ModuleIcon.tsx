import { Compass, ShoppingBag, Sparkles, Wallet } from 'lucide-react';
import type { ModuleId } from '@squadchoice/shared';

interface ModuleIconProps {
  moduleId: ModuleId;
  size?: number;
}

export function ModuleIcon({ moduleId, size = 20 }: ModuleIconProps) {
  switch (moduleId) {
    case 'squad-dine':
      return <Compass size={size} aria-hidden="true" />;
    case 'squad-order':
      return <ShoppingBag size={size} aria-hidden="true" />;
    case 'squad-ai':
      return <Sparkles size={size} aria-hidden="true" />;
    case 'squad-pay':
      return <Wallet size={size} aria-hidden="true" />;
  }
}
