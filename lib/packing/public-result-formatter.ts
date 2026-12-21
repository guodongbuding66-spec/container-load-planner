/** Keep the normal display concise, without turning nonzero results into zero. */
export function getPublicResultFormatter(locale: string): (value: number) => string {
  const regular = new Intl.NumberFormat(locale,{maximumFractionDigits:5});
  const small = new Intl.NumberFormat(locale,{maximumSignificantDigits:6});
  const scientific = new Intl.NumberFormat(locale,{notation:"scientific",maximumSignificantDigits:6});
  return value => {
    const abs = Math.abs(value);
    if (abs === 0 || !Number.isFinite(abs) || abs >= 0.00001) return regular.format(value);
    return (abs < 1e-9 ? scientific : small).format(value);
  };
}
