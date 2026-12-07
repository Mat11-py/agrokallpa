export function CordilleraBg({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 800 180" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <path d="M0 180 0 110 80 70 150 105 230 40 320 95 400 55 480 100 560 35 650 90 720 60 800 100 800 180Z" fill="#0078CC" opacity="0.12" />
      <path d="M0 180 0 130 90 95 170 125 250 70 340 115 420 80 510 120 590 65 680 110 760 85 800 115 800 180Z" fill="#78C000" opacity="0.18" />
      <path d="M0 180 0 150 110 125 200 150 290 110 380 145 470 120 560 150 650 115 740 145 800 130 800 180Z" fill="#00540C" opacity="0.14" />
    </svg>
  );
}
