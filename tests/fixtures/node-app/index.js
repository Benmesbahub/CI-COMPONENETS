export const add = (a, b) => a + b;

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(`fixture ok: ${add(1, 2)}`);
}
