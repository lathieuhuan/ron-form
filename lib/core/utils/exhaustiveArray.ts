export function exhaustiveArray<T extends string>() {
  return <A extends readonly T[]>(arr: A & ([T] extends [A[number]] ? unknown : never)) => arr;
}
