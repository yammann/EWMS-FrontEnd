/** سطر شبكة بندُه من العقد */
interface ItemRow {
  controls: { item: { value: { code: string; description: string } } };
}

/** بحث شبكة البنود بكود البند أو وصفه (`PagedRows.filter`)؛ null = بلا بحث */
export function itemMatch(term: string): ((row: ItemRow) => boolean) | null {
  const words = term.trim();
  if (!words) return null;
  return (row) => {
    const { code, description } = row.controls.item.value;
    return code.includes(words) || description.includes(words);
  };
}
