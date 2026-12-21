export function UniLicungoMark({
  className = 'h-7 w-7',
}: {
  className?: string;
}) {
  return (
    <img
      src="/assets/brand/unilicungo-brasao.jpg"
      alt="Universidade Licungo"
      className={`${className} shrink-0 object-contain`}
      loading="eager"
      decoding="async"
    />
  );
}