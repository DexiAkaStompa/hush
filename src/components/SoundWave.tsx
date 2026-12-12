import { memo, useId } from "react";

// A static, scalable ribbon. No canvas, animation or network request.
export const SoundWave = memo(function SoundWave() {
  const gradient = useId();
  return (
    <svg className="sound-wave" viewBox="0 -36 760 310" preserveAspectRatio="none" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1="0" x2="1">
          <stop stopColor="#7575ff" />
          <stop offset=".27" stopColor="#c0acff" />
          <stop offset=".56" stopColor="#748dff" />
          <stop offset=".84" stopColor="#65f5e1" />
          <stop offset="1" stopColor="#738eff" />
        </linearGradient>
      </defs>
      <g stroke={`url(#${gradient})`} strokeWidth="1.1">
        {Array.from({ length: 42 }, (_, i) => {
          const t = i / 41;
          return <path key={i} opacity={0.28 + t * t * 0.6}
            d={`M-12 ${132 + 84*t} C140 ${-215 + 530*t} 187 ${408 - 376*t} 350 ${164 - 50*t} S557 ${-82 + 451*t} 772 ${157 - 114*t}`} />;
        })}
      </g>
    </svg>
  );
});
