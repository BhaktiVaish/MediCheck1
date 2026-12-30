export function Logo({ light = false, size = 'md' }: { light?: boolean; size?: 'sm' | 'md' }) {
  const dim = size === 'sm' ? 24 : 28;
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width={dim}
        height={dim}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect
          width="32"
          height="32"
          rx="7"
          fill={light ? '#087F82' : '#142B3B'}
        />
        <path
          d="M16 7.5L23 10.6V16.2C23 20.5 20.05 24.3 16 25.5C11.95 24.3 9 20.5 9 16.2V10.6L16 7.5Z"
          stroke="#FFFFFF"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M12.8 16.3L15.1 18.6L19.6 13.8"
          stroke={light ? '#FFFFFF' : '#58D2D4'}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className={`font-bold tracking-tight ${size === 'sm' ? 'text-base' : 'text-[19px]'} ${
          light ? 'text-white' : 'text-[#142B3B]'
        }`}
      >
        MediCheck
      </span>
    </span>
  );
}
