export const uid = () => Math.random().toString(36).slice(2, 8);
export const trunc = (o, n = 1400) => {
  const s = typeof o === "string" ? o : JSON.stringify(o, null, 2);
  return s.length > n ? s.slice(0, n) + "\n... (truncated)" : s;
};
