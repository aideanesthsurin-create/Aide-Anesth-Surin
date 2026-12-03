import { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  className?: string;
}

export function AnimatedNumber({
  value,
  decimals = 0,
  className = '',
}: AnimatedNumberProps) {
  const prefersReduced = useReducedMotion();
  const [displayVal, setDisplayVal] = useState<number>(value);

  useEffect(() => {
    if (prefersReduced) {
      setDisplayVal(value);
      return;
    }

    const startVal = displayVal;
    const diff = value - startVal;
    if (Math.abs(diff) < 0.001) {
      setDisplayVal(value);
      return;
    }

    const duration = 520;
    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      // Cubic ease-out settling
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayVal(startVal + diff * eased);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        setDisplayVal(value);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [value, prefersReduced]);

  const formatted =
    decimals > 0
      ? displayVal.toFixed(decimals)
      : Math.round(displayVal).toLocaleString('th-TH');

  return <span className={`font-mono-nums ${className}`}>{formatted}</span>;
}
